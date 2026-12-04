import { exec, one, query, tx } from '../db.js';
import { audit } from '../utils/audit.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { like, pageResult } from '../utils/pagination.js';
import { ROLE, roleId } from './roles.js';

const toClass = (r) => ({
  id: r.id,
  ma: r.ma,
  ten: r.ten,
  namHoc: r.nam_hoc,
  trangThai: r.trang_thai,
  ngayTao: r.ngay_tao,
  ...(r.so_sinh_vien !== undefined && { soSinhVien: r.so_sinh_vien, soMon: r.so_mon }),
});

const COUNTS_SQL = `
  (SELECT COUNT(*) FROM lop_sinh_vien ls JOIN nguoi_dung nd ON nd.id = ls.sinh_vien_id AND nd.ngay_xoa IS NULL
    WHERE ls.lop_id = l.id) AS so_sinh_vien,
  (SELECT COUNT(*) FROM lop_mon_hoc lm WHERE lm.lop_id = l.id) AS so_mon`;

async function findClass(id, conn, forUpdate = false) {
  const row = await one(`SELECT l.* FROM lop_hoc l WHERE l.id = ?${forUpdate ? ' FOR UPDATE' : ''}`, [id], conn);
  if (!row) throw notFound(`Không tìm thấy lớp #${id}`);
  return row;
}

export async function listClasses({ q, trangThai, page, size }) {
  const where = ['1 = 1'];
  const params = [];
  if (trangThai) {
    where.push('l.trang_thai = ?');
    params.push(trangThai);
  }
  if (q) {
    where.push('(l.ma LIKE ? OR l.ten LIKE ?)');
    params.push(like(q), like(q));
  }
  const whereSql = where.join(' AND ');
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM lop_hoc l WHERE ${whereSql}`, params);
  const rows = await query(
    `SELECT l.*, ${COUNTS_SQL} FROM lop_hoc l WHERE ${whereSql} ORDER BY l.ten, l.id LIMIT ? OFFSET ?`,
    [...params, size, page * size],
  );
  return pageResult(rows.map(toClass), total, page, size);
}

export async function getClass(id) {
  const row = await one(`SELECT l.*, ${COUNTS_SQL} FROM lop_hoc l WHERE l.id = ?`, [id]);
  if (!row) throw notFound(`Không tìm thấy lớp #${id}`);
  return toClass(row);
}

export async function createClass(body, ctx) {
  const id = await tx(async (conn) => {
    const res = await exec('INSERT INTO lop_hoc (ma, ten, nam_hoc, trang_thai) VALUES (?, ?, ?, ?)', [
      body.ma, body.ten, body.namHoc ?? null, body.trangThai ?? 'HOAT_DONG',
    ], conn);
    await audit(conn, ctx, { hanhDong: 'TAO_LOP', loaiDoiTuong: 'lop_hoc', doiTuongId: res.insertId, moi: body });
    return res.insertId;
  });
  return getClass(id);
}

export async function updateClass(id, body, ctx) {
  await tx(async (conn) => {
    const cur = await findClass(id, conn, true);
    const map = { ma: 'ma', ten: 'ten', namHoc: 'nam_hoc', trangThai: 'trang_thai' };
    const sets = [];
    const params = [];
    const oldV = {};
    const newV = {};
    for (const [key, col] of Object.entries(map)) {
      if (body[key] !== undefined && body[key] !== cur[col]) {
        sets.push(`${col} = ?`);
        params.push(body[key]);
        oldV[key] = cur[col];
        newV[key] = body[key];
      }
    }
    if (!sets.length) return;
    await exec(`UPDATE lop_hoc SET ${sets.join(', ')} WHERE id = ?`, [...params, id], conn);
    await audit(conn, ctx, { hanhDong: 'SUA_LOP', loaiDoiTuong: 'lop_hoc', doiTuongId: id, cu: oldV, moi: newV });
  });
  return getClass(id);
}

/** Chỉ xóa cứng khi lớp rỗng. Lớp đã dùng nên chuyển sang LUU_TRU. */
export async function deleteClass(id, ctx) {
  await tx(async (conn) => {
    const cur = await findClass(id, conn, true);
    const [{ sv }] = await query('SELECT COUNT(*) AS sv FROM lop_sinh_vien WHERE lop_id = ?', [id], conn);
    const [{ mon }] = await query('SELECT COUNT(*) AS mon FROM lop_mon_hoc WHERE lop_id = ?', [id], conn);
    if (sv > 0 || mon > 0) {
      throw conflict(`Lớp ${cur.ten} còn ${sv} sinh viên và ${mon} môn học được gán. Hãy gỡ hết hoặc chuyển lớp sang trạng thái LUU_TRU`);
    }
    await exec('DELETE FROM lop_hoc WHERE id = ?', [id], conn);
    await audit(conn, ctx, { hanhDong: 'XOA_LOP', loaiDoiTuong: 'lop_hoc', doiTuongId: id, cu: { ma: cur.ma, ten: cur.ten } });
  });
}

// ───────── Sinh viên trong lớp ─────────
export async function listClassStudents(classId) {
  await findClass(classId);
  const rows = await query(
    `SELECT nd.id, nd.ma_nguoi_dung, nd.ho_ten, nd.email, nd.trang_thai, ls.ngay_tham_gia
       FROM lop_sinh_vien ls JOIN nguoi_dung nd ON nd.id = ls.sinh_vien_id
      WHERE ls.lop_id = ? AND nd.ngay_xoa IS NULL ORDER BY nd.ma_nguoi_dung`,
    [classId],
  );
  return rows.map((r) => ({
    id: r.id, maNguoiDung: r.ma_nguoi_dung, hoTen: r.ho_ten, email: r.email, trangThai: r.trang_thai, ngayThamGia: r.ngay_tham_gia,
  }));
}

export async function addClassStudents(classId, sinhVienIds, ctx) {
  const ids = [...new Set(sinhVienIds)];
  await tx(async (conn) => {
    await findClass(classId, conn);
    const rid = await roleId(ROLE.STUDENT);
    const valid = await query(
      'SELECT id FROM nguoi_dung WHERE id IN (?) AND vai_tro_id = ? AND ngay_xoa IS NULL',
      [ids, rid],
      conn,
    );
    if (valid.length !== ids.length) throw badRequest('Có sinh viên không tồn tại hoặc đã bị xóa', { sinhVienIds: 'Không hợp lệ' });
    await exec('INSERT IGNORE INTO lop_sinh_vien (lop_id, sinh_vien_id) VALUES ?', [ids.map((s) => [classId, s])], conn);
    await audit(conn, ctx, { hanhDong: 'THEM_SV_VAO_LOP', loaiDoiTuong: 'lop_hoc', doiTuongId: classId, moi: { sinhVienIds: ids } });
  });
  return listClassStudents(classId);
}

export async function removeClassStudent(classId, sinhVienId, ctx) {
  await tx(async (conn) => {
    await findClass(classId, conn);
    const res = await exec('DELETE FROM lop_sinh_vien WHERE lop_id = ? AND sinh_vien_id = ?', [classId, sinhVienId], conn);
    if (res.affectedRows === 0) throw notFound('Sinh viên không thuộc lớp này');
    await audit(conn, ctx, { hanhDong: 'GO_SV_KHOI_LOP', loaiDoiTuong: 'lop_hoc', doiTuongId: classId, cu: { sinhVienId } });
  });
}

// ───────── Gán môn học + giảng viên cho lớp (lop_mon_hoc) ─────────
const toAssignment = (r) => ({
  id: r.id,
  hocKy: r.hoc_ky,
  lop: { id: r.lop_id, ma: r.lop_ma, ten: r.lop_ten },
  monHoc: { id: r.mon_id, ma: r.mon_ma, ten: r.mon_ten },
  giangVien: { id: r.gv_id, maNguoiDung: r.gv_ma, hoTen: r.gv_ten },
});

const ASSIGNMENT_SQL = `
  SELECT lm.id, lm.hoc_ky, l.id AS lop_id, l.ma AS lop_ma, l.ten AS lop_ten,
         m.id AS mon_id, m.ma AS mon_ma, m.ten AS mon_ten,
         gv.id AS gv_id, gv.ma_nguoi_dung AS gv_ma, gv.ho_ten AS gv_ten
    FROM lop_mon_hoc lm
    JOIN lop_hoc l ON l.id = lm.lop_id
    JOIN mon_hoc m ON m.id = lm.mon_hoc_id
    JOIN nguoi_dung gv ON gv.id = lm.giang_vien_id`;

export async function listAssignments(classId) {
  await findClass(classId);
  return (await query(`${ASSIGNMENT_SQL} WHERE lm.lop_id = ? ORDER BY m.ten`, [classId])).map(toAssignment);
}

async function getAssignment(id, conn) {
  const row = await one(`${ASSIGNMENT_SQL} WHERE lm.id = ?`, [id], conn);
  if (!row) throw notFound(`Không tìm thấy phân công #${id}`);
  return toAssignment(row);
}

/** Giảng viên + tài khoản quản trị (VD "Tác nhân admin") đều có thể được gán dạy lớp-môn. */
async function assignableRoleIds() {
  return [await roleId(ROLE.TEACHER), await roleId(ROLE.ADMIN)];
}

export async function listAssignableTeachers() {
  const rows = await query(
    `SELECT nd.id, nd.ma_nguoi_dung, nd.ho_ten, nd.email, vt.ma AS vai_tro
       FROM nguoi_dung nd JOIN vai_tro vt ON vt.id = nd.vai_tro_id
      WHERE nd.vai_tro_id IN (?) AND nd.ngay_xoa IS NULL AND nd.trang_thai = 'HOAT_DONG'
      ORDER BY (vt.ma = 'QUAN_TRI'), nd.ho_ten, nd.id`,
    [await assignableRoleIds()],
  );
  return rows.map((r) => ({
    id: r.id, maNguoiDung: r.ma_nguoi_dung, hoTen: r.ho_ten, email: r.email, vaiTro: r.vai_tro,
  }));
}

async function assertAssignableTeacher(conn, giangVienId) {
  const gv = await one(
    'SELECT id FROM nguoi_dung WHERE id = ? AND vai_tro_id IN (?) AND ngay_xoa IS NULL AND trang_thai = ?',
    [giangVienId, await assignableRoleIds(), 'HOAT_DONG'],
    conn,
  );
  if (!gv) throw badRequest('Giảng viên không tồn tại, đã bị xóa hoặc bị khóa', { giangVienId: 'Không hợp lệ' });
}

export async function createAssignment(classId, body, ctx) {
  const id = await tx(async (conn) => {
    await findClass(classId, conn);
    const mon = await one('SELECT id, trang_thai FROM mon_hoc WHERE id = ?', [body.monHocId], conn);
    if (!mon) throw badRequest('Môn học không tồn tại', { monHocId: 'Không tồn tại' });
    if (mon.trang_thai !== 'HOAT_DONG') throw badRequest('Môn học đang bị ẩn', { monHocId: 'Môn học đang bị ẩn' });
    await assertAssignableTeacher(conn, body.giangVienId);

    const res = await exec('INSERT INTO lop_mon_hoc (lop_id, mon_hoc_id, giang_vien_id, hoc_ky) VALUES (?, ?, ?, ?)', [
      classId, body.monHocId, body.giangVienId, body.hocKy ?? null,
    ], conn);
    await audit(conn, ctx, { hanhDong: 'GAN_MON_CHO_LOP', loaiDoiTuong: 'lop_mon_hoc', doiTuongId: res.insertId, moi: { lopId: classId, ...body } });
    return res.insertId;
  });
  return getAssignment(id);
}

export async function updateAssignment(id, body, ctx) {
  await tx(async (conn) => {
    const cur = await one('SELECT * FROM lop_mon_hoc WHERE id = ? FOR UPDATE', [id], conn);
    if (!cur) throw notFound(`Không tìm thấy phân công #${id}`);
    const oldV = {};
    const newV = {};
    const sets = [];
    const params = [];
    if (body.giangVienId !== undefined && body.giangVienId !== cur.giang_vien_id) {
      await assertAssignableTeacher(conn, body.giangVienId);
      sets.push('giang_vien_id = ?');
      params.push(body.giangVienId);
      oldV.giangVienId = cur.giang_vien_id;
      newV.giangVienId = body.giangVienId;
    }
    if (body.hocKy !== undefined && body.hocKy !== cur.hoc_ky) {
      sets.push('hoc_ky = ?');
      params.push(body.hocKy);
      oldV.hocKy = cur.hoc_ky;
      newV.hocKy = body.hocKy;
    }
    if (!sets.length) return;
    await exec(`UPDATE lop_mon_hoc SET ${sets.join(', ')} WHERE id = ?`, [...params, id], conn);
    await audit(conn, ctx, { hanhDong: 'SUA_PHAN_CONG', loaiDoiTuong: 'lop_mon_hoc', doiTuongId: id, cu: oldV, moi: newV });
  });
  return getAssignment(id);
}

export async function deleteAssignment(id, ctx) {
  await tx(async (conn) => {
    const cur = await one('SELECT * FROM lop_mon_hoc WHERE id = ? FOR UPDATE', [id], conn);
    if (!cur) throw notFound(`Không tìm thấy phân công #${id}`);
    await exec('DELETE FROM lop_mon_hoc WHERE id = ?', [id], conn);
    await audit(conn, ctx, {
      hanhDong: 'GO_MON_KHOI_LOP', loaiDoiTuong: 'lop_mon_hoc', doiTuongId: id,
      cu: { lopId: cur.lop_id, monHocId: cur.mon_hoc_id, giangVienId: cur.giang_vien_id, hocKy: cur.hoc_ky },
    });
  });
}

import { exec, one, query, tx } from '../db.js';
import { audit } from '../utils/audit.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { generateTemporaryPassword, hashPassword } from '../utils/password.js';
import { like, pageResult } from '../utils/pagination.js';
import { revokeAllSessions } from './authService.js';
import { ROLE, roleId } from './roles.js';

const COLS = `nd.id, nd.ma_nguoi_dung, nd.email, nd.ho_ten, nd.so_dien_thoai, nd.anh_dai_dien,
              nd.trang_thai, nd.dang_nhap_cuoi, nd.ngay_tao, nd.ngay_cap_nhat, nd.ngay_xoa`;

const SORT_COLUMNS = {
  maNguoiDung: 'nd.ma_nguoi_dung',
  hoTen: 'nd.ho_ten',
  email: 'nd.email',
  ngayTao: 'nd.ngay_tao',
};

const LABEL = { [ROLE.STUDENT]: 'sinh viên', [ROLE.TEACHER]: 'giảng viên' };

const toUser = (r, extra = {}) => ({
  id: r.id,
  maNguoiDung: r.ma_nguoi_dung,
  email: r.email,
  hoTen: r.ho_ten,
  soDienThoai: r.so_dien_thoai,
  anhDaiDien: r.anh_dai_dien,
  trangThai: r.trang_thai,
  dangNhapCuoi: r.dang_nhap_cuoi,
  ngayTao: r.ngay_tao,
  ngayCapNhat: r.ngay_cap_nhat,
  daXoa: r.ngay_xoa !== null,
  ...extra,
});

const unique = (arr) => [...new Set(arr)];

async function classesOfStudents(ids, conn) {
  if (!ids.length) return new Map();
  const rows = await query(
    `SELECT ls.sinh_vien_id, l.id, l.ma, l.ten
       FROM lop_sinh_vien ls JOIN lop_hoc l ON l.id = ls.lop_id
      WHERE ls.sinh_vien_id IN (?) ORDER BY l.ten`,
    [ids],
    conn,
  );
  const map = new Map(ids.map((id) => [id, []]));
  for (const r of rows) map.get(r.sinh_vien_id).push({ id: r.id, ma: r.ma, ten: r.ten });
  return map;
}

async function assertClassesExist(conn, lopIds) {
  if (!lopIds.length) return;
  const rows = await query('SELECT id FROM lop_hoc WHERE id IN (?)', [lopIds], conn);
  if (rows.length !== lopIds.length) throw badRequest('Có lớp không tồn tại', { lopIds: 'Có lớp không tồn tại' });
}

export async function listUsers(roleMa, { q, trangThai, daXoa, page, size, sort, dir }) {
  const rid = await roleId(roleMa);
  const where = ['nd.vai_tro_id = ?', daXoa ? 'nd.ngay_xoa IS NOT NULL' : 'nd.ngay_xoa IS NULL'];
  const params = [rid];
  if (trangThai) {
    where.push('nd.trang_thai = ?');
    params.push(trangThai);
  }
  if (q) {
    const l = like(q);
    where.push('(nd.ho_ten LIKE ? OR nd.email LIKE ? OR nd.ma_nguoi_dung LIKE ?)');
    params.push(l, l, l);
  }
  const whereSql = where.join(' AND ');

  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM nguoi_dung nd WHERE ${whereSql}`, params);
  const rows = await query(
    `SELECT ${COLS} FROM nguoi_dung nd WHERE ${whereSql}
      ORDER BY ${SORT_COLUMNS[sort] ?? SORT_COLUMNS.maNguoiDung} ${dir === 'desc' ? 'DESC' : 'ASC'}, nd.id ASC
      LIMIT ? OFFSET ?`,
    [...params, size, page * size],
  );

  const ids = rows.map((r) => r.id);
  let items;
  if (roleMa === ROLE.STUDENT) {
    const classes = await classesOfStudents(ids);
    items = rows.map((r) => toUser(r, { lop: classes.get(r.id) }));
  } else {
    const counts = ids.length
      ? await query('SELECT giang_vien_id, COUNT(*) AS c FROM lop_mon_hoc WHERE giang_vien_id IN (?) GROUP BY giang_vien_id', [ids])
      : [];
    const byId = new Map(counts.map((c) => [c.giang_vien_id, c.c]));
    items = rows.map((r) => toUser(r, { soLopMon: byId.get(r.id) ?? 0 }));
  }
  return pageResult(items, total, page, size);
}

/** Chi tiết một người dùng (kể cả đã xóa mềm, có cờ daXoa). */
export async function getUser(roleMa, id, conn) {
  const rid = await roleId(roleMa);
  const row = await one(`SELECT ${COLS} FROM nguoi_dung nd WHERE nd.id = ? AND nd.vai_tro_id = ?`, [id, rid], conn);
  if (!row) throw notFound(`Không tìm thấy ${LABEL[roleMa]} #${id}`);

  if (roleMa === ROLE.STUDENT) {
    const classes = await classesOfStudents([id], conn);
    return toUser(row, { lop: classes.get(id) });
  }
  const phanCong = await query(
    `SELECT lm.id, lm.hoc_ky, l.id AS lop_id, l.ma AS lop_ma, l.ten AS lop_ten,
            m.id AS mon_id, m.ma AS mon_ma, m.ten AS mon_ten
       FROM lop_mon_hoc lm
       JOIN lop_hoc l ON l.id = lm.lop_id
       JOIN mon_hoc m ON m.id = lm.mon_hoc_id
      WHERE lm.giang_vien_id = ? ORDER BY l.ten, m.ten`,
    [id],
    conn,
  );
  return toUser(row, {
    soLopMon: phanCong.length,
    phanCong: phanCong.map((p) => ({
      lopMonHocId: p.id,
      hocKy: p.hoc_ky,
      lop: { id: p.lop_id, ma: p.lop_ma, ten: p.lop_ten },
      monHoc: { id: p.mon_id, ma: p.mon_ma, ten: p.mon_ten },
    })),
  });
}

export async function createUser(roleMa, body, ctx) {
  const rid = await roleId(roleMa);
  const lopIds = roleMa === ROLE.STUDENT ? unique(body.lopIds ?? []) : [];
  const temporary = body.matKhau ? null : generateTemporaryPassword();
  const hash = await hashPassword(body.matKhau ?? temporary);

  const id = await tx(async (conn) => {
    await assertClassesExist(conn, lopIds);
    const res = await exec(
      `INSERT INTO nguoi_dung (vai_tro_id, ma_nguoi_dung, email, mat_khau_ma_hoa, ho_ten, so_dien_thoai, anh_dai_dien)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [rid, body.maNguoiDung, body.email, hash, body.hoTen, body.soDienThoai ?? null, body.anhDaiDien ?? null],
      conn,
    );
    if (lopIds.length) {
      await exec('INSERT INTO lop_sinh_vien (lop_id, sinh_vien_id) VALUES ?', [lopIds.map((l) => [l, res.insertId])], conn);
    }
    await audit(conn, ctx, {
      hanhDong: 'TAO_NGUOI_DUNG',
      loaiDoiTuong: 'nguoi_dung',
      doiTuongId: res.insertId,
      moi: { vaiTro: roleMa, maNguoiDung: body.maNguoiDung, email: body.email, hoTen: body.hoTen, lopIds },
    });
    return res.insertId;
  });

  const user = await getUser(roleMa, id);
  return temporary ? { ...user, matKhauTam: temporary } : user;
}

/** Cập nhật một phần: trường nào không gửi thì giữ nguyên. lopIds (sinh viên) thay thế toàn bộ danh sách lớp. */
export async function updateUser(roleMa, id, body, ctx) {
  const rid = await roleId(roleMa);
  const newHash = body.matKhau ? await hashPassword(body.matKhau) : null;

  await tx(async (conn) => {
    const cur = await one(
      `SELECT ${COLS} FROM nguoi_dung nd WHERE nd.id = ? AND nd.vai_tro_id = ? FOR UPDATE`,
      [id, rid],
      conn,
    );
    if (!cur) throw notFound(`Không tìm thấy ${LABEL[roleMa]} #${id}`);
    if (cur.ngay_xoa) throw conflict('Tài khoản đã bị xóa, hãy khôi phục trước khi chỉnh sửa');

    const sets = [];
    const params = [];
    const oldV = {};
    const newV = {};
    const change = (col, key, val) => {
      if (val !== undefined && val !== cur[col]) {
        sets.push(`${col} = ?`);
        params.push(val);
        oldV[key] = cur[col];
        newV[key] = val;
      }
    };
    change('ho_ten', 'hoTen', body.hoTen);
    change('email', 'email', body.email);
    change('so_dien_thoai', 'soDienThoai', body.soDienThoai);
    change('anh_dai_dien', 'anhDaiDien', body.anhDaiDien);
    change('trang_thai', 'trangThai', body.trangThai);

    if (newHash) {
      sets.push('mat_khau_ma_hoa = ?');
      params.push(newHash);
      newV.matKhau = '(đã đổi)'; // không ghi mật khẩu/hash vào nhật ký
    }

    if (sets.length) await exec(`UPDATE nguoi_dung SET ${sets.join(', ')} WHERE id = ?`, [...params, id], conn);
    if (body.trangThai === 'BI_KHOA' && cur.trang_thai !== 'BI_KHOA') await revokeAllSessions(conn, id);
    if (newHash) await revokeAllSessions(conn, id); // đổi mật khẩu -> buộc đăng nhập lại

    if (roleMa === ROLE.STUDENT && body.lopIds !== undefined) {
      const wanted = unique(body.lopIds);
      await assertClassesExist(conn, wanted);
      const current = (await query('SELECT lop_id FROM lop_sinh_vien WHERE sinh_vien_id = ?', [id], conn)).map((r) => r.lop_id);
      const toAdd = wanted.filter((l) => !current.includes(l));
      const toRemove = current.filter((l) => !wanted.includes(l));
      if (toRemove.length) await exec('DELETE FROM lop_sinh_vien WHERE sinh_vien_id = ? AND lop_id IN (?)', [id, toRemove], conn);
      if (toAdd.length) await exec('INSERT INTO lop_sinh_vien (lop_id, sinh_vien_id) VALUES ?', [toAdd.map((l) => [l, id])], conn);
      if (toAdd.length || toRemove.length) {
        oldV.lopIds = current;
        newV.lopIds = wanted;
      }
    }

    if (Object.keys(newV).length) {
      await audit(conn, ctx, { hanhDong: 'SUA_NGUOI_DUNG', loaiDoiTuong: 'nguoi_dung', doiTuongId: id, cu: oldV, moi: newV });
    }
  });
  return getUser(roleMa, id);
}

/** Xóa mềm (giữ lịch sử làm bài). */
export async function removeUser(roleMa, id, ctx) {
  const rid = await roleId(roleMa);
  await tx(async (conn) => {
    const cur = await one('SELECT id, email, ngay_xoa FROM nguoi_dung WHERE id = ? AND vai_tro_id = ? FOR UPDATE', [id, rid], conn);
    if (!cur) throw notFound(`Không tìm thấy ${LABEL[roleMa]} #${id}`);
    if (cur.ngay_xoa) throw conflict('Tài khoản đã bị xóa trước đó');

    if (roleMa === ROLE.TEACHER) {
      const [{ c }] = await query('SELECT COUNT(*) AS c FROM lop_mon_hoc WHERE giang_vien_id = ?', [id], conn);
      if (c > 0) throw conflict(`Giảng viên đang phụ trách ${c} lớp-môn, hãy chuyển giảng viên khác trước khi xóa`);
    }
    await exec('UPDATE nguoi_dung SET ngay_xoa = NOW() WHERE id = ?', [id], conn);
    await revokeAllSessions(conn, id);
    await audit(conn, ctx, { hanhDong: 'XOA_NGUOI_DUNG', loaiDoiTuong: 'nguoi_dung', doiTuongId: id, cu: { vaiTro: roleMa, email: cur.email } });
  });
}

export async function restoreUser(roleMa, id, ctx) {
  const rid = await roleId(roleMa);
  await tx(async (conn) => {
    const cur = await one('SELECT id, ngay_xoa FROM nguoi_dung WHERE id = ? AND vai_tro_id = ? FOR UPDATE', [id, rid], conn);
    if (!cur) throw notFound(`Không tìm thấy ${LABEL[roleMa]} #${id}`);
    if (!cur.ngay_xoa) throw conflict('Tài khoản chưa bị xóa');
    await exec('UPDATE nguoi_dung SET ngay_xoa = NULL WHERE id = ?', [id], conn);
    await audit(conn, ctx, { hanhDong: 'KHOI_PHUC_NGUOI_DUNG', loaiDoiTuong: 'nguoi_dung', doiTuongId: id });
  });
  return getUser(roleMa, id);
}

export async function resetPassword(roleMa, id, ctx) {
  const rid = await roleId(roleMa);
  const temporary = generateTemporaryPassword();
  const hash = await hashPassword(temporary);
  await tx(async (conn) => {
    const cur = await one('SELECT id, ngay_xoa FROM nguoi_dung WHERE id = ? AND vai_tro_id = ? FOR UPDATE', [id, rid], conn);
    if (!cur) throw notFound(`Không tìm thấy ${LABEL[roleMa]} #${id}`);
    if (cur.ngay_xoa) throw conflict('Tài khoản đã bị xóa');
    await exec('UPDATE nguoi_dung SET mat_khau_ma_hoa = ? WHERE id = ?', [hash, id], conn);
    await revokeAllSessions(conn, id);
    await audit(conn, ctx, { hanhDong: 'DAT_LAI_MAT_KHAU', loaiDoiTuong: 'nguoi_dung', doiTuongId: id });
  });
  return { matKhauTam: temporary };
}

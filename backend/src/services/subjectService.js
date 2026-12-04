import { exec, one, query, tx } from '../db.js';
import { audit } from '../utils/audit.js';
import { conflict, notFound } from '../utils/errors.js';
import { like, pageResult } from '../utils/pagination.js';

const toSubject = (r) => ({
  id: r.id,
  ma: r.ma,
  ten: r.ten,
  moTa: r.mo_ta,
  trangThai: r.trang_thai,
  ngayTao: r.ngay_tao,
  ...(r.so_lop !== undefined && { soLop: r.so_lop }),
});

export async function listSubjects({ q, trangThai, page, size }) {
  const where = ['1 = 1'];
  const params = [];
  if (trangThai) {
    where.push('m.trang_thai = ?');
    params.push(trangThai);
  }
  if (q) {
    where.push('(m.ma LIKE ? OR m.ten LIKE ?)');
    params.push(like(q), like(q));
  }
  const whereSql = where.join(' AND ');
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM mon_hoc m WHERE ${whereSql}`, params);
  const rows = await query(
    `SELECT m.*, (SELECT COUNT(*) FROM lop_mon_hoc lm WHERE lm.mon_hoc_id = m.id) AS so_lop
       FROM mon_hoc m WHERE ${whereSql} ORDER BY m.ma, m.id LIMIT ? OFFSET ?`,
    [...params, size, page * size],
  );
  return pageResult(rows.map(toSubject), total, page, size);
}

export async function getSubject(id, conn) {
  const row = await one(
    `SELECT m.*, (SELECT COUNT(*) FROM lop_mon_hoc lm WHERE lm.mon_hoc_id = m.id) AS so_lop FROM mon_hoc m WHERE m.id = ?`,
    [id],
    conn,
  );
  if (!row) throw notFound(`Không tìm thấy môn học #${id}`);
  return toSubject(row);
}

export async function createSubject(body, ctx) {
  const id = await tx(async (conn) => {
    const res = await exec('INSERT INTO mon_hoc (ma, ten, mo_ta, trang_thai) VALUES (?, ?, ?, ?)', [
      body.ma, body.ten, body.moTa ?? null, body.trangThai ?? 'HOAT_DONG',
    ], conn);
    await audit(conn, ctx, { hanhDong: 'TAO_MON_HOC', loaiDoiTuong: 'mon_hoc', doiTuongId: res.insertId, moi: body });
    return res.insertId;
  });
  return getSubject(id);
}

export async function updateSubject(id, body, ctx) {
  await tx(async (conn) => {
    const cur = await one('SELECT * FROM mon_hoc WHERE id = ? FOR UPDATE', [id], conn);
    if (!cur) throw notFound(`Không tìm thấy môn học #${id}`);
    const map = { ma: 'ma', ten: 'ten', moTa: 'mo_ta', trangThai: 'trang_thai' };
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
    await exec(`UPDATE mon_hoc SET ${sets.join(', ')} WHERE id = ?`, [...params, id], conn);
    await audit(conn, ctx, { hanhDong: 'SUA_MON_HOC', loaiDoiTuong: 'mon_hoc', doiTuongId: id, cu: oldV, moi: newV });
  });
  return getSubject(id);
}

/** Môn đã có dữ liệu liên quan (chủ đề, câu hỏi, tài liệu...) thì không xóa được: hãy chuyển sang AN. */
export async function deleteSubject(id, ctx) {
  try {
    await tx(async (conn) => {
      const cur = await one('SELECT * FROM mon_hoc WHERE id = ? FOR UPDATE', [id], conn);
      if (!cur) throw notFound(`Không tìm thấy môn học #${id}`);
      await exec('DELETE FROM mon_hoc WHERE id = ?', [id], conn);
      await audit(conn, ctx, { hanhDong: 'XOA_MON_HOC', loaiDoiTuong: 'mon_hoc', doiTuongId: id, cu: { ma: cur.ma, ten: cur.ten } });
    });
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      throw conflict('Môn học đã có dữ liệu liên quan (lớp, chủ đề, câu hỏi, tài liệu...). Hãy chuyển sang trạng thái AN thay vì xóa');
    }
    throw err;
  }
}

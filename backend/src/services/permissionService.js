import { exec, query, tx } from '../db.js';
import { audit } from '../utils/audit.js';
import { badRequest, notFound } from '../utils/errors.js';
import { ROLE } from './roles.js';

/** Ma trận quyền: mỗi dòng = một quyền, cột = các vai trò. */
export async function getMatrix() {
  const roles = await query('SELECT id, ma, ten FROM vai_tro ORDER BY id');
  const perms = await query('SELECT id, ma, mo_ta FROM quyen ORDER BY ma');
  const links = await query('SELECT vai_tro_id, quyen_id FROM vai_tro_quyen');
  const granted = new Set(links.map((l) => `${l.vai_tro_id}:${l.quyen_id}`));

  return {
    vaiTro: roles.map((r) => ({ id: r.id, ma: r.ma, ten: r.ten })),
    quyen: perms.map((p) => ({
      id: p.id,
      ma: p.ma,
      moTa: p.mo_ta,
      vaiTro: Object.fromEntries(roles.map((r) => [r.ma, granted.has(`${r.id}:${p.id}`)])),
    })),
  };
}

/** Thay thế toàn bộ danh sách quyền của một vai trò. Quyền của QUAN_TRI không đổi được. */
export async function setRolePermissions(roleMa, quyenMa, ctx) {
  if (roleMa === ROLE.ADMIN) throw badRequest('Quyền của quản trị viên không thể thay đổi');
  const wanted = [...new Set(quyenMa)];

  await tx(async (conn) => {
    const [role] = await query('SELECT id FROM vai_tro WHERE ma = ? FOR UPDATE', [roleMa], conn);
    if (!role) throw notFound(`Không tìm thấy vai trò ${roleMa}`);

    const known = wanted.length ? await query('SELECT id, ma FROM quyen WHERE ma IN (?)', [wanted], conn) : [];
    const unknown = wanted.filter((m) => !known.some((k) => k.ma === m));
    if (unknown.length) throw badRequest(`Quyền không tồn tại: ${unknown.join(', ')}`, { quyen: 'Có mã quyền không tồn tại' });

    const currentRows = await query(
      'SELECT q.id, q.ma FROM vai_tro_quyen vq JOIN quyen q ON q.id = vq.quyen_id WHERE vq.vai_tro_id = ?',
      [role.id],
      conn,
    );
    const currentSet = new Set(currentRows.map((r) => r.ma));
    const toAdd = known.filter((k) => !currentSet.has(k.ma));
    const toRemove = currentRows.filter((r) => !wanted.includes(r.ma));

    if (toRemove.length) {
      await exec('DELETE FROM vai_tro_quyen WHERE vai_tro_id = ? AND quyen_id IN (?)', [role.id, toRemove.map((r) => r.id)], conn);
    }
    if (toAdd.length) {
      await exec('INSERT INTO vai_tro_quyen (vai_tro_id, quyen_id) VALUES ?', [toAdd.map((k) => [role.id, k.id])], conn);
    }
    if (toAdd.length || toRemove.length) {
      await audit(conn, ctx, {
        hanhDong: 'DOI_QUYEN',
        loaiDoiTuong: 'vai_tro',
        doiTuongId: roleMa,
        cu: { quyen: [...currentSet].sort() },
        moi: { quyen: wanted.sort() },
      });
    }
  });
  const matrix = await getMatrix();
  return { vaiTro: roleMa, quyen: matrix.quyen.filter((q) => q.vaiTro[roleMa]).map((q) => q.ma) };
}

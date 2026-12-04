import { exec } from '../db.js';

/** Ngữ cảnh người thực hiện lấy từ request. */
export const ctxOf = (req) => ({ actorId: req.user?.id ?? null, ip: req.ip ?? null });

/**
 * Ghi nhật ký vào nhat_ky_he_thong. Gọi bên trong cùng transaction với thao tác chính.
 * KHÔNG đưa mật khẩu/hash vào cu/moi.
 */
export async function audit(conn, ctx, { hanhDong, loaiDoiTuong, doiTuongId = null, cu = null, moi = null }) {
  await exec(
    `INSERT INTO nhat_ky_he_thong
       (nguoi_dung_id, hanh_dong, loai_doi_tuong, doi_tuong_id, gia_tri_cu, gia_tri_moi, dia_chi_ip)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      ctx.actorId,
      hanhDong,
      loaiDoiTuong,
      doiTuongId === null ? null : String(doiTuongId),
      cu === null ? null : JSON.stringify(cu),
      moi === null ? null : JSON.stringify(moi),
      ctx.ip,
    ],
    conn,
  );
}

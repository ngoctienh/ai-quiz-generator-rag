import { query } from '../db.js';
import { pageResult } from '../utils/pagination.js';

export async function listAuditLogs({ hanhDong, loaiDoiTuong, nguoiDungId, page, size }) {
  const where = ['1 = 1'];
  const params = [];
  if (hanhDong) {
    where.push('nk.hanh_dong = ?');
    params.push(hanhDong);
  }
  if (loaiDoiTuong) {
    where.push('nk.loai_doi_tuong = ?');
    params.push(loaiDoiTuong);
  }
  if (nguoiDungId) {
    where.push('nk.nguoi_dung_id = ?');
    params.push(nguoiDungId);
  }
  const whereSql = where.join(' AND ');
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM nhat_ky_he_thong nk WHERE ${whereSql}`, params);
  const rows = await query(
    `SELECT nk.*, nd.ma_nguoi_dung, nd.ho_ten
       FROM nhat_ky_he_thong nk LEFT JOIN nguoi_dung nd ON nd.id = nk.nguoi_dung_id
      WHERE ${whereSql} ORDER BY nk.ngay_tao DESC, nk.id DESC LIMIT ? OFFSET ?`,
    [...params, size, page * size],
  );
  return pageResult(
    rows.map((r) => ({
      id: r.id,
      nguoiThucHien: r.nguoi_dung_id ? { id: r.nguoi_dung_id, maNguoiDung: r.ma_nguoi_dung, hoTen: r.ho_ten } : null,
      hanhDong: r.hanh_dong,
      loaiDoiTuong: r.loai_doi_tuong,
      doiTuongId: r.doi_tuong_id,
      giaTriCu: r.gia_tri_cu,
      giaTriMoi: r.gia_tri_moi,
      diaChiIp: r.dia_chi_ip,
      ngayTao: r.ngay_tao,
    })),
    total, page, size,
  );
}

import { pool } from '../db.js';

// Số liệu công khai cho trang chủ — lấy trực tiếp từ MySQL, cache 60 giây
// để trang chủ (không cần đăng nhập) không đè tải lên database.
const TTL_MS = 60_000;
let cache = { at: 0, data: null };

const one = async (sql) => {
  try {
    const [rows] = await pool.query(sql);
    const v = rows[0]?.n;
    return v === null || v === undefined ? null : Number(v);
  } catch (err) {
    console.error('[public/thong-ke]', err.message);
    return null; // một bảng lỗi không làm hỏng cả trang chủ
  }
};

export async function thongKe(_req, res) {
  if (cache.data && Date.now() - cache.at < TTL_MS) return res.json(cache.data);

  const [sinhVien, giangVien, cauHoi, taiLieu, monHoc, baiNop, huuIch, tongDanhGia] = await Promise.all([
    one(`SELECT COUNT(*) AS n FROM nguoi_dung u JOIN vai_tro vt ON vt.id = u.vai_tro_id
          WHERE vt.ma = 'SINH_VIEN' AND u.ngay_xoa IS NULL AND u.trang_thai = 'HOAT_DONG'`),
    one(`SELECT COUNT(*) AS n FROM nguoi_dung u JOIN vai_tro vt ON vt.id = u.vai_tro_id
          WHERE vt.ma = 'GIANG_VIEN' AND u.ngay_xoa IS NULL AND u.trang_thai = 'HOAT_DONG'`),
    one(`SELECT COUNT(*) AS n FROM cau_hoi
          WHERE trang_thai = 'DA_DANG' AND pham_vi = 'CONG_KHAI' AND ngay_xoa IS NULL`),
    one(`SELECT COUNT(*) AS n FROM tai_lieu WHERE trang_thai = 'DA_LAP_CHI_MUC' AND ngay_xoa IS NULL`),
    one(`SELECT COUNT(*) AS n FROM mon_hoc`),
    one(`SELECT COUNT(*) AS n FROM bai_on_tap WHERE trang_thai = 'DA_NOP'`),
    one(`SELECT COUNT(*) AS n FROM danh_gia_tin_nhan WHERE muc_danh_gia = 'HUU_ICH'`),
    one(`SELECT COUNT(*) AS n FROM danh_gia_tin_nhan`),
  ]);

  const data = {
    sinhVien,
    giangVien,
    cauHoi,
    taiLieu,
    monHoc,
    baiNop,
    // % phản hồi AI được đánh giá hữu ích; chưa có đánh giá nào thì null (giao diện hiện "—")
    tiLeHuuIch: tongDanhGia ? Math.round((huuIch / tongDanhGia) * 1000) / 10 : null,
    capNhatLuc: new Date().toISOString(),
  };
  cache = { at: Date.now(), data };
  res.json(data);
}

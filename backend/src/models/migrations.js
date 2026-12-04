import { pool } from '../db.js';

// Bổ sung cột còn thiếu cho CSDL on_tap_trac_nghiem_rag. Chạy mỗi lần khởi động server, an toàn khi chạy lại.
//   nguoi_dung.dia_chi — địa chỉ ở trang Hồ sơ cá nhân (file SQL tương ứng: scripts/them_dia_chi.sql)
export async function runMigrations() {
  const [rows] = await pool.query(
    `SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nguoi_dung' AND COLUMN_NAME = 'dia_chi'`
  );
  if (!rows.length) {
    await pool.query('ALTER TABLE nguoi_dung ADD COLUMN dia_chi VARCHAR(255) NULL AFTER so_dien_thoai');
    console.log('Đã thêm cột nguoi_dung.dia_chi');
  }
}

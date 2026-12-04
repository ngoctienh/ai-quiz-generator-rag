import crypto from 'crypto';
import { pool } from '../db.js';

// Phiên đăng nhập — bảng phien_dang_nhap (schema giữ nguyên).
// Mỗi lần đăng nhập sinh 1 jti đặt trong JWT; DB chỉ lưu sha256(jti) vào ma_lam_moi_hash.
// Đăng xuất = điền thu_hoi_luc => token đó không dùng được nữa dù chưa hết hạn.
const hash = (jti) => crypto.createHash('sha256').update(jti).digest('hex');

const Session = {
  newJti: () => crypto.randomBytes(24).toString('hex'),

  async create({ userId, jti, remember, ip, userAgent }) {
    const days = remember ? 30 : 1;
    await pool.execute(
      `INSERT INTO phien_dang_nhap (nguoi_dung_id, ma_lam_moi_hash, trinh_duyet, dia_chi_ip, het_han_luc)
       VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))`,
      [userId, hash(jti), String(userAgent || '').slice(0, 255) || null, String(ip || '').slice(0, 45) || null, days]
    );
  },

  async isActive(userId, jti) {
    const [rows] = await pool.execute(
      `SELECT 1 FROM phien_dang_nhap
        WHERE nguoi_dung_id = ? AND ma_lam_moi_hash = ? AND thu_hoi_luc IS NULL AND het_han_luc > NOW()
        LIMIT 1`,
      [userId, hash(jti)]
    );
    return rows.length > 0;
  },

  async revoke(userId, jti) {
    await pool.execute(
      `UPDATE phien_dang_nhap SET thu_hoi_luc = NOW()
        WHERE nguoi_dung_id = ? AND ma_lam_moi_hash = ? AND thu_hoi_luc IS NULL`,
      [userId, hash(jti)]
    );
  },

  // Các phiên còn hiệu lực của người dùng (mới nhất trước), đánh dấu phiên hiện tại
  async listActive(userId, currentJti) {
    const [rows] = await pool.execute(
      `SELECT id, trinh_duyet, dia_chi_ip, ngay_tao, het_han_luc, (ma_lam_moi_hash = ?) AS hien_tai
         FROM phien_dang_nhap
        WHERE nguoi_dung_id = ? AND thu_hoi_luc IS NULL AND het_han_luc > NOW()
        ORDER BY ngay_tao DESC
        LIMIT 20`,
      [hash(currentJti || ''), userId]
    );
    return rows.map((r) => ({ ...r, hien_tai: !!r.hien_tai }));
  },

  // Đổi mật khẩu xong: thu hồi mọi phiên KHÁC (thiết bị khác), giữ lại phiên hiện tại
  async revokeOthers(userId, keepJti) {
    await pool.execute(
      `UPDATE phien_dang_nhap SET thu_hoi_luc = NOW()
        WHERE nguoi_dung_id = ? AND ma_lam_moi_hash <> ? AND thu_hoi_luc IS NULL`,
      [userId, hash(keepJti)]
    );
  },
};

export default Session;

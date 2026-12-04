// Đặt/đổi mật khẩu (băm bcrypt) cho 1 tài khoản trong bảng nguoi_dung.
// Dùng:  npm run set-password -- <admin|giaovien|sinhvien> <email> <mat_khau_moi>
// VD:    npm run set-password -- giaovien giaovien@school.edu.vn 123456
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool } from '../config/database.js';

const ROLE_CODE = { admin: 'QUAN_TRI', giaovien: 'GIANG_VIEN', sinhvien: 'SINH_VIEN' };
const [role, email, password] = process.argv.slice(2);

if (!ROLE_CODE[role] || !email || !password) {
  console.error('Cú pháp: npm run set-password -- <admin|giaovien|sinhvien> <email> <mat_khau_moi>');
  process.exit(1);
}

const hash = await bcrypt.hash(password, 10);
const [r] = await pool.execute(
  `UPDATE nguoi_dung u JOIN vai_tro vt ON vt.id = u.vai_tro_id
      SET u.mat_khau_ma_hoa = ?
    WHERE u.email = ? AND vt.ma = ? AND u.ngay_xoa IS NULL`,
  [hash, email.trim().toLowerCase(), ROLE_CODE[role]]
);
console.log(r.affectedRows ? `Đã đổi mật khẩu cho ${email}` : `Không tìm thấy ${role} có email ${email}`);
await pool.end();

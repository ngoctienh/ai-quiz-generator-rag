import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from '../shared/httpError.js';
import { pool } from '../config/database.js';

export async function authenticate(req, _res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return next(new HttpError(401, 'Vui lòng đăng nhập.'));
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch {
    return next(new HttpError(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'));
  }

  try {
    const userId = payload.sub || payload.id;
    if (!userId) return next(new HttpError(401, 'Phiên đăng nhập không hợp lệ.'));
    const [rows] = await pool.execute(
      `SELECT nd.id, nd.ma_nguoi_dung, nd.email, nd.ho_ten, vt.ma AS vai_tro
         FROM nguoi_dung nd JOIN vai_tro vt ON vt.id = nd.vai_tro_id
        WHERE nd.id = ? AND nd.trang_thai = 'HOAT_DONG' AND nd.ngay_xoa IS NULL LIMIT 1`,
      [userId]
    );
    if (!rows[0]) return next(new HttpError(401, 'Tài khoản không tồn tại hoặc đã bị khóa.'));
    const row = rows[0];
    const role = row.vai_tro === 'GIANG_VIEN' ? 'teacher' : row.vai_tro === 'QUAN_TRI' ? 'admin' : 'student';
    req.user = {
      id: row.id,
      code: row.ma_nguoi_dung,
      email: row.email,
      fullname: row.ho_ten,
      role,
      vaiTro: row.vai_tro
    };
    next();
  } catch (err) {
    // Lỗi MySQL phải được trả về như lỗi server, không được tự biến thành 401.
    next(err);
  }
}

export const allowRoles = (...roles) => (req, _res, next) => {
  if (!req.user) return next(new HttpError(403, 'Bạn không có quyền thực hiện thao tác này.'));
  const userRole = req.user.role;
  const isMatch = roles.some(r => r === userRole || (r === 'teacher' && (userRole === 'giaovien' || req.user.vaiTro === 'GIANG_VIEN')));
  if (!isMatch) return next(new HttpError(403, 'Bạn không có quyền thực hiện thao tác này.'));
  next();
};

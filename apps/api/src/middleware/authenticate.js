import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from '../shared/httpError.js';
import { isSessionActive } from '../modules/auth/auth.repository.js';

export async function authenticate(req, _res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return next(new HttpError(401, 'Vui lòng đăng nhập.'));
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (payload.sid) {
      const active = await isSessionActive(payload.id, payload.sid);
      if (!active) {
        return next(new HttpError(401, 'Phiên đăng nhập đã bị thu hồi hoặc hết hạn. Vui lòng đăng nhập lại.'));
      }
    }
    req.user = payload;
    next();
  } catch {
    next(new HttpError(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'));
  }
}

export const allowRoles = (...roles) => (req, _res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return next(new HttpError(403, 'Bạn không có quyền thực hiện thao tác này.'));
  next();
};

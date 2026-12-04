import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signAccessToken(user) {
  return jwt.sign({ role: user.vaiTro }, config.jwt.secret, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: config.jwt.accessTtl,
  });
}

/** Trả về payload hoặc null nếu sai chữ ký / hết hạn. */
export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
}

export const accessTokenLifetimeSeconds = (token) => {
  const { exp, iat } = jwt.decode(token);
  return exp - iat;
};

/** Refresh token ngẫu nhiên; DB chỉ lưu hash SHA-256 (CHAR(64)). */
export const newRefreshToken = () => crypto.randomBytes(48).toString('base64url');
export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

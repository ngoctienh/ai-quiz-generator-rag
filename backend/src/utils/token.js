import jwt from 'jsonwebtoken';

// Đọc secret lúc gọi (không phải lúc import) để chắc chắn .env đã được nạp
function secret() {
  const s = process.env.JWT_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Thiếu JWT_SECRET trong biến môi trường');
  }
  return 'dev_secret';
}

// remember = true -> token sống 30 ngày, ngược lại 1 ngày
export const signToken = (payload, remember = false) =>
  jwt.sign(payload, secret(), { expiresIn: remember ? '30d' : '1d' });

export const verifyToken = (token) => jwt.verify(token, secret());

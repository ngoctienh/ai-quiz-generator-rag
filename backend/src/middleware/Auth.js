import { one } from '../db.js';
import { forbidden, unauthorized } from '../utils/errors.js';
import { verifyAccessToken } from '../utils/tokens.js';

function roleFromCode(code) {
  if (code === 'QUAN_TRI') return 'admin';
  if (code === 'GIANG_VIEN') return 'giaovien';
  if (code === 'SINH_VIEN') return 'sinhvien';
  return code;
}

export async function authenticate(req, _res, next) {
  const header = req.headers.authorization ?? '';
  if (!header.startsWith('Bearer ')) throw unauthorized();
  const payload = verifyAccessToken(header.slice(7));
  if (!payload?.sub) throw unauthorized();

  const row = await one(
    `SELECT nd.id, nd.ma_nguoi_dung, nd.email, nd.ho_ten, nd.trang_thai, nd.ngay_xoa, vt.ma AS vai_tro
       FROM nguoi_dung nd JOIN vai_tro vt ON vt.id = nd.vai_tro_id
      WHERE nd.id = ?`,
    [payload.sub],
  );
  if (!row || row.ngay_xoa || row.trang_thai !== 'HOAT_DONG') throw unauthorized();

  req.user = {
    id: row.id,
    maNguoiDung: row.ma_nguoi_dung,
    email: row.email,
    hoTen: row.ho_ten,
    vaiTro: row.vai_tro,
    role: roleFromCode(row.vai_tro),
    jti: payload.jti ?? null,
  };
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user?.vaiTro)) throw forbidden();
  next();
};

export const requireAuth = (...roles) => async (req, res, next) => {
  try {
    await new Promise((resolve, reject) => {
      authenticate(req, res, (err) => err ? reject(err) : resolve());
    });
    if (roles.length && !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Không có quyền truy cập' });
    }
    next();
  } catch (err) {
    next(err);
  }
};

export const requireStudent = requireAuth('sinhvien');
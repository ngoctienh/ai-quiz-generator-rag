import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { HttpError } from '../../shared/httpError.js';
import * as repository from './auth.repository.js';

const credentials = z.object({
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(100)
});

function issueToken(user, sessionId) {
  const token = jwt.sign(
    { sub: user.id, id: user.id, sid: sessionId, role: user.role, fullname: user.fullname, email: user.email },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
  return { token, user };
}

export async function login(input, meta = {}) {
  const data = credentials.parse(input);
  const account = await repository.findByEmail(data.email.toLowerCase());
  if (!account || !account.password_hash || !(await bcrypt.compare(data.password, account.password_hash))) {
    throw new HttpError(401, 'Email hoặc mật khẩu không đúng.');
  }
  const sessionId = await repository.recordLoginSession({
    userId: account.id,
    userAgent: meta.userAgent,
    ipAddress: meta.ipAddress
  });
  const fullProfile = await repository.getProfile({ id: account.id });
  return issueToken(
    fullProfile || { id: account.id, email: account.email, fullname: account.fullname, role: 'teacher' },
    sessionId
  );
}

export async function logout(user, meta = {}) {
  if (user?.id) {
    await repository.revokeSession(user.id, user.sid, meta.ipAddress);
  }
  return { ok: true, message: 'Đã kết thúc phiên đăng nhập.' };
}

const FORGOT_PASSWORD_MESSAGE =
  'Nếu email thuộc một tài khoản giảng viên đang hoạt động, mã đặt lại mật khẩu đã được gửi tới email đó. Mã có hiệu lực trong 30 phút.';

export async function forgotPassword(input) {
  const { email } = z.object({ email: z.string().trim().email().max(150) }).parse(input);
  const account = await repository.findByEmail(email.toLowerCase());
  // Luôn trả cùng một thông báo để không lộ email nào đã đăng ký (chống dò tài khoản).
  if (account) {
    const resetToken = await repository.createPasswordResetToken(account.id);
    // TODO: gửi resetToken qua email (SMTP/nodemailer). Không bao giờ trả mã về client.
    if (env.NODE_ENV !== 'production') {
      console.info(`[DEV] Mã đặt lại mật khẩu cho ${account.email}: ${resetToken} (hết hạn sau 30 phút)`);
    }
  }
  return { ok: true, expiresInMinutes: 30, message: FORGOT_PASSWORD_MESSAGE };
}

export async function resetPassword(input) {
  const data = z.object({
    token: z.string().trim().min(4).max(64),
    password: z.string().min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự.').max(100)
  }).parse(input);
  const passwordHash = await bcrypt.hash(data.password, 12);
  const updated = await repository.consumePasswordResetToken(data.token, passwordHash);
  if (!updated) {
    throw new HttpError(400, 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
  }
  return { ok: true, message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.' };
}

export async function profile(user) {
  if (user.role !== 'teacher') throw new HttpError(403, 'Hệ thống hiện chỉ dành cho giảng viên.');
  const result = await repository.getProfile(user);
  if (!result) throw new HttpError(404, 'Không tìm thấy tài khoản.');
  return result;
}

export async function updateProfile(user, input) {
  if (user.role !== 'teacher') throw new HttpError(403, 'Hệ thống hiện chỉ dành cho giảng viên.');
  const data = z.object({
    fullname: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(150),
    phone: z.string().trim().max(20).optional().nullable(),
    code: z.string().trim().max(20).optional().nullable()
  }).parse(input);
  const email = data.email.toLowerCase();
  const code = data.code?.trim() || null;
  const phone = data.phone?.trim() || null;
  if (await repository.emailInUse(email, user)) {
    throw new HttpError(409, 'Email này đã được tài khoản khác sử dụng.');
  }
  if (code && (await repository.codeInUse(code, user))) {
    throw new HttpError(409, 'Mã giảng viên này đã được tài khoản khác sử dụng.');
  }
  return repository.updateProfile(user, { fullname: data.fullname, email, phone, code });
}

export async function changePassword(user, input) {
  if (user.role !== 'teacher') throw new HttpError(403, 'Hệ thống hiện chỉ dành cho giảng viên.');
  const data = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự.').max(100)
  }).parse(input);
  const account = await repository.getUserWithPassword(user.id);
  if (!account || !(await bcrypt.compare(data.currentPassword, account.password_hash))) {
    throw new HttpError(400, 'Mật khẩu hiện tại không chính xác.');
  }
  const newHash = await bcrypt.hash(data.newPassword, 12);
  await repository.updatePassword(user.id, newHash, user.sid);
  return { ok: true, message: 'Mật khẩu đã được cập nhật thành công.' };
}

import Account from '../models/Account.js';
import Session from '../models/Session.js';
import { checkPassword, fakeCheck } from '../utils/password.js';
import { signToken } from '../utils/token.js';
import { loginLimiter } from '../utils/loginLimiter.js';

// POST /api/auth/login   body: { email, password, remember }
// Tự nhận vai trò (admin / giaovien / sinhvien) theo tài khoản khớp email + mật khẩu.
export async function login(req, res, next) {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const remember = req.body?.remember === true;

    if (!email || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập email và mật khẩu' });
    }

    const key = `${req.ip}|${email}`;
    const waitMs = loginLimiter.check(key);
    if (waitMs > 0) {
      return res.status(429).json({
        message: `Đăng nhập sai quá nhiều lần. Thử lại sau ${Math.ceil(waitMs / 60000)} phút`,
      });
    }

    let account = null;
    if (password.length <= 128) {
      const found = await Account.findAllByEmail(email);
      if (!found.length) await fakeCheck(password);
      for (const c of found) {
        if (await checkPassword(password, c.password_hash)) {
          account = c;
          break;
        }
      }
    }

    // Cùng một thông báo cho "sai email" và "sai mật khẩu" để không lộ email nào tồn tại
    if (!account) {
      loginLimiter.fail(key);
      return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' });
    }

    // Chỉ báo "bị khoá" khi đã nhập đúng mật khẩu
    if (Account.isLocked(account)) {
      return res.status(403).json({ message: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên' });
    }

    loginLimiter.reset(key);
    await Account.touchLogin(account.id);
    if (account.role === 'sinhvien') await Account.ensureClass(account.id); // chưa có lớp -> xếp lớp mặc định
    const user = Account.toPublic(account);
    const jti = Session.newJti();
    await Session.create({ userId: user.id, jti, remember, ip: req.ip, userAgent: req.headers['user-agent'] });
    res.json({ token: signToken({ id: user.id, role: user.role, jti }, remember), user });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/logout — thu hồi phiên hiện tại (phien_dang_nhap.thu_hoi_luc)
export async function logout(req, res, next) {
  try {
    if (req.user.jti) await Session.revoke(req.user.id, req.user.jti);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

// GET /api/auth/me — khôi phục phiên khi tải lại trang
export async function me(req, res, next) {
  try {
    const account = await Account.findById(req.user.role, req.user.id);
    if (!account) return res.status(401).json({ message: 'Tài khoản không còn tồn tại' });
    if (Account.isLocked(account)) {
      return res.status(403).json({ message: 'Tài khoản đã bị khóa' });
    }
    if (account.role === 'sinhvien') await Account.ensureClass(account.id); // phiên cũ: tải lại trang cũng được xếp lớp
    res.json({ user: Account.toPublic(account) });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/register   body: { fullname, email, password }
// body: { fullname, email, password, code?, role? ('sinhvien' mặc định | 'giaovien') }
// - Sinh viên: kích hoạt ngay và đăng nhập luôn.
// - Giảng viên: tạo ở trạng thái BI_KHOA, chờ quản trị viên duyệt (mở khóa) mới đăng nhập được,
//   để không ai tự cấp quyền giảng viên cho mình. Admin không có đăng ký công khai.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_RE = /^[A-Za-z0-9._-]{3,20}$/; // nguoi_dung.ma_nguoi_dung: VARCHAR(20) UNIQUE

export async function register(req, res, next) {
  try {
    const fullname = String(req.body?.fullname ?? '').trim().replace(/\s+/g, ' ');
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    // Mã sinh viên: tùy chọn; để trống thì lưu NULL (cột UNIQUE cho phép nhiều NULL)
    const code = String(req.body?.code ?? '').trim().toUpperCase() || null;
    const role = req.body?.role === 'giaovien' ? 'giaovien' : 'sinhvien';

    if (!fullname || !email || !password) {
      return res.status(400).json({ message: 'Vui lòng điền đầy đủ thông tin bắt buộc' });
    }
    if (fullname.length < 2 || fullname.length > 100) {
      return res.status(400).json({ message: 'Họ và tên phải từ 2 đến 100 ký tự' });
    }
    if (email.length > 150 || !EMAIL_RE.test(email)) { // nguoi_dung.email: VARCHAR(150)
      return res.status(400).json({ message: 'Email không hợp lệ' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ message: 'Mật khẩu phải từ 8 đến 128 ký tự' });
    }
    if (code && !CODE_RE.test(code)) {
      return res.status(400).json({ message: 'Mã sinh viên / giảng viên gồm 3–20 ký tự chữ, số, dấu . _ -' });
    }

    // Giới hạn số lần đăng ký từ một IP để chống tạo tài khoản hàng loạt
    const key = `register|${req.ip}`;
    const waitMs = loginLimiter.check(key);
    if (waitMs > 0) {
      return res.status(429).json({
        message: `Bạn đăng ký quá nhiều lần. Thử lại sau ${Math.ceil(waitMs / 60000)} phút`,
      });
    }
    loginLimiter.fail(key);

    if (await Account.emailExists(email)) {
      return res.status(409).json({ message: 'Email này đã được đăng ký' });
    }

    if (code && (await Account.codeExists(code))) {
      return res.status(409).json({ message: 'Mã này đã được đăng ký' });
    }

    // Hai người đăng ký cùng lúc có thể cùng lọt qua bước kiểm tra trên -> DB (UNIQUE) là chốt chặn cuối
    let id;
    try {
      id = await Account.create({ role, fullname, email, password, code, locked: role === 'giaovien' });
    } catch (e) {
      if (e.errno === 1062) {
        const dupCode = /ma_nguoi_dung/.test(e.sqlMessage || e.message || '');
        return res.status(409).json({
          message: dupCode ? 'Mã này đã được đăng ký' : 'Email này đã được đăng ký',
        });
      }
      throw e;
    }
    if (role === 'giaovien') {
      return res.status(202).json({
        pending: true,
        message: 'Đăng ký giảng viên thành công. Tài khoản đang chờ quản trị viên duyệt trước khi đăng nhập.',
      });
    }
    await Account.ensureClass(id); // sinh viên mới -> xếp lớp mặc định để có nội dung ôn tập
    const user = { id, role: 'sinhvien', email, fullname, code };
    // Đăng ký xong đăng nhập luôn (token 30 ngày như "ghi nhớ đăng nhập")
    const jti = Session.newJti();
    await Session.create({ userId: id, jti, remember: true, ip: req.ip, userAgent: req.headers['user-agent'] });
    res.status(201).json({ token: signToken({ id, role: 'sinhvien', jti }, true), user });
  } catch (err) {
    next(err);
  }
}

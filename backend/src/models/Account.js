import bcrypt from 'bcryptjs';
import { pool } from '../db.js';

// CSDL mới: mọi tài khoản nằm chung bảng nguoi_dung, vai trò tra qua vai_tro.ma.
// Giữ nguyên tên vai trò phía ứng dụng (token / frontend): admin | giaovien | sinhvien.
const ROLE_BY_CODE = { QUAN_TRI: 'admin', GIANG_VIEN: 'giaovien', SINH_VIEN: 'sinhvien' };
const CODE_BY_ROLE = Object.fromEntries(Object.entries(ROLE_BY_CODE).map(([c, r]) => [r, c]));

// ngay_xoa IS NULL: tài khoản đã xóa mềm không đăng nhập được
const SELECT_ACTIVE = `
  SELECT u.id, u.email, u.ho_ten AS fullname, u.ma_nguoi_dung AS code, u.mat_khau_ma_hoa AS password_hash,
         u.trang_thai, vt.ma AS vai_tro_ma
    FROM nguoi_dung u
    JOIN vai_tro vt ON vt.id = u.vai_tro_id
   WHERE u.ngay_xoa IS NULL`;

const withRole = (r) => ({ ...r, role: ROLE_BY_CODE[r.vai_tro_ma] });

const Account = {
  // email là UNIQUE nên tối đa 1 dòng; vẫn trả mảng để controller không phải đổi
  async findAllByEmail(email) {
    const [rows] = await pool.execute(`${SELECT_ACTIVE} AND u.email = ? LIMIT 1`, [email]);
    return rows.map(withRole);
  },

  // UNIQUE áp dụng cả tài khoản đã xóa mềm nên không lọc ngay_xoa ở đây
  async emailExists(email) {
    const [rows] = await pool.execute('SELECT 1 FROM nguoi_dung WHERE email = ? LIMIT 1', [email]);
    return rows.length > 0;
  },

  // ma_nguoi_dung (MSSV / mã GV) là UNIQUE, cũng áp dụng cho tài khoản đã xóa mềm
  async codeExists(code) {
    const [rows] = await pool.execute('SELECT 1 FROM nguoi_dung WHERE ma_nguoi_dung = ? LIMIT 1', [code]);
    return rows.length > 0;
  },

  async findById(role, id) {
    const code = CODE_BY_ROLE[role];
    if (!code) return null;
    const [rows] = await pool.execute(
      `${SELECT_ACTIVE} AND u.id = ? AND vt.ma = ? LIMIT 1`,
      [id, code]
    );
    return rows[0] ? withRole(rows[0]) : null;
  },

  // Tạo tài khoản theo vai trò ('sinhvien' | 'giaovien'). locked = true -> trang_thai BI_KHOA
  // (giảng viên tự đăng ký phải chờ quản trị viên mở khóa). Trả về id vừa tạo.
  async create({ role, fullname, email, password, code = null, locked = false }) {
    const hash = await bcrypt.hash(password, 10);
    const [r] = await pool.execute(
      `INSERT INTO nguoi_dung (vai_tro_id, ma_nguoi_dung, email, mat_khau_ma_hoa, ho_ten, trang_thai)
       VALUES ((SELECT id FROM vai_tro WHERE ma = ?), ?, ?, ?, ?, ?)`,
      [CODE_BY_ROLE[role], code, email, hash, fullname, locked ? 'BI_KHOA' : 'HOAT_DONG']
    );
    return r.insertId;
  },

  // Sinh viên chưa thuộc lớp nào (vd: tự đăng ký) -> xếp vào lớp mặc định để thấy môn / nội dung ôn tập.
  // Lớp mặc định: DEFAULT_CLASS_CODE trong .env, nếu không có thì lớp đầu tiên đã được phân công môn học.
  // Không làm gì nếu sinh viên đã có lớp hoặc hệ thống chưa có lớp nào. Lỗi ở đây không được chặn đăng nhập.
  async ensureClass(svId) {
    try {
      const [[has]] = await pool.execute('SELECT 1 AS ok FROM lop_sinh_vien WHERE sinh_vien_id = ? LIMIT 1', [svId]);
      if (has) return false;
      const code = process.env.DEFAULT_CLASS_CODE;
      const [lops] = code
        ? await pool.execute('SELECT id FROM lop_hoc WHERE ma = ? LIMIT 1', [code])
        : await pool.query(
            `SELECT l.id FROM lop_hoc l
              WHERE EXISTS (SELECT 1 FROM lop_mon_hoc lm WHERE lm.lop_id = l.id)
              ORDER BY l.id LIMIT 1`
          );
      if (!lops.length) return false;
      await pool.execute('INSERT IGNORE INTO lop_sinh_vien (lop_id, sinh_vien_id) VALUES (?, ?)', [lops[0].id, svId]);
      return true;
    } catch (e) {
      console.error('ensureClass:', e.message);
      return false;
    }
  },

  async touchLogin(id) {
    await pool.execute('UPDATE nguoi_dung SET dang_nhap_cuoi = NOW() WHERE id = ?', [id]);
  },

  // Mọi vai trò đều có thể bị khóa (nguoi_dung.trang_thai)
  isLocked: (a) => a.trang_thai === 'BI_KHOA',

  // Chỉ những trường an toàn để gửi về client (không có password_hash)
  toPublic: (a) => ({
    id: a.id,
    role: a.role,
    email: a.email,
    code: a.code || null,
    fullname: a.fullname || 'Quản trị viên',
  }),
};

export default Account;

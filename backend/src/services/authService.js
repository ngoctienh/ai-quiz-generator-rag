import { exec, one, query, tx } from '../db.js';
import { config } from '../config.js';
import { badRequest, forbidden, notFound, unauthorized } from '../utils/errors.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { accessTokenLifetimeSeconds, hashToken, newRefreshToken, signAccessToken } from '../utils/tokens.js';

const USER_SQL = `
  SELECT nd.id, nd.ma_nguoi_dung, nd.email, nd.mat_khau_ma_hoa, nd.ho_ten, nd.so_dien_thoai,
         nd.anh_dai_dien, nd.trang_thai, nd.ngay_xoa, nd.vai_tro_id, vt.ma AS vai_tro
    FROM nguoi_dung nd JOIN vai_tro vt ON vt.id = nd.vai_tro_id`;

// Hash giả để thời gian phản hồi không lộ việc tài khoản có tồn tại hay không
const DUMMY_HASH = '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5BIjQ8gG9gVJ7oRGR0y9F2l9E7a2C';

const toUser = (r) => ({
  id: r.id,
  maNguoiDung: r.ma_nguoi_dung,
  code: r.ma_nguoi_dung,
  email: r.email,
  hoTen: r.ho_ten,
  fullname: r.ho_ten,
  soDienThoai: r.so_dien_thoai,
  phone: r.so_dien_thoai,
  anhDaiDien: r.anh_dai_dien,
  avatar: r.anh_dai_dien,
  vaiTro: r.vai_tro,
  role: r.vai_tro === 'GIANG_VIEN' ? 'teacher' : r.vai_tro === 'QUAN_TRI' ? 'admin' : 'student',
  trangThai: r.trang_thai,
});

async function permissionsOf(vaiTroId, conn) {
  const rows = await query(
    `SELECT q.ma FROM vai_tro_quyen vq JOIN quyen q ON q.id = vq.quyen_id
      WHERE vq.vai_tro_id = ? ORDER BY q.ma`,
    [vaiTroId],
    conn,
  );
  return rows.map((r) => r.ma);
}

async function issueSession(conn, userRow, meta) {
  const user = toUser(userRow);
  const accessToken = signAccessToken(user);
  const refreshToken = newRefreshToken();
  await exec(
    `INSERT INTO phien_dang_nhap (nguoi_dung_id, ma_lam_moi_hash, trinh_duyet, dia_chi_ip, het_han_luc)
     VALUES (?, ?, ?, ?, NOW() + INTERVAL ? DAY)`,
    [user.id, hashToken(refreshToken), (meta.userAgent ?? '').slice(0, 255) || null, meta.ip ?? null, config.jwt.refreshTtlDays],
    conn,
  );
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: accessTokenLifetimeSeconds(accessToken),
    user,
    quyen: await permissionsOf(userRow.vai_tro_id, conn),
  };
}

export async function revokeAllSessions(conn, userId) {
  await exec('UPDATE phien_dang_nhap SET thu_hoi_luc = NOW() WHERE nguoi_dung_id = ? AND thu_hoi_luc IS NULL', [userId], conn);
}

export async function login({ identifier, password }, meta) {
  const row = await one(`${USER_SQL} WHERE (nd.email = ? OR nd.ma_nguoi_dung = ?) AND nd.ngay_xoa IS NULL`, [
    identifier.toLowerCase(),
    identifier,
  ]);
  const ok = await verifyPassword(password, row?.mat_khau_ma_hoa ?? DUMMY_HASH);
  if (!row || !ok) throw unauthorized('Sai tài khoản hoặc mật khẩu');
  if (row.trang_thai !== 'HOAT_DONG') throw forbidden('Tài khoản đã bị khóa, vui lòng liên hệ quản trị viên');

  return tx(async (conn) => {
    await exec('UPDATE nguoi_dung SET dang_nhap_cuoi = NOW() WHERE id = ?', [row.id], conn);
    return issueSession(conn, row, meta);
  });
}

/** Đổi refresh token: token cũ bị thu hồi, cấp token mới (rotation). */
export async function refresh(refreshToken, meta) {
  const hash = hashToken(refreshToken);
  const session = await one(
    `SELECT id, nguoi_dung_id, thu_hoi_luc, het_han_luc > NOW() AS con_han
       FROM phien_dang_nhap WHERE ma_lam_moi_hash = ?`,
    [hash],
  );
  if (!session) throw unauthorized();

  // Token đã bị thu hồi mà vẫn được dùng lại => nghi bị đánh cắp: thu hồi mọi phiên của người dùng
  if (session.thu_hoi_luc) {
    await tx((conn) => revokeAllSessions(conn, session.nguoi_dung_id));
    throw unauthorized();
  }
  if (!session.con_han) throw unauthorized();

  const user = await one(`${USER_SQL} WHERE nd.id = ?`, [session.nguoi_dung_id]);
  if (!user || user.ngay_xoa || user.trang_thai !== 'HOAT_DONG') throw unauthorized();

  return tx(async (conn) => {
    const res = await exec(
      'UPDATE phien_dang_nhap SET thu_hoi_luc = NOW() WHERE id = ? AND thu_hoi_luc IS NULL',
      [session.id],
      conn,
    );
    if (res.affectedRows === 0) throw unauthorized(); // bị dùng song song
    return issueSession(conn, user, meta);
  });
}

export async function logout(refreshToken) {
  await exec('UPDATE phien_dang_nhap SET thu_hoi_luc = NOW() WHERE ma_lam_moi_hash = ? AND thu_hoi_luc IS NULL', [
    hashToken(refreshToken),
  ]);
}

export async function me(userId) {
  const row = await one(`${USER_SQL} WHERE nd.id = ?`, [userId]);
  if (!row) throw notFound('Không tìm thấy tài khoản');
  const user = toUser(row);
  if (row.vai_tro === 'GIANG_VIEN') {
    const assignments = await query(
      `SELECT lm.id, lm.hoc_ky AS semester,
          l.id AS class_id, l.ma AS class_code, l.ten AS class_name, l.nam_hoc AS school_year,
          m.id AS subject_id, m.ma AS subject_code, m.ten AS subject_name,
          (SELECT COUNT(*) FROM lop_sinh_vien ls WHERE ls.lop_id = l.id) AS student_count
        FROM lop_mon_hoc lm
        JOIN lop_hoc l ON l.id = lm.lop_id
        JOIN mon_hoc m ON m.id = lm.mon_hoc_id
        WHERE lm.giang_vien_id = ?
        ORDER BY m.ten, l.ten`,
      [userId]
    );
    user.assignments = assignments;
  }
  return { user, quyen: await permissionsOf(row.vai_tro_id) };
}

export async function updateProfile(userId, { fullname, phone }) {
  if (fullname) {
    await exec('UPDATE nguoi_dung SET ho_ten = ? WHERE id = ?', [fullname.trim(), userId]);
  }
  if (phone !== undefined) {
    await exec('UPDATE nguoi_dung SET so_dien_thoai = ? WHERE id = ?', [phone?.trim() || null, userId]);
  }
  return (await me(userId)).user;
}

export async function changePassword(userId, { matKhauHienTai, matKhauMoi }) {
  const row = await one('SELECT mat_khau_ma_hoa FROM nguoi_dung WHERE id = ?', [userId]);
  if (!row) throw notFound('Không tìm thấy tài khoản');
  if (!(await verifyPassword(matKhauHienTai, row.mat_khau_ma_hoa))) throw badRequest('Mật khẩu hiện tại không đúng');
  if (matKhauHienTai === matKhauMoi) throw badRequest('Mật khẩu mới phải khác mật khẩu hiện tại');

  const hash = await hashPassword(matKhauMoi);
  await tx(async (conn) => {
    await exec('UPDATE nguoi_dung SET mat_khau_ma_hoa = ? WHERE id = ?', [hash, userId], conn);
    await revokeAllSessions(conn, userId); // buộc đăng nhập lại ở mọi thiết bị khi refresh token hết hiệu lực
  });
}
export async function register(data, meta = {}) {
  const {
    fullname,
    email,
    password,
    code,
    role,
  } = data;

  // Chỉ cho phép đăng ký sinh viên
  if (role && role !== 'sinhvien') {
    throw badRequest('Chỉ được đăng ký tài khoản sinh viên');
  }

  // Nếu không nhập mã sinh viên thì tự tạo mã
  const maNguoiDung =
    code?.trim() || `SV${Date.now()}`;

  // Kiểm tra email đã tồn tại
  const existingEmail = await one(
    `
    SELECT id
    FROM nguoi_dung
    WHERE email = ?
      AND ngay_xoa IS NULL
    LIMIT 1
    `,
    [email.toLowerCase()],
  );

  if (existingEmail) {
    throw badRequest('Email đã được sử dụng');
  }

  // Kiểm tra mã sinh viên đã tồn tại
  const existingCode = await one(
    `
    SELECT id
    FROM nguoi_dung
    WHERE ma_nguoi_dung = ?
      AND ngay_xoa IS NULL
    LIMIT 1
    `,
    [maNguoiDung],
  );

  if (existingCode) {
    throw badRequest('Mã sinh viên đã tồn tại');
  }

  // Tìm vai trò SINH_VIEN
  const vaiTro = await one(
    `
    SELECT id, ma
    FROM vai_tro
    WHERE ma = 'SINH_VIEN'
    LIMIT 1
    `,
  );

  if (!vaiTro) {
    throw badRequest('Chưa cấu hình vai trò SINH_VIEN trong cơ sở dữ liệu');
  }

  // Mã hóa mật khẩu
  const passwordHash = await hashPassword(password);

  // Tạo tài khoản
  const result = await exec(
    `
    INSERT INTO nguoi_dung
    (
      ma_nguoi_dung,
      email,
      mat_khau_ma_hoa,
      ho_ten,
      vai_tro_id,
      trang_thai
    )
    VALUES (?, ?, ?, ?, ?, 'HOAT_DONG')
    `,
    [
      maNguoiDung,
      email.toLowerCase(),
      passwordHash,
      fullname,
      vaiTro.id,
    ],
  );

  // Đăng ký xong đăng nhập luôn: cấp access/refresh token như login
  // (thiếu bước này thì frontend không có token và mọi API ở trang chủ trả 401)
  const row = await one(`${USER_SQL} WHERE nd.id = ?`, [result.insertId]);
  const session = await tx(async (conn) => {
    await exec('UPDATE nguoi_dung SET dang_nhap_cuoi = NOW() WHERE id = ?', [row.id], conn);
    return issueSession(conn, row, meta);
  });

  return {
    message: 'Đăng ký tài khoản thành công',
    ...session,
  };
}

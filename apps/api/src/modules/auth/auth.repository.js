import { createHash, randomBytes } from 'node:crypto';
import { pool } from '../../config/database.js';

export async function findByEmail(email) {
  const [rows] = await pool.execute(
    `SELECT nd.id, nd.email, nd.mat_khau_ma_hoa AS password_hash,
        nd.ho_ten AS fullname, nd.ma_nguoi_dung AS code,
        nd.so_dien_thoai AS phone, nd.anh_dai_dien AS avatar,
        nd.dang_nhap_cuoi AS last_login, nd.ngay_tao AS created_at,
        'teacher' AS role
      FROM nguoi_dung nd
      JOIN vai_tro vt ON vt.id = nd.vai_tro_id
      WHERE nd.email = ? AND vt.ma = 'GIANG_VIEN' AND nd.trang_thai = 'HOAT_DONG' AND nd.ngay_xoa IS NULL
      LIMIT 1`,
    [email]
  );
  return rows[0] || null;
}

export async function getTeacherAssignments(userId) {
  const [rows] = await pool.execute(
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
  return rows;
}

export async function getProfile(user) {
  const [rows] = await pool.execute(
    `SELECT nd.id, nd.email, nd.ho_ten AS fullname,
        nd.ma_nguoi_dung AS code, nd.so_dien_thoai AS phone,
        nd.anh_dai_dien AS avatar, nd.dang_nhap_cuoi AS last_login,
        nd.ngay_tao AS created_at, 'teacher' AS role
      FROM nguoi_dung nd
      JOIN vai_tro vt ON vt.id = nd.vai_tro_id
      WHERE nd.id = ? AND vt.ma = 'GIANG_VIEN' AND nd.trang_thai = 'HOAT_DONG' AND nd.ngay_xoa IS NULL
      LIMIT 1`,
    [user.id]
  );
  if (!rows[0]) return null;
  const assignments = await getTeacherAssignments(user.id);
  return { ...rows[0], assignments };
}

export async function getUserWithPassword(userId) {
  const [rows] = await pool.execute(
    `SELECT nd.id, nd.email, nd.mat_khau_ma_hoa AS password_hash, nd.ho_ten AS fullname
      FROM nguoi_dung nd
      JOIN vai_tro vt ON vt.id = nd.vai_tro_id
      WHERE nd.id = ? AND vt.ma = 'GIANG_VIEN' AND nd.trang_thai = 'HOAT_DONG' AND nd.ngay_xoa IS NULL
      LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

export async function recordLoginSession({ userId, userAgent, ipAddress }) {
  const sessionToken = randomBytes(32).toString('hex');
  const sessionHash = createHash('sha256').update(sessionToken).digest('hex');
  await pool.execute('UPDATE nguoi_dung SET dang_nhap_cuoi = NOW() WHERE id = ?', [userId]);
  const [session] = await pool.execute(
    `INSERT INTO phien_dang_nhap (nguoi_dung_id, ma_lam_moi_hash, trinh_duyet, dia_chi_ip, het_han_luc)
     VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 8 HOUR))`,
    [userId, sessionHash, (userAgent || '').slice(0, 255) || null, (ipAddress || '').slice(0, 45) || null]
  );
  await pool.execute(
    `INSERT INTO nhat_ky_he_thong (nguoi_dung_id, hanh_dong, loai_doi_tuong, doi_tuong_id, dia_chi_ip)
     VALUES (?, 'DANG_NHAP', 'NGUOI_DUNG', ?, ?)`,
    [userId, String(userId), (ipAddress || '').slice(0, 45) || null]
  );
  return session.insertId;
}

/** Phiên còn hiệu lực = chưa bị thu hồi và chưa hết hạn. Dùng trong middleware authenticate. */
export async function isSessionActive(userId, sessionId) {
  if (!userId || !sessionId) return false;
  const [rows] = await pool.execute(
    `SELECT 1 FROM phien_dang_nhap
      WHERE id = ? AND nguoi_dung_id = ? AND thu_hoi_luc IS NULL AND het_han_luc > NOW()
      LIMIT 1`,
    [sessionId, userId]
  );
  return Boolean(rows.length);
}

export async function revokeSession(userId, sessionId, ipAddress = null) {
  await pool.execute(
    'UPDATE phien_dang_nhap SET thu_hoi_luc = NOW() WHERE id = ? AND nguoi_dung_id = ? AND thu_hoi_luc IS NULL',
    [sessionId ?? 0, userId]
  );
  await pool.execute(
    `INSERT INTO nhat_ky_he_thong (nguoi_dung_id, hanh_dong, loai_doi_tuong, doi_tuong_id, dia_chi_ip)
     VALUES (?, 'DANG_XUAT', 'NGUOI_DUNG', ?, ?)`,
    [userId, String(userId), (ipAddress || '').slice(0, 45) || null]
  );
}

export async function createPasswordResetToken(userId) {
  // 8 byte = 16 ký tự hex (64 bit) — đủ mạnh để không thể dò trong 30 phút với rate limit hiện có.
  const rawToken = randomBytes(8).toString('hex').toUpperCase();
  const tokenHash = createHash('sha256').update(rawToken).digest('hex');
  await pool.execute(
    'UPDATE token_dat_lai_mat_khau SET su_dung_luc = NOW() WHERE nguoi_dung_id = ? AND su_dung_luc IS NULL',
    [userId]
  );
  await pool.execute(
    `INSERT INTO token_dat_lai_mat_khau (nguoi_dung_id, token_hash, het_han_luc)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))`,
    [userId, tokenHash]
  );
  await pool.execute(
    `INSERT INTO nhat_ky_he_thong (nguoi_dung_id, hanh_dong, loai_doi_tuong, doi_tuong_id)
     VALUES (?, 'QUEN_MAT_KHAU', 'NGUOI_DUNG', ?)`,
    [userId, String(userId)]
  );
  return rawToken;
}

export async function consumePasswordResetToken(rawToken, newPasswordHash) {
  const normalized = String(rawToken || '').trim().toUpperCase();
  const tokenHash = createHash('sha256').update(normalized).digest('hex');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT t.id, t.nguoi_dung_id
       FROM token_dat_lai_mat_khau t
       JOIN nguoi_dung nd ON nd.id = t.nguoi_dung_id
       JOIN vai_tro vt ON vt.id = nd.vai_tro_id
       WHERE t.token_hash = ? AND t.su_dung_luc IS NULL AND t.het_han_luc > NOW()
         AND vt.ma = 'GIANG_VIEN' AND nd.ngay_xoa IS NULL
       FOR UPDATE`,
      [tokenHash]
    );
    if (!rows.length) {
      await connection.rollback();
      return false;
    }
    const { id: tokenId, nguoi_dung_id: userId } = rows[0];
    await connection.execute('UPDATE nguoi_dung SET mat_khau_ma_hoa = ? WHERE id = ?', [newPasswordHash, userId]);
    await connection.execute('UPDATE token_dat_lai_mat_khau SET su_dung_luc = NOW() WHERE id = ?', [tokenId]);
    await connection.execute('UPDATE phien_dang_nhap SET thu_hoi_luc = NOW() WHERE nguoi_dung_id = ? AND thu_hoi_luc IS NULL', [userId]);
    await connection.execute(
      `INSERT INTO nhat_ky_he_thong (nguoi_dung_id, hanh_dong, loai_doi_tuong, doi_tuong_id)
       VALUES (?, 'DAT_LAI_MAT_KHAU', 'NGUOI_DUNG', ?)`,
      [userId, String(userId)]
    );
    await connection.commit();
    return true;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

export async function updateProfile(user, { fullname, email, phone, code }) {
  await pool.execute(
    `UPDATE nguoi_dung nd JOIN vai_tro vt ON vt.id = nd.vai_tro_id
      SET nd.ho_ten = ?, nd.email = ?, nd.so_dien_thoai = ?, nd.ma_nguoi_dung = ?
      WHERE nd.id = ? AND vt.ma = 'GIANG_VIEN'`,
    [fullname, email, phone || null, code || null, user.id]
  );
  await pool.execute(
    `INSERT INTO nhat_ky_he_thong (nguoi_dung_id, hanh_dong, loai_doi_tuong, doi_tuong_id, gia_tri_moi)
     VALUES (?, 'CAP_NHAT_HO_SO', 'NGUOI_DUNG', ?, ?)`,
    [user.id, String(user.id), JSON.stringify({ fullname, email, phone, code })]
  );
  return getProfile(user);
}

export async function updatePassword(userId, newPasswordHash, keepSessionId = null) {
  await pool.execute('UPDATE nguoi_dung SET mat_khau_ma_hoa = ? WHERE id = ?', [newPasswordHash, userId]);
  // Đổi mật khẩu => đăng xuất mọi thiết bị khác, giữ lại phiên hiện tại.
  await pool.execute(
    'UPDATE phien_dang_nhap SET thu_hoi_luc = NOW() WHERE nguoi_dung_id = ? AND thu_hoi_luc IS NULL AND id <> ?',
    [userId, keepSessionId ?? 0]
  );
  await pool.execute(
    `INSERT INTO nhat_ky_he_thong (nguoi_dung_id, hanh_dong, loai_doi_tuong, doi_tuong_id)
     VALUES (?, 'DOI_MAT_KHAU', 'NGUOI_DUNG', ?)`,
    [userId, String(userId)]
  );
}

export async function emailInUse(email, user) {
  const [rows] = await pool.execute('SELECT id FROM nguoi_dung WHERE email = ? AND id <> ? LIMIT 1', [email, user.id]);
  return Boolean(rows.length);
}

export async function codeInUse(code, user) {
  if (!code) return false;
  const [rows] = await pool.execute('SELECT id FROM nguoi_dung WHERE ma_nguoi_dung = ? AND id <> ? LIMIT 1', [code, user.id]);
  return Boolean(rows.length);
}

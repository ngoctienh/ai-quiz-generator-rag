import { pool } from '../db.js';
import bcrypt from 'bcryptjs';

// CSDL mới: sinh viên là dòng nguoi_dung có vai_tro.ma = 'SINH_VIEN'.
// Tất cả hàm đã chuyển sang nguoi_dung (kể cả hồ sơ và đổi mật khẩu).
const SV_ROLE = `(SELECT id FROM vai_tro WHERE ma = 'SINH_VIEN')`;

const Student = {
  // Tạo sinh viên mới (mật khẩu băm bcrypt). Trả về id vừa tạo.
  async create({ fullname, email, password, code = null }) {
    const hash = await bcrypt.hash(password, 10);
    const [r] = await pool.execute(
      `INSERT INTO nguoi_dung (vai_tro_id, ma_nguoi_dung, email, mat_khau_ma_hoa, ho_ten)
       VALUES (${SV_ROLE}, ?, ?, ?, ?)`,
      [code, email, hash, fullname]
    );
    return r.insertId;
  },

  async findById(id) {
    const [rows] = await pool.execute(
      `SELECT id, ho_ten AS fullname, email FROM nguoi_dung
        WHERE id = ? AND vai_tro_id = ${SV_ROLE} AND ngay_xoa IS NULL`,
      [id]
    );
    return rows[0] || null;
  },

  // Hồ sơ đầy đủ (không có mật khẩu). Chỉ dùng các cột có sẵn của nguoi_dung.
  // Giữ tên trường fullname/created_at/updated_at như cũ cho frontend.
  async findProfile(id) {
    const [rows] = await pool.execute(
      `SELECT id, ho_ten AS fullname, email, ma_nguoi_dung AS code, so_dien_thoai AS sodienthoai,
              dia_chi AS diachi, anh_dai_dien AS avatar, dang_nhap_cuoi AS last_login,
              ngay_tao AS created_at, ngay_cap_nhat AS updated_at
         FROM nguoi_dung
        WHERE id = ? AND vai_tro_id = ${SV_ROLE} AND ngay_xoa IS NULL`,
      [id]
    );
    return rows[0] || null;
  },

  // avatar: undefined = giữ nguyên; null = xoá; chuỗi 'mau:<tên màu>' = đặt màu ảnh đại diện
  async updateProfile(id, { fullname, sodienthoai, diachi, avatar }) {
    const sets = ['ho_ten = ?', 'so_dien_thoai = ?', 'dia_chi = ?'];
    const params = [fullname, sodienthoai, diachi];
    if (avatar !== undefined) { sets.push('anh_dai_dien = ?'); params.push(avatar); }
    await pool.execute(
      `UPDATE nguoi_dung SET ${sets.join(', ')}
        WHERE id = ? AND vai_tro_id = ${SV_ROLE} AND ngay_xoa IS NULL`,
      [...params, id]
    );
  },

  // Các lớp sinh viên đang thuộc (hiện ở hồ sơ)
  async listClasses(svId) {
    const [rows] = await pool.execute(
      `SELECT lh.id, lh.ma, lh.ten, lh.nam_hoc, ls.ngay_tham_gia
         FROM lop_sinh_vien ls
         JOIN lop_hoc lh ON lh.id = ls.lop_id
        WHERE ls.sinh_vien_id = ?
        ORDER BY ls.ngay_tham_gia DESC`,
      [svId]
    );
    return rows;
  },

  async getPasswordHash(id) {
    const [rows] = await pool.execute(
      `SELECT mat_khau_ma_hoa FROM nguoi_dung
        WHERE id = ? AND vai_tro_id = ${SV_ROLE} AND ngay_xoa IS NULL`,
      [id]
    );
    return rows[0]?.mat_khau_ma_hoa ?? null;
  },

  // Lưu mật khẩu mới dạng bcrypt
  async setPassword(id, plain) {
    const hash = await bcrypt.hash(plain, 10);
    await pool.execute(
      `UPDATE nguoi_dung SET mat_khau_ma_hoa = ?
        WHERE id = ? AND vai_tro_id = ${SV_ROLE} AND ngay_xoa IS NULL`,
      [hash, id]
    );
  },

  // Môn học sinh viên được học (dùng cho bộ lọc)
  async listSubjects(svId) {
    const [rows] = await pool.execute(
      `SELECT mh.id, mh.ten AS tenmon
         FROM mon_hoc mh
        WHERE mh.trang_thai = 'HOAT_DONG'
          AND mh.id IN (SELECT mon_hoc_id FROM v_mon_hoc_cua_sinh_vien WHERE sinh_vien_id = ?)
        ORDER BY mh.id`,
      [svId]
    );
    return rows;
  },
};

export default Student;

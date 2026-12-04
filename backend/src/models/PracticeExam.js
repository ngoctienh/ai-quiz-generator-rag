import { pool } from '../db.js';

// Nội dung ôn tập — CSDL mới (on_tap_trac_nghiem_rag).
//   loai 'baitap' -> noi_dung_on_tap (giảng viên đã đăng)
//   loai 'chude'  -> chu_de          (loai 'chuong' cũ được coi như 'chude': CSDL mới không có chương)
//   loai 'dethi'  -> noi_dung_on_tap do CHÍNH sinh viên tạo (nguoi_tao_id = sinh viên, trang_thai 'NHAP'),
//                    xem StudentExam.js; chỉ người tạo thấy
// Mọi truy vấn đều ràng buộc môn học sinh viên được học (view v_mon_hoc_cua_sinh_vien).
export const CAU_HOI_HOP_LE = `ch.trang_thai = 'DA_DANG' AND ch.pham_vi = 'CONG_KHAI' AND ch.ngay_xoa IS NULL`;
// Câu hỏi trong đề của sinh viên: câu công khai đã đăng HOẶC câu riêng của chính sinh viên (1 dấu ? = svId)
export const CAU_HOI_TRONG_DE = `(${CAU_HOI_HOP_LE}
  OR (ch.trang_thai = 'DA_DANG' AND ch.pham_vi = 'RIENG_TU' AND ch.ngay_xoa IS NULL AND ch.nguoi_tao_id = ?))`;
// Nội dung giảng viên đăng KHÔNG được là đề do sinh viên tạo (lớp chặn thứ 2: đề SV chỉ người tạo mới thấy)
export const KHONG_PHAI_DE_SV = (a = 'nd') => `NOT EXISTS (SELECT 1 FROM nguoi_dung u JOIN vai_tro vt ON vt.id = u.vai_tro_id
                                   WHERE u.id = ${a}.nguoi_tao_id AND vt.ma = 'SINH_VIEN')`;
const MON_CUA_SV = `(SELECT mon_hoc_id FROM v_mon_hoc_cua_sinh_vien WHERE sinh_vien_id = ?)`;

const META_SQL = {
  baitap: `SELECT nd.tieu_de AS title, nd.mon_hoc_id, nd.chu_de_id, mh.ten AS tenmon,
                  1 AS cho_lam_lai, 1 AS hien_dap_an
             FROM noi_dung_on_tap nd JOIN mon_hoc mh ON mh.id = nd.mon_hoc_id
            WHERE nd.id = ? AND nd.trang_thai = 'DA_DANG' AND nd.ngay_xoa IS NULL AND ${KHONG_PHAI_DE_SV()}
              AND nd.mon_hoc_id IN ${MON_CUA_SV}`,
  chude: `SELECT cd.ten AS title, cd.mon_hoc_id, cd.id AS chu_de_id, mh.ten AS tenmon,
                 1 AS cho_lam_lai, 1 AS hien_dap_an
            FROM chu_de cd JOIN mon_hoc mh ON mh.id = cd.mon_hoc_id
           WHERE cd.id = ? AND cd.mon_hoc_id IN ${MON_CUA_SV}`,
  dethi: `SELECT nd.tieu_de AS title, nd.mon_hoc_id, NULL AS chu_de_id, mh.ten AS tenmon,
                 1 AS cho_lam_lai, 1 AS hien_dap_an
            FROM noi_dung_on_tap nd JOIN mon_hoc mh ON mh.id = nd.mon_hoc_id
           WHERE nd.id = ? AND nd.nguoi_tao_id = ? AND nd.ngay_xoa IS NULL
             AND nd.mon_hoc_id IN ${MON_CUA_SV}`,
};

const PracticeExam = {
  // Nội dung ôn tập GV đã đăng (kèm tiến độ của sinh viên), lọc theo môn / từ khoá
  async listForStudent(svId, { monId, keyword } = {}) {
    const where = [];
    const params = [svId, svId]; // 1: subquery tiến độ, 2: MON_CUA_SV
    if (monId) { where.push('nd.mon_hoc_id = ?'); params.push(monId); }
    if (keyword) { where.push('nd.tieu_de LIKE ?'); params.push(`%${keyword}%`); }

    const [rows] = await pool.query(
      `SELECT nd.id, nd.tieu_de AS ten, NULL AS mo_ta, nd.mon_hoc_id AS mon_id, mh.ten AS tenmon,
              NULL AS ten_chuong, cd.ten AS ten_chude, 1 AS cho_lam_lai, 1 AS hien_dap_an,
              (SELECT COUNT(*) FROM noi_dung_on_tap_cau_hoi x
                 JOIN cau_hoi ch ON ch.id = x.cau_hoi_id
                WHERE x.noi_dung_on_tap_id = nd.id AND ${CAU_HOI_HOP_LE}) AS so_cau,
              td.so_lan_lam, td.diem_cao_nhat, td.lan_cuoi_lam
         FROM noi_dung_on_tap nd
         JOIN mon_hoc mh ON mh.id = nd.mon_hoc_id
         LEFT JOIN chu_de cd ON cd.id = nd.chu_de_id
         LEFT JOIN (
               SELECT noi_dung_on_tap_id, COUNT(*) AS so_lan_lam,
                      MAX(diem) AS diem_cao_nhat, MAX(nop_luc) AS lan_cuoi_lam
                 FROM bai_on_tap
                WHERE sinh_vien_id = ? AND trang_thai = 'DA_NOP' AND noi_dung_on_tap_id IS NOT NULL
                GROUP BY noi_dung_on_tap_id
              ) td ON td.noi_dung_on_tap_id = nd.id
        WHERE nd.trang_thai = 'DA_DANG' AND nd.ngay_xoa IS NULL AND ${KHONG_PHAI_DE_SV()}
          AND nd.mon_hoc_id IN ${MON_CUA_SV}
          ${where.length ? 'AND ' + where.join(' AND ') : ''}
        ORDER BY nd.mon_hoc_id, nd.id`,
      params
    );
    return rows;
  },

  // Đề do CHÍNH sinh viên này tạo (kèm tiến độ), lọc theo môn / từ khoá.
  // Giữ tên trường như cũ cho frontend: ten, mo_ta, tenmon, so_cau, created_at, so_lan_lam, diem_cao_nhat
  async listOwn(svId, { monId, keyword } = {}) {
    const where = [];
    // thứ tự ? trong SQL: thống kê câu (svId) -> tiến độ (svId) -> nd.nguoi_tao_id -> MON_CUA_SV -> bộ lọc
    const params = [svId, svId, svId, svId];
    if (monId) { where.push('nd.mon_hoc_id = ?'); params.push(monId); }
    if (keyword) { where.push('nd.tieu_de LIKE ?'); params.push(`%${keyword}%`); }

    const [rows] = await pool.query(
      `SELECT nd.id, nd.tieu_de AS ten, nd.noi_dung AS mo_ta, nd.mon_hoc_id AS mon_id, mh.ten AS tenmon,
              1 AS cho_lam_lai, 1 AS hien_dap_an, nd.ngay_tao AS created_at,
              COALESCE(qs.so_cau, 0) AS so_cau, COALESCE(qs.so_de, 0) AS so_de,
              COALESCE(qs.so_tb, 0) AS so_tb, COALESCE(qs.so_kho, 0) AS so_kho,
              td.so_lan_lam, td.diem_cao_nhat, td.lan_cuoi_lam
         FROM noi_dung_on_tap nd
         JOIN mon_hoc mh ON mh.id = nd.mon_hoc_id
         LEFT JOIN (
               SELECT x.noi_dung_on_tap_id, COUNT(*) AS so_cau,
                      CAST(SUM(ch.do_kho = 'DE') AS UNSIGNED) AS so_de,
                      CAST(SUM(ch.do_kho = 'TRUNG_BINH') AS UNSIGNED) AS so_tb,
                      CAST(SUM(ch.do_kho = 'KHO') AS UNSIGNED) AS so_kho
                 FROM noi_dung_on_tap_cau_hoi x
                 JOIN cau_hoi ch ON ch.id = x.cau_hoi_id
                WHERE ${CAU_HOI_TRONG_DE}
                GROUP BY x.noi_dung_on_tap_id
              ) qs ON qs.noi_dung_on_tap_id = nd.id
         LEFT JOIN (
               SELECT noi_dung_on_tap_id, COUNT(*) AS so_lan_lam,
                      MAX(diem) AS diem_cao_nhat, MAX(nop_luc) AS lan_cuoi_lam
                 FROM bai_on_tap
                WHERE sinh_vien_id = ? AND trang_thai = 'DA_NOP' AND noi_dung_on_tap_id IS NOT NULL
                GROUP BY noi_dung_on_tap_id
              ) td ON td.noi_dung_on_tap_id = nd.id
        WHERE nd.nguoi_tao_id = ? AND nd.ngay_xoa IS NULL
          AND nd.mon_hoc_id IN ${MON_CUA_SV}
          ${where.length ? 'AND ' + where.join(' AND ') : ''}
        ORDER BY nd.id DESC`,
      params
    );
    return rows;
  },

  // Tiêu đề + môn + cấu hình của 1 nội dung ôn tập mà sinh viên được phép truy cập.
  // Không có quyền / không tồn tại / loại chưa hỗ trợ -> null.
  async getMeta(loai, id, svId) {
    const key = loai === 'chuong' ? 'chude' : loai;
    if (!META_SQL[key]) return null;
    const params = key === 'dethi' ? [id, svId, svId] : [id, svId];
    const [[row]] = await pool.query(META_SQL[key], params);
    return row || null;
  },
};

export default PracticeExam;

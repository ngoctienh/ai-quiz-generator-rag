import { pool } from '../db.js';
import { CAU_HOI_HOP_LE, CAU_HOI_TRONG_DE, KHONG_PHAI_DE_SV } from './PracticeExam.js';

// Câu hỏi / đáp án — CSDL mới (cau_hoi, dap_an, noi_dung_on_tap_cau_hoi).
// Giữ nguyên tên trường trả về cho controller + frontend:
//   nd = cau_hoi.noi_dung ; do_kho = 1|2|3 (DE|TRUNG_BINH|KHO) ; ky_tu = dap_an.nhan ; ndda = dap_an.noi_dung
// Quyền truy cập (môn của sinh viên) do PracticeExam.getMeta kiểm tra TRƯỚC khi gọi các hàm này.
const DO_KHO = `ELT(FIELD(ch.do_kho, 'DE', 'TRUNG_BINH', 'KHO'), 1, 2, 3)`;

const QUESTION_SQL = {
  baitap: `SELECT ch.id, ch.noi_dung AS nd, ${DO_KHO} AS do_kho, ch.giai_thich, ch.chu_de_id
             FROM noi_dung_on_tap_cau_hoi x
             JOIN noi_dung_on_tap nd ON nd.id = x.noi_dung_on_tap_id
             JOIN cau_hoi ch ON ch.id = x.cau_hoi_id
            WHERE x.noi_dung_on_tap_id = ? AND nd.trang_thai = 'DA_DANG' AND ${KHONG_PHAI_DE_SV()}
              AND ${CAU_HOI_HOP_LE} AND TRIM(ch.noi_dung) <> ''
            ORDER BY x.thu_tu, ch.id LIMIT 100`,
  chude: `SELECT ch.id, ch.noi_dung AS nd, ${DO_KHO} AS do_kho, ch.giai_thich, ch.chu_de_id
            FROM cau_hoi ch
           WHERE ch.chu_de_id = ? AND ${CAU_HOI_HOP_LE} AND TRIM(ch.noi_dung) <> ''
           ORDER BY ch.id LIMIT 100`,
  // Đề do sinh viên tạo: chỉ đọc được đề của chính svId (nguoi_tao_id), còn hiệu lực
  dethi: `SELECT ch.id, ch.noi_dung AS nd, ${DO_KHO} AS do_kho, ch.giai_thich, ch.chu_de_id
            FROM noi_dung_on_tap_cau_hoi x
            JOIN noi_dung_on_tap nd ON nd.id = x.noi_dung_on_tap_id
             AND nd.nguoi_tao_id = ? AND nd.ngay_xoa IS NULL
            JOIN cau_hoi ch ON ch.id = x.cau_hoi_id
           WHERE x.noi_dung_on_tap_id = ? AND ${CAU_HOI_TRONG_DE} AND TRIM(ch.noi_dung) <> ''
           ORDER BY x.thu_tu, ch.id LIMIT 100`,
};

const PracticeQuestion = {
  // svId bắt buộc với loai 'dethi' (đề riêng của sinh viên)
  async findByTarget(loai, id, svId) {
    const key = loai === 'chuong' ? 'chude' : loai;
    if (!QUESTION_SQL[key]) return [];
    if (key === 'dethi' && !svId) return [];
    const params = key === 'dethi' ? [svId, id, svId] : [id];
    const [rows] = await pool.query(QUESTION_SQL[key], params);
    return rows;
  },

  // Cột la_dung chỉ dùng để server chấm điểm / xem lại
  async findAnswers(questionIds) {
    if (!questionIds.length) return [];
    const [rows] = await pool.query(
      `SELECT id, cau_hoi_id AS cauhoi_id, nhan AS ky_tu, noi_dung AS ndda, la_dap_an_dung AS la_dung
         FROM dap_an
        WHERE cau_hoi_id IN (?) ORDER BY cau_hoi_id, thu_tu, nhan`,
      [questionIds]
    );
    return rows;
  },

  // CSDL mới không có "chương": mỗi chủ đề được trả về như 1 mục (frontend giữ nguyên dạng cũ).
  // Bấm vào mục -> loai 'chuong' -> server coi như 'chude'.
  async listChapters({ svId, monId, keyword } = {}) {
    const where = [];
    const params = [svId];
    if (monId) { where.push('cd.mon_hoc_id = ?'); params.push(monId); }
    if (keyword) { where.push('cd.ten LIKE ?'); params.push(`%${keyword}%`); }

    const [rows] = await pool.query(
      `SELECT cd.id, cd.ten AS ten_chuong, cd.mo_ta, cd.mon_hoc_id AS mon_id, mh.ten AS tenmon,
              COUNT(ch.id)                                 AS so_cau,
              COALESCE(SUM(ch.do_kho = 'DE'), 0)           AS so_de,
              COALESCE(SUM(ch.do_kho = 'TRUNG_BINH'), 0)   AS so_tb,
              COALESCE(SUM(ch.do_kho = 'KHO'), 0)          AS so_kho
         FROM chu_de cd
         JOIN mon_hoc mh ON mh.id = cd.mon_hoc_id
         LEFT JOIN cau_hoi ch ON ch.chu_de_id = cd.id AND ${CAU_HOI_HOP_LE}
        WHERE cd.mon_hoc_id IN (SELECT mon_hoc_id FROM v_mon_hoc_cua_sinh_vien WHERE sinh_vien_id = ?)
          ${where.length ? 'AND ' + where.join(' AND ') : ''}
        GROUP BY cd.id, cd.ten, cd.mo_ta, cd.mon_hoc_id, mh.ten, cd.thu_tu
        ORDER BY cd.mon_hoc_id, cd.thu_tu, cd.id`,
      params
    );
    return rows.map((r) => ({ ...r, chude: [] }));
  },
};

export default PracticeQuestion;

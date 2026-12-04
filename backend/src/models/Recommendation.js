import { pool } from '../db.js';

const MAX_ATTEMPTS = 100; // số lần làm bài gần nhất được phân tích
const CHUNK = 1000;

// Nạp các lượt trả lời đã chấm của 1 sinh viên từ CSDL mới (on_tap_trac_nghiem_rag):
//   bai_on_tap (lượt nộp, DA_NOP) + bai_on_tap_tra_loi (từng câu, dap_an_chon_id NULL = bỏ trống).
// Mỗi lượt có `seq` (bai_on_tap.id) để sắp xếp đúng khi thời điểm nộp trùng giây.
// Đúng/sai luôn tính lại từ dap_an.la_dap_an_dung (không tin cột bai_on_tap_tra_loi.dung).
// Schema mới không có bảng thi chính thức nên không còn nguồn "bài thi" như trước.
// chu_de đóng vai "chương" cũ: chuong_id = chu_de.id, ten_chuong = chu_de.ten.
const Recommendation = {
  async loadEvents(svId) {
    const [rows] = await pool.query(
      `SELECT b.id AS seq, t.cau_hoi_id, t.dap_an_chon_id AS dapan_id, b.nop_luc AS at
         FROM (SELECT id, nop_luc FROM bai_on_tap
                WHERE sinh_vien_id = ? AND trang_thai = 'DA_NOP' AND nop_luc IS NOT NULL
                ORDER BY nop_luc DESC, id DESC LIMIT ?) b
         JOIN bai_on_tap_tra_loi t ON t.bai_on_tap_id = b.id AND t.dap_an_chon_id IS NOT NULL`,
      [svId, MAX_ATTEMPTS]
    );
    const raw = rows.map((r) => ({
      cauhoi_id: r.cau_hoi_id, dapan_id: r.dapan_id, at: new Date(r.at).getTime(), seq: r.seq,
    }));
    if (!raw.length) return [];

    // Tra thông tin đáp án đã chọn + câu hỏi + chủ đề + môn
    const ids = [...new Set(raw.map((r) => r.dapan_id))];
    const info = new Map();
    for (let i = 0; i < ids.length; i += CHUNK) {
      const [found] = await pool.query(
        `SELECT a.id AS dapan_id, a.cau_hoi_id AS cauhoi_id, a.la_dap_an_dung AS la_dung,
                q.mon_hoc_id AS mon_id, q.chu_de_id AS chuong_id,
                ELT(FIELD(q.do_kho, 'DE', 'TRUNG_BINH', 'KHO'), 1, 2, 3) AS do_kho, q.noi_dung AS nd,
                c.ten AS ten_chuong, m.ten AS tenmon
           FROM dap_an a
           JOIN cau_hoi q ON q.id = a.cau_hoi_id
           LEFT JOIN chu_de c ON c.id = q.chu_de_id
           LEFT JOIN mon_hoc m ON m.id = q.mon_hoc_id
          WHERE a.id IN (?)`,
        [ids.slice(i, i + CHUNK)]
      );
      found.forEach((r) => info.set(r.dapan_id, r));
    }

    const events = [];
    for (const r of raw) {
      const i = info.get(r.dapan_id);
      // bỏ qua đáp án không còn / không thuộc câu hỏi này / câu hỏi rỗng
      if (!i || i.cauhoi_id !== r.cauhoi_id || !String(i.nd || '').trim() || i.mon_id == null) continue;
      events.push({
        cauhoi_id: r.cauhoi_id,
        dung: !!i.la_dung,
        at: r.at,
        seq: r.seq,
        mon_id: i.mon_id,
        tenmon: i.tenmon,
        chuong_id: i.chuong_id,
        ten_chuong: i.ten_chuong,
        do_kho: i.do_kho,
        nd: i.nd,
      });
    }
    return events;
  },

  // Các môn sinh viên đang học (lớp -> lop_mon_hoc), kể cả môn chưa làm bài nào
  async subjectsOfStudent(svId) {
    const [rows] = await pool.query(
      `SELECT DISTINCT v.mon_hoc_id AS id
         FROM v_mon_hoc_cua_sinh_vien v
         JOIN mon_hoc m ON m.id = v.mon_hoc_id AND m.trang_thai = 'HOAT_DONG'
        WHERE v.sinh_vien_id = ?`,
      [svId]
    );
    return rows.map((r) => r.id);
  },

  // Các chủ đề (có câu hỏi công khai đã đăng) thuộc những môn sinh viên đã học — để gợi ý chủ đề chưa ôn
  async chaptersOfSubjects(monIds) {
    if (!monIds.length) return [];
    const [rows] = await pool.query(
      `SELECT c.id, c.ten AS ten_chuong, c.mon_hoc_id AS mon_id, m.ten AS tenmon, COUNT(q.id) AS so_cau
         FROM chu_de c
         JOIN mon_hoc m ON m.id = c.mon_hoc_id
         LEFT JOIN cau_hoi q ON q.chu_de_id = c.id AND q.ngay_xoa IS NULL
              AND q.trang_thai = 'DA_DANG' AND q.pham_vi = 'CONG_KHAI' AND TRIM(q.noi_dung) <> ''
        WHERE c.mon_hoc_id IN (?)
        GROUP BY c.id, c.ten, c.mon_hoc_id, m.ten
       HAVING so_cau > 0
        ORDER BY c.mon_hoc_id, c.id`,
      [monIds]
    );
    return rows;
  },
};

export default Recommendation;

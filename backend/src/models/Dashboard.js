import { pool } from '../db.js';
import { KHONG_PHAI_DE_SV } from './PracticeExam.js';

// Dữ liệu trang chủ sinh viên — đọc từ CSDL mới (on_tap_trac_nghiem_rag).
// Mọi truy vấn đều ràng buộc sinh_vien_id lấy từ token; nội dung gợi ý chỉ thuộc
// các môn sinh viên được học (lop_sinh_vien -> lop_mon_hoc, qua view v_mon_hoc_cua_sinh_vien).

// Câu hỏi sinh viên được phép thấy: đã đăng, công khai, chưa xóa
const CAU_HOI_HOP_LE = `ch.trang_thai = 'DA_DANG' AND ch.pham_vi = 'CONG_KHAI' AND ch.ngay_xoa IS NULL`;

const Dashboard = {
  // Thống kê trên mọi lượt làm bài đã nộp.
  // "Bài hoàn thành" = số bài khác nhau (nội dung ôn tập / chủ đề / bộ câu AI sinh) đã nộp ít nhất 1 lần.
  async getStats(svId) {
    const [[row]] = await pool.execute(
      `SELECT COUNT(DISTINCT mon_hoc_id, IFNULL(noi_dung_on_tap_id, 0),
                             IFNULL(chu_de_id, 0), IFNULL(yeu_cau_sinh_id, 0)) AS bai_hoan_thanh,
              ROUND(AVG(diem), 1)                AS diem_tb,
              COALESCE(SUM(so_cau_dung), 0)      AS tong_dung,
              COALESCE(SUM(tong_so_cau), 0)      AS tong_cau
         FROM bai_on_tap
        WHERE sinh_vien_id = ? AND trang_thai = 'DA_NOP'`,
      [svId]
    );
    return row;
  },

  // Số môn đang học (lop_sinh_vien -> lop_mon_hoc). 0 = chưa được xếp lớp / lớp chưa có môn
  async countSubjects(svId) {
    const [[row]] = await pool.execute(
      `SELECT COUNT(DISTINCT v.mon_hoc_id) AS n
         FROM v_mon_hoc_cua_sinh_vien v
         JOIN mon_hoc mh ON mh.id = v.mon_hoc_id AND mh.trang_thai = 'HOAT_DONG'
        WHERE v.sinh_vien_id = ?`,
      [svId]
    );
    return row.n;
  },

  // Số câu sinh viên đã hỏi Trợ lý AI (không tính hội thoại đã xóa)
  async countAiQuestions(svId) {
    const [[row]] = await pool.execute(
      `SELECT COUNT(*) AS n
         FROM tin_nhan t
         JOIN cuoc_hoi_thoai c ON c.id = t.cuoc_hoi_thoai_id
        WHERE c.nguoi_dung_id = ? AND c.ngay_xoa IS NULL AND t.vai_tro = 'NGUOI_DUNG'`,
      [svId]
    );
    return row.n;
  },

  // Đề xuất 1: nội dung ôn tập GV đã đăng, thuộc môn của sinh viên, mà sinh viên chưa nộp lần nào
  async listSuggestedContents(svId, limit = 3) {
    const [rows] = await pool.execute(
      `SELECT nd.id, nd.tieu_de AS ten, mh.ten AS tenmon,
              (SELECT COUNT(*)
                 FROM noi_dung_on_tap_cau_hoi x
                 JOIN cau_hoi ch ON ch.id = x.cau_hoi_id
                WHERE x.noi_dung_on_tap_id = nd.id AND ${CAU_HOI_HOP_LE}) AS so_cau
         FROM noi_dung_on_tap nd
         JOIN mon_hoc mh ON mh.id = nd.mon_hoc_id
        WHERE nd.trang_thai = 'DA_DANG' AND nd.ngay_xoa IS NULL AND ${KHONG_PHAI_DE_SV()}
          AND nd.mon_hoc_id IN (SELECT mon_hoc_id FROM v_mon_hoc_cua_sinh_vien WHERE sinh_vien_id = ?)
          AND NOT EXISTS (SELECT 1 FROM bai_on_tap b
                           WHERE b.noi_dung_on_tap_id = nd.id
                             AND b.sinh_vien_id = ? AND b.trang_thai = 'DA_NOP')
        ORDER BY nd.ngay_cap_nhat DESC, nd.id DESC
        LIMIT ${Number(limit)}`,
      [svId, svId]
    );
    return rows;
  },

  // Đề xuất 2 (bổ sung khi chưa đủ): chủ đề có nhiều câu hỏi nhất trong các môn của sinh viên
  async listTopTopics(svId, limit = 3) {
    const [rows] = await pool.execute(
      `SELECT cd.id, cd.ten, mh.ten AS tenmon, COUNT(ch.id) AS so_cau
         FROM chu_de cd
         JOIN mon_hoc mh ON mh.id = cd.mon_hoc_id
         JOIN cau_hoi ch ON ch.chu_de_id = cd.id AND ${CAU_HOI_HOP_LE}
        WHERE cd.mon_hoc_id IN (SELECT mon_hoc_id FROM v_mon_hoc_cua_sinh_vien WHERE sinh_vien_id = ?)
        GROUP BY cd.id, cd.ten, mh.ten
        ORDER BY so_cau DESC, cd.id
        LIMIT ${Number(limit)}`,
      [svId]
    );
    return rows;
  },

  // "Kết quả gần đây": các lượt đã nộp mới nhất. Tiêu đề lấy theo nội dung ôn tập > chủ đề > môn.
  async listRecentResults(svId, limit = 4) {
    const [rows] = await pool.execute(
      `SELECT b.id, COALESCE(nd.tieu_de, cd.ten, mh.ten) AS tieu_de,
              b.diem, b.so_cau_dung AS so_dung, b.tong_so_cau AS so_cau, b.nop_luc AS created_at
         FROM bai_on_tap b
         JOIN mon_hoc mh ON mh.id = b.mon_hoc_id
         LEFT JOIN noi_dung_on_tap nd ON nd.id = b.noi_dung_on_tap_id
         LEFT JOIN chu_de cd ON cd.id = b.chu_de_id
        WHERE b.sinh_vien_id = ? AND b.trang_thai = 'DA_NOP'
        ORDER BY b.nop_luc DESC, b.id DESC
        LIMIT ${Number(limit)}`,
      [svId]
    );
    return rows;
  },

  // Hoạt động: số bài đã nộp mỗi ngày trong `days` ngày gần nhất (ngày theo giờ CSDL).
  // Trả về { homNay: 'YYYY-MM-DD', ngay: [{ ngay, so_bai }] } — chỉ gồm ngày có hoạt động.
  async listActivity(svId, days = 60) {
    const [[t]] = await pool.execute(`SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS hom_nay`);
    const [rows] = await pool.execute(
      `SELECT DATE_FORMAT(nop_luc, '%Y-%m-%d') AS ngay, COUNT(*) AS so_bai
         FROM bai_on_tap
        WHERE sinh_vien_id = ? AND trang_thai = 'DA_NOP' AND nop_luc IS NOT NULL
          AND nop_luc >= DATE_SUB(CURDATE(), INTERVAL ${Number(days)} DAY)
        GROUP BY ngay`,
      [svId]
    );
    return { homNay: t.hom_nay, ngay: rows.map((r) => ({ ngay: r.ngay, so_bai: Number(r.so_bai) })) };
  },

  // Số bài đã nộp từ thứ Hai của tuần này (phục vụ "mục tiêu tuần")
  async countThisWeek(svId) {
    const [[row]] = await pool.execute(
      `SELECT COUNT(*) AS n
         FROM bai_on_tap
        WHERE sinh_vien_id = ? AND trang_thai = 'DA_NOP'
          AND nop_luc >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)`,
      [svId]
    );
    return Number(row.n);
  },

  // Điểm các lượt nộp gần nhất (cũ -> mới) để vẽ biểu đồ xu hướng
  async listScoreTrend(svId, limit = 8) {
    const [rows] = await pool.execute(
      `SELECT id, diem, nop_luc FROM bai_on_tap
        WHERE sinh_vien_id = ? AND trang_thai = 'DA_NOP' AND diem IS NOT NULL
        ORDER BY nop_luc DESC, id DESC
        LIMIT ${Number(limit)}`,
      [svId]
    );
    return rows.reverse().map((r) => ({ id: r.id, diem: Number(r.diem), nop_luc: r.nop_luc }));
  },

  // Chủ đề còn yếu: tỉ lệ đúng thấp nhất (cần >= minLuot lượt trả lời). Đúng/sai tính từ dap_an.la_dap_an_dung.
  async listWeakTopics(svId, limit = 4, minLuot = 3) {
    const [rows] = await pool.execute(
      `SELECT cd.id, cd.ten, mh.ten AS tenmon, mh.id AS mon_id,
              COUNT(*) AS so_luot, SUM(da.la_dap_an_dung = 1) AS so_dung
         FROM bai_on_tap b
         JOIN bai_on_tap_tra_loi t ON t.bai_on_tap_id = b.id AND t.dap_an_chon_id IS NOT NULL
         JOIN dap_an da ON da.id = t.dap_an_chon_id AND da.cau_hoi_id = t.cau_hoi_id
         JOIN cau_hoi q ON q.id = t.cau_hoi_id
         JOIN chu_de cd ON cd.id = q.chu_de_id
         JOIN mon_hoc mh ON mh.id = q.mon_hoc_id
        WHERE b.sinh_vien_id = ? AND b.trang_thai = 'DA_NOP'
        GROUP BY cd.id, cd.ten, mh.ten, mh.id
       HAVING COUNT(*) >= ${Number(minLuot)}
        ORDER BY SUM(da.la_dap_an_dung = 1) / COUNT(*) ASC, COUNT(*) DESC
        LIMIT ${Number(limit)}`,
      [svId]
    );
    return rows.map((r) => ({
      id: r.id, ten: r.ten, tenmon: r.tenmon, mon_id: r.mon_id,
      so_luot: Number(r.so_luot), so_dung: Number(r.so_dung),
      ti_le_dung: Math.round((Number(r.so_dung) / Number(r.so_luot)) * 100),
    }));
  },

  // "Môn học của tôi": mỗi môn kèm số nội dung ôn tập đã đăng, số bài đã nộp, điểm TB
  async listSubjectProgress(svId) {
    const [rows] = await pool.execute(
      `SELECT mh.id, mh.ma, mh.ten,
              (SELECT COUNT(*) FROM noi_dung_on_tap nd
                WHERE nd.mon_hoc_id = mh.id AND nd.trang_thai = 'DA_DANG' AND nd.ngay_xoa IS NULL) AS so_noi_dung,
              (SELECT COUNT(*) FROM bai_on_tap b
                WHERE b.mon_hoc_id = mh.id AND b.sinh_vien_id = ? AND b.trang_thai = 'DA_NOP') AS so_bai,
              (SELECT ROUND(AVG(b.diem), 1) FROM bai_on_tap b
                WHERE b.mon_hoc_id = mh.id AND b.sinh_vien_id = ? AND b.trang_thai = 'DA_NOP') AS diem_tb
         FROM mon_hoc mh
        WHERE mh.trang_thai = 'HOAT_DONG'
          AND mh.id IN (SELECT mon_hoc_id FROM v_mon_hoc_cua_sinh_vien WHERE sinh_vien_id = ?)
        ORDER BY mh.ten`,
      [svId, svId, svId]
    );
    return rows.map((r) => ({
      id: r.id, ma: r.ma, ten: r.ten,
      soNoiDung: Number(r.so_noi_dung), soBai: Number(r.so_bai),
      diemTb: r.diem_tb === null ? null : Number(r.diem_tb),
    }));
  },
};

export default Dashboard;

import { pool } from '../db.js';

// Kết quả làm bài ôn tập — CSDL mới: bai_on_tap (1 lượt nộp) + bai_on_tap_tra_loi (từng câu)
// + thong_ke_chu_de_sinh_vien (tích lũy theo chủ đề). Thay cho ketqua_on_tap / tien_do_on_tap cũ.
// Mọi truy vấn đọc đều ràng buộc sinh_vien_id = người đăng nhập.
// Loại lượt làm bài: không gắn nội dung ôn tập = 'chude'; nội dung do CHÍNH người làm bài tạo = 'dethi'
// (đề tự tạo, xem StudentExam.js); còn lại = 'baitap' (bài của giảng viên). Không cần thêm cột nào.
const LOAI_SQL = (a) => `CASE
    WHEN ${a}.noi_dung_on_tap_id IS NULL THEN 'chude'
    WHEN EXISTS (SELECT 1 FROM noi_dung_on_tap n
                  WHERE n.id = ${a}.noi_dung_on_tap_id AND n.nguoi_tao_id = ${a}.sinh_vien_id) THEN 'dethi'
    ELSE 'baitap' END`;
const HISTORY_SELECT = `
  SELECT b.id, b.mon_hoc_id AS mon_id,
         ${LOAI_SQL('b')}                                          AS loai,
         COALESCE(b.noi_dung_on_tap_id, b.chu_de_id)               AS noidung_id,
         COALESCE(nd.tieu_de, cd.ten, mh.ten)                      AS tieu_de,
         mh.ten                                                    AS tenmon,
         b.tong_so_cau AS so_cau, b.so_cau_dung AS so_dung, b.so_cau_sai AS so_sai,
         (SELECT COUNT(*) FROM bai_on_tap_tra_loi t
           WHERE t.bai_on_tap_id = b.id AND t.dap_an_chon_id IS NULL) AS so_bo_trong,
         b.diem, b.thoi_gian_lam_giay AS thoi_gian_giay, b.nop_luc AS created_at,
         (b.noi_dung_on_tap_id IS NOT NULL OR b.chu_de_id IS NOT NULL)  AS lam_lai
    FROM bai_on_tap b
    JOIN mon_hoc mh ON mh.id = b.mon_hoc_id
    LEFT JOIN noi_dung_on_tap nd ON nd.id = b.noi_dung_on_tap_id
    LEFT JOIN chu_de cd ON cd.id = b.chu_de_id`;

const PracticeResult = {
  // Lưu 1 lượt nộp bài (đã chấm ở server) trong 1 transaction. Trả về bai_on_tap.id.
  // details: [{ cauhoiId, chuDeId, thuTu, chonId|null, dung:boolean }] theo thứ tự câu trong đề.
  async saveAttempt({ svId, monHocId, chuDeId, noiDungId, tongSo, soDung, soSai, diem, thoiGian, details }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [r] = await conn.query(
        `INSERT INTO bai_on_tap
           (sinh_vien_id, mon_hoc_id, chu_de_id, noi_dung_on_tap_id, trang_thai,
            tong_so_cau, so_cau_dung, so_cau_sai, diem, bat_dau_luc, nop_luc, thoi_gian_lam_giay)
         VALUES (?, ?, ?, ?, 'DA_NOP', ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL ? SECOND), NOW(), ?)`,
        [svId, monHocId, chuDeId || null, noiDungId || null, tongSo, soDung, soSai, diem, thoiGian, thoiGian]
      );
      const baiId = r.insertId;

      if (details.length) {
        await conn.query(
          `INSERT INTO bai_on_tap_tra_loi
             (bai_on_tap_id, cau_hoi_id, thu_tu, dap_an_chon_id, dung, tra_loi_luc) VALUES ?`,
          [details.map((d) => [
            baiId, d.cauhoiId, d.thuTu, d.chonId, d.dung ? 1 : 0, d.chonId ? new Date() : null,
          ])]
        );
      }

      // Thống kê tích lũy theo chủ đề (chỉ tính các câu đã trả lời)
      const byTopic = new Map();
      details.forEach((d) => {
        if (!d.chonId || !d.chuDeId) return;
        const t = byTopic.get(d.chuDeId) || { tong: 0, dung: 0 };
        t.tong += 1;
        if (d.dung) t.dung += 1;
        byTopic.set(d.chuDeId, t);
      });
      for (const [cdId, t] of byTopic) {
        await conn.query(
          `INSERT INTO thong_ke_chu_de_sinh_vien (sinh_vien_id, chu_de_id, tong_so_da_lam, so_cau_dung, luyen_tap_cuoi)
           VALUES (?, ?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE tong_so_da_lam = tong_so_da_lam + VALUES(tong_so_da_lam),
                                   so_cau_dung    = so_cau_dung    + VALUES(so_cau_dung),
                                   luyen_tap_cuoi = NOW()`,
          [svId, cdId, t.tong, t.dung]
        );
      }

      await conn.commit();
      return baiId;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // Thống kê trên TOÀN BỘ lượt đã nộp (không bị giới hạn như danh sách), cùng công thức với Trang chủ:
  // điểm TB = AVG(diem) làm tròn 1 số lẻ; tỉ lệ đúng = tổng câu đúng / tổng câu.
  // Trả về { tatca, baitap, chude, dethi } mỗi mục { soLan, diemTrungBinh, tiLeDung }.
  async summary(svId) {
    const [rows] = await pool.query(
      `SELECT ${LOAI_SQL('bai_on_tap')} AS loai,
              COUNT(*) AS so_lan,
              COUNT(diem) AS so_co_diem, COALESCE(SUM(diem), 0) AS tong_diem,
              COALESCE(SUM(tong_so_cau), 0) AS tong_cau, COALESCE(SUM(so_cau_dung), 0) AS tong_dung
         FROM bai_on_tap
        WHERE sinh_vien_id = ? AND trang_thai = 'DA_NOP'
        GROUP BY loai`,
      [svId]
    );
    const fin = (a) => ({
      soLan: a.so_lan,
      diemTrungBinh: a.so_co_diem ? Math.round((a.tong_diem / a.so_co_diem) * 10) / 10 : null,
      tiLeDung: a.tong_cau ? Math.round((a.tong_dung / a.tong_cau) * 100) : null,
    });
    const zero = () => ({ so_lan: 0, so_co_diem: 0, tong_diem: 0, tong_cau: 0, tong_dung: 0 });
    const acc = { tatca: zero(), baitap: zero(), chude: zero(), dethi: zero() };
    for (const r of rows) {
      const k = r.loai;
      for (const f of Object.keys(acc.tatca)) {
        acc[k][f] = Number(r[f]);
        acc.tatca[f] += Number(r[f]);
      }
    }
    return { tatca: fin(acc.tatca), baitap: fin(acc.baitap), chude: fin(acc.chude), dethi: fin(acc.dethi) };
  },

  async listHistory(svId) {
    const [rows] = await pool.query(
      `${HISTORY_SELECT}
        WHERE b.sinh_vien_id = ? AND b.trang_thai = 'DA_NOP'
        ORDER BY b.nop_luc DESC, b.id DESC LIMIT 500`,
      [svId]
    );
    return rows;
  },

  // 1 lượt làm bài của chính sinh viên, kèm answers { cau_hoi_id: dap_an_chon_id }
  async findHistory(svId, id) {
    const [[row]] = await pool.query(
      `${HISTORY_SELECT} WHERE b.id = ? AND b.sinh_vien_id = ? AND b.trang_thai = 'DA_NOP' LIMIT 1`,
      [id, svId]
    );
    if (!row) return null;
    const [tl] = await pool.query(
      `SELECT cau_hoi_id, dap_an_chon_id FROM bai_on_tap_tra_loi
        WHERE bai_on_tap_id = ? AND dap_an_chon_id IS NOT NULL`,
      [id]
    );
    row.answers = Object.fromEntries(tl.map((x) => [x.cau_hoi_id, x.dap_an_chon_id]));
    return row;
  },

  // Chi tiết từng câu của 1 lượt làm bài, đọc đúng bộ câu + thứ tự đã lưu lúc nộp
  // (bai_on_tap_tra_loi), không phụ thuộc nội dung ôn tập hiện tại có bị sửa/xoá hay không.
  // Chỉ gọi sau khi findHistory đã xác nhận bài thuộc về sinh viên.
  async listAnswerDetails(baiId) {
    const [rows] = await pool.query(
      `SELECT tl.cau_hoi_id, tl.thu_tu, tl.dap_an_chon_id AS da_chon, tl.dung,
              ch.noi_dung AS nd,
              ELT(FIELD(ch.do_kho, 'DE', 'TRUNG_BINH', 'KHO'), 1, 2, 3) AS do_kho,
              ch.giai_thich
         FROM bai_on_tap_tra_loi tl
         JOIN cau_hoi ch ON ch.id = tl.cau_hoi_id
        WHERE tl.bai_on_tap_id = ?
        ORDER BY tl.thu_tu, tl.id`,
      [baiId]
    );
    return rows;
  },

  // Số lượt đã nộp của 1 nội dung ôn tập
  async countAttempts(noiDungId, svId) {
    const [[row]] = await pool.query(
      `SELECT COUNT(*) AS n FROM bai_on_tap
        WHERE noi_dung_on_tap_id = ? AND sinh_vien_id = ? AND trang_thai = 'DA_NOP'`,
      [noiDungId, svId]
    );
    return row.n;
  },
};

export default PracticeResult;

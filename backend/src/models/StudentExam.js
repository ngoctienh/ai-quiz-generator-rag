import { pool } from '../db.js';

// Đề ôn tập do sinh viên tự tạo — dùng NGUYÊN các bảng có sẵn của CSDL on_tap_trac_nghiem_rag
// (không thêm bảng / cột):
//   đề      = noi_dung_on_tap với nguoi_tao_id = sinh viên, trang_thai = 'NHAP' (không bao giờ 'DA_DANG'
//             nên sinh viên khác không thấy; danh sách bài của giảng viên cũng loại các dòng này)
//   câu đề  = noi_dung_on_tap_cau_hoi (thu_tu)
//   câu tự soạn = cau_hoi với pham_vi = 'RIENG_TU', nguon_goc = 'THU_CONG', nguoi_tao_id = sinh viên
//   lịch sử = bai_on_tap.noi_dung_on_tap_id trỏ tới đề (loại 'dethi' = đề do chính người làm bài tạo)
// MỌI hàm đều nhận svId và chỉ thao tác trên đề / câu riêng của svId.
// Xóa đề = xóa mềm (ngay_xoa) để giữ nguyên lịch sử làm bài đã nộp.

const DO_KHO_ENUM = { 1: 'DE', 2: 'TRUNG_BINH', 3: 'KHO' };
const DO_KHO_SO = `ELT(FIELD(q.do_kho, 'DE', 'TRUNG_BINH', 'KHO'), 1, 2, 3)`;

// Câu sinh viên được đưa vào đề: câu công khai đã đăng, hoặc câu riêng của CHÍNH mình (1 dấu ? = svId)
const CAU_HOI_CHON_DUOC = `q.ngay_xoa IS NULL AND q.trang_thai = 'DA_DANG'
  AND (q.pham_vi = 'CONG_KHAI' OR (q.pham_vi = 'RIENG_TU' AND q.nguoi_tao_id = ?))`;

// Câu hợp lệ: có nội dung, >= 2 đáp án và có ít nhất 1 đáp án đúng
const VALID_Q = `
  TRIM(q.noi_dung) <> ''
  AND (SELECT COUNT(*) FROM dap_an a WHERE a.cau_hoi_id = q.id) >= 2
  AND EXISTS (SELECT 1 FROM dap_an a WHERE a.cau_hoi_id = q.id AND a.la_dap_an_dung = 1)`;

const rowsOf = (ids, deId) => ids.map((qid, i) => [deId, qid, i + 1]);

const StudentExam = {
  // Sinh viên có được học môn này không (lớp -> lop_mon_hoc) và môn còn hoạt động
  async subjectAllowed(svId, monId) {
    const [rows] = await pool.query(
      `SELECT 1 FROM v_mon_hoc_cua_sinh_vien v
         JOIN mon_hoc m ON m.id = v.mon_hoc_id AND m.trang_thai = 'HOAT_DONG'
        WHERE v.sinh_vien_id = ? AND v.mon_hoc_id = ? LIMIT 1`,
      [svId, monId]
    );
    return rows.length > 0;
  },

  // Ngân hàng câu hỏi để chọn vào đề (không trả đáp án đúng / giải thích).
  // "chương" của giao diện cũ = chủ đề (chu_de) ở CSDL mới.
  async searchQuestions({ svId, monId, chuDeId, doKho, keyword }) {
    const where = ['q.mon_hoc_id = ?', CAU_HOI_CHON_DUOC, VALID_Q];
    const params = [monId, svId];
    if (chuDeId) { where.push('q.chu_de_id = ?'); params.push(chuDeId); }
    if (doKho) { where.push('q.do_kho = ?'); params.push(DO_KHO_ENUM[doKho]); }
    if (keyword) { where.push('q.noi_dung LIKE ?'); params.push(`%${keyword}%`); }

    const [rows] = await pool.query(
      `SELECT q.id, q.noi_dung AS nd, ${DO_KHO_SO} AS do_kho,
              q.chu_de_id AS chuong_id, cd.ten AS ten_chuong,
              (q.pham_vi = 'RIENG_TU') AS tu_soan
         FROM cau_hoi q
         LEFT JOIN chu_de cd ON cd.id = q.chu_de_id
        WHERE ${where.join(' AND ')}
        ORDER BY (q.pham_vi = 'CONG_KHAI'), q.chu_de_id, q.id
        LIMIT 300`,
      params
    );
    if (!rows.length) return rows;

    // Kèm các đáp án (KHÔNG lộ đáp án đúng) để sinh viên xem nhanh khi chọn câu
    const [opts] = await pool.query(
      `SELECT cau_hoi_id, nhan, noi_dung FROM dap_an
        WHERE cau_hoi_id IN (?) ORDER BY cau_hoi_id, thu_tu, nhan`,
      [rows.map((r) => r.id)]
    );
    const byQ = new Map();
    for (const o of opts) {
      if (!byQ.has(o.cau_hoi_id)) byQ.set(o.cau_hoi_id, []);
      byQ.get(o.cau_hoi_id).push({ ky_tu: o.nhan, ndda: o.noi_dung });
    }
    return rows.map((r) => ({ ...r, dapan: byQ.get(r.id) || [] }));
  },

  async countByStudent(svId) {
    const [[row]] = await pool.query(
      'SELECT COUNT(*) AS n FROM noi_dung_on_tap WHERE nguoi_tao_id = ? AND ngay_xoa IS NULL',
      [svId]
    );
    return row.n;
  },

  // Số câu sinh viên đã tự soạn còn hiệu lực (để giới hạn hạn mức)
  async countCustomQuestions(svId) {
    const [[row]] = await pool.query(
      `SELECT COUNT(*) AS n FROM cau_hoi
        WHERE nguoi_tao_id = ? AND pham_vi = 'RIENG_TU' AND nguon_goc = 'THU_CONG' AND ngay_xoa IS NULL`,
      [svId]
    );
    return row.n;
  },

  // Trả về các id trong danh sách thật sự hợp lệ, thuộc môn monId và sinh viên được phép dùng
  // (câu riêng của sinh viên khác bị loại)
  async filterValidQuestionIds(svId, monId, ids) {
    if (!ids.length) return [];
    const [rows] = await pool.query(
      `SELECT q.id FROM cau_hoi q
        WHERE q.mon_hoc_id = ? AND q.id IN (?) AND ${CAU_HOI_CHON_DUOC} AND ${VALID_Q}`,
      [monId, ids, svId]
    );
    return rows.map((r) => r.id);
  },

  // Tạo đề + (câu tự soạn) + gắn câu hỏi trong 1 transaction.
  // newQuestions: [{ nd, do_kho(1|2|3), giai_thich, dapan: [{ ndda, la_dung }] }]
  // Thứ tự trong đề: theo `order` (nếu có), mặc định câu ngân hàng trước, câu tự soạn sau.
  async create(svId, { ten, moTa, monId, questionIds, newQuestions = [], order = null }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [res] = await conn.query(
        `INSERT INTO noi_dung_on_tap (mon_hoc_id, tieu_de, noi_dung, trang_thai, nguoi_tao_id)
         VALUES (?, ?, ?, 'NHAP', ?)`,
        [monId, ten, moTa || null, svId]
      );
      const customIds = [];
      for (const q of newQuestions) {
        const [qr] = await conn.query(
          `INSERT INTO cau_hoi
             (mon_hoc_id, noi_dung, giai_thich, do_kho, nguon_goc, trang_thai, pham_vi, nguoi_tao_id)
           VALUES (?, ?, ?, ?, 'THU_CONG', 'DA_DANG', 'RIENG_TU', ?)`,
          [monId, q.nd, q.giai_thich || null, DO_KHO_ENUM[q.do_kho] || 'DE', svId]
        );
        await conn.query(
          'INSERT INTO dap_an (cau_hoi_id, nhan, noi_dung, la_dap_an_dung, thu_tu) VALUES ?',
          [q.dapan.map((d, i) => [qr.insertId, String.fromCharCode(65 + i), d.ndda, d.la_dung ? 1 : 0, i + 1])]
        );
        customIds.push(qr.insertId);
      }
      // Thứ tự mặc định: câu ngân hàng trước, câu tự soạn sau.
      // Nếu client gửi `order` hợp lệ (đã kiểm tra ở controller) thì xếp đúng theo đó.
      const allIds = order
        ? order.map((o) => (o.src === 'bank' ? o.id : customIds[o.idx]))
        : [...questionIds, ...customIds];
      await conn.query(
        'INSERT INTO noi_dung_on_tap_cau_hoi (noi_dung_on_tap_id, cau_hoi_id, thu_tu) VALUES ?',
        [rowsOf(allIds, res.insertId)]
      );
      await conn.commit();
      return { id: res.insertId, soCau: allIds.length };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // Đề tự động (vd. "Ôn lại câu sai"): nếu sinh viên đã có đề cùng tên + môn thì THAY câu hỏi
  // thay vì tạo thêm đề mới (tránh chiếm hết hạn mức đề). Trả về { id, created }.
  async upsertAuto(svId, { ten, moTa, monId, questionIds }, maxDe = Infinity) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [found] = await conn.query(
        `SELECT id FROM noi_dung_on_tap
          WHERE nguoi_tao_id = ? AND mon_hoc_id = ? AND tieu_de = ? AND ngay_xoa IS NULL LIMIT 1`,
        [svId, monId, ten]
      );
      let id;
      let created = false;
      if (found[0]) {
        id = found[0].id;
        await conn.query('DELETE FROM noi_dung_on_tap_cau_hoi WHERE noi_dung_on_tap_id = ?', [id]);
        await conn.query('UPDATE noi_dung_on_tap SET noi_dung = ? WHERE id = ?', [moTa || null, id]);
      } else {
        const [[cnt]] = await conn.query(
          'SELECT COUNT(*) AS n FROM noi_dung_on_tap WHERE nguoi_tao_id = ? AND ngay_xoa IS NULL',
          [svId]
        );
        if (cnt.n >= maxDe) {
          const e = new Error(`Bạn đã tạo tối đa ${maxDe} đề. Hãy xoá bớt đề cũ.`);
          e.code = 'GIOI_HAN_DE';
          throw e;
        }
        const [res] = await conn.query(
          `INSERT INTO noi_dung_on_tap (mon_hoc_id, tieu_de, noi_dung, trang_thai, nguoi_tao_id)
           VALUES (?, ?, ?, 'NHAP', ?)`,
          [monId, ten, moTa || null, svId]
        );
        id = res.insertId;
        created = true;
      }
      await conn.query(
        'INSERT INTO noi_dung_on_tap_cau_hoi (noi_dung_on_tap_id, cau_hoi_id, thu_tu) VALUES ?',
        [rowsOf(questionIds, id)]
      );
      await conn.commit();
      return { id, created };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // Đổi tên / mô tả đề (chỉ đề của chính mình). Trả về true nếu có cập nhật.
  async update(svId, id, { ten, moTa }) {
    const [res] = await pool.query(
      `UPDATE noi_dung_on_tap SET tieu_de = ?, noi_dung = ?
        WHERE id = ? AND nguoi_tao_id = ? AND ngay_xoa IS NULL`,
      [ten, moTa || null, id, svId]
    );
    return res.affectedRows > 0;
  },

  // Nhân bản đề: sao chép tiêu đề + danh sách câu (giữ thứ tự) thành đề mới của cùng sinh viên.
  // Câu tự soạn được dùng chung giữa 2 đề (remove() chỉ xoá câu khi không còn đề nào dùng).
  // Trả về { id, ten, soCau } hoặc null nếu không tìm thấy đề; ném GIOI_HAN_DE khi quá hạn mức.
  async duplicate(svId, id, maxDe = Infinity) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [[src]] = await conn.query(
        `SELECT id, mon_hoc_id, tieu_de, noi_dung FROM noi_dung_on_tap
          WHERE id = ? AND nguoi_tao_id = ? AND ngay_xoa IS NULL`,
        [id, svId]
      );
      if (!src) {
        await conn.rollback();
        return null;
      }
      const [[cnt]] = await conn.query(
        'SELECT COUNT(*) AS n FROM noi_dung_on_tap WHERE nguoi_tao_id = ? AND ngay_xoa IS NULL',
        [svId]
      );
      if (cnt.n >= maxDe) {
        const e = new Error(`Bạn đã tạo tối đa ${maxDe} đề. Hãy xoá bớt đề cũ.`);
        e.code = 'GIOI_HAN_DE';
        throw e;
      }
      const goc = String(src.tieu_de).replace(/^(Bản sao – )+/u, '');
      const ten = `Bản sao – ${goc}`.slice(0, 200);
      const [res] = await conn.query(
        `INSERT INTO noi_dung_on_tap (mon_hoc_id, tieu_de, noi_dung, trang_thai, nguoi_tao_id)
         VALUES (?, ?, ?, 'NHAP', ?)`,
        [src.mon_hoc_id, ten, src.noi_dung, svId]
      );
      const [ins] = await conn.query(
        `INSERT INTO noi_dung_on_tap_cau_hoi (noi_dung_on_tap_id, cau_hoi_id, thu_tu)
         SELECT ?, cau_hoi_id, thu_tu FROM noi_dung_on_tap_cau_hoi WHERE noi_dung_on_tap_id = ?`,
        [res.insertId, id]
      );
      await conn.commit();
      return { id: res.insertId, ten, soCau: ins.affectedRows };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // Xoá mềm đề (chỉ của chính sinh viên). Lịch sử làm bài giữ nguyên.
  // Câu tự soạn không còn nằm trong đề nào khác của sinh viên cũng được xoá mềm.
  // Trả về true nếu có xoá.
  async remove(svId, id) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [res] = await conn.query(
        `UPDATE noi_dung_on_tap SET ngay_xoa = NOW()
          WHERE id = ? AND nguoi_tao_id = ? AND ngay_xoa IS NULL`,
        [id, svId]
      );
      if (!res.affectedRows) {
        await conn.rollback();
        return false;
      }
      const [own] = await conn.query(
        `SELECT q.id FROM noi_dung_on_tap_cau_hoi x
           JOIN cau_hoi q ON q.id = x.cau_hoi_id
          WHERE x.noi_dung_on_tap_id = ? AND q.nguoi_tao_id = ? AND q.pham_vi = 'RIENG_TU'
            AND q.nguon_goc = 'THU_CONG' AND q.ngay_xoa IS NULL`,
        [id, svId]
      );
      const ids = own.map((r) => r.id);
      if (ids.length) {
        const [still] = await conn.query(
          `SELECT DISTINCT x.cau_hoi_id FROM noi_dung_on_tap_cau_hoi x
             JOIN noi_dung_on_tap d ON d.id = x.noi_dung_on_tap_id
              AND d.nguoi_tao_id = ? AND d.ngay_xoa IS NULL
            WHERE x.cau_hoi_id IN (?)`,
          [svId, ids]
        );
        const keep = new Set(still.map((r) => r.cau_hoi_id));
        const drop = ids.filter((x) => !keep.has(x));
        if (drop.length) {
          await conn.query(
            `UPDATE cau_hoi SET ngay_xoa = NOW()
              WHERE id IN (?) AND nguoi_tao_id = ? AND pham_vi = 'RIENG_TU'`,
            [drop, svId]
          );
        }
      }
      await conn.commit();
      return true;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },
};

export default StudentExam;

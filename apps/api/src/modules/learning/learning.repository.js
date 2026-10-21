import { pool } from '../../config/database.js';

export async function teacherSubjects(teacherId) {
  const [rows] = await pool.execute(
    `SELECT m.id, m.ma AS code, m.ten AS name, m.mo_ta AS description,
        COUNT(DISTINCT lm.lop_id) AS class_count,
        GROUP_CONCAT(DISTINCT l.ten ORDER BY l.ten SEPARATOR ', ') AS class_names,
        (SELECT COUNT(*) FROM chu_de c WHERE c.mon_hoc_id = m.id) AS topic_count,
        (SELECT COUNT(*) FROM cau_hoi q WHERE q.mon_hoc_id = m.id AND q.nguoi_tao_id = ? AND q.ngay_xoa IS NULL AND q.trang_thai = 'DA_DANG') AS question_count
      FROM lop_mon_hoc lm
      JOIN mon_hoc m ON m.id = lm.mon_hoc_id
      JOIN lop_hoc l ON l.id = lm.lop_id
      WHERE lm.giang_vien_id = ? AND m.trang_thai = 'HOAT_DONG'
      GROUP BY m.id, m.ma, m.ten, m.mo_ta
      ORDER BY m.ten`,
    [teacherId, teacherId]
  );
  return rows;
}

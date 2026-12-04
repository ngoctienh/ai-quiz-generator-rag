import { pool } from '../../config/database.js';
import { HttpError } from '../../shared/httpError.js';
import { createHash, randomUUID } from 'node:crypto';

export async function canManageSubject(user, subjectId) {
  const [rows] = await pool.execute(
    'SELECT 1 FROM lop_mon_hoc WHERE mon_hoc_id = ? AND giang_vien_id = ? LIMIT 1',
    [subjectId, user.id]
  );
  return Boolean(rows.length);
}

export async function resolveTopicId(executor, subjectId, { topicId = null, topic = null } = {}) {
  if (topicId) {
    const [rows] = await executor.execute(
      'SELECT id FROM chu_de WHERE id = ? AND mon_hoc_id = ? LIMIT 1',
      [Number(topicId), Number(subjectId)]
    );
    if (rows[0]?.id) return rows[0].id;
  }
  const cleanName = typeof topic === 'string' ? topic.trim() : '';
  if (!cleanName) return null;
  const [existing] = await executor.execute(
    'SELECT id FROM chu_de WHERE mon_hoc_id = ? AND ten = ? LIMIT 1',
    [Number(subjectId), cleanName]
  );
  if (existing[0]?.id) return existing[0].id;
  const [created] = await executor.execute(
    'INSERT INTO chu_de (mon_hoc_id, ten) VALUES (?, ?)',
    [Number(subjectId), cleanName.slice(0, 150)]
  );
  return created.insertId;
}

export async function listTopics(user, subjectId = null) {
  const [rows] = await pool.execute(
    `SELECT c.id, c.mon_hoc_id AS subject_id, m.ten AS subject_name, c.ten AS name, c.mo_ta AS description, c.thu_tu AS sort_order,
        (SELECT COUNT(*) FROM cau_hoi q WHERE q.chu_de_id = c.id AND q.ngay_xoa IS NULL AND q.trang_thai = 'DA_DANG') AS question_count,
        (SELECT COUNT(*) FROM noi_dung_on_tap n WHERE n.chu_de_id = c.id AND n.ngay_xoa IS NULL) AS content_count
      FROM chu_de c
      JOIN mon_hoc m ON m.id = c.mon_hoc_id
      WHERE c.mon_hoc_id IN (SELECT DISTINCT mon_hoc_id FROM lop_mon_hoc WHERE giang_vien_id = ?)
        AND (? IS NULL OR c.mon_hoc_id = ?)
      ORDER BY m.ten, c.thu_tu, c.ten`,
    [user.id, subjectId, subjectId]
  );
  return rows;
}

export async function createTopic({ user, subjectId, name, description = null, order = 0 }) {
  if (!(await canManageSubject(user, subjectId))) {
    throw new HttpError(403, 'Bạn không được phân công giảng dạy môn học này.');
  }
  const cleanName = name.trim();
  const [existing] = await pool.execute(
    'SELECT id FROM chu_de WHERE mon_hoc_id = ? AND ten = ? LIMIT 1',
    [subjectId, cleanName]
  );
  if (existing.length) {
    await pool.execute(
      'UPDATE chu_de SET mo_ta = COALESCE(?, mo_ta), thu_tu = ? WHERE id = ?',
      [description, order, existing[0].id]
    );
    return { id: existing[0].id, name: cleanName, subjectId };
  }
  const [result] = await pool.execute(
    'INSERT INTO chu_de (mon_hoc_id, ten, mo_ta, thu_tu) VALUES (?, ?, ?, ?)',
    [subjectId, cleanName, description, order]
  );
  return { id: result.insertId, name: cleanName, subjectId };
}

export async function listQuestions(user, { subjectId = null, topicId = null, difficulty = null, source = null } = {}) {
  const diffCode = difficulty ? ['DE', 'TRUNG_BINH', 'KHO'][Number(difficulty) - 1] || null : null;
  const [rows] = await pool.execute(
    `SELECT q.id, q.noi_dung AS content, q.giai_thich AS explanation,
        CASE q.do_kho WHEN 'DE' THEN 1 WHEN 'KHO' THEN 3 ELSE 2 END AS difficulty,
        q.do_kho AS difficulty_code,
        q.mon_hoc_id AS mon_id, m.ten AS subject_name,
        q.chu_de_id AS topic_id, c.ten AS topic_name,
        q.nguon_goc AS source, q.trang_thai AS status,
        q.tai_lieu_nguon_id AS document_id, t.tieu_de AS source_title, q.trang_nguon AS source_page,
        q.ngay_tao AS created_at,
        COUNT(a.id) AS answer_count,
        SUM(a.la_dap_an_dung = 1) AS correct_answers,
        JSON_ARRAYAGG(
          JSON_OBJECT(
            'id', a.id,
            'text', a.noi_dung,
            'key', a.nhan,
            'correct', a.la_dap_an_dung = 1,
            'order', a.thu_tu
          )
        ) AS answers
      FROM cau_hoi q
      JOIN mon_hoc m ON m.id = q.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = q.chu_de_id
      LEFT JOIN tai_lieu t ON t.id = q.tai_lieu_nguon_id
      LEFT JOIN dap_an a ON a.cau_hoi_id = q.id
      WHERE q.nguoi_tao_id = ?
        AND q.ngay_xoa IS NULL
        AND (q.trang_thai = 'DA_DANG' OR (q.trang_thai = 'NHAP' AND q.nguon_goc = 'THU_CONG'))
        AND (? IS NULL OR q.mon_hoc_id = ?)
        AND (? IS NULL OR q.chu_de_id = ?)
        AND (? IS NULL OR q.do_kho = ?)
        AND (? IS NULL OR q.nguon_goc = ?)
      GROUP BY q.id
      ORDER BY q.id DESC
      LIMIT 300`,
    [
      user.id,
      subjectId, subjectId,
      topicId, topicId,
      diffCode, diffCode,
      source || null, source || null
    ]
  );
  return rows.map((row) => ({
    ...row,
    answers: Array.isArray(row.answers)
      ? row.answers.filter((a) => a && a.text !== null).sort((x, y) => (x.order ?? 0) - (y.order ?? 0))
      : []
  }));
}

export async function createQuestion({ user, subjectId, topicId = null, topic = null, content, explanation = null, difficulty, answers }) {
  if (!(await canManageSubject(user, subjectId))) {
    throw new HttpError(403, 'Bạn không được phân công giảng dạy môn học này.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const resolvedTopicId = await resolveTopicId(connection, subjectId, { topicId, topic });
    const [result] = await connection.execute(
      `INSERT INTO cau_hoi (mon_hoc_id, chu_de_id, noi_dung, giai_thich, do_kho, nguon_goc, trang_thai, pham_vi, nguoi_tao_id)
       VALUES (?, ?, ?, ?, ?, 'THU_CONG', 'DA_DANG', 'CONG_KHAI', ?)`,
      [
        subjectId,
        resolvedTopicId,
        content,
        explanation?.trim() || null,
        ['DE', 'TRUNG_BINH', 'KHO'][difficulty - 1] || 'TRUNG_BINH',
        user.id
      ]
    );
    const values = answers.map((answer, index) => [
      result.insertId,
      answer.text,
      answer.key || String.fromCharCode(65 + index),
      answer.correct ? 1 : 0,
      index
    ]);
    await connection.query(
      'INSERT INTO dap_an (cau_hoi_id, noi_dung, nhan, la_dap_an_dung, thu_tu) VALUES ?',
      [values]
    );
    await connection.commit();
    return { id: result.insertId };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateQuestion({ user, questionId, subjectId, topicId = null, topic = null, content, explanation = null, difficulty, answers }) {
  if (!(await canManageSubject(user, subjectId))) {
    throw new HttpError(403, 'Bạn không được phân công giảng dạy môn học này.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT id FROM cau_hoi WHERE id = ? AND nguoi_tao_id = ? AND ngay_xoa IS NULL FOR UPDATE',
      [questionId, user.id]
    );
    if (!rows.length) throw new HttpError(404, 'Không tìm thấy câu hỏi.');
    const resolvedTopicId = await resolveTopicId(connection, subjectId, { topicId, topic });
    await connection.execute(
      `UPDATE cau_hoi
         SET mon_hoc_id = ?, chu_de_id = ?, noi_dung = ?, giai_thich = ?, do_kho = ?, trang_thai = 'DA_DANG'
       WHERE id = ?`,
      [
        subjectId,
        resolvedTopicId,
        content,
        explanation?.trim() || null,
        ['DE', 'TRUNG_BINH', 'KHO'][difficulty - 1] || 'TRUNG_BINH',
        questionId
      ]
    );

    const keys = [];
    for (let index = 0; index < answers.length; index++) {
      const answer = answers[index];
      const key = (answer.key || String.fromCharCode(65 + index)).slice(0, 1);
      keys.push(key);
      await connection.execute(
        `INSERT INTO dap_an (cau_hoi_id, nhan, noi_dung, la_dap_an_dung, thu_tu)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           noi_dung = VALUES(noi_dung),
           la_dap_an_dung = VALUES(la_dap_an_dung),
           thu_tu = VALUES(thu_tu)`,
        [questionId, key, answer.text, answer.correct ? 1 : 0, index]
      );
    }
    if (keys.length) {
      await connection.query(
        `DELETE FROM dap_an
         WHERE cau_hoi_id = ?
           AND nhan NOT IN (?)
           AND id NOT IN (SELECT DISTINCT dap_an_chon_id FROM bai_on_tap_tra_loi WHERE dap_an_chon_id IS NOT NULL)`,
        [questionId, keys]
      );
    }
    await connection.commit();
    return { id: questionId };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteQuestion({ user, questionId }) {
  const [rows] = await pool.execute(
    'SELECT q.id, q.mon_hoc_id FROM cau_hoi q WHERE q.id = ? AND q.nguoi_tao_id = ? AND q.ngay_xoa IS NULL',
    [questionId, user.id]
  );
  if (!rows.length) throw new HttpError(404, 'Không tìm thấy câu hỏi.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('DELETE FROM noi_dung_on_tap_cau_hoi WHERE cau_hoi_id = ?', [questionId]);
    await connection.execute('UPDATE cau_hoi SET ngay_xoa = NOW() WHERE id = ?', [questionId]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function learningContents(user, { subjectId = null, topicId = null, status = null } = {}) {
  const [rows] = await pool.execute(
    `SELECT n.id, n.mon_hoc_id AS mon_id, m.ten AS subject_name,
        n.chu_de_id AS topic_id, COALESCE(c.ten, 'Chủ đề chung') AS chu_de,
        n.tieu_de, n.noi_dung, n.trang_thai,
        n.ngay_tao AS created_at, n.ngay_cap_nhat AS updated_at,
        (SELECT COUNT(*) FROM noi_dung_on_tap_cau_hoi x
         JOIN cau_hoi q ON q.id = x.cau_hoi_id AND q.ngay_xoa IS NULL
         WHERE x.noi_dung_on_tap_id = n.id) AS question_count
      FROM noi_dung_on_tap n
      JOIN mon_hoc m ON m.id = n.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = n.chu_de_id
      WHERE n.nguoi_tao_id = ?
        AND n.ngay_xoa IS NULL
        AND (? IS NULL OR n.mon_hoc_id = ?)
        AND (? IS NULL OR n.chu_de_id = ?)
        AND (? IS NULL OR n.trang_thai = ?)
      ORDER BY n.ngay_cap_nhat DESC
      LIMIT 300`,
    [user.id, subjectId, subjectId, topicId, topicId, status, status]
  );

  if (!rows.length) return [];

  const contentIds = rows.map((r) => r.id);
  const [linked] = await pool.query(
    `SELECT x.noi_dung_on_tap_id AS content_id, q.id, q.noi_dung AS content,
        CASE q.do_kho WHEN 'DE' THEN 1 WHEN 'KHO' THEN 3 ELSE 2 END AS difficulty,
        c.ten AS topic_name
      FROM noi_dung_on_tap_cau_hoi x
      JOIN cau_hoi q ON q.id = x.cau_hoi_id AND q.ngay_xoa IS NULL
      LEFT JOIN chu_de c ON c.id = q.chu_de_id
      WHERE x.noi_dung_on_tap_id IN (?)
      ORDER BY x.thu_tu ASC, q.id ASC`,
    [contentIds]
  );

  const byContent = new Map();
  for (const item of linked) {
    if (!byContent.has(item.content_id)) byContent.set(item.content_id, []);
    byContent.get(item.content_id).push(item);
  }

  return rows.map((row) => {
    const questions = byContent.get(row.id) || [];
    return {
      ...row,
      question_ids: questions.map((q) => q.id),
      questions
    };
  });
}

export async function saveLearningContent({ user, id = null, subjectId, topic, topicId = null, title, content, status = 'DA_DANG', questionIds = null }) {
  if (!(await canManageSubject(user, subjectId))) {
    throw new HttpError(403, 'Bạn không được phân công giảng dạy môn học này.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const resolvedTopicId = await resolveTopicId(connection, subjectId, { topicId, topic });
    const normalizedStatus = status === 'NHAP' ? 'NHAP' : 'DA_DANG';
    let contentId = id;

    if (id) {
      const [result] = await connection.execute(
        `UPDATE noi_dung_on_tap
           SET mon_hoc_id = ?, chu_de_id = ?, tieu_de = ?, noi_dung = ?, trang_thai = ?
         WHERE id = ? AND nguoi_tao_id = ? AND ngay_xoa IS NULL`,
        [subjectId, resolvedTopicId, title, content, normalizedStatus, id, user.id]
      );
      if (!result.affectedRows) throw new HttpError(404, 'Không tìm thấy nội dung ôn tập.');
    } else {
      const [result] = await connection.execute(
        `INSERT INTO noi_dung_on_tap (mon_hoc_id, chu_de_id, tieu_de, noi_dung, trang_thai, nguoi_tao_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [subjectId, resolvedTopicId, title, content, normalizedStatus, user.id]
      );
      contentId = result.insertId;
    }

    if (Array.isArray(questionIds)) {
      await connection.execute('DELETE FROM noi_dung_on_tap_cau_hoi WHERE noi_dung_on_tap_id = ?', [contentId]);
      const cleanIds = [...new Set(questionIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
      if (cleanIds.length) {
        const [validQuestions] = await connection.query(
          'SELECT id FROM cau_hoi WHERE id IN (?) AND mon_hoc_id = ? AND ngay_xoa IS NULL',
          [cleanIds, subjectId]
        );
        const validSet = new Set(validQuestions.map((q) => q.id));
        const values = cleanIds
          .filter((qId) => validSet.has(qId))
          .map((qId, idx) => [contentId, qId, idx + 1]);
        if (values.length) {
          await connection.query(
            'INSERT INTO noi_dung_on_tap_cau_hoi (noi_dung_on_tap_id, cau_hoi_id, thu_tu) VALUES ?',
            [values]
          );
        }
      }
    }

    await connection.commit();
    return { id: contentId };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteLearningContent(user, id) {
  const [result] = await pool.execute(
    'UPDATE noi_dung_on_tap SET ngay_xoa = NOW() WHERE id = ? AND nguoi_tao_id = ? AND ngay_xoa IS NULL',
    [id, user.id]
  );
  if (!result.affectedRows) throw new HttpError(404, 'Không tìm thấy nội dung ôn tập.');
}

export async function studentResults(user, { subjectId = null, classId = null, topicId = null, q = '', from = '', to = '' } = {}) {
  const searchTerm = q?.trim() ? `%${q.trim()}%` : null;
  const fromDate = from?.trim() ? `${from.trim()} 00:00:00` : null;
  const toDate = to?.trim() ? `${to.trim()} 23:59:59` : null;

  const [items] = await pool.execute(
    `SELECT b.id,
        sv.id AS student_id,
        COALESCE(sv.ma_nguoi_dung, CONCAT('SV', LPAD(sv.id, 4, '0'))) AS student_code,
        sv.ho_ten AS student_name,
        sv.email AS student_email,
        l.id AS class_id,
        l.ma AS class_code,
        l.ten AS class_name,
        m.id AS subject_id,
        m.ma AS subject_code,
        m.ten AS subject_name,
        c.id AS topic_id,
        COALESCE(c.ten, 'Tổng hợp học phần') AS topic_name,
        COALESCE(n.tieu_de, c.ten, CONCAT('Bài ôn tập ', m.ten)) AS quiz_name,
        CONCAT('BOT-', LPAD(b.id, 4, '0')) AS quiz_code,
        b.tong_so_cau AS total_count,
        b.so_cau_dung AS correct_count,
        b.so_cau_sai AS incorrect_count,
        b.diem AS diem_10,
        ROUND(COALESCE(b.diem * 10, IF(b.tong_so_cau > 0, (b.so_cau_dung / b.tong_so_cau) * 100, 0)), 1) AS score,
        b.thoi_gian_lam_giay AS duration_seconds,
        b.bat_dau_luc AS started_at,
        COALESCE(b.nop_luc, b.bat_dau_luc) AS finished_at
      FROM bai_on_tap b
      JOIN nguoi_dung sv ON sv.id = b.sinh_vien_id
      JOIN mon_hoc m ON m.id = b.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = b.chu_de_id
      LEFT JOIN noi_dung_on_tap n ON n.id = b.noi_dung_on_tap_id
      JOIN lop_sinh_vien ls ON ls.sinh_vien_id = sv.id
      JOIN lop_hoc l ON l.id = ls.lop_id
      JOIN lop_mon_hoc lm ON lm.lop_id = l.id AND lm.mon_hoc_id = m.id
      WHERE lm.giang_vien_id = ?
        AND b.trang_thai = 'DA_NOP'
        AND (? IS NULL OR m.id = ?)
        AND (? IS NULL OR l.id = ?)
        AND (? IS NULL OR b.chu_de_id = ?)
        AND (? IS NULL OR sv.ho_ten LIKE ? OR sv.email LIKE ? OR sv.ma_nguoi_dung LIKE ?)
        AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) >= ?)
        AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) <= ?)
      ORDER BY COALESCE(b.nop_luc, b.bat_dau_luc) DESC, b.id DESC
      LIMIT 300`,
    [
      user.id,
      subjectId, subjectId,
      classId, classId,
      topicId, topicId,
      searchTerm, searchTerm, searchTerm, searchTerm,
      fromDate, fromDate,
      toDate, toDate
    ]
  );

  const [students] = await pool.execute(
    `SELECT sv.id AS student_id,
        COALESCE(sv.ma_nguoi_dung, CONCAT('SV', LPAD(sv.id, 4, '0'))) AS student_code,
        sv.ho_ten AS student_name,
        sv.email AS student_email,
        sv.so_dien_thoai AS student_phone,
        GROUP_CONCAT(DISTINCT l.ten ORDER BY l.ten SEPARATOR ', ') AS class_name,
        COUNT(DISTINCT b.id) AS attempt_count,
        ROUND(AVG(COALESCE(b.diem * 10, IF(b.tong_so_cau > 0, (b.so_cau_dung / b.tong_so_cau) * 100, NULL))), 1) AS average_score,
        COALESCE(SUM(b.so_cau_dung), 0) AS total_correct,
        COALESCE(SUM(b.so_cau_sai), 0) AS total_incorrect,
        MAX(COALESCE(b.nop_luc, b.bat_dau_luc)) AS last_attempt_at
      FROM lop_mon_hoc lm
      JOIN lop_hoc l ON l.id = lm.lop_id
      JOIN lop_sinh_vien ls ON ls.lop_id = l.id
      JOIN nguoi_dung sv ON sv.id = ls.sinh_vien_id AND sv.ngay_xoa IS NULL
      LEFT JOIN bai_on_tap b ON b.sinh_vien_id = sv.id AND b.mon_hoc_id = lm.mon_hoc_id AND b.trang_thai = 'DA_NOP'
        AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) >= ?)
        AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) <= ?)
      WHERE lm.giang_vien_id = ?
        AND (? IS NULL OR lm.mon_hoc_id = ?)
        AND (? IS NULL OR l.id = ?)
        AND (? IS NULL OR sv.ho_ten LIKE ? OR sv.email LIKE ? OR sv.ma_nguoi_dung LIKE ?)
      GROUP BY sv.id, sv.ma_nguoi_dung, sv.ho_ten, sv.email, sv.so_dien_thoai
      ORDER BY attempt_count DESC, sv.ho_ten ASC`,
    [
      fromDate, fromDate,
      toDate, toDate,
      user.id,
      subjectId, subjectId,
      classId, classId,
      searchTerm, searchTerm, searchTerm, searchTerm
    ]
  );

  return { items, students };
}

export async function studentResultDetail(user, attemptId) {
  const [attempts] = await pool.execute(
    `SELECT b.id,
        sv.id AS student_id,
        COALESCE(sv.ma_nguoi_dung, CONCAT('SV', LPAD(sv.id, 4, '0'))) AS student_code,
        sv.ho_ten AS student_name,
        sv.email AS student_email,
        l.ten AS class_name,
        m.id AS subject_id,
        m.ten AS subject_name,
        COALESCE(c.ten, 'Tổng hợp học phần') AS topic_name,
        COALESCE(n.tieu_de, c.ten, CONCAT('Bài ôn tập ', m.ten)) AS quiz_name,
        b.tong_so_cau AS total_count,
        b.so_cau_dung AS correct_count,
        b.so_cau_sai AS incorrect_count,
        b.diem AS diem_10,
        ROUND(COALESCE(b.diem * 10, IF(b.tong_so_cau > 0, (b.so_cau_dung / b.tong_so_cau) * 100, 0)), 1) AS score,
        b.thoi_gian_lam_giay AS duration_seconds,
        b.bat_dau_luc AS started_at,
        COALESCE(b.nop_luc, b.bat_dau_luc) AS finished_at
      FROM bai_on_tap b
      JOIN nguoi_dung sv ON sv.id = b.sinh_vien_id
      JOIN mon_hoc m ON m.id = b.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = b.chu_de_id
      LEFT JOIN noi_dung_on_tap n ON n.id = b.noi_dung_on_tap_id
      JOIN lop_sinh_vien ls ON ls.sinh_vien_id = sv.id
      JOIN lop_hoc l ON l.id = ls.lop_id
      JOIN lop_mon_hoc lm ON lm.lop_id = l.id AND lm.mon_hoc_id = m.id
      WHERE b.id = ? AND lm.giang_vien_id = ?
      LIMIT 1`,
    [attemptId, user.id]
  );
  if (!attempts.length) throw new HttpError(404, 'Không tìm thấy chi tiết bài làm của sinh viên.');

  const [details] = await pool.execute(
    `SELECT tl.id, tl.thu_tu AS order_index,
        tl.cau_hoi_id AS question_id,
        q.noi_dung AS question_content,
        q.giai_thich AS explanation,
        q.do_kho AS difficulty_code,
        c.ten AS topic_name,
        tl.dap_an_chon_id AS chosen_answer_id,
        tl.dung = 1 AS is_correct,
        JSON_ARRAYAGG(
          JSON_OBJECT(
            'id', a.id,
            'key', a.nhan,
            'text', a.noi_dung,
            'correct', a.la_dap_an_dung = 1,
            'order', a.thu_tu
          )
        ) AS answers
      FROM bai_on_tap_tra_loi tl
      JOIN cau_hoi q ON q.id = tl.cau_hoi_id
      LEFT JOIN chu_de c ON c.id = q.chu_de_id
      LEFT JOIN dap_an a ON a.cau_hoi_id = q.id
      WHERE tl.bai_on_tap_id = ?
      GROUP BY tl.id, tl.thu_tu, tl.cau_hoi_id, q.noi_dung, q.giai_thich, q.do_kho, c.ten, tl.dap_an_chon_id, tl.dung
      ORDER BY tl.thu_tu ASC`,
    [attemptId]
  );

  return {
    attempt: attempts[0],
    questions: details.map((d) => ({
      ...d,
      answers: Array.isArray(d.answers)
        ? d.answers.filter((a) => a && a.text !== null).sort((x, y) => (x.order ?? 0) - (y.order ?? 0))
        : []
    }))
  };
}

export async function teacherAnalytics(user, filters = {}) {
  const subjectId = filters.subjectId ? Number(filters.subjectId) : null;
  const classId = filters.classId ? Number(filters.classId) : null;
  const fromDate = filters.from?.trim() ? `${filters.from.trim()} 00:00:00` : null;
  const toDate = filters.to?.trim() ? `${filters.to.trim()} 23:59:59` : null;

  const [subjects] = await pool.execute(
    `SELECT DISTINCT m.id, m.ma AS code, m.ten AS name
      FROM mon_hoc m
      JOIN lop_mon_hoc lm ON lm.mon_hoc_id = m.id
      WHERE lm.giang_vien_id = ?
      ORDER BY m.ten`,
    [user.id]
  );

  const [classes] = await pool.execute(
    `SELECT DISTINCT l.id, l.ma AS code, l.ten AS name
      FROM lop_hoc l
      JOIN lop_mon_hoc lm ON lm.lop_id = l.id
      WHERE lm.giang_vien_id = ?
        AND (? IS NULL OR lm.mon_hoc_id = ?)
      ORDER BY l.ten`,
    [user.id, subjectId, subjectId]
  );

  const [[overview]] = await pool.execute(
    `SELECT
      (SELECT COUNT(DISTINCT m.id)
       FROM mon_hoc m JOIN lop_mon_hoc lm ON lm.mon_hoc_id = m.id
       WHERE lm.giang_vien_id = ? AND (? IS NULL OR m.id = ?)) AS subjects,
      (SELECT COUNT(DISTINCT l.id)
       FROM lop_hoc l JOIN lop_mon_hoc lm ON lm.lop_id = l.id
       WHERE lm.giang_vien_id = ? AND (? IS NULL OR lm.mon_hoc_id = ?) AND (? IS NULL OR l.id = ?)) AS classes,
      (SELECT COUNT(DISTINCT ls.sinh_vien_id)
       FROM lop_sinh_vien ls JOIN lop_mon_hoc lm ON lm.lop_id = ls.lop_id
       WHERE lm.giang_vien_id = ? AND (? IS NULL OR lm.mon_hoc_id = ?) AND (? IS NULL OR lm.lop_id = ?)) AS students,
      (SELECT COUNT(DISTINCT q.id)
       FROM cau_hoi q
       WHERE q.nguoi_tao_id = ? AND q.ngay_xoa IS NULL AND q.trang_thai = 'DA_DANG' AND (? IS NULL OR q.mon_hoc_id = ?)) AS questions,
      (SELECT COUNT(DISTINCT q.id)
       FROM cau_hoi q
       WHERE q.nguoi_tao_id = ? AND q.ngay_xoa IS NULL AND q.trang_thai = 'NHAP' AND q.nguon_goc = 'AI' AND (? IS NULL OR q.mon_hoc_id = ?)) AS pending_drafts,
      (SELECT COUNT(DISTINCT n.id)
       FROM noi_dung_on_tap n
       WHERE n.nguoi_tao_id = ? AND n.ngay_xoa IS NULL AND (? IS NULL OR n.mon_hoc_id = ?)) AS contents,
      (SELECT COUNT(DISTINCT t.id)
       FROM tai_lieu t
       WHERE t.nguoi_tai_len_id = ? AND t.ngay_xoa IS NULL AND (? IS NULL OR t.mon_hoc_id = ?)) AS documents,
      (SELECT COUNT(DISTINCT b.id)
       FROM bai_on_tap b
       JOIN lop_sinh_vien ls ON ls.sinh_vien_id = b.sinh_vien_id
       JOIN lop_mon_hoc lm ON lm.lop_id = ls.lop_id AND lm.mon_hoc_id = b.mon_hoc_id
       WHERE lm.giang_vien_id = ? AND b.trang_thai = 'DA_NOP'
         AND (? IS NULL OR b.mon_hoc_id = ?)
         AND (? IS NULL OR lm.lop_id = ?)
         AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) >= ?)
         AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) <= ?)) AS attempts,
      (SELECT ROUND(AVG(COALESCE(b.diem * 10, IF(b.tong_so_cau > 0, (b.so_cau_dung / b.tong_so_cau) * 100, NULL))), 1)
       FROM bai_on_tap b
       JOIN lop_sinh_vien ls ON ls.sinh_vien_id = b.sinh_vien_id
       JOIN lop_mon_hoc lm ON lm.lop_id = ls.lop_id AND lm.mon_hoc_id = b.mon_hoc_id
       WHERE lm.giang_vien_id = ? AND b.trang_thai = 'DA_NOP'
         AND (? IS NULL OR b.mon_hoc_id = ?)
         AND (? IS NULL OR lm.lop_id = ?)
         AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) >= ?)
         AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) <= ?)) AS average_score,
      (SELECT COUNT(DISTINCT a.id)
       FROM luot_chay_agent a
       WHERE a.mon_hoc_id IN (SELECT DISTINCT mon_hoc_id FROM lop_mon_hoc WHERE giang_vien_id = ?)
         AND (? IS NULL OR a.mon_hoc_id = ?)
         AND (? IS NULL OR a.ngay_tao >= ?)
         AND (? IS NULL OR a.ngay_tao <= ?)) AS ai_conversations`,
    [
      user.id, subjectId, subjectId,
      user.id, subjectId, subjectId, classId, classId,
      user.id, subjectId, subjectId, classId, classId,
      user.id, subjectId, subjectId,
      user.id, subjectId, subjectId,
      user.id, subjectId, subjectId,
      user.id, subjectId, subjectId,
      user.id, subjectId, subjectId, classId, classId, fromDate, fromDate, toDate, toDate,
      user.id, subjectId, subjectId, classId, classId, fromDate, fromDate, toDate, toDate,
      user.id, subjectId, subjectId, fromDate, fromDate, toDate, toDate
    ]
  );

  // 1. Trend (daily attempts & average score)
  const [trend] = await pool.execute(
    `SELECT DATE_FORMAT(DATE(COALESCE(b.nop_luc, b.bat_dau_luc)), '%Y-%m-%d') AS day,
        COUNT(DISTINCT b.id) AS attempts,
        ROUND(AVG(COALESCE(b.diem * 10, IF(b.tong_so_cau > 0, (b.so_cau_dung / b.tong_so_cau) * 100, 0))), 1) AS average_score
      FROM bai_on_tap b
      JOIN lop_sinh_vien ls ON ls.sinh_vien_id = b.sinh_vien_id
      JOIN lop_mon_hoc lm ON lm.lop_id = ls.lop_id AND lm.mon_hoc_id = b.mon_hoc_id
      WHERE lm.giang_vien_id = ?
        AND b.trang_thai = 'DA_NOP'
        AND (? IS NULL OR b.mon_hoc_id = ?)
        AND (? IS NULL OR lm.lop_id = ?)
        AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) >= ?)
        AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) <= ?)
      GROUP BY DATE_FORMAT(DATE(COALESCE(b.nop_luc, b.bat_dau_luc)), '%Y-%m-%d')
      ORDER BY day ASC
      LIMIT 14`,
    [user.id, subjectId, subjectId, classId, classId, fromDate, fromDate, toDate, toDate]
  );

  // 2. Topic Errors (Báo cáo chủ đề sinh viên hay làm sai)
  const [topicErrors] = await pool.execute(
    `SELECT c.id AS topic_id,
        COALESCE(c.ten, 'Chủ đề chung') AS topic_name,
        m.id AS subject_id,
        m.ten AS subject_name,
        COUNT(tl.id) AS total_answers,
        SUM(tl.dung = 0) AS wrong_count,
        ROUND(SUM(tl.dung = 0) / COUNT(tl.id) * 100, 1) AS error_rate
      FROM bai_on_tap_tra_loi tl
      JOIN bai_on_tap b ON b.id = tl.bai_on_tap_id AND b.trang_thai = 'DA_NOP'
      JOIN cau_hoi q ON q.id = tl.cau_hoi_id
      JOIN mon_hoc m ON m.id = q.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = q.chu_de_id
      JOIN lop_sinh_vien ls ON ls.sinh_vien_id = b.sinh_vien_id
      JOIN lop_mon_hoc lm ON lm.lop_id = ls.lop_id AND lm.mon_hoc_id = m.id
      WHERE lm.giang_vien_id = ?
        AND (? IS NULL OR m.id = ?)
        AND (? IS NULL OR lm.lop_id = ?)
        AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) >= ?)
        AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) <= ?)
      GROUP BY c.id, c.ten, m.id, m.ten
      HAVING wrong_count > 0
      ORDER BY error_rate DESC, wrong_count DESC
      LIMIT 10`,
    [user.id, subjectId, subjectId, classId, classId, fromDate, fromDate, toDate, toDate]
  );

  // 3. Frequent Question Errors (Câu hỏi sinh viên thường làm sai)
  const [frequentErrors] = await pool.execute(
    `SELECT q.id,
        q.noi_dung AS question,
        COALESCE(c.ten, 'Chủ đề chung') AS topic_name,
        m.ten AS subject_name,
        COUNT(tl.id) AS total_count,
        SUM(tl.dung = 0) AS wrong_count,
        ROUND(SUM(tl.dung = 0) / COUNT(tl.id) * 100, 1) AS error_rate
      FROM bai_on_tap_tra_loi tl
      JOIN bai_on_tap b ON b.id = tl.bai_on_tap_id AND b.trang_thai = 'DA_NOP'
      JOIN cau_hoi q ON q.id = tl.cau_hoi_id
      JOIN mon_hoc m ON m.id = q.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = q.chu_de_id
      JOIN lop_sinh_vien ls ON ls.sinh_vien_id = b.sinh_vien_id
      JOIN lop_mon_hoc lm ON lm.lop_id = ls.lop_id AND lm.mon_hoc_id = m.id
      WHERE lm.giang_vien_id = ?
        AND (? IS NULL OR m.id = ?)
        AND (? IS NULL OR lm.lop_id = ?)
        AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) >= ?)
        AND (? IS NULL OR COALESCE(b.nop_luc, b.bat_dau_luc) <= ?)
      GROUP BY q.id, q.noi_dung, c.ten, m.ten
      HAVING wrong_count > 0
      ORDER BY wrong_count DESC, error_rate DESC
      LIMIT 10`,
    [user.id, subjectId, subjectId, classId, classId, fromDate, fromDate, toDate, toDate]
  );

  // 4. Topic AI Queries (Báo cáo chủ đề sinh viên hay hỏi AI)
  const [topicQueries] = await pool.execute(
    `SELECT c.id AS topic_id,
        COALESCE(c.ten, 'Chủ đề chung') AS topic_name,
        m.id AS subject_id,
        m.ten AS subject_name,
        COUNT(DISTINCT a.id) AS ask_count,
        ROUND(AVG(a.ms_tong), 0) AS avg_latency_ms
      FROM luot_chay_agent a
      JOIN mon_hoc m ON m.id = a.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = a.chu_de_id
      LEFT JOIN lop_sinh_vien ls ON ls.sinh_vien_id = a.nguoi_dung_id
      WHERE m.id IN (SELECT DISTINCT mon_hoc_id FROM lop_mon_hoc WHERE giang_vien_id = ?)
        AND (? IS NULL OR m.id = ?)
        AND (? IS NULL OR ls.lop_id = ?)
        AND (? IS NULL OR a.ngay_tao >= ?)
        AND (? IS NULL OR a.ngay_tao <= ?)
      GROUP BY c.id, c.ten, m.id, m.ten
      ORDER BY ask_count DESC
      LIMIT 10`,
    [user.id, subjectId, subjectId, classId, classId, fromDate, fromDate, toDate, toDate]
  );

  // 5. Popular / Recent Student AI Queries (Danh sách câu hỏi sinh viên hỏi AI)
  const [popularQueries] = await pool.execute(
    `SELECT a.mon_hoc_id AS subject_id,
        m.ten AS subject_name,
        COALESCE(c.ten, 'Chủ đề chung') AS topic_name,
        COALESCE(a.y_dinh, 'KIEN_THUC') AS intent,
        tn.noi_dung AS question,
        COUNT(DISTINCT a.id) AS ask_count,
        MAX(a.ngay_tao) AS last_asked_at
      FROM luot_chay_agent a
      JOIN tin_nhan tn ON tn.id = a.tin_nhan_hoi_id
      JOIN mon_hoc m ON m.id = a.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = a.chu_de_id
      LEFT JOIN lop_sinh_vien ls ON ls.sinh_vien_id = a.nguoi_dung_id
      WHERE m.id IN (SELECT DISTINCT mon_hoc_id FROM lop_mon_hoc WHERE giang_vien_id = ?)
        AND (? IS NULL OR m.id = ?)
        AND (? IS NULL OR ls.lop_id = ?)
        AND (? IS NULL OR a.ngay_tao >= ?)
        AND (? IS NULL OR a.ngay_tao <= ?)
      GROUP BY a.mon_hoc_id, m.ten, c.ten, a.y_dinh, tn.noi_dung
      ORDER BY ask_count DESC, last_asked_at DESC
      LIMIT 10`,
    [user.id, subjectId, subjectId, classId, classId, fromDate, fromDate, toDate, toDate]
  );

  return {
    overview,
    subjects,
    classes,
    trend,
    topicErrors,
    frequentErrors,
    topicQueries,
    popularQueries
  };
}

export async function reviewDraft({ user, draftId, decision, reason }) {
  const [drafts] = await pool.execute(
    `SELECT mon_hoc_id FROM cau_hoi
      WHERE id = ? AND nguoi_tao_id = ? AND trang_thai = 'NHAP' AND ngay_xoa IS NULL`,
    [draftId, user.id]
  );
  if (!drafts.length) throw new HttpError(404, 'Không tìm thấy câu hỏi nháp.');
  if (decision === 'approve' && !(await canManageSubject(user, drafts[0].mon_hoc_id))) {
    throw new HttpError(403, 'Bạn không được phân công giảng dạy môn học này.');
  }
  const status = decision === 'approve' ? 'DA_DANG' : 'TU_CHOI';
  await pool.execute('UPDATE cau_hoi SET trang_thai = ? WHERE id = ?', [status, draftId]);
  await pool.execute(
    'INSERT INTO duyet_cau_hoi (cau_hoi_id, nguoi_duyet_id, hanh_dong, ghi_chu) VALUES (?, ?, ?, ?)',
    [draftId, user.id, decision === 'approve' ? 'DUYET' : 'TU_CHOI', decision === 'reject' ? reason : 'Đã duyệt vào ngân hàng câu hỏi']
  );
  return { id: draftId, status, questionId: decision === 'approve' ? draftId : null };
}

export async function batchApproveDrafts({ user, subjectId = null }) {
  const [drafts] = await pool.execute(
    `SELECT id, mon_hoc_id FROM cau_hoi
      WHERE nguoi_tao_id = ? AND trang_thai = 'NHAP' AND nguon_goc = 'AI' AND ngay_xoa IS NULL
        AND (? IS NULL OR mon_hoc_id = ?)`,
    [user.id, subjectId, subjectId]
  );
  if (!drafts.length) return { approvedCount: 0 };
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    for (const d of drafts) {
      await connection.execute("UPDATE cau_hoi SET trang_thai = 'DA_DANG' WHERE id = ?", [d.id]);
      await connection.execute(
        "INSERT INTO duyet_cau_hoi (cau_hoi_id, nguoi_duyet_id, hanh_dong, ghi_chu) VALUES (?, ?, 'DUYET', 'Duyệt hàng loạt')",
        [d.id, user.id]
      );
    }
    await connection.commit();
    return { approvedCount: drafts.length };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function createDocumentRecord({ user, subjectId, topicId = null, topic = null, originalName, title, filePath, fileSize, sha256 }) {
  if (!(await canManageSubject(user, subjectId))) {
    throw new HttpError(403, 'Bạn không được phân công giảng dạy môn học này.');
  }
  const extension = originalName.toLowerCase().split('.').at(-1);
  const types = { pdf: 'PDF', docx: 'DOCX', pptx: 'PPTX' };
  if (!types[extension]) throw new HttpError(415, 'Chỉ chấp nhận tệp PDF, DOCX hoặc PPTX.');
  const resolvedTopicId = await resolveTopicId(pool, subjectId, { topicId, topic });
  const [result] = await pool.execute(
    `INSERT INTO tai_lieu
      (mon_hoc_id, chu_de_id, tieu_de, ten_tep, duong_dan_tep, loai_tep, kich_thuoc, ma_bam, trang_thai, nguoi_tai_len_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'CHO_XU_LY', ?)`,
    [
      subjectId,
      resolvedTopicId,
      title.slice(0, 200),
      originalName.slice(0, 255),
      filePath,
      types[extension],
      fileSize,
      sha256 || createHash('sha256').digest('hex'),
      user.id
    ]
  );
  await pool.execute(
    `INSERT INTO tac_vu_tai_lieu (tai_lieu_id, loai_tac_vu, trang_thai, mo_hinh_embedding, kich_thuoc_doan, do_chong_lap, nguoi_kich_hoat_id, bat_dau_luc)
     VALUES (?, 'LAP_CHI_MUC', 'DANG_CHAY', 'gemini-file-search', 900, 120, ?, NOW())`,
    [result.insertId, user.id]
  );
  return { id: result.insertId, type: types[extension], topicId: resolvedTopicId };
}

export async function updateDocumentResult(documentId, { status, error = null, pageCount = null, chunks = [] }) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const mappedStatus = {
      cho_xu_ly: 'CHO_XU_LY',
      dang_xu_ly: 'DANG_XU_LY',
      hoan_tat: 'DA_LAP_CHI_MUC',
      loi: 'LOI'
    }[status] || 'LOI';

    await connection.execute(
      `UPDATE tai_lieu
         SET trang_thai = ?, thong_bao_loi = ?, tong_so_trang = ?, so_doan = ?,
             ngay_lap_chi_muc = IF(? = 'DA_LAP_CHI_MUC', NOW(), ngay_lap_chi_muc)
       WHERE id = ?`,
      [
        mappedStatus,
        error,
        pageCount,
        mappedStatus === 'DA_LAP_CHI_MUC' ? chunks.length : 0,
        mappedStatus,
        documentId
      ]
    );

    const taskState = mappedStatus === 'DA_LAP_CHI_MUC' ? 'HOAN_TAT' : mappedStatus === 'LOI' ? 'LOI' : 'DANG_CHAY';
    await connection.execute(
      `UPDATE tac_vu_tai_lieu
         SET trang_thai = ?, thong_bao_loi = ?, ket_thuc_luc = NOW()
       WHERE tai_lieu_id = ? AND trang_thai IN ('CHO', 'DANG_CHAY')`,
      [taskState, error, documentId]
    );

    if (mappedStatus === 'DA_LAP_CHI_MUC') {
      await connection.execute('DELETE FROM doan_tai_lieu WHERE tai_lieu_id = ?', [documentId]);
      const values = chunks.map((chunk, index) => [
        chunk.point_id || randomUUID(),
        documentId,
        index + 1,
        chunk.page || chunk.slide || index + 1,
        chunk.title || `Đoạn ${index + 1}`,
        chunk.text || '',
        Math.ceil(String(chunk.text || '').length / 4)
      ]);
      if (values.length) {
        await connection.query(
          `INSERT INTO doan_tai_lieu (id, tai_lieu_id, thu_tu_doan, so_trang, tieu_de_muc, noi_dung, so_token) VALUES ?`,
          [values]
        );
      }
    }
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

export async function getTeacherDocumentForAction(user, documentId) {
  const [rows] = await pool.execute(
    `SELECT t.id, t.mon_hoc_id AS mon_id, t.chu_de_id AS topic_id, c.ten AS topic_name,
        t.tieu_de AS ten_tai_lieu, t.ten_tep AS ten_file_goc,
        t.duong_dan_tep AS duong_dan_file, t.loai_tep, t.nguoi_tai_len_id AS giaovien_id,
        m.ten AS subject_name
      FROM tai_lieu t
      JOIN mon_hoc m ON m.id = t.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = t.chu_de_id
      WHERE t.id = ? AND t.nguoi_tai_len_id = ? AND t.ngay_xoa IS NULL
      LIMIT 1`,
    [documentId, user.id]
  );
  return rows[0] || null;
}

export async function renameDocument(user, documentId, { title, topic = undefined, topicId = undefined }) {
  const doc = await getTeacherDocumentForAction(user, documentId);
  if (!doc) throw new HttpError(404, 'Không tìm thấy tài liệu.');
  const resolvedTopicId =
    topic !== undefined || topicId !== undefined
      ? await resolveTopicId(pool, doc.mon_id, { topicId, topic })
      : doc.topic_id;
  const [result] = await pool.execute(
    'UPDATE tai_lieu SET tieu_de = ?, chu_de_id = ? WHERE id = ? AND nguoi_tai_len_id = ?',
    [title.slice(0, 200), resolvedTopicId, documentId, user.id]
  );
  if (!result.affectedRows) throw new HttpError(404, 'Không tìm thấy tài liệu.');
}

export async function replaceDocumentFile(user, documentId, { originalName, filePath, fileSize, sha256 }) {
  const extension = originalName.toLowerCase().split('.').at(-1);
  const types = { pdf: 'PDF', docx: 'DOCX', pptx: 'PPTX' };
  if (!types[extension]) throw new HttpError(415, 'Chỉ chấp nhận tệp PDF, DOCX hoặc PPTX.');
  const [result] = await pool.execute(
    `UPDATE tai_lieu
       SET ten_tep = ?, duong_dan_tep = ?, loai_tep = ?, kich_thuoc = ?, ma_bam = ?,
           trang_thai = 'CHO_XU_LY', thong_bao_loi = NULL, so_doan = 0
     WHERE id = ? AND nguoi_tai_len_id = ?`,
    [originalName.slice(0, 255), filePath, types[extension], fileSize, sha256, documentId, user.id]
  );
  if (!result.affectedRows) throw new HttpError(404, 'Không tìm thấy tài liệu.');
  await pool.execute(
    `INSERT INTO tac_vu_tai_lieu (tai_lieu_id, loai_tac_vu, trang_thai, mo_hinh_embedding, kich_thuoc_doan, do_chong_lap, nguoi_kich_hoat_id, bat_dau_luc)
     VALUES (?, 'LAP_LAI', 'DANG_CHAY', 'gemini-file-search', 900, 120, ?, NOW())`,
    [documentId, user.id]
  );
}

export async function removeDocument(user, documentId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT id FROM tai_lieu WHERE id = ? AND nguoi_tai_len_id = ? FOR UPDATE',
      [documentId, user.id]
    );
    if (!rows.length) throw new HttpError(404, 'Không tìm thấy tài liệu.');
    await connection.execute(
      'UPDATE cau_hoi SET tai_lieu_nguon_id = NULL, doan_nguon_id = NULL WHERE tai_lieu_nguon_id = ? AND nguoi_tao_id = ?',
      [documentId, user.id]
    );
    await connection.execute(
      'UPDATE yeu_cau_sinh_cau_hoi SET tai_lieu_id = NULL WHERE tai_lieu_id = ? AND nguoi_yeu_cau_id = ?',
      [documentId, user.id]
    );
    await connection.execute('DELETE FROM trich_dan WHERE tai_lieu_id = ?', [documentId]);
    await connection.execute('DELETE FROM doan_tai_lieu WHERE tai_lieu_id = ?', [documentId]);
    await connection.execute(
      `INSERT INTO tac_vu_tai_lieu (tai_lieu_id, loai_tac_vu, trang_thai, nguoi_kich_hoat_id, bat_dau_luc, ket_thuc_luc)
       VALUES (?, 'XOA_CHI_MUC', 'HOAN_TAT', ?, NOW(), NOW())`,
      [documentId, user.id]
    );
    await connection.execute('UPDATE tai_lieu SET ngay_xoa = NOW() WHERE id = ?', [documentId]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function documents(user, { subjectId = null, topicId = null, status = null } = {}) {
  const dbStatus = status
    ? { cho_xu_ly: 'CHO_XU_LY', dang_xu_ly: 'DANG_XU_LY', hoan_tat: 'DA_LAP_CHI_MUC', loi: 'LOI' }[status] || status
    : null;
  const [rows] = await pool.execute(
    `SELECT t.id, t.mon_hoc_id AS mon_id, m.ten AS subject_name,
        t.chu_de_id AS topic_id, COALESCE(c.ten, 'Chưa phân loại chủ đề') AS topic_name,
        t.tieu_de AS ten_tai_lieu, t.ten_tep AS ten_file_goc,
        LOWER(t.loai_tep) AS loai_file, t.kich_thuoc AS kich_thuoc_bytes,
        CASE t.trang_thai
          WHEN 'CHO_XU_LY' THEN 'cho_xu_ly'
          WHEN 'DANG_XU_LY' THEN 'dang_xu_ly'
          WHEN 'DA_LAP_CHI_MUC' THEN 'hoan_tat'
          WHEN 'LOI' THEN 'loi'
          ELSE 'da_tai_len'
        END AS trang_thai_xu_ly,
        t.thong_bao_loi AS loi_xu_ly,
        t.tong_so_trang AS so_trang_slide,
        t.ngay_tai_len AS uploaded_at,
        t.ngay_lap_chi_muc AS indexed_at,
        (SELECT COUNT(*) FROM doan_tai_lieu d WHERE d.tai_lieu_id = t.id) AS chunk_count
      FROM tai_lieu t
      JOIN mon_hoc m ON m.id = t.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = t.chu_de_id
      WHERE t.nguoi_tai_len_id = ?
        AND t.ngay_xoa IS NULL
        AND (? IS NULL OR t.mon_hoc_id = ?)
        AND (? IS NULL OR t.chu_de_id = ?)
        AND (? IS NULL OR t.trang_thai = ?)
      ORDER BY t.ngay_tai_len DESC
      LIMIT 200`,
    [user.id, subjectId, subjectId, topicId, topicId, dbStatus, dbStatus]
  );
  return rows;
}

export async function documentChunks(user, documentId) {
  const doc = await getTeacherDocumentForAction(user, documentId);
  if (!doc) throw new HttpError(404, 'Không tìm thấy tài liệu.');
  const [chunks] = await pool.execute(
    `SELECT id, thu_tu_doan AS chunk_index, so_trang AS page, tieu_de_muc AS section_title,
        noi_dung AS text, so_token AS tokens, ngay_tao AS created_at
      FROM doan_tai_lieu
      WHERE tai_lieu_id = ?
      ORDER BY thu_tu_doan ASC`,
    [documentId]
  );
  const [tasks] = await pool.execute(
    `SELECT id, loai_tac_vu AS task_type, trang_thai AS status, mo_hinh_embedding AS model,
        kich_thuoc_doan AS chunk_size, do_chong_lap AS overlap, thong_bao_loi AS error,
        ngay_tao AS created_at, ket_thuc_luc AS finished_at
      FROM tac_vu_tai_lieu
      WHERE tai_lieu_id = ?
      ORDER BY id DESC
      LIMIT 10`,
    [documentId]
  );
  return { document: doc, chunks, tasks };
}

export async function getTeacherDocument(teacherId, documentId) {
  const [rows] = await pool.execute(
    `SELECT t.id, t.mon_hoc_id AS mon_id, m.ten AS subject_name,
        t.chu_de_id AS topic_id, c.ten AS topic_name,
        t.tieu_de AS ten_tai_lieu
      FROM tai_lieu t
      JOIN mon_hoc m ON m.id = t.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = t.chu_de_id
      WHERE t.id = ? AND t.nguoi_tai_len_id = ? AND t.trang_thai = 'DA_LAP_CHI_MUC' AND t.ngay_xoa IS NULL
      LIMIT 1`,
    [documentId, teacherId]
  );
  return rows[0] || null;
}

export async function getSourcePassagesForGeneration({ user, subjectId, topicId = null, documentId = null }) {
  const [chunks] = await pool.execute(
    `SELECT d.id AS chunk_id, d.tai_lieu_id AS document_id, d.so_trang AS page,
        d.tieu_de_muc AS section_title, d.noi_dung AS text,
        t.tieu_de AS document_title, t.chu_de_id AS topic_id, c.ten AS topic_name
      FROM doan_tai_lieu d
      JOIN tai_lieu t ON t.id = d.tai_lieu_id
      LEFT JOIN chu_de c ON c.id = t.chu_de_id
      WHERE t.nguoi_tai_len_id = ?
        AND t.mon_hoc_id = ?
        AND t.ngay_xoa IS NULL
        AND (? IS NULL OR t.id = ?)
        AND (? IS NULL OR t.chu_de_id = ?)
      ORDER BY d.tai_lieu_id DESC, d.thu_tu_doan ASC
      LIMIT 30`,
    [user.id, subjectId, documentId, documentId, topicId, topicId]
  );
  if (chunks.length) return chunks;

  const [contents] = await pool.execute(
    `SELECT NULL AS chunk_id, NULL AS document_id, 1 AS page,
        n.tieu_de AS section_title, n.noi_dung AS text,
        n.tieu_de AS document_title, n.chu_de_id AS topic_id, c.ten AS topic_name
      FROM noi_dung_on_tap n
      LEFT JOIN chu_de c ON c.id = n.chu_de_id
      WHERE n.nguoi_tao_id = ?
        AND n.mon_hoc_id = ?
        AND n.ngay_xoa IS NULL
        AND (? IS NULL OR n.chu_de_id = ?)
      ORDER BY n.ngay_cap_nhat DESC
      LIMIT 10`,
    [user.id, subjectId, topicId, topicId]
  );
  return contents;
}

export async function createAIDrafts({ teacherId, subjectId, topicId = null, documentId = null, difficulty = 2, questions, model = 'gemini-file-search' }) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const diffCode = ['DE', 'TRUNG_BINH', 'KHO'][Math.min(3, Math.max(1, Number(difficulty) || 2)) - 1];
    const [genReq] = await connection.execute(
      `INSERT INTO yeu_cau_sinh_cau_hoi
        (nguoi_yeu_cau_id, mon_hoc_id, chu_de_id, tai_lieu_id, so_luong, do_kho, muc_dich, trang_thai, mo_hinh_llm)
        VALUES (?, ?, ?, ?, ?, ?, 'GV_SINH_NHAP', 'HOAN_TAT', ?)`,
      [teacherId, subjectId, topicId || null, documentId || null, questions.length, diffCode, model]
    );
    const draftIds = [];
    for (const question of questions) {
      const qDiff = ['DE', 'TRUNG_BINH', 'KHO'][Math.min(3, Math.max(1, Number(question.difficulty || difficulty) || 2)) - 1];
      const [created] = await connection.execute(
        `INSERT INTO cau_hoi
          (mon_hoc_id, chu_de_id, noi_dung, giai_thich, do_kho, nguon_goc, trang_thai, pham_vi,
           yeu_cau_sinh_id, doan_nguon_id, tai_lieu_nguon_id, trang_nguon, nguoi_tao_id)
          VALUES (?, ?, ?, ?, ?, 'AI', 'NHAP', 'CONG_KHAI', ?, ?, ?, ?, ?)`,
        [
          subjectId,
          question.topicId || topicId || null,
          question.content.slice(0, 65535),
          question.explanation || null,
          qDiff,
          genReq.insertId,
          question.chunkId || null,
          question.documentId || documentId || null,
          question.page || null,
          teacherId
        ]
      );
      const answers = question.answers.map((answer, index) => [
        created.insertId,
        String(answer.text).slice(0, 65535),
        String(answer.key || String.fromCharCode(65 + index)).slice(0, 1),
        answer.correct ? 1 : 0,
        index
      ]);
      await connection.query(
        'INSERT INTO dap_an (cau_hoi_id, noi_dung, nhan, la_dap_an_dung, thu_tu) VALUES ?',
        [answers]
      );
      draftIds.push(created.insertId);
    }
    await connection.commit();
    return draftIds;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function listAIDrafts(user, { subjectId = null, status = 'all' } = {}) {
  const statusMap = { cho_duyet: 'NHAP', da_duyet: 'DA_DANG', tu_choi: 'TU_CHOI' };
  const dbStatus = status && status !== 'all' ? statusMap[status] || null : null;
  const [rows] = await pool.execute(
    `SELECT q.id, q.mon_hoc_id AS mon_id, m.ten AS subject_name,
        q.chu_de_id AS topic_id, COALESCE(c.ten, 'Chủ đề chung') AS topic_name,
        q.tai_lieu_nguon_id AS tai_lieu_id, t.tieu_de AS source_title,
        q.trang_nguon AS source_page, q.doan_nguon_id AS chunk_id,
        LEFT(d.noi_dung, 280) AS chunk_excerpt,
        q.noi_dung,
        CASE q.do_kho WHEN 'DE' THEN 1 WHEN 'KHO' THEN 3 ELSE 2 END AS do_kho,
        CASE q.trang_thai
          WHEN 'NHAP' THEN 'cho_duyet'
          WHEN 'DA_DANG' THEN 'da_duyet'
          ELSE 'tu_choi'
        END AS trang_thai,
        q.giai_thich, q.ngay_tao AS created_at,
        (SELECT dc.ghi_chu FROM duyet_cau_hoi dc WHERE dc.cau_hoi_id = q.id ORDER BY dc.id DESC LIMIT 1) AS review_note,
        JSON_ARRAYAGG(
          JSON_OBJECT(
            'id', a.id,
            'text', a.noi_dung,
            'key', a.nhan,
            'correct', a.la_dap_an_dung = 1,
            'order', a.thu_tu
          )
        ) AS answers
      FROM cau_hoi q
      JOIN mon_hoc m ON m.id = q.mon_hoc_id
      LEFT JOIN chu_de c ON c.id = q.chu_de_id
      LEFT JOIN tai_lieu t ON t.id = q.tai_lieu_nguon_id
      LEFT JOIN doan_tai_lieu d ON d.id = q.doan_nguon_id
      LEFT JOIN dap_an a ON a.cau_hoi_id = q.id
      WHERE q.nguoi_tao_id = ?
        AND q.ngay_xoa IS NULL
        AND q.nguon_goc = 'AI'
        AND (? IS NULL OR q.mon_hoc_id = ?)
        AND (? IS NULL OR q.trang_thai = ?)
      GROUP BY q.id
      ORDER BY FIELD(q.trang_thai, 'NHAP', 'DA_DANG', 'TU_CHOI'), q.ngay_tao DESC
      LIMIT 200`,
    [user.id, subjectId, subjectId, dbStatus, dbStatus]
  );

  return rows.map((row) => ({
    ...row,
    answers: Array.isArray(row.answers)
      ? row.answers.filter((a) => a && a.text !== null).sort((x, y) => (x.order ?? 0) - (y.order ?? 0))
      : []
  }));
}

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate } from '../middleware/teacherAuth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { HttpError } from '../shared/httpError.js';
import { env } from '../config/env.js';
import { getActiveAiConfigSafe } from '../services/geminiIndexer.js';
import Recommendation from '../models/Recommendation.js';
import { buildRecommendations } from '../utils/recommend.js';

const router = Router();
router.use(authenticate);

const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});

const generateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});

const AI_TIMEOUT = 300000;

// =====================================================
// 1. KIỂM TRA QUYỀN TRUY CẬP MÔN HỌC
// =====================================================
async function canReadSubject(user, subjectId) {
  if (!['student', 'teacher'].includes(user.role)) return false;
  const sql = user.role === 'teacher'
    ? `SELECT 1 FROM lop_mon_hoc WHERE giang_vien_id = ? AND mon_hoc_id = ? LIMIT 1`
    : `SELECT 1
         FROM lop_sinh_vien sv
         JOIN lop_mon_hoc lmh ON lmh.lop_id = sv.lop_id
        WHERE sv.sinh_vien_id = ? AND lmh.mon_hoc_id = ?
        LIMIT 1`;
  const [rows] = await pool.execute(sql, [user.id, subjectId]);
  return rows.length > 0;
}

async function requireSubject(user, subjectId) {
  if (!(await canReadSubject(user, subjectId))) {
    throw new HttpError(403, 'Bạn không có quyền truy cập tài liệu của môn học này.');
  }
}

// =====================================================
// 2. GỌI GEMINI AI SERVICE
// =====================================================
async function aiPost(endpoint, payload, timeoutMs = AI_TIMEOUT) {
  if (!env.AI_INTERNAL_API_KEY) {
    throw new HttpError(503, 'Chưa cấu hình AI_INTERNAL_API_KEY trong backend/.env');
  }

  const startedAt = Date.now();
  const url = `${env.AI_SERVICE_URL.replace(/\/$/, '')}${endpoint}`;
  console.log(`[GeminiRAG] Bắt đầu ${endpoint}, timeout=${timeoutMs}ms`);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-API-Key': env.AI_INTERNAL_API_KEY,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const elapsedMs = Date.now() - startedAt;
    console.log(`[GeminiRAG] ${endpoint}: HTTP ${response.status} sau ${Math.round(elapsedMs / 1000)}s`);

    let body;
    try {
      body = await response.json();
    } catch {
      throw new HttpError(502, 'AI Service trả về dữ liệu JSON không hợp lệ.');
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new HttpError(
          502,
          'AI Service từ chối khóa nội bộ. Kiểm tra AI_INTERNAL_API_KEY và BACKEND_API_KEY.'
        );
      }

      const message = typeof body.detail === 'string'
        ? body.detail
        : typeof body.message === 'string'
          ? body.message
          : 'Gemini AI Service trả về lỗi.';

      if (response.status === 429) throw new HttpError(429, message);
      if (response.status === 503) throw new HttpError(503, message);
      if (response.status === 504) throw new HttpError(504, message);

      const status = [400, 404, 409, 413, 415, 422].includes(response.status)
        ? response.status
        : 502;
      throw new HttpError(status, message);
    }

    return { body, elapsedMs };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const elapsed = Math.round((Date.now() - startedAt) / 1000);
    const isTimeout =
      err?.name === 'TimeoutError' ||
      err?.name === 'AbortError' ||
      /timeout|timed out/i.test(err?.message || '');

    if (isTimeout) {
      throw new HttpError(
        504,
        `AI Service không phản hồi sau ${elapsed} giây. Hãy kiểm tra terminal Python để xem lỗi Gemini.`
      );
    }
    throw new HttpError(503, 'Không thể kết nối AI Service Python. Kiểm tra server Python tại cổng 8000.');
  }
}

// =====================================================
// 3. PHÂN LOẠI Ý ĐỊNH & CÔNG CỤ AGENT
// =====================================================
function detectAgentIntent(question, explainContext = null) {
  if (explainContext) return 'GIAI_THICH_DAP_AN';
  const q = question.toLowerCase();
  if (/kế hoạch ôn|lộ trình ôn|lập kế hoạch|ôn tập trong \d|kế hoạch học|chiến lược ôn/.test(q)) {
    return 'KE_HOACH_ON_TAP';
  }
  if (/kết quả học|điểm của (mình|em|tôi)|yếu (phần|chương|chủ đề)|hay làm sai|hay sai|độ thành thạo|tiến độ học|nắm vững chưa/.test(q)) {
    return 'KET_QUA_HOC_TAP';
  }
  return 'KIEN_THUC';
}

async function buildStudentLearningContext(studentId, subjectId) {
  const t0 = Date.now();
  const events = await Recommendation.loadEvents(studentId);
  const subjectEvents = events.filter((e) => Number(e.mon_id) === Number(subjectId));
  const chapters = await Recommendation.chaptersOfSubjects([Number(subjectId)]);
  const rec = buildRecommendations(subjectEvents, { chuongChuaOn: chapters });

  const lines = [];
  if (!rec.coDuLieu) {
    lines.push('Sinh viên chưa có lượt nộp bài ôn tập nào ở môn học này.');
    if (chapters.length) {
      lines.push('Danh sách các chủ đề của môn học hiện có câu hỏi để bắt đầu luyện:');
      chapters.slice(0, 8).forEach((c) => lines.push(`- ${c.ten_chuong} (${c.so_cau} câu)`));
    }
  } else {
    lines.push(
      `Tổng quan môn học của sinh viên: Đã trả lời ${rec.tongQuan.soLuotTraLoi} lượt câu hỏi, tỷ lệ đúng chung ${rec.tongQuan.tiLeDung}%.`
    );
    const weak = rec.nhom.filter((g) => g.trang_thai === 'yeu');
    const medium = rec.nhom.filter((g) => g.trang_thai === 'kha');
    const strong = rec.nhom.filter((g) => g.trang_thai === 'vung');
    if (weak.length) {
      lines.push('Các chủ đề ĐANG YẾU (<60%, cần ưu tiên củng cố): ' + weak.map((g) => `${g.ten_chuong} (thành thạo ${g.do_thanh_thao}%, đúng ${g.so_dung}/${g.so_luot})`).join('; '));
    }
    if (medium.length) {
      lines.push('Các chủ đề MỨC KHÁ (60-79%): ' + medium.map((g) => `${g.ten_chuong} (${g.do_thanh_thao}%)`).join('; '));
    }
    if (strong.length) {
      lines.push('Các chủ đề ĐÃ VỮNG (>=80%): ' + strong.map((g) => `${g.ten_chuong} (${g.do_thanh_thao}%)`).join('; '));
    }
    if (rec.cauSai.length) {
      lines.push(`Hiện có ${rec.cauSai.length} câu hỏi sinh viên làm sai ở lần gần nhất, tiêu biểu:`);
      rec.cauSai.slice(0, 5).forEach((c, idx) => {
        lines.push(`  ${idx + 1}. [${c.ten_chuong}] "${c.nd}" (sai ${c.so_lan_sai}/${c.so_lan_lam} lần)`);
      });
    }
  }

  return {
    text: lines.join('\n'),
    rec,
    chapters,
    elapsedMs: Date.now() - t0,
  };
}

async function upsertStudentStudyPlan(studentId, subjectId, rec, chapters) {
  const t0 = Date.now();
  const targets = [];
  for (const g of rec.nhom) {
    if (g.chuong_id && (g.trang_thai === 'yeu' || g.trang_thai === 'kha' || g.trang_thai === 'chua_du_du_lieu')) {
      targets.push({
        chuDeId: g.chuong_id,
        moTa: `Ôn tập củng cố "${g.ten_chuong}" (độ thành thạo hiện tại: ${g.do_thanh_thao}%)`,
      });
    }
  }
  const existingIds = new Set(targets.map((t) => t.chuDeId));
  for (const c of chapters) {
    if (!existingIds.has(c.id) && targets.length < 5) {
      targets.push({
        chuDeId: c.id,
        moTa: `Học và luyện bộ ${c.so_cau} câu hỏi chủ đề "${c.ten_chuong}"`,
      });
    }
  }

  if (!targets.length) return { planId: null, itemCount: 0, elapsedMs: Date.now() - t0 };

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `UPDATE ke_hoach_on_tap SET trang_thai = 'HUY'
        WHERE sinh_vien_id = ? AND mon_hoc_id = ? AND trang_thai = 'DANG_THUC_HIEN'`,
      [studentId, subjectId]
    );
    const [planRes] = await conn.execute(
      `INSERT INTO ke_hoach_on_tap (sinh_vien_id, mon_hoc_id, tieu_de, trang_thai)
       VALUES (?, ?, 'Kế hoạch ôn tập cá nhân hóa do AI Agent đề xuất', 'DANG_THUC_HIEN')`,
      [studentId, subjectId]
    );
    const planId = planRes.insertId;
    const values = targets.slice(0, 6).map((t, i) => {
      const targetDate = new Date(Date.now() + (i + 1) * 86400000).toISOString().slice(0, 10);
      return [planId, t.chuDeId, t.moTa.slice(0, 500), targetDate, 0];
    });
    await conn.query(
      `INSERT INTO ke_hoach_on_tap_muc (ke_hoach_id, chu_de_id, mo_ta, ngay_muc_tieu, da_hoan_thanh) VALUES ?`,
      [values]
    );
    await conn.commit();
    return { planId, itemCount: values.length, elapsedMs: Date.now() - t0 };
  } catch {
    await conn.rollback();
    return { planId: null, itemCount: 0, elapsedMs: Date.now() - t0 };
  } finally {
    conn.release();
  }
}

async function enrichCitationsFromMySQL(rawCitations = [], questionText = '') {
  if (!Array.isArray(rawCitations) || !rawCitations.length) return [];
  const docIds = [...new Set(rawCitations.map((c) => Number(c.documentId)).filter((n) => Number.isInteger(n) && n > 0))];
  if (!docIds.length) return rawCitations;

  const [chunks] = await pool.query(
    `SELECT d.id, d.tai_lieu_id, d.so_trang, d.noi_dung, t.tieu_de, t.chu_de_id
       FROM doan_tai_lieu d
       JOIN tai_lieu t ON t.id = d.tai_lieu_id
      WHERE d.tai_lieu_id IN (?)
      ORDER BY d.thu_tu_doan ASC`,
    [docIds]
  ).catch(() => [[]]);

  const byDoc = new Map();
  for (const ch of chunks) {
    if (!byDoc.has(ch.tai_lieu_id)) byDoc.set(ch.tai_lieu_id, []);
    byDoc.get(ch.tai_lieu_id).push(ch);
  }

  return rawCitations.map((c) => {
    const docId = Number(c.documentId);
    const candidates = byDoc.get(docId) || [];
    if (!candidates.length) return c;

    const basis = String(c.snippet || questionText || '').toLowerCase();
    const tokens = basis.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4).slice(0, 16);
    let best = candidates[0];
    let bestScore = -1;
    for (const ch of candidates) {
      const hay = String(ch.noi_dung || '').toLowerCase();
      const score = tokens.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0);
      if (score > bestScore) {
        bestScore = score;
        best = ch;
      }
    }

    return {
      ...c,
      title: best?.tieu_de || c.title,
      chunkId: best?.id || null,
      topicId: best?.chu_de_id || null,
      page: c.page || best?.so_trang || 1,
      snippet: c.snippet || (best?.noi_dung ? String(best.noi_dung).slice(0, 220) : null),
    };
  });
}

async function inferTopicId(subjectId, questionText, enrichedCitations = [], questionId = null) {
  if (questionId) {
    const [qRows] = await pool.execute('SELECT chu_de_id FROM cau_hoi WHERE id = ? LIMIT 1', [questionId]).catch(() => [[]]);
    if (qRows[0]?.chu_de_id) return qRows[0].chu_de_id;
  }
  const citedTopic = enrichedCitations.find((c) => c.topicId)?.topicId;
  if (citedTopic) return citedTopic;

  const [topics] = await pool.execute(
    'SELECT id, ten FROM chu_de WHERE mon_hoc_id = ? ORDER BY thu_tu ASC',
    [subjectId]
  ).catch(() => [[]]);
  if (!topics.length) return null;

  const lowerQ = questionText.toLowerCase();
  for (const t of topics) {
    const words = String(t.ten || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4);
    if (words.some((w) => lowerQ.includes(w))) return t.id;
  }
  return topics[0].id;
}

async function getOrCreateConversation(conn, { userId, subjectId, purpose = 'HOI_DAP', questionId = null, attemptId = null, title = null }) {
  if (purpose === 'HOI_DAP') {
    const [existing] = await conn.execute(
      `SELECT id FROM cuoc_hoi_thoai
        WHERE nguoi_dung_id = ? AND mon_hoc_id = ? AND muc_dich = 'HOI_DAP' AND ngay_xoa IS NULL
        ORDER BY ngay_cap_nhat DESC, id DESC LIMIT 1`,
      [userId, subjectId]
    );
    if (existing.length) return existing[0].id;
  }

  let validQId = null;
  if (questionId) {
    const [qr] = await conn.execute('SELECT id FROM cau_hoi WHERE id = ? LIMIT 1', [questionId]);
    if (qr.length) validQId = questionId;
  }
  let validAttemptId = null;
  if (attemptId) {
    const [ar] = await conn.execute('SELECT id FROM bai_on_tap WHERE id = ? LIMIT 1', [attemptId]);
    if (ar.length) validAttemptId = attemptId;
  }

  const [created] = await conn.execute(
    `INSERT INTO cuoc_hoi_thoai (nguoi_dung_id, mon_hoc_id, muc_dich, cau_hoi_ngu_canh_id, bai_on_tap_ngu_canh_id, tieu_de)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, subjectId, purpose, validQId, validAttemptId, (title || 'Hội thoại học tập AI').slice(0, 200)]
  );
  return created.insertId;
}

async function persistChatAndAgentRun({
  userId,
  subjectId,
  topicId,
  intent,
  purpose,
  questionId,
  attemptId,
  userQuestion,
  aiAnswer,
  grounded,
  modelName,
  configId,
  totalMs,
  errorMsg = null,
  citations = [],
  toolSteps = [],
}) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const convId = await getOrCreateConversation(conn, {
      userId,
      subjectId,
      purpose,
      questionId,
      attemptId,
      title: userQuestion.slice(0, 120),
    });

    await conn.execute('UPDATE cuoc_hoi_thoai SET ngay_cap_nhat = NOW() WHERE id = ?', [convId]);

    const [userMsg] = await conn.execute(
      `INSERT INTO tin_nhan (cuoc_hoi_thoai_id, vai_tro, noi_dung, trang_thai)
       VALUES (?, 'NGUOI_DUNG', ?, 'HOAN_TAT')`,
      [convId, userQuestion]
    );

    let aiMsgId = null;
    if (aiAnswer) {
      const [aiMsg] = await conn.execute(
        `INSERT INTO tin_nhan (cuoc_hoi_thoai_id, vai_tro, noi_dung, trang_thai, co_can_cu, mo_hinh_llm)
         VALUES (?, 'TRO_LY', ?, ?, ?, ?)`,
        [convId, aiAnswer, errorMsg ? 'LOI' : 'HOAN_TAT', grounded === null ? null : (grounded ? 1 : 0), modelName]
      );
      aiMsgId = aiMsg.insertId;

      for (let i = 0; i < citations.length; i++) {
        const c = citations[i];
        if (!c.documentId) continue;
        await conn.execute(
          `INSERT INTO trich_dan (tin_nhan_id, doan_id, tai_lieu_id, so_trang, thu_hang, diem_xep_hang_lai)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [aiMsgId, c.chunkId || null, c.documentId, c.page || null, i + 1, null]
        ).catch(() => {});
      }
    }

    const [runRes] = await conn.execute(
      `INSERT INTO luot_chay_agent
         (tin_nhan_hoi_id, tin_nhan_tra_loi_id, nguoi_dung_id, mon_hoc_id, chu_de_id,
          y_dinh, cau_hinh_id, trang_thai, tong_so_buoc, ms_token_dau, ms_tong, thong_bao_loi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userMsg.insertId,
        aiMsgId,
        userId,
        subjectId,
        topicId || null,
        intent,
        configId || null,
        errorMsg ? 'LOI' : 'THANH_CONG',
        Math.max(1, toolSteps.length),
        totalMs ? Math.min(totalMs, Math.round(totalMs * 0.45)) : null,
        totalMs || null,
        errorMsg,
      ]
    );

    for (let i = 0; i < toolSteps.length; i++) {
      const s = toolSteps[i];
      await conn.execute(
        `INSERT INTO luot_goi_cong_cu
           (luot_chay_id, buoc, ten_cong_cu, du_lieu_vao, tom_tat_ket_qua, trang_thai, ms_xu_ly, thong_bao_loi)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          runRes.insertId,
          i + 1,
          s.tool,
          JSON.stringify(s.input || {}),
          s.summary ? String(s.summary).slice(0, 2000) : null,
          s.ok === false ? 'LOI' : 'THANH_CONG',
          s.ms ?? 0,
          s.error || null,
        ]
      );
    }

    await conn.commit();
    return { conversationId: convId, runId: runRes.insertId };
  } catch (err) {
    await conn.rollback();
    console.error('[GeminiRAG] Không ghi được log hội thoại/Agent:', err.message);
    return { conversationId: null, runId: null };
  } finally {
    conn.release();
  }
}

// =====================================================
// 4. DANH SÁCH MÔN HỌC & TÀI LIỆU
// =====================================================
router.get(
  '/subjects',
  asyncHandler(async (req, res) => {
    if (!['teacher', 'student'].includes(req.user.role)) {
      throw new HttpError(403, 'Không có quyền sử dụng tính năng này.');
    }
    const sql = req.user.role === 'teacher'
      ? `SELECT DISTINCT mh.id, mh.ten AS name
           FROM mon_hoc mh
           JOIN lop_mon_hoc lmh ON lmh.mon_hoc_id = mh.id
          WHERE lmh.giang_vien_id = ?
          ORDER BY mh.ten`
      : `SELECT DISTINCT mh.id, mh.ten AS name
           FROM mon_hoc mh
           JOIN lop_mon_hoc lmh ON lmh.mon_hoc_id = mh.id
           JOIN lop_sinh_vien sv ON sv.lop_id = lmh.lop_id
          WHERE sv.sinh_vien_id = ?
          ORDER BY mh.ten`;

    const [rows] = await pool.execute(sql, [req.user.id]);
    res.json({ items: rows });
  })
);

router.get(
  '/documents',
  asyncHandler(async (req, res) => {
    const subjectId = z.coerce.number().int().positive().parse(req.query.subjectId);
    await requireSubject(req.user, subjectId);

    const [docs] = await pool.execute(
      `SELECT t.id, t.tieu_de AS title, t.chu_de_id AS topicId, c.ten AS topicName,
              t.tong_so_trang AS pageCount, t.so_doan AS chunkCount
         FROM tai_lieu t
         LEFT JOIN chu_de c ON c.id = t.chu_de_id
        WHERE t.mon_hoc_id = ?
          AND t.trang_thai = 'DA_LAP_CHI_MUC'
          AND t.ngay_xoa IS NULL
        ORDER BY t.ngay_lap_chi_muc DESC, t.id DESC`,
      [subjectId]
    );
    res.json({ items: docs });
  })
);

// =====================================================
// 5. LỊCH SỬ HỘI THOẠI THEO MÔN HỌC
// =====================================================
router.get(
  '/history',
  asyncHandler(async (req, res) => {
    const subjectId = z.coerce.number().int().positive().parse(req.query.subjectId);
    await requireSubject(req.user, subjectId);

    const [convs] = await pool.execute(
      `SELECT id, tieu_de AS title, ngay_cap_nhat AS updatedAt
         FROM cuoc_hoi_thoai
        WHERE nguoi_dung_id = ? AND mon_hoc_id = ? AND muc_dich = 'HOI_DAP' AND ngay_xoa IS NULL
        ORDER BY ngay_cap_nhat DESC, id DESC
        LIMIT 1`,
      [req.user.id, subjectId]
    );

    if (!convs.length) {
      return res.json({ conversationId: null, messages: [] });
    }

    const convId = convs[0].id;
    const [msgs] = await pool.execute(
      `SELECT id, vai_tro AS role, noi_dung AS text, co_can_cu AS grounded, ngay_tao AS createdAt
         FROM tin_nhan
        WHERE cuoc_hoi_thoai_id = ? AND trang_thai = 'HOAN_TAT'
        ORDER BY id ASC
        LIMIT 40`,
      [convId]
    );

    const msgIds = msgs.filter((m) => m.role === 'TRO_LY').map((m) => m.id);
    const citationMap = new Map();
    if (msgIds.length) {
      const [cites] = await pool.query(
        `SELECT td.tin_nhan_id, td.tai_lieu_id AS documentId, t.tieu_de AS title,
                td.so_trang AS page, LEFT(d.noi_dung, 220) AS snippet
           FROM trich_dan td
           JOIN tai_lieu t ON t.id = td.tai_lieu_id
           LEFT JOIN doan_tai_lieu d ON d.id = td.doan_id
          WHERE td.tin_nhan_id IN (?)
          ORDER BY td.thu_hang ASC`,
        [msgIds]
      );
      for (const c of cites) {
        if (!citationMap.has(c.tin_nhan_id)) citationMap.set(c.tin_nhan_id, []);
        citationMap.get(c.tin_nhan_id).push({
          documentId: c.documentId,
          title: c.title,
          page: c.page,
          snippet: c.snippet,
        });
      }
    }

    res.json({
      conversationId: convId,
      messages: msgs.map((m) => ({
        id: m.id,
        from: m.role === 'NGUOI_DUNG' ? 'user' : 'ai',
        text: m.text,
        grounded: m.grounded === null ? null : m.grounded === 1,
        citations: citationMap.get(m.id) || [],
        context: true,
      })),
    });
  })
);

router.delete(
  '/history',
  asyncHandler(async (req, res) => {
    const subjectId = z.coerce.number().int().positive().parse(req.query.subjectId);
    await requireSubject(req.user, subjectId);
    await pool.execute(
      `UPDATE cuoc_hoi_thoai SET ngay_xoa = NOW()
        WHERE nguoi_dung_id = ? AND mon_hoc_id = ? AND muc_dich = 'HOI_DAP' AND ngay_xoa IS NULL`,
      [req.user.id, subjectId]
    );
    res.json({ ok: true });
  })
);

// =====================================================
// 6. CHATBOX AI AGENT & GEMINI RAG
// =====================================================
const explainSchema = z.object({
  questionId: z.coerce.number().int().positive().optional().nullable(),
  attemptId: z.coerce.number().int().positive().optional().nullable(),
  questionText: z.string().trim().min(1).max(3000),
  options: z.array(z.string().max(1000)).max(8).optional(),
  chosenAnswer: z.string().max(1000).optional().nullable(),
  correctAnswer: z.string().max(1000).optional().nullable(),
  teacherExplanation: z.string().max(3000).optional().nullable(),
}).optional().nullable();

router.post(
  '/chat',
  chatLimiter,
  asyncHandler(async (req, res) => {
    const body = z.object({
      subjectId: z.coerce.number().int().positive(),
      documentIds: z.array(z.coerce.number().int().positive()).max(10).optional(),
      question: z.string().trim().min(2).max(4000),
      history: z.array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(4000),
        })
      ).max(8).default([]),
      explainContext: explainSchema,
    }).parse(req.body);

    await requireSubject(req.user, body.subjectId);

    const startedTotal = Date.now();
    const aiCfg = await getActiveAiConfigSafe();
    const intent = detectAgentIntent(body.question, body.explainContext);
    const toolSteps = [];
    const contextParts = [];

    // Bước công cụ 1: Nếu giải thích câu trắc nghiệm làm sai
    if (body.explainContext) {
      const ex = body.explainContext;
      const lines = [
        'Nhiệm vụ: Giải thích chi tiết câu hỏi trắc nghiệm dựa trên giáo trình học phần.',
        `Câu hỏi: ${ex.questionText}`,
      ];
      if (ex.options?.length) lines.push(`Các phương án: ${ex.options.join(' | ')}`);
      lines.push(`Đáp án sinh viên đã chọn: ${ex.chosenAnswer || 'Bỏ trống (chưa chọn)'}`);
      if (ex.correctAnswer) lines.push(`Đáp án đúng của hệ thống: ${ex.correctAnswer}`);
      if (ex.teacherExplanation) lines.push(`Gợi ý giải thích của giảng viên: ${ex.teacherExplanation}`);
      lines.push('Hãy tra cứu giáo trình bằng File Search để phân tích rõ vì sao đáp án đúng là chính xác và vì sao phương án sinh viên chọn là chưa đúng.');
      contextParts.push(lines.join('\n'));
      toolSteps.push({
        tool: 'GIAI_THICH_DAP_AN',
        input: { questionId: ex.questionId || null, attemptId: ex.attemptId || null },
        summary: `Chuẩn bị ngữ cảnh giải thích câu hỏi #${ex.questionId || 'tự chọn'}`,
        ms: 5,
      });
    }

    // Bước công cụ 2: Nếu hỏi về kết quả học tập hoặc lập kế hoạch ôn tập cá nhân hóa
    if (req.user.role === 'student' && (intent === 'KET_QUA_HOC_TAP' || intent === 'KE_HOACH_ON_TAP')) {
      const statsOut = await buildStudentLearningContext(req.user.id, body.subjectId);
      contextParts.push(statsOut.text);
      toolSteps.push({
        tool: 'TRA_CUU_KET_QUA_HOC_TAP',
        input: { subjectId: body.subjectId },
        summary: statsOut.text.slice(0, 400),
        ms: statsOut.elapsedMs,
      });

      if (intent === 'KE_HOACH_ON_TAP') {
        const planOut = await upsertStudentStudyPlan(req.user.id, body.subjectId, statsOut.rec, statsOut.chapters);
        if (planOut.itemCount > 0) {
          contextParts.push(
            `Hệ thống đã lưu Kế hoạch ôn tập #${planOut.planId} gồm ${planOut.itemCount} chủ đề ưu tiên vào hồ sơ của sinh viên. Hãy trình bày lộ trình ôn tập từng bước theo từng ngày bám sát nội dung giáo trình.`
          );
        }
        toolSteps.push({
          tool: 'LAP_KE_HOACH',
          input: { subjectId: body.subjectId },
          summary: planOut.planId
            ? `Đã tạo kế hoạch ôn tập #${planOut.planId} (${planOut.itemCount} mục)`
            : 'Chưa có chủ đề phù hợp để lưu kế hoạch',
          ms: planOut.elapsedMs,
        });
      }
    }

    const purpose = body.explainContext
      ? 'HOI_DAP'
      : 'HOI_DAP';

    try {
      const { body: aiResult, elapsedMs } = await aiPost(
        '/chat',
        {
          subject_id: body.subjectId,
          document_ids: body.documentIds?.length ? body.documentIds : null,
          question: body.question,
          history: body.history,
          student_context: contextParts.length ? contextParts.join('\n\n') : null,
          intent,
          model: aiCfg?.moHinhLlm || null,
          temperature: aiCfg?.nhietDo ?? null,
          system_prompt: aiCfg?.promptHeThong || null,
        },
        AI_TIMEOUT
      );

      const enrichedCitations = await enrichCitationsFromMySQL(aiResult.citations || [], body.question);
      toolSteps.push({
        tool: 'TRA_CUU_TAI_LIEU',
        input: {
          subjectId: body.subjectId,
          documentIds: body.documentIds || 'all',
        },
        summary: `Truy xuất ${enrichedCitations.length} trích dẫn từ Gemini File Search (${aiResult.model})`,
        ms: elapsedMs,
      });

      const topicId = await inferTopicId(
        body.subjectId,
        body.question,
        enrichedCitations,
        body.explainContext?.questionId || null
      );

      const totalMs = Date.now() - startedTotal;
      const saved = await persistChatAndAgentRun({
        userId: req.user.id,
        subjectId: body.subjectId,
        topicId,
        intent,
        purpose,
        questionId: body.explainContext?.questionId || null,
        attemptId: body.explainContext?.attemptId || null,
        userQuestion: body.question,
        aiAnswer: aiResult.answer,
        grounded: aiResult.grounded ?? (enrichedCitations.length > 0),
        modelName: aiResult.model || aiCfg?.moHinhLlm || 'gemini-file-search',
        configId: aiCfg?.id || null,
        totalMs,
        citations: enrichedCitations,
        toolSteps,
      });

      res.json({
        ...aiResult,
        citations: enrichedCitations,
        intent,
        toolsUsed: toolSteps.map((t) => t.tool),
        conversationId: saved.conversationId,
      });
    } catch (err) {
      const totalMs = Date.now() - startedTotal;
      toolSteps.push({
        tool: 'TRA_CUU_TAI_LIEU',
        input: { subjectId: body.subjectId },
        ok: false,
        ms: totalMs,
        error: err.message,
      });
      await persistChatAndAgentRun({
        userId: req.user.id,
        subjectId: body.subjectId,
        topicId: null,
        intent,
        purpose,
        questionId: body.explainContext?.questionId || null,
        attemptId: body.explainContext?.attemptId || null,
        userQuestion: body.question,
        aiAnswer: null,
        grounded: null,
        modelName: aiCfg?.moHinhLlm || 'gemini-file-search',
        configId: aiCfg?.id || null,
        totalMs,
        errorMsg: err.message,
        toolSteps,
      });
      throw err;
    }
  })
);

// =====================================================
// 7. SINH VIÊN TẠO CÂU HỎI BẰNG GEMINI RAG
// =====================================================
router.post(
  '/generate-questions',
  generateLimiter,
  asyncHandler(async (req, res) => {
    if (req.user.role !== 'student') {
      throw new HttpError(403, 'Chức năng này dành cho sinh viên.');
    }

    const body = z.object({
      subjectId: z.coerce.number().int().positive(),
      documentId: z.coerce.number().int().positive(),
      count: z.coerce.number().int().min(1).max(20).default(5),
      difficulty: z.coerce.number().int().min(1).max(3).default(2),
    }).parse(req.body);

    await requireSubject(req.user, body.subjectId);

    const [docs] = await pool.execute(
      `SELECT id, tieu_de, chu_de_id
         FROM tai_lieu
        WHERE id = ? AND mon_hoc_id = ? AND trang_thai = 'DA_LAP_CHI_MUC' AND ngay_xoa IS NULL
        LIMIT 1`,
      [body.documentId, body.subjectId]
    );
    if (!docs.length) {
      throw new HttpError(404, 'Tài liệu không tồn tại hoặc chưa được lập chỉ mục.');
    }
    const doc = docs[0];
    const aiCfg = await getActiveAiConfigSafe();
    const diffCode = ['DE', 'TRUNG_BINH', 'KHO'][body.difficulty - 1];

    const [genReq] = await pool.execute(
      `INSERT INTO yeu_cau_sinh_cau_hoi
         (nguoi_yeu_cau_id, mon_hoc_id, chu_de_id, tai_lieu_id, so_luong, do_kho, muc_dich, trang_thai, mo_hinh_llm)
       VALUES (?, ?, ?, ?, ?, ?, 'SV_LUYEN_TAP', 'DANG_CHAY', ?)`,
      [req.user.id, body.subjectId, doc.chu_de_id || null, doc.id, body.count, diffCode, aiCfg?.moHinhLlm || 'gemini-file-search']
    );

    const startedTotal = Date.now();
    try {
      const { body: result, elapsedMs } = await aiPost(
        '/generate-questions',
        {
          subject_id: body.subjectId,
          document_id: body.documentId,
          count: body.count,
          difficulty: body.difficulty,
          max_length: 255,
          model: aiCfg?.moHinhLlm || null,
          temperature: aiCfg?.nhietDo ?? null,
        },
        AI_TIMEOUT
      );

      await pool.execute(
        `UPDATE yeu_cau_sinh_cau_hoi SET trang_thai = 'HOAN_TAT', mo_hinh_llm = ? WHERE id = ?`,
        [result.model || aiCfg?.moHinhLlm || 'gemini-file-search', genReq.insertId]
      );

      const enrichedCitations = await enrichCitationsFromMySQL(result.citations || [], doc.tieu_de);
      await persistChatAndAgentRun({
        userId: req.user.id,
        subjectId: body.subjectId,
        topicId: doc.chu_de_id || null,
        intent: 'SINH_CAU_HOI',
        purpose: 'LUYEN_TAP',
        questionId: null,
        attemptId: null,
        userQuestion: `Sinh ${body.count} câu hỏi trắc nghiệm từ tài liệu "${doc.tieu_de}" (độ khó ${body.difficulty})`,
        aiAnswer: `Đã sinh thành công ${(result.questions || []).length} câu hỏi trắc nghiệm để luyện tập cá nhân.`,
        grounded: true,
        modelName: result.model || aiCfg?.moHinhLlm || 'gemini-file-search',
        configId: aiCfg?.id || null,
        totalMs: Date.now() - startedTotal,
        citations: enrichedCitations,
        toolSteps: [
          {
            tool: 'SINH_CAU_HOI',
            input: { documentId: doc.id, count: body.count, difficulty: body.difficulty },
            summary: `Sinh ${(result.questions || []).length} câu hỏi từ "${doc.tieu_de}"`,
            ms: elapsedMs,
          },
        ],
      });

      res.json({ ...result, citations: enrichedCitations });
    } catch (err) {
      await pool.execute(
        `UPDATE yeu_cau_sinh_cau_hoi SET trang_thai = 'LOI' WHERE id = ?`,
        [genReq.insertId]
      ).catch(() => {});
      throw err;
    }
  })
);

export default router;

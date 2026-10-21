import { Router } from 'express';
import { pool } from '../../config/database.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { allowRoles, authenticate } from '../../middleware/authenticate.js';
import { z } from 'zod';
import { HttpError } from '../../shared/httpError.js';
import * as repository from './management.repository.js';
import multer from 'multer';
import path from 'node:path';
import { mkdir, readFile, unlink } from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import { env } from '../../config/env.js';

const uploadRoot = path.resolve(process.cwd(), 'uploads');
await mkdir(uploadRoot, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadRoot,
    filename: (_req, file, callback) =>
      callback(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
  }),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => callback(null, /\.(pdf|docx|pptx)$/i.test(file.originalname))
});

export const managementRouter = Router();
managementRouter.use(authenticate);
managementRouter.use(allowRoles('teacher'));

const parseId = (val) => z.coerce.number().int().positive().parse(val);

// =====================================================================
// 1. OVERVIEW & ANALYTICS (Chức năng 19)
// =====================================================================
managementRouter.get('/overview', asyncHandler(async (req, res) => {
  const analytics = await repository.teacherAnalytics(req.user);
  const { items: recentResults } = await repository.studentResults(req.user, {});
  res.json({
    stats: analytics.overview,
    recentResults: recentResults.slice(0, 5),
    topicErrors: analytics.topicErrors.slice(0, 4),
    role: 'teacher'
  });
}));

managementRouter.get('/analytics', asyncHandler(async (req, res) => {
  const subjectId = req.query.subjectId ? z.coerce.number().int().positive().parse(req.query.subjectId) : null;
  const classId = req.query.classId ? z.coerce.number().int().positive().parse(req.query.classId) : null;
  const from = typeof req.query.from === 'string' ? req.query.from : '';
  const to = typeof req.query.to === 'string' ? req.query.to : '';
  res.json({
    analytics: await repository.teacherAnalytics(req.user, { subjectId, classId, from, to })
  });
}));

// =====================================================================
// 2. TOPICS (Chủ đề học phần)
// =====================================================================
managementRouter.get('/topics', asyncHandler(async (req, res) => {
  const subjectId = req.query.subjectId ? z.coerce.number().int().positive().parse(req.query.subjectId) : null;
  res.json({ items: await repository.listTopics(req.user, subjectId) });
}));

managementRouter.post('/topics', asyncHandler(async (req, res) => {
  const body = z.object({
    subjectId: z.coerce.number().int().positive(),
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(2000).optional().nullable(),
    order: z.coerce.number().int().min(0).max(999).default(0)
  }).parse(req.body);
  res.status(201).json({ topic: await repository.createTopic({ user: req.user, ...body }) });
}));

// =====================================================================
// 3. LEARNING CONTENT (Chức năng 10, 11, 12, 13: Quản lý nội dung ôn tập)
// =====================================================================
managementRouter.get('/learning-content', asyncHandler(async (req, res) => {
  const subjectId = req.query.subjectId ? z.coerce.number().int().positive().parse(req.query.subjectId) : null;
  const topicId = req.query.topicId ? z.coerce.number().int().positive().parse(req.query.topicId) : null;
  const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : null;
  res.json({ items: await repository.learningContents(req.user, { subjectId, topicId, status }) });
}));

const learningContentSchema = z.object({
  subjectId: z.coerce.number().int().positive(),
  topic: z.string().trim().min(2).max(150),
  topicId: z.coerce.number().int().positive().optional().nullable(),
  title: z.string().trim().min(2).max(200),
  content: z.string().trim().min(1).max(50000),
  status: z.enum(['DA_DANG', 'NHAP']).default('DA_DANG'),
  questionIds: z.array(z.coerce.number().int().positive()).optional()
});

managementRouter.post('/learning-content', asyncHandler(async (req, res) => {
  const data = learningContentSchema.parse(req.body);
  res.status(201).json({ content: await repository.saveLearningContent({ user: req.user, ...data }) });
}));

managementRouter.patch('/learning-content/:id', asyncHandler(async (req, res) => {
  const contentId = parseId(req.params.id);
  const data = learningContentSchema.parse(req.body);
  res.json({
    content: await repository.saveLearningContent({
      user: req.user,
      id: contentId,
      ...data
    })
  });
}));

managementRouter.delete('/learning-content/:id', asyncHandler(async (req, res) => {
  await repository.deleteLearningContent(req.user, parseId(req.params.id));
  res.status(204).end();
}));

// =====================================================================
// 4. QUESTION BANK (Chức năng 6, 7, 8, 9: Quản lý câu hỏi)
// =====================================================================
managementRouter.get('/questions', asyncHandler(async (req, res) => {
  const subjectId = req.query.subjectId ? z.coerce.number().int().positive().parse(req.query.subjectId) : null;
  const topicId = req.query.topicId ? z.coerce.number().int().positive().parse(req.query.topicId) : null;
  const difficulty = req.query.difficulty ? z.coerce.number().int().min(1).max(3).parse(req.query.difficulty) : null;
  const source = typeof req.query.source === 'string' && req.query.source ? req.query.source : null;
  res.json({
    items: await repository.listQuestions(req.user, { subjectId, topicId, difficulty, source })
  });
}));

const questionSchema = z.object({
  subjectId: z.coerce.number().int().positive(),
  topicId: z.coerce.number().int().positive().optional().nullable(),
  topic: z.string().trim().max(150).optional().nullable(),
  content: z.string().trim().min(5).max(5000),
  explanation: z.string().trim().max(5000).optional().nullable(),
  difficulty: z.coerce.number().int().min(1).max(3),
  answers: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(5000),
        key: z.string().trim().max(1).optional(),
        correct: z.boolean()
      })
    )
    .min(2)
    .max(8)
}).refine((data) => data.answers.filter((answer) => answer.correct).length === 1, {
  message: 'Cần có đúng một đáp án chính xác.'
});

managementRouter.post('/questions', asyncHandler(async (req, res) => {
  const data = questionSchema.parse(req.body);
  res.status(201).json({ question: await repository.createQuestion({ user: req.user, ...data }) });
}));

managementRouter.patch('/questions/:id', asyncHandler(async (req, res) => {
  const questionId = parseId(req.params.id);
  const data = questionSchema.parse(req.body);
  res.json({
    question: await repository.updateQuestion({
      user: req.user,
      questionId,
      ...data
    })
  });
}));

managementRouter.delete('/questions/:id', asyncHandler(async (req, res) => {
  await repository.deleteQuestion({ user: req.user, questionId: parseId(req.params.id) });
  res.status(204).end();
}));

// =====================================================================
// 5. STUDENT RESULTS (Chức năng 14: Xem kết quả sinh viên)
// =====================================================================
managementRouter.get('/results', asyncHandler(async (req, res) => {
  const subjectId = req.query.subjectId ? z.coerce.number().int().positive().parse(req.query.subjectId) : null;
  const classId = req.query.classId ? z.coerce.number().int().positive().parse(req.query.classId) : null;
  const topicId = req.query.topicId ? z.coerce.number().int().positive().parse(req.query.topicId) : null;
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const from = typeof req.query.from === 'string' ? req.query.from : '';
  const to = typeof req.query.to === 'string' ? req.query.to : '';
  const data = await repository.studentResults(req.user, { subjectId, classId, topicId, q, from, to });
  res.json(data);
}));

managementRouter.get('/results/:id', asyncHandler(async (req, res) => {
  const attemptId = z.coerce.number().int().positive().parse(req.params.id);
  res.json(await repository.studentResultDetail(req.user, attemptId));
}));

// =====================================================================
// 6. DOCUMENTS & RAG INDEXING (Chức năng 15, 16)
// =====================================================================
async function sendDocumentToAI(document) {
  const absolutePath = path.resolve(process.cwd(), document.duong_dan_file);
  const fileBytes = await readFile(absolutePath).catch(() => null);
  if (!fileBytes) throw new HttpError(404, 'Không tìm thấy tệp gốc trên máy chủ.');

  const form = new FormData();
  form.append('file', new Blob([fileBytes]), document.ten_file_goc);
  form.append('subject_id', String(document.mon_id));
  form.append('document_id', String(document.id));
  form.append('title', document.ten_tai_lieu);

  let response;
  try {
    response = await fetch(`${env.AI_SERVICE_URL}/ingest`, {
      method: 'POST',
      headers: env.AI_INTERNAL_API_KEY ? { 'X-Internal-API-Key': env.AI_INTERNAL_API_KEY } : {},
      body: form,
      signal: AbortSignal.timeout(90000)
    });
  } catch (err) {
    throw new HttpError(503, `Không thể kết nối đến AI Service (${env.AI_SERVICE_URL}): ${err.message}`);
  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    const message = errorBody.detail || errorBody.error || `AI Service trả về mã lỗi ${response.status}`;
    throw new HttpError(response.status >= 500 ? 502 : response.status, `Lỗi xử lý tài liệu từ AI Service: ${message}`);
  }

  return response.json();
}

async function indexStoredDocument(document) {
  try {
    await pool.execute("UPDATE tai_lieu SET trang_thai = 'DANG_XU_LY', thong_bao_loi = NULL WHERE id = ?", [document.id]);
    const result = await sendDocumentToAI(document);
    await repository.updateDocumentResult(document.id, {
      status: 'hoan_tat',
      pageCount: result.page_count || 1,
      chunks: result.chunks || []
    });
  } catch (error) {
    await repository.updateDocumentResult(document.id, {
      status: 'loi',
      error: error.message
    }).catch(() => {});
  }
}

managementRouter.get('/documents', asyncHandler(async (req, res) => {
  const subjectId = req.query.subjectId ? z.coerce.number().int().positive().parse(req.query.subjectId) : null;
  const topicId = req.query.topicId ? z.coerce.number().int().positive().parse(req.query.topicId) : null;
  const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : null;
  res.json({ items: await repository.documents(req.user, { subjectId, topicId, status }) });
}));

managementRouter.get('/documents/:id/chunks', asyncHandler(async (req, res) => {
  const documentId = z.coerce.number().int().positive().parse(req.params.id);
  res.json(await repository.documentChunks(req.user, documentId));
}));

managementRouter.post('/documents', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Hãy chọn tệp PDF, DOCX hoặc PPTX.');
  try {
    const subjectId = z.coerce.number().int().positive().parse(req.body.subjectId);
    const topic = typeof req.body.topic === 'string' ? req.body.topic.trim() : null;
    const topicId = req.body.topicId ? z.coerce.number().int().positive().parse(req.body.topicId) : null;

    const record = await repository.createDocumentRecord({
      user: req.user,
      subjectId,
      topicId,
      topic,
      originalName: req.file.originalname,
      title: String(req.body.title || req.file.originalname).trim(),
      filePath: path.relative(process.cwd(), req.file.path),
      fileSize: req.file.size,
      sha256: createHash('sha256').update(await readFile(req.file.path)).digest('hex')
    });

    const document = await repository.getTeacherDocumentForAction(req.user, record.id);
    void indexStoredDocument(document);
    res.status(202).json({
      document: {
        id: record.id,
        title: req.body.title || req.file.originalname,
        status: 'dang_xu_ly'
      }
    });
  } catch (err) {
    if (req.file?.path) await unlink(req.file.path).catch(() => {});
    throw err;
  }
}));

managementRouter.patch('/documents/:id', asyncHandler(async (req, res) => {
  const documentId = parseId(req.params.id);
  const { title, topic, topicId } = z.object({
    title: z.string().trim().min(2).max(255),
    topic: z.string().trim().max(150).optional().nullable(),
    topicId: z.coerce.number().int().positive().optional().nullable()
  }).parse(req.body);
  const document = await repository.getTeacherDocumentForAction(req.user, documentId);
  if (!document) throw new HttpError(404, 'Không tìm thấy tài liệu.');

  // Best-effort sync to AI service if running
  await fetch(`${env.AI_SERVICE_URL}/documents/${document.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(env.AI_INTERNAL_API_KEY ? { 'X-Internal-API-Key': env.AI_INTERNAL_API_KEY } : {})
    },
    body: JSON.stringify({ title }),
    signal: AbortSignal.timeout(4000)
  }).catch(() => null);

  await repository.renameDocument(req.user, documentId, { title, topic, topicId });
  res.json({ ok: true, title });
}));

managementRouter.put('/documents/:id/file', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Hãy chọn tệp PDF, DOCX hoặc PPTX.');
  const documentId = parseId(req.params.id);
  const previous = await repository.getTeacherDocumentForAction(req.user, documentId);
  if (!previous) {
    if (req.file?.path) await unlink(req.file.path).catch(() => {});
    throw new HttpError(404, 'Không tìm thấy tài liệu.');
  }

  try {
    await repository.replaceDocumentFile(req.user, documentId, {
      originalName: req.file.originalname,
      filePath: path.relative(process.cwd(), req.file.path),
      fileSize: req.file.size,
      sha256: createHash('sha256').update(await readFile(req.file.path)).digest('hex')
    });
  } catch (err) {
    if (req.file?.path) await unlink(req.file.path).catch(() => {});
    throw err;
  }

  const oldPath = path.resolve(process.cwd(), previous.duong_dan_file);
  if (oldPath.startsWith(`${uploadRoot}${path.sep}`)) await unlink(oldPath).catch(() => {});

  const document = await repository.getTeacherDocumentForAction(req.user, documentId);
  void indexStoredDocument(document);
  res.status(202).json({ ok: true, status: 'dang_xu_ly' });
}));

managementRouter.post('/documents/:id/reindex', asyncHandler(async (req, res) => {
  const documentId = parseId(req.params.id);
  const document = await repository.getTeacherDocumentForAction(req.user, documentId);
  if (!document) throw new HttpError(404, 'Không tìm thấy tài liệu.');
  await pool.execute("UPDATE tai_lieu SET trang_thai = 'CHO_XU_LY', thong_bao_loi = NULL WHERE id = ?", [document.id]);
  await pool.execute(
    `INSERT INTO tac_vu_tai_lieu (tai_lieu_id, loai_tac_vu, trang_thai, mo_hinh_embedding, kich_thuoc_doan, do_chong_lap, nguoi_kich_hoat_id, bat_dau_luc)
     VALUES (?, 'LAP_LAI', 'DANG_CHAY', 'bge-m3', 900, 120, ?, NOW())`,
    [document.id, req.user.id]
  );
  void indexStoredDocument(document);
  res.status(202).json({ ok: true, status: 'dang_xu_ly' });
}));

managementRouter.delete('/documents/:id', asyncHandler(async (req, res) => {
  const documentId = parseId(req.params.id);
  const document = await repository.getTeacherDocumentForAction(req.user, documentId);
  if (!document) throw new HttpError(404, 'Không tìm thấy tài liệu.');

  // Best-effort delete in Qdrant via AI Service
  await fetch(`${env.AI_SERVICE_URL}/documents/${documentId}`, {
    method: 'DELETE',
    headers: env.AI_INTERNAL_API_KEY ? { 'X-Internal-API-Key': env.AI_INTERNAL_API_KEY } : {},
    signal: AbortSignal.timeout(4000)
  }).catch(() => null);

  await repository.removeDocument(req.user, documentId);
  const absolutePath = path.resolve(process.cwd(), document.duong_dan_file);
  if (absolutePath.startsWith(`${uploadRoot}${path.sep}`)) await unlink(absolutePath).catch(() => {});
  res.status(204).end();
}));

// =====================================================================
// 7. AI QUESTION GENERATION & REVIEW (Chức năng 17, 18)
// =====================================================================
async function generateDraftsForTeacher({ user, subjectId, topicId = null, documentId = null, count = 5, difficulty = 2 }) {
  if (!(await repository.canManageSubject(user, subjectId))) {
    throw new HttpError(403, 'Bạn không được phân công giảng dạy môn học này.');
  }

  if (!documentId) {
    throw new HttpError(400, 'Cần chọn tài liệu học phần đã lập chỉ mục vector để sinh câu hỏi.');
  }

  let generatedQuestions = null;
  let response;
  try {
    response = await fetch(`${env.AI_SERVICE_URL}/generate-questions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(env.AI_INTERNAL_API_KEY ? { 'X-Internal-API-Key': env.AI_INTERNAL_API_KEY } : {})
      },
      body: JSON.stringify({ subject_id: subjectId, document_id: documentId, count, difficulty }),
      signal: AbortSignal.timeout(90000)
    });
  } catch (err) {
    throw new HttpError(503, `Không thể kết nối đến AI Service để sinh câu hỏi: ${err.message}`);
  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    const message = errorBody.detail || errorBody.error || `AI Service trả về lỗi ${response.status}`;
    throw new HttpError(response.status >= 500 ? 502 : response.status, `Lỗi từ AI Service: ${message}`);
  }

  const payload = await response.json().catch(() => ({}));
  if (Array.isArray(payload.questions) && payload.questions.length) {
    generatedQuestions = payload.questions;
  }

  if (!generatedQuestions || !generatedQuestions.length) {
    throw new HttpError(502, 'Dịch vụ AI không tạo được câu hỏi hợp lệ từ tài liệu đã chọn.');
  }

  const draftIds = await repository.createAIDrafts({
    teacherId: user.id,
    subjectId,
    topicId,
    documentId,
    difficulty,
    questions: generatedQuestions
  });
  return { ids: draftIds, count: draftIds.length };
}

managementRouter.post('/documents/:id/generate-questions', asyncHandler(async (req, res) => {
  const documentId = parseId(req.params.id);
  const { count, difficulty } = z.object({
    count: z.coerce.number().int().min(1).max(20).default(5),
    difficulty: z.coerce.number().int().min(1).max(3).default(2)
  }).parse(req.body);
  const document = await repository.getTeacherDocument(req.user.id, documentId);
  if (!document) throw new HttpError(404, 'Không tìm thấy tài liệu đã lập chỉ mục.');

  const result = await generateDraftsForTeacher({
    user: req.user,
    subjectId: document.mon_id,
    topicId: document.topic_id || null,
    documentId: document.id,
    count,
    difficulty
  });
  res.status(201).json(result);
}));

managementRouter.post('/ai-drafts/generate', asyncHandler(async (req, res) => {
  const body = z.object({
    subjectId: z.coerce.number().int().positive(),
    topicId: z.coerce.number().int().positive().optional().nullable(),
    topic: z.string().trim().max(150).optional().nullable(),
    documentId: z.coerce.number().int().positive().optional().nullable(),
    count: z.coerce.number().int().min(1).max(20).default(5),
    difficulty: z.coerce.number().int().min(1).max(3).default(2)
  }).parse(req.body);

  const resolvedTopicId = await repository.resolveTopicId(pool, body.subjectId, {
    topicId: body.topicId,
    topic: body.topic
  });

  const result = await generateDraftsForTeacher({
    user: req.user,
    subjectId: body.subjectId,
    topicId: resolvedTopicId,
    documentId: body.documentId || null,
    count: body.count,
    difficulty: body.difficulty
  });
  res.status(201).json(result);
}));

managementRouter.get('/ai-drafts', asyncHandler(async (req, res) => {
  const subjectId = req.query.subjectId ? z.coerce.number().int().positive().parse(req.query.subjectId) : null;
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  res.json({ items: await repository.listAIDrafts(req.user, { subjectId, status }) });
}));

managementRouter.patch('/ai-drafts/:id', asyncHandler(async (req, res) => {
  const draftId = z.coerce.number().int().positive().parse(req.params.id);
  const data = questionSchema.extend({ explanation: z.string().max(5000).optional().nullable() }).parse(req.body);
  const [drafts] = await pool.execute(
    `SELECT mon_hoc_id AS mon_id FROM cau_hoi WHERE id = ? AND nguoi_tao_id = ? AND trang_thai = 'NHAP'`,
    [draftId, req.user.id]
  );
  if (!drafts.length) throw new HttpError(404, 'Không tìm thấy bản nháp đang chờ duyệt.');
  if (!(await repository.canManageSubject(req.user, drafts[0].mon_id))) {
    throw new HttpError(403, 'Bạn không được phân công giảng dạy môn học hiện tại của bản nháp.');
  }
  if (data.subjectId !== drafts[0].mon_id && !(await repository.canManageSubject(req.user, data.subjectId))) {
    throw new HttpError(403, 'Bạn không được phân công giảng dạy môn học đích được chọn.');
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const resolvedTopicId = await repository.resolveTopicId(connection, data.subjectId, {
      topicId: data.topicId,
      topic: data.topic
    });
    await connection.execute(
      'UPDATE cau_hoi SET mon_hoc_id = ?, chu_de_id = ?, noi_dung = ?, do_kho = ?, giai_thich = ? WHERE id = ?',
      [
        data.subjectId,
        resolvedTopicId,
        data.content,
        ['DE', 'TRUNG_BINH', 'KHO'][data.difficulty - 1],
        data.explanation || null,
        draftId
      ]
    );
    await connection.execute('DELETE FROM dap_an WHERE cau_hoi_id = ?', [draftId]);
    await connection.query(
      'INSERT INTO dap_an (cau_hoi_id, noi_dung, nhan, la_dap_an_dung, thu_tu) VALUES ?',
      [
        data.answers.map((answer, index) => [
          draftId,
          answer.text,
          answer.key || String.fromCharCode(65 + index),
          answer.correct ? 1 : 0,
          index
        ])
      ]
    );
    await connection.execute(
      "INSERT INTO duyet_cau_hoi (cau_hoi_id, nguoi_duyet_id, hanh_dong, ghi_chu) VALUES (?, ?, 'SUA', 'Biên tập nội dung bản nháp AI')",
      [draftId, req.user.id]
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  res.json({ ok: true });
}));

managementRouter.patch('/ai-drafts/:id/review', asyncHandler(async (req, res) => {
  const draftId = parseId(req.params.id);
  const input = z.object({
    decision: z.enum(['approve', 'reject']),
    reason: z.string().trim().max(1000).optional()
  }).parse(req.body);
  if (input.decision === 'reject' && !input.reason) {
    throw new HttpError(400, 'Cần ghi lý do từ chối bản nháp.');
  }
  res.json({
    review: await repository.reviewDraft({
      user: req.user,
      draftId,
      ...input
    })
  });
}));

managementRouter.post('/ai-drafts/batch-approve', asyncHandler(async (req, res) => {
  const subjectId = req.body?.subjectId ? Number(req.body.subjectId) : null;
  res.json(await repository.batchApproveDrafts({ user: req.user, subjectId }));
}));

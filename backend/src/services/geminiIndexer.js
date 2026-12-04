import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { access, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pool } from '../db.js';
import { env } from '../config/env.js';
import { HttpError } from '../shared/httpError.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_ROOT = path.resolve(__dirname, '..', '..');
const WORKSPACE_ROOT = path.resolve(BACKEND_ROOT, '..');

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Tìm tệp tài liệu trên đĩa an toàn trên cả Windows/Linux, kể cả khi cột duong_dan_tep
 * có dấu '/' ở đầu (như '/uploads/...' hoặc '/data/...') trong dữ liệu mẫu.
 */
export async function resolveDocumentFilePath(duongDanTep, tenTep = '') {
  const raw = String(duongDanTep || '').trim();
  const rel = raw.replace(/^[/\\]+/, '');
  const baseRel = rel ? path.basename(rel) : '';
  const baseOrig = tenTep ? path.basename(String(tenTep).trim()) : '';

  const candidates = [
    rel && path.resolve(BACKEND_ROOT, rel),
    rel && path.resolve(process.cwd(), rel),
    baseRel && path.resolve(BACKEND_ROOT, 'uploads', baseRel),
    baseRel && path.resolve(BACKEND_ROOT, 'data', baseRel),
    baseRel && path.resolve(WORKSPACE_ROOT, 'tai_lieu_hoc_phan_pdf', baseRel),
    baseOrig && path.resolve(BACKEND_ROOT, 'uploads', baseOrig),
    baseOrig && path.resolve(BACKEND_ROOT, 'data', baseOrig),
    baseOrig && path.resolve(WORKSPACE_ROOT, 'tai_lieu_hoc_phan_pdf', baseOrig),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (await exists(candidate)) return candidate;
  }
  return null;
}

export async function getActiveAiConfigSafe() {
  try {
    const [rows] = await pool.execute(
      `SELECT id, mo_hinh_llm, mo_hinh_embedding, mo_hinh_reranker,
              kich_thuoc_doan, do_chong_lap, top_k, top_n_rerank, nhiet_do, prompt_he_thong
         FROM cau_hinh_ai
        WHERE dang_ap_dung = 1
        ORDER BY so_phien_ban DESC, id DESC
        LIMIT 1`
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      moHinhLlm: r.mo_hinh_llm,
      moHinhEmbedding: r.mo_hinh_embedding,
      moHinhReranker: r.mo_hinh_reranker,
      kichThuocDoan: Number(r.kich_thuoc_doan) || 900,
      doChongLap: Number(r.do_chong_lap) || 120,
      topK: Number(r.top_k) || 20,
      topNRerank: Number(r.top_n_rerank) || 5,
      nhietDo: r.nhiet_do !== null && r.nhiet_do !== undefined ? Number(r.nhiet_do) : 0.2,
      promptHeThong: r.prompt_he_thong || '',
    };
  } catch {
    return null;
  }
}

export async function getAiServiceHealth() {
  const baseUrl = (env.AI_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
  try {
    const res = await fetch(`${baseUrl}/health`, {
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) {
      return { reachable: true, status: 'error', error: `HTTP ${res.status}`, indexedDocuments: 0, bySubject: {} };
    }
    const data = await res.json();
    return {
      reachable: true,
      status: data.status || 'ok',
      retrieval: data.retrieval || 'gemini-file-search',
      model: data.model || null,
      indexedDocuments: Number(data.indexed_documents ?? 0),
      indexedDocumentIds: Array.isArray(data.indexed_document_ids) ? data.indexed_document_ids : [],
      bySubject: data.by_subject && typeof data.by_subject === 'object' ? data.by_subject : {},
    };
  } catch (err) {
    return {
      reachable: false,
      status: 'offline',
      error: err.message,
      indexedDocuments: 0,
      indexedDocumentIds: [],
      bySubject: {},
    };
  }
}

export async function sendDocumentToGemini({ id, monHocId, tieuDe, tenTep, duongDanTep }) {
  const absolutePath = await resolveDocumentFilePath(duongDanTep, tenTep);
  if (!absolutePath) {
    throw new HttpError(404, `Không tìm thấy tệp gốc của tài liệu "${tieuDe}" trên máy chủ.`);
  }
  const fileBytes = await readFile(absolutePath);
  const cfg = await getActiveAiConfigSafe();
  const chunkSize = cfg?.kichThuocDoan || 900;
  const chunkOverlap = cfg?.doChongLap ?? 120;

  const uploadName = tenTep || path.basename(absolutePath);
  const form = new FormData();
  form.append('file', new Blob([fileBytes]), uploadName);
  form.append('subject_id', String(monHocId));
  form.append('document_id', String(id));
  form.append('title', tieuDe);
  form.append('chunk_size', String(chunkSize));
  form.append('chunk_overlap', String(chunkOverlap));

  const baseUrl = (env.AI_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
  let response;
  try {
    response = await fetch(`${baseUrl}/ingest`, {
      method: 'POST',
      headers: env.AI_INTERNAL_API_KEY ? { 'X-Internal-API-Key': env.AI_INTERNAL_API_KEY } : {},
      body: form,
      signal: AbortSignal.timeout(360000),
    });
  } catch (err) {
    throw new HttpError(503, `Không thể kết nối đến AI Service (${baseUrl}): ${err.message}`);
  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    const message = errorBody.detail || errorBody.error || `AI Service trả về mã lỗi ${response.status}`;
    throw new HttpError(response.status >= 500 ? 502 : response.status, `Lỗi xử lý tài liệu từ AI Service: ${message}`);
  }

  return response.json();
}

export async function saveDocumentIndexOutcome(documentId, { ok, pageCount = 1, chunks = [], error = null }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const docStatus = ok ? 'DA_LAP_CHI_MUC' : 'LOI';
    const taskStatus = ok ? 'HOAN_TAT' : 'LOI';

    await conn.execute(
      `UPDATE tai_lieu
          SET trang_thai = ?,
              thong_bao_loi = ?,
              tong_so_trang = COALESCE(?, tong_so_trang),
              so_doan = ?,
              ngay_lap_chi_muc = IF(? = 'DA_LAP_CHI_MUC', NOW(), ngay_lap_chi_muc)
        WHERE id = ?`,
      [docStatus, error, ok ? pageCount : null, ok ? chunks.length : 0, docStatus, documentId]
    );

    await conn.execute(
      `UPDATE tac_vu_tai_lieu
          SET trang_thai = ?,
              thong_bao_loi = ?,
              bat_dau_luc = COALESCE(bat_dau_luc, NOW()),
              ket_thuc_luc = NOW()
        WHERE tai_lieu_id = ? AND trang_thai IN ('CHO', 'DANG_CHAY')`,
      [taskStatus, error, documentId]
    );

    if (ok) {
      await conn.execute('DELETE FROM doan_tai_lieu WHERE tai_lieu_id = ?', [documentId]);
      const values = chunks.map((chunk, index) => [
        chunk.point_id || randomUUID(),
        documentId,
        index + 1,
        chunk.page || chunk.slide || index + 1,
        chunk.title || `Đoạn ${index + 1}`,
        chunk.text || '',
        Math.ceil(String(chunk.text || '').length / 4),
      ]);
      if (values.length) {
        await conn.query(
          'INSERT INTO doan_tai_lieu (id, tai_lieu_id, thu_tu_doan, so_trang, tieu_de_muc, noi_dung, so_token) VALUES ?',
          [values]
        );
      }
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function indexDocumentById(documentId) {
  const [rows] = await pool.execute(
    `SELECT id, mon_hoc_id, tieu_de, ten_tep, duong_dan_tep
       FROM tai_lieu
      WHERE id = ? AND ngay_xoa IS NULL
      LIMIT 1`,
    [documentId]
  );
  if (!rows.length) return;
  const doc = rows[0];

  try {
    await pool.execute(
      "UPDATE tai_lieu SET trang_thai = 'DANG_XU_LY', thong_bao_loi = NULL WHERE id = ?",
      [doc.id]
    );
    await pool.execute(
      `UPDATE tac_vu_tai_lieu
          SET trang_thai = 'DANG_CHAY', bat_dau_luc = COALESCE(bat_dau_luc, NOW())
        WHERE tai_lieu_id = ? AND trang_thai = 'CHO'`,
      [doc.id]
    );

    const result = await sendDocumentToGemini({
      id: doc.id,
      monHocId: doc.mon_hoc_id,
      tieuDe: doc.tieu_de,
      tenTep: doc.ten_tep,
      duongDanTep: doc.duong_dan_tep,
    });

    await saveDocumentIndexOutcome(doc.id, {
      ok: true,
      pageCount: result.page_count || 1,
      chunks: result.chunks || [],
    });
  } catch (err) {
    await saveDocumentIndexOutcome(doc.id, {
      ok: false,
      error: err?.message || 'Lỗi không xác định khi lập chỉ mục Gemini.',
    }).catch(() => {});
  }
}

export async function removeDocumentIndexById(documentId) {
  const baseUrl = (env.AI_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
  try {
    await pool.execute(
      `UPDATE tac_vu_tai_lieu
          SET trang_thai = 'DANG_CHAY', bat_dau_luc = COALESCE(bat_dau_luc, NOW())
        WHERE tai_lieu_id = ? AND trang_thai = 'CHO'`,
      [documentId]
    );
    const res = await fetch(`${baseUrl}/documents/${documentId}`, {
      method: 'DELETE',
      headers: env.AI_INTERNAL_API_KEY ? { 'X-Internal-API-Key': env.AI_INTERNAL_API_KEY } : {},
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || `HTTP ${res.status}`);
    }
    await pool.execute('DELETE FROM trich_dan WHERE tai_lieu_id = ?', [documentId]);
    await pool.execute('DELETE FROM doan_tai_lieu WHERE tai_lieu_id = ?', [documentId]);
    await pool.execute(
      "UPDATE tai_lieu SET trang_thai = 'DA_TAI_LEN', so_doan = 0, thong_bao_loi = NULL WHERE id = ?",
      [documentId]
    );
    await pool.execute(
      `UPDATE tac_vu_tai_lieu
          SET trang_thai = 'HOAN_TAT', ket_thuc_luc = NOW()
        WHERE tai_lieu_id = ? AND trang_thai IN ('CHO', 'DANG_CHAY')`,
      [documentId]
    );
  } catch (err) {
    await pool.execute(
      `UPDATE tac_vu_tai_lieu
          SET trang_thai = 'LOI', thong_bao_loi = ?, ket_thuc_luc = NOW()
        WHERE tai_lieu_id = ? AND trang_thai IN ('CHO', 'DANG_CHAY')`,
      [err?.message || 'Không xóa được chỉ mục Gemini', documentId]
    ).catch(() => {});
  }
}

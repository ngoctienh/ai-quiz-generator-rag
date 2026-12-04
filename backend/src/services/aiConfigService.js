import { exec, one, query, tx } from '../db.js';
import { audit } from '../utils/audit.js';
import { notFound } from '../utils/errors.js';
import { pageResult } from '../utils/pagination.js';

const SELECT = `
  SELECT c.*, nd.ho_ten AS nguoi_cap_nhat_ten
    FROM cau_hinh_ai c LEFT JOIN nguoi_dung nd ON nd.id = c.nguoi_cap_nhat_id`;

const toConfig = (r) => ({
  id: r.id,
  soPhienBan: r.so_phien_ban,
  moHinhLlm: r.mo_hinh_llm,
  moHinhEmbedding: r.mo_hinh_embedding,
  moHinhReranker: r.mo_hinh_reranker,
  kichThuocDoan: r.kich_thuoc_doan,
  doChongLap: r.do_chong_lap,
  topK: r.top_k,
  topNRerank: r.top_n_rerank,
  nhietDo: r.nhiet_do,
  promptHeThong: r.prompt_he_thong,
  dangApDung: r.dang_ap_dung === 1,
  nguoiCapNhat: { id: r.nguoi_cap_nhat_id, hoTen: r.nguoi_cap_nhat_ten },
  ngayTao: r.ngay_tao,
});

const FIELDS = [
  'moHinhLlm', 'moHinhEmbedding', 'moHinhReranker', 'kichThuocDoan',
  'doChongLap', 'topK', 'topNRerank', 'nhietDo', 'promptHeThong',
];

const pick = (cfg) => Object.fromEntries(FIELDS.map((f) => [f, cfg[f]]));

export async function getActiveConfig() {
  const row = await one(`${SELECT} WHERE c.dang_ap_dung = 1 ORDER BY c.so_phien_ban DESC LIMIT 1`);
  if (!row) throw notFound('Chưa có cấu hình AI nào đang áp dụng — hãy chạy "npm run seed"');
  return toConfig(row);
}

export async function listConfigHistory({ page, size }) {
  const [{ total }] = await query('SELECT COUNT(*) AS total FROM cau_hinh_ai');
  const rows = await query(`${SELECT} ORDER BY c.so_phien_ban DESC, c.id DESC LIMIT ? OFFSET ?`, [size, page * size]);
  return pageResult(rows.map(toConfig), total, page, size);
}

/**
 * Mỗi lần sửa = một dòng phiên bản mới (giữ lịch sử), chỉ một dòng dang_ap_dung = 1.
 * Nếu không có thay đổi so với bản đang áp dụng thì không tạo phiên bản mới.
 */
export async function saveConfig(body, ctx) {
  const id = await tx(async (conn) => {
    const latest = await one('SELECT MAX(so_phien_ban) AS v FROM cau_hinh_ai FOR UPDATE', [], conn);
    const active = await one(`${SELECT} WHERE c.dang_ap_dung = 1 ORDER BY c.so_phien_ban DESC LIMIT 1`, [], conn);

    if (active) {
      const current = toConfig(active);
      if (FIELDS.every((f) => current[f] === body[f])) return current.id; // không đổi gì
    }

    await exec('UPDATE cau_hinh_ai SET dang_ap_dung = 0 WHERE dang_ap_dung = 1', [], conn);
    const res = await exec(
      `INSERT INTO cau_hinh_ai
         (so_phien_ban, mo_hinh_llm, mo_hinh_embedding, mo_hinh_reranker, kich_thuoc_doan, do_chong_lap,
          top_k, top_n_rerank, nhiet_do, prompt_he_thong, dang_ap_dung, nguoi_cap_nhat_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        (latest?.v ?? 0) + 1, body.moHinhLlm, body.moHinhEmbedding, body.moHinhReranker, body.kichThuocDoan,
        body.doChongLap, body.topK, body.topNRerank, body.nhietDo, body.promptHeThong, ctx.actorId,
      ],
      conn,
    );
    await audit(conn, ctx, {
      hanhDong: 'SUA_CAU_HINH_AI',
      loaiDoiTuong: 'cau_hinh_ai',
      doiTuongId: res.insertId,
      cu: active ? pick(toConfig(active)) : null,
      moi: pick(body),
    });
    return res.insertId;
  });
  return getConfigById(id);
}

export async function getConfigById(id, conn) {
  const row = await one(`${SELECT} WHERE c.id = ?`, [id], conn);
  if (!row) throw notFound(`Không tìm thấy cấu hình #${id}`);
  return toConfig(row);
}

/** Quay lại một phiên bản cũ (đặt nó làm bản đang áp dụng). */
export async function activateConfig(id, ctx) {
  await tx(async (conn) => {
    const target = await one('SELECT id, so_phien_ban, dang_ap_dung FROM cau_hinh_ai WHERE id = ? FOR UPDATE', [id], conn);
    if (!target) throw notFound(`Không tìm thấy cấu hình #${id}`);
    if (target.dang_ap_dung === 1) return;
    const prev = await one('SELECT id, so_phien_ban FROM cau_hinh_ai WHERE dang_ap_dung = 1 LIMIT 1', [], conn);
    await exec('UPDATE cau_hinh_ai SET dang_ap_dung = 0 WHERE dang_ap_dung = 1', [], conn);
    await exec('UPDATE cau_hinh_ai SET dang_ap_dung = 1 WHERE id = ?', [id], conn);
    await audit(conn, ctx, {
      hanhDong: 'KICH_HOAT_CAU_HINH_AI',
      loaiDoiTuong: 'cau_hinh_ai',
      doiTuongId: id,
      cu: prev ? { id: prev.id, soPhienBan: prev.so_phien_ban } : null,
      moi: { id: target.id, soPhienBan: target.so_phien_ban },
    });
  });
  return getConfigById(id);
}

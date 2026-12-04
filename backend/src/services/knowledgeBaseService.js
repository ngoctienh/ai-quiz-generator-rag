import { exec, one, query, tx } from '../db.js';
import { audit } from '../utils/audit.js';
import { conflict, notFound } from '../utils/errors.js';
import { like, pageResult } from '../utils/pagination.js';
import { getCollectionInfo } from './qdrant.js';
import { getAiServiceHealth, indexDocumentById, removeDocumentIndexById } from './geminiIndexer.js';

const ACTIVE_JOB = `EXISTS (SELECT 1 FROM tac_vu_tai_lieu j WHERE j.tai_lieu_id = t.id AND j.trang_thai IN ('CHO','DANG_CHAY'))`;

/**
 * Tổng quan kho tri thức: số liệu MySQL (tài liệu, đoạn, theo môn) + trạng thái thực tế của Gemini File Search.
 */
export async function getOverview() {
  const [byStatus, [chunks], jobs, subjects, qdrant, gemini] = await Promise.all([
    query(
      `SELECT trang_thai, COUNT(*) AS so_luong, COALESCE(SUM(kich_thuoc), 0) AS dung_luong
         FROM tai_lieu WHERE ngay_xoa IS NULL GROUP BY trang_thai`,
    ),
    query(
      `SELECT COUNT(*) AS c FROM doan_tai_lieu d JOIN tai_lieu t ON t.id = d.tai_lieu_id AND t.ngay_xoa IS NULL`,
    ),
    query(`SELECT trang_thai, COUNT(*) AS c FROM tac_vu_tai_lieu WHERE trang_thai IN ('CHO','DANG_CHAY','LOI') GROUP BY trang_thai`),
    query(
      `SELECT m.id, m.ma, m.ten,
              COUNT(t.id) AS so_tai_lieu,
              COALESCE(SUM(t.trang_thai = 'DA_LAP_CHI_MUC'), 0) AS so_da_lap_chi_muc,
              COALESCE(SUM(t.so_doan), 0) AS so_doan,
              COALESCE(SUM(t.kich_thuoc), 0) AS dung_luong
         FROM mon_hoc m LEFT JOIN tai_lieu t ON t.mon_hoc_id = m.id AND t.ngay_xoa IS NULL
        GROUP BY m.id, m.ma, m.ten ORDER BY m.ma`,
    ),
    getCollectionInfo(),
    getAiServiceHealth(),
  ]);

  const statusMap = Object.fromEntries(byStatus.map((s) => [s.trang_thai, Number(s.so_luong)]));
  const jobMap = Object.fromEntries(jobs.map((j) => [j.trang_thai, Number(j.c)]));
  const bySubjGemini = gemini?.bySubject || {};

  return {
    taiLieu: {
      tong: byStatus.reduce((n, s) => n + Number(s.so_luong), 0),
      theoTrangThai: statusMap,
      tongDungLuongBytes: byStatus.reduce((n, s) => n + Number(s.dung_luong), 0),
    },
    tongSoDoan: Number(chunks.c),
    tacVu: { cho: jobMap.CHO ?? 0, dangChay: jobMap.DANG_CHAY ?? 0, loi: jobMap.LOI ?? 0 },
    theoMonHoc: subjects.map((s) => ({
      monHocId: s.id,
      ma: s.ma,
      ten: s.ten,
      soTaiLieu: Number(s.so_tai_lieu),
      soDaLapChiMuc: Number(s.so_da_lap_chi_muc),
      soTrenGemini: Number(bySubjGemini[String(s.id)] ?? 0),
      soDoan: Number(s.so_doan),
      dungLuongBytes: Number(s.dung_luong),
    })),
    qdrant,
    gemini,
  };
}

export async function listDocuments({ monHocId, trangThai, q, page, size }) {
  const where = ['t.ngay_xoa IS NULL'];
  const params = [];
  if (monHocId) {
    where.push('t.mon_hoc_id = ?');
    params.push(monHocId);
  }
  if (trangThai) {
    where.push('t.trang_thai = ?');
    params.push(trangThai);
  }
  if (q) {
    where.push('(t.tieu_de LIKE ? OR t.ten_tep LIKE ?)');
    params.push(like(q), like(q));
  }
  const whereSql = where.join(' AND ');
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM tai_lieu t WHERE ${whereSql}`, params);
  const rows = await query(
    `SELECT t.*, m.ma AS mon_ma, m.ten AS mon_ten, nd.ho_ten AS nguoi_tai_len_ten,
            ${ACTIVE_JOB} AS co_tac_vu_dang_cho
       FROM tai_lieu t
       JOIN mon_hoc m ON m.id = t.mon_hoc_id
       JOIN nguoi_dung nd ON nd.id = t.nguoi_tai_len_id
      WHERE ${whereSql} ORDER BY t.ngay_tai_len DESC, t.id DESC LIMIT ? OFFSET ?`,
    [...params, size, page * size],
  );
  return pageResult(
    rows.map((r) => ({
      id: r.id,
      tieuDe: r.tieu_de,
      tenTep: r.ten_tep,
      loaiTep: r.loai_tep,
      kichThuoc: r.kich_thuoc,
      trangThai: r.trang_thai,
      thongBaoLoi: r.thong_bao_loi,
      tongSoTrang: r.tong_so_trang,
      soDoan: r.so_doan,
      monHoc: { id: r.mon_hoc_id, ma: r.mon_ma, ten: r.mon_ten },
      nguoiTaiLen: { id: r.nguoi_tai_len_id, hoTen: r.nguoi_tai_len_ten },
      ngayTaiLen: r.ngay_tai_len,
      ngayLapChiMuc: r.ngay_lap_chi_muc,
      coTacVuDangCho: r.co_tac_vu_dang_cho === 1,
    })),
    total, page, size,
  );
}

export async function listJobs({ trangThai, loaiTacVu, page, size }) {
  const where = ['1 = 1'];
  const params = [];
  if (trangThai) {
    where.push('j.trang_thai = ?');
    params.push(trangThai);
  }
  if (loaiTacVu) {
    where.push('j.loai_tac_vu = ?');
    params.push(loaiTacVu);
  }
  const whereSql = where.join(' AND ');
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM tac_vu_tai_lieu j WHERE ${whereSql}`, params);
  const rows = await query(
    `SELECT j.*, t.tieu_de FROM tac_vu_tai_lieu j JOIN tai_lieu t ON t.id = j.tai_lieu_id
      WHERE ${whereSql} ORDER BY j.ngay_tao DESC, j.id DESC LIMIT ? OFFSET ?`,
    [...params, size, page * size],
  );
  return pageResult(
    rows.map((j) => ({
      id: j.id,
      taiLieu: { id: j.tai_lieu_id, tieuDe: j.tieu_de },
      loaiTacVu: j.loai_tac_vu,
      trangThai: j.trang_thai,
      moHinhEmbedding: j.mo_hinh_embedding,
      kichThuocDoan: j.kich_thuoc_doan,
      doChongLap: j.do_chong_lap,
      thongBaoLoi: j.thong_bao_loi,
      ngayTao: j.ngay_tao,
      batDauLuc: j.bat_dau_luc,
      ketThucLuc: j.ket_thuc_luc,
    })),
    total, page, size,
  );
}

async function activeIndexParams(conn) {
  const cfg = await one(
    'SELECT mo_hinh_embedding, kich_thuoc_doan, do_chong_lap FROM cau_hinh_ai WHERE dang_ap_dung = 1 LIMIT 1',
    [],
    conn,
  );
  return cfg
    ? [cfg.mo_hinh_embedding || 'gemini-file-search', cfg.kich_thuoc_doan || 900, cfg.do_chong_lap ?? 120]
    : ['gemini-file-search', 900, 120];
}

/**
 * Xếp hàng và thực thi tuần tự lập chỉ mục lại trên Gemini File Search cho các tài liệu được chọn.
 */
export async function reindexAll({ monHocId }, ctx) {
  const result = await tx(async (conn) => {
    const where = [
      `t.ngay_xoa IS NULL`,
      `t.trang_thai IN ('DA_TAI_LEN','DA_LAP_CHI_MUC','LOI','CHO_XU_LY')`,
      `NOT ${ACTIVE_JOB}`,
    ];
    const params = [];
    if (monHocId) {
      where.push('t.mon_hoc_id = ?');
      params.push(monHocId);
    }
    const docs = await query(`SELECT t.id FROM tai_lieu t WHERE ${where.join(' AND ')} FOR UPDATE`, params, conn);
    if (!docs.length) return { daXepHang: 0, taiLieuIds: [] };

    const ids = docs.map((d) => d.id);
    const idx = await activeIndexParams(conn);
    await exec(
      `INSERT INTO tac_vu_tai_lieu
         (tai_lieu_id, loai_tac_vu, trang_thai, mo_hinh_embedding, kich_thuoc_doan, do_chong_lap, nguoi_kich_hoat_id)
       VALUES ?`,
      [ids.map((id) => [id, 'LAP_LAI', 'CHO', ...idx, ctx.actorId])],
      conn,
    );
    await exec(`UPDATE tai_lieu SET trang_thai = 'CHO_XU_LY', thong_bao_loi = NULL WHERE id IN (?)`, [ids], conn);
    await audit(conn, ctx, {
      hanhDong: 'LAP_LAI_CHI_MUC_HANG_LOAT', loaiDoiTuong: 'tai_lieu',
      moi: { soTaiLieu: ids.length, monHocId: monHocId ?? null },
    });
    return { daXepHang: ids.length, taiLieuIds: ids };
  });

  if (result.taiLieuIds.length) {
    // Chạy tuần tự dưới nền để tránh vượt ngưỡng rate-limit upload của Gemini
    void (async () => {
      for (const id of result.taiLieuIds) {
        await indexDocumentById(id);
      }
    })();
  }

  return result;
}

async function enqueueOne(taiLieuId, loaiTacVu, ctx) {
  return tx(async (conn) => {
    const doc = await one('SELECT id, trang_thai, ngay_xoa FROM tai_lieu t WHERE id = ? FOR UPDATE', [taiLieuId], conn);
    if (!doc || doc.ngay_xoa) throw notFound(`Không tìm thấy tài liệu #${taiLieuId}`);
    const busy = await one(
      `SELECT id FROM tac_vu_tai_lieu WHERE tai_lieu_id = ? AND trang_thai IN ('CHO','DANG_CHAY') LIMIT 1`,
      [taiLieuId],
      conn,
    );
    if (busy) throw conflict('Tài liệu đang có tác vụ chờ hoặc đang chạy');
    if (loaiTacVu === 'LAP_LAI' && doc.trang_thai === 'DANG_XU_LY') throw conflict('Tài liệu đang được xử lý');

    const idx = await activeIndexParams(conn);
    const res = await exec(
      `INSERT INTO tac_vu_tai_lieu
         (tai_lieu_id, loai_tac_vu, trang_thai, mo_hinh_embedding, kich_thuoc_doan, do_chong_lap, nguoi_kich_hoat_id)
       VALUES (?, ?, 'CHO', ?, ?, ?, ?)`,
      [taiLieuId, loaiTacVu, ...idx, ctx.actorId],
      conn,
    );
    if (loaiTacVu === 'LAP_LAI') {
      await exec(`UPDATE tai_lieu SET trang_thai = 'CHO_XU_LY', thong_bao_loi = NULL WHERE id = ?`, [taiLieuId], conn);
    }
    await audit(conn, ctx, {
      hanhDong: loaiTacVu === 'LAP_LAI' ? 'LAP_LAI_CHI_MUC' : 'XOA_CHI_MUC',
      loaiDoiTuong: 'tai_lieu',
      doiTuongId: taiLieuId,
      moi: { tacVuId: res.insertId },
    });
    return res.insertId;
  });
}

export async function reindexDocument(id, ctx) {
  const tacVuId = await enqueueOne(id, 'LAP_LAI', ctx);
  void indexDocumentById(id);
  return { tacVuId };
}

export async function removeDocumentIndex(id, ctx) {
  const tacVuId = await enqueueOne(id, 'XOA_CHI_MUC', ctx);
  void removeDocumentIndexById(id);
  return { tacVuId };
}

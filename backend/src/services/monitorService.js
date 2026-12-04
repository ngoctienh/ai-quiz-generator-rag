import { one, query } from '../db.js';
import { notFound } from '../utils/errors.js';
import { pageResult } from '../utils/pagination.js';

export const INTENT_LABELS = {
  KIEN_THUC: 'Hỏi đáp kiến thức',
  KET_QUA_HOC_TAP: 'Kết quả học tập',
  SINH_CAU_HOI: 'Sinh câu hỏi',
  GIAI_THICH_DAP_AN: 'Giải thích đáp án',
  KE_HOACH_ON_TAP: 'Kế hoạch ôn tập',
  KHAC: 'Khác',
};

const round1 = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);

/** Số liệu của `hours` giờ gần nhất (null khi chưa có dữ liệu để tính). */
export async function getSummary(hours = 24) {
  const stats = await one(
    `SELECT COUNT(*) AS tong,
            COALESCE(SUM(trang_thai = 'THANH_CONG'), 0) AS thanh_cong,
            COALESCE(SUM(trang_thai = 'LOI'), 0) AS loi,
            COALESCE(SUM(trang_thai = 'DANG_CHAY'), 0) AS dang_chay,
            COALESCE(SUM(trang_thai = 'DANG_CHAY' AND ngay_tao < NOW() - INTERVAL 10 MINUTE), 0) AS ket,
            AVG(ms_tong) AS tb_ms_tong,
            AVG(ms_token_dau) AS tb_ms_token_dau
       FROM luot_chay_agent WHERE ngay_tao >= NOW() - INTERVAL ? HOUR`,
    [hours],
  );
  const today = await one('SELECT COUNT(*) AS c FROM luot_chay_agent WHERE ngay_tao >= CURDATE()');
  const tools = await query(
    `SELECT ten_cong_cu, COUNT(*) AS so_lan, COALESCE(SUM(trang_thai = 'LOI'), 0) AS so_loi, AVG(ms_xu_ly) AS tb_ms
       FROM luot_goi_cong_cu WHERE ngay_tao >= NOW() - INTERVAL ? HOUR GROUP BY ten_cong_cu ORDER BY so_lan DESC`,
    [hours],
  );

  const finished = stats.thanh_cong + stats.loi;
  return {
    khungGioTinh: hours,
    tongLuot: stats.tong,
    homNay: today.c,
    dangChay: stats.dang_chay,
    dangChayQuaLau: stats.ket,
    tbMsTong: round1(stats.tb_ms_tong),
    tbMsTokenDau: round1(stats.tb_ms_token_dau),
    tyLeThanhCong: finished ? round1((stats.thanh_cong * 100) / finished) : null,
    tyLeLoi: finished ? round1((stats.loi * 100) / finished) : null,
    congCu: tools.map((t) => ({
      tenCongCu: t.ten_cong_cu,
      soLan: t.so_lan,
      soLoi: t.so_loi,
      tbMs: round1(t.tb_ms),
    })),
  };
}

const toRun = (r) => ({
  id: r.id,
  nguoiDung: { id: r.nguoi_dung_id, maNguoiDung: r.ma_nguoi_dung, hoTen: r.ho_ten },
  monHoc: r.mon_hoc_id ? { id: r.mon_hoc_id, ma: r.mon_ma, ten: r.mon_ten } : null,
  chuDe: r.chu_de_id ? { id: r.chu_de_id, ten: r.chu_de_ten } : null,
  yDinh: r.y_dinh,
  yDinhNhan: r.y_dinh ? INTENT_LABELS[r.y_dinh] : null,
  trangThai: r.trang_thai,
  tongSoBuoc: r.tong_so_buoc,
  msTokenDau: r.ms_token_dau,
  msTong: r.ms_tong,
  cauHinhId: r.cau_hinh_id,
  thongBaoLoi: r.thong_bao_loi,
  ngayTao: r.ngay_tao,
});

const RUN_SQL = `
  SELECT r.*, nd.ma_nguoi_dung, nd.ho_ten, m.ma AS mon_ma, m.ten AS mon_ten, cd.ten AS chu_de_ten
    FROM luot_chay_agent r
    JOIN nguoi_dung nd ON nd.id = r.nguoi_dung_id
    LEFT JOIN mon_hoc m ON m.id = r.mon_hoc_id
    LEFT JOIN chu_de cd ON cd.id = r.chu_de_id`;

/**
 * Chỉ trả metadata (loại yêu cầu, người dùng, thời gian, trạng thái).
 * Nội dung hội thoại không được đưa ra màn giám sát để bảo vệ riêng tư của người học.
 */
export async function listRuns({ trangThai, yDinh, page, size }) {
  const where = ['1 = 1'];
  const params = [];
  if (trangThai) {
    where.push('r.trang_thai = ?');
    params.push(trangThai);
  }
  if (yDinh) {
    where.push('r.y_dinh = ?');
    params.push(yDinh);
  }
  const whereSql = where.join(' AND ');
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM luot_chay_agent r WHERE ${whereSql}`, params);
  const rows = await query(`${RUN_SQL} WHERE ${whereSql} ORDER BY r.ngay_tao DESC, r.id DESC LIMIT ? OFFSET ?`, [
    ...params, size, page * size,
  ]);
  return pageResult(rows.map(toRun), total, page, size);
}

export async function getRun(id) {
  const row = await one(`${RUN_SQL} WHERE r.id = ?`, [id]);
  if (!row) throw notFound(`Không tìm thấy lượt chạy #${id}`);
  const steps = await query(
    `SELECT buoc, ten_cong_cu, trang_thai, ms_xu_ly, thong_bao_loi, ngay_tao
       FROM luot_goi_cong_cu WHERE luot_chay_id = ? ORDER BY buoc`,
    [id],
  );
  return {
    ...toRun(row),
    cacBuoc: steps.map((s) => ({
      buoc: s.buoc,
      tenCongCu: s.ten_cong_cu,
      trangThai: s.trang_thai,
      msXuLy: s.ms_xu_ly,
      thongBaoLoi: s.thong_bao_loi,
      ngayTao: s.ngay_tao,
    })),
  };
}

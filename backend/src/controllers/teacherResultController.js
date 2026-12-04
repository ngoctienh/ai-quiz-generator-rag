import { pool } from '../db.js';

// "Kết quả sinh viên" (giảng viên) — lấy từ MySQL:
//   lop_mon_hoc (GV dạy) -> lop_sinh_vien -> nguoi_dung + bai_on_tap (DA_NOP)
// Giảng viên chỉ thấy sinh viên thuộc lớp/môn MÌNH được phân công dạy.

const num = (v) => (v === null || v === undefined ? null : Number(v));
const round1 = (v) => (v === null || v === undefined ? null : Math.round(Number(v) * 10) / 10);

// GET /api/giaovien/ket-qua-sinh-vien?monHocId=&lopId=&q=
export async function danhSach(req, res) {
  const gvId = req.user.id;
  const monHocId = Number(req.query.monHocId) || null;
  const lopId = Number(req.query.lopId) || null;
  const q = String(req.query.q || '').trim();

  const [phanCong] = await pool.query(
    `SELECT lm.lop_id, l.ten AS lop_ten, lm.mon_hoc_id, m.ten AS mon_ten
       FROM lop_mon_hoc lm
       JOIN lop_hoc l ON l.id = lm.lop_id
       JOIN mon_hoc m ON m.id = lm.mon_hoc_id
      WHERE lm.giang_vien_id = ?
      ORDER BY l.ten, m.ten`,
    [gvId],
  );

  const params = [gvId];
  let loc = '';
  if (monHocId) { loc += ' AND lm.mon_hoc_id = ?'; params.push(monHocId); }
  if (lopId) { loc += ' AND lm.lop_id = ?'; params.push(lopId); }
  if (q) { loc += ' AND (sv.ho_ten LIKE ? OR sv.ma_nguoi_dung LIKE ?)'; params.push(`%${q}%`, `%${q}%`); }

  // Mỗi (sinh viên, lớp) một dòng; điểm chỉ tính bài đã nộp thuộc môn GV dạy
  const [rows] = await pool.query(
    `SELECT sv.id, sv.ma_nguoi_dung AS ma, sv.ho_ten, sv.email,
            l.ma AS lop_ma,
            COUNT(b.id)    AS so_bai,
            AVG(b.diem)    AS diem_tb,
            MAX(b.diem)    AS diem_cao_nhat,
            MAX(b.nop_luc) AS lan_cuoi
       FROM lop_mon_hoc lm
       JOIN lop_hoc l          ON l.id = lm.lop_id
       JOIN lop_sinh_vien ls   ON ls.lop_id = lm.lop_id
       JOIN nguoi_dung sv      ON sv.id = ls.sinh_vien_id AND sv.ngay_xoa IS NULL
       LEFT JOIN bai_on_tap b  ON b.sinh_vien_id = sv.id
                              AND b.mon_hoc_id = lm.mon_hoc_id
                              AND b.trang_thai = 'DA_NOP'
      WHERE lm.giang_vien_id = ? ${loc}
      GROUP BY sv.id, sv.ma_nguoi_dung, sv.ho_ten, sv.email, l.id, l.ma
      ORDER BY l.ma, sv.ho_ten`,
    params,
  );

  const items = rows.map((r) => {
    const diemTb = round1(r.diem_tb);
    return {
      id: r.id,
      ma: r.ma,
      hoTen: r.ho_ten,
      email: r.email,
      lop: r.lop_ma,
      soBai: Number(r.so_bai),
      diemTrungBinh: diemTb,
      diemCaoNhat: num(r.diem_cao_nhat),
      lanCuoi: r.lan_cuoi,
      // Khớp demo: >=8.5 Xuất sắc, >=5 Đạt, <5 Cần cố gắng, chưa làm bài -> Chưa làm
      danhGia: diemTb === null ? 'CHUA_LAM' : diemTb >= 8.5 ? 'XUAT_SAC' : diemTb >= 5 ? 'DAT' : 'CAN_CO_GANG',
    };
  });

  const coDiem = items.filter((i) => i.diemTrungBinh !== null);
  res.json({
    thongKe: {
      soSinhVien: items.length,
      soDaLamBai: coDiem.length,
      diemTrungBinhLop: coDiem.length
        ? round1(coDiem.reduce((s, i) => s + i.diemTrungBinh, 0) / coDiem.length)
        : null,
    },
    boLoc: {
      lop: [...new Map(phanCong.map((p) => [p.lop_id, { id: p.lop_id, ten: p.lop_ten }])).values()],
      monHoc: [...new Map(phanCong.map((p) => [p.mon_hoc_id, { id: p.mon_hoc_id, ten: p.mon_ten }])).values()],
    },
    items,
  });
}

// GET /api/giaovien/ket-qua-sinh-vien/:svId — các bài đã nộp của một sinh viên (trong môn GV dạy)
export async function chiTietSinhVien(req, res) {
  const gvId = req.user.id;
  const svId = Number(req.params.svId);
  if (!svId) return res.status(400).json({ message: 'Mã sinh viên không hợp lệ' });

  // Phân quyền: SV phải thuộc lớp mà GV này dạy
  const [[sv]] = await pool.query(
    `SELECT sv.id, sv.ma_nguoi_dung AS ma, sv.ho_ten, sv.email
       FROM nguoi_dung sv
      WHERE sv.id = ?
        AND EXISTS (SELECT 1 FROM lop_sinh_vien ls
                    JOIN lop_mon_hoc lm ON lm.lop_id = ls.lop_id
                    WHERE ls.sinh_vien_id = sv.id AND lm.giang_vien_id = ?)`,
    [svId, gvId],
  );
  if (!sv) return res.status(404).json({ message: 'Không tìm thấy sinh viên trong lớp bạn phụ trách' });

  const [bai] = await pool.query(
    `SELECT b.id, m.ten AS mon_ten, c.ten AS chu_de_ten, n.tieu_de AS nd_tieu_de,
            b.yeu_cau_sinh_id, b.tong_so_cau, b.so_cau_dung, b.diem, b.nop_luc, b.thoi_gian_lam_giay
       FROM bai_on_tap b
       JOIN mon_hoc m ON m.id = b.mon_hoc_id
       LEFT JOIN chu_de c ON c.id = b.chu_de_id
       LEFT JOIN noi_dung_on_tap n ON n.id = b.noi_dung_on_tap_id
      WHERE b.sinh_vien_id = ? AND b.trang_thai = 'DA_NOP'
        AND EXISTS (SELECT 1 FROM lop_sinh_vien ls
                    JOIN lop_mon_hoc lm ON lm.lop_id = ls.lop_id
                    WHERE ls.sinh_vien_id = b.sinh_vien_id
                      AND lm.mon_hoc_id = b.mon_hoc_id AND lm.giang_vien_id = ?)
      ORDER BY b.nop_luc DESC, b.id DESC
      LIMIT 100`,
    [svId, gvId],
  );

  res.json({
    sinhVien: { id: sv.id, ma: sv.ma, hoTen: sv.ho_ten, email: sv.email },
    items: bai.map((r) => ({
      id: r.id,
      tieuDe: r.nd_tieu_de || r.chu_de_ten || (r.yeu_cau_sinh_id ? `Luyện tập AI — ${r.mon_ten}` : r.mon_ten),
      monHoc: r.mon_ten,
      laBaiAI: !!r.yeu_cau_sinh_id,
      tongSoCau: r.tong_so_cau,
      soCauDung: r.so_cau_dung,
      diem: num(r.diem),
      nopLuc: r.nop_luc,
      thoiGianLamGiay: r.thoi_gian_lam_giay,
    })),
  });
}

// GET /api/giaovien/ket-qua-sinh-vien/bai/:baiId — chi tiết một bài đã nộp (đáp án SV chọn, đáp án đúng, giải thích)
export async function chiTietBai(req, res) {
  const gvId = req.user.id;
  const baiId = Number(req.params.baiId);
  if (!baiId) return res.status(400).json({ message: 'Mã bài không hợp lệ' });

  const [[b]] = await pool.query(
    `SELECT b.id, b.sinh_vien_id, sv.ma_nguoi_dung AS sv_ma, sv.ho_ten AS sv_ten,
            m.ten AS mon_ten, c.ten AS chu_de_ten, n.tieu_de AS nd_tieu_de, b.yeu_cau_sinh_id,
            b.tong_so_cau, b.so_cau_dung, b.so_cau_sai, b.diem, b.nop_luc, b.thoi_gian_lam_giay
       FROM bai_on_tap b
       JOIN nguoi_dung sv ON sv.id = b.sinh_vien_id
       JOIN mon_hoc m ON m.id = b.mon_hoc_id
       LEFT JOIN chu_de c ON c.id = b.chu_de_id
       LEFT JOIN noi_dung_on_tap n ON n.id = b.noi_dung_on_tap_id
      WHERE b.id = ? AND b.trang_thai = 'DA_NOP'
        AND EXISTS (SELECT 1 FROM lop_sinh_vien ls
                    JOIN lop_mon_hoc lm ON lm.lop_id = ls.lop_id
                    WHERE ls.sinh_vien_id = b.sinh_vien_id
                      AND lm.mon_hoc_id = b.mon_hoc_id AND lm.giang_vien_id = ?)`,
    [baiId, gvId],
  );
  if (!b) return res.status(404).json({ message: 'Không tìm thấy bài hoặc bạn không phụ trách sinh viên này' });

  const [cauTraLoi] = await pool.query(
    `SELECT tl.thu_tu, tl.cau_hoi_id, tl.dap_an_chon_id, tl.dung, q.noi_dung, q.giai_thich, cd.ten AS chu_de_ten
       FROM bai_on_tap_tra_loi tl
       JOIN cau_hoi q ON q.id = tl.cau_hoi_id
       LEFT JOIN chu_de cd ON cd.id = q.chu_de_id
      WHERE tl.bai_on_tap_id = ? ORDER BY tl.thu_tu`,
    [baiId],
  );

  const dapAnTheoCau = new Map();
  if (cauTraLoi.length) {
    const [da] = await pool.query(
      `SELECT id, cau_hoi_id, nhan, noi_dung, la_dap_an_dung
         FROM dap_an WHERE cau_hoi_id IN (?) ORDER BY cau_hoi_id, thu_tu, nhan`,
      [cauTraLoi.map((c) => c.cau_hoi_id)],
    );
    for (const d of da) {
      if (!dapAnTheoCau.has(d.cau_hoi_id)) dapAnTheoCau.set(d.cau_hoi_id, []);
      dapAnTheoCau.get(d.cau_hoi_id).push({ id: d.id, nhan: d.nhan, noiDung: d.noi_dung, dung: !!d.la_dap_an_dung });
    }
  }

  res.json({
    id: b.id,
    sinhVien: { id: b.sinh_vien_id, ma: b.sv_ma, hoTen: b.sv_ten },
    tieuDe: b.nd_tieu_de || b.chu_de_ten || (b.yeu_cau_sinh_id ? `Luyện tập AI — ${b.mon_ten}` : b.mon_ten),
    monHoc: b.mon_ten,
    tongSoCau: b.tong_so_cau,
    soCauDung: b.so_cau_dung,
    soCauSai: b.so_cau_sai,
    diem: num(b.diem),
    nopLuc: b.nop_luc,
    thoiGianLamGiay: b.thoi_gian_lam_giay,
    cau: cauTraLoi.map((c) => ({
      stt: c.thu_tu,
      noiDung: c.noi_dung,
      giaiThich: c.giai_thich,
      chuDe: c.chu_de_ten,
      daTraLoi: c.dap_an_chon_id !== null,
      dapAnChonId: c.dap_an_chon_id,
      dung: c.dung === 1,
      dapAn: dapAnTheoCau.get(c.cau_hoi_id) || [],
    })),
  });
}

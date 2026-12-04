// Định dạng kết quả thi (thang điểm 10) — dùng cho trang sinh viên và giảng viên

// 8.5 -> "8.5", null -> "—"
export const fmtDiem = (d) =>
  d === null || d === undefined || Number.isNaN(Number(d))
    ? '—'
    : String(Math.round(Number(d) * 100) / 100);

// Màu chữ theo điểm: >= 8.5 xanh lá, >= 5 vàng, < 5 đỏ
export const diemMau = (d) =>
  d === null || d === undefined ? 'text-slate-400'
  : d >= 8.5 ? 'text-emerald-600'
  : d >= 5 ? 'text-amber-600'
  : 'text-rose-600';

// Badge theo tỉ lệ số câu đúng (>= 85% Xuất sắc, >= 50% Đạt, còn lại Cần cố gắng)
export const badgeKetQua = (dung, tong) => {
  if (!tong) return 'badge-slate';
  const r = dung / tong;
  return r >= 0.85 ? 'badge-emerald' : r >= 0.5 ? 'badge-amber' : 'badge-rose';
};

// 75 -> "1 phút 15 giây"
export const fmtThoiGian = (sec) => {
  if (sec === null || sec === undefined) return '—';
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h} giờ ${m} phút`;
  if (m) return `${m} phút ${r} giây`;
  return `${r} giây`;
};

// "2026-05-30T01:00:00.000Z" -> "30/05/2026 08:00"
export const fmtNgay = (v) =>
  v
    ? new Date(v).toLocaleString('vi-VN', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
      })
    : '—';

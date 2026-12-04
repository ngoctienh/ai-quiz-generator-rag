// cauhoi.do_kho: 1 Dễ, 2 Trung bình, 3 Khó
export const DO_KHO = {
  1: { label: 'Dễ', cls: 'badge-emerald' },
  2: { label: 'Trung bình', cls: 'badge-amber' },
  3: { label: 'Khó', cls: 'badge-rose' },
};

// Đường dẫn trang làm bài kèm loại (baitap|chuong|chude|dethi) + id nội dung đã chọn
export const lamBaiUrl = (loai, id) => `/lam-bai?loai=${loai}&id=${id}`;

// 75 -> "01:15"
export const fmtTime = (sec = 0) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

// "2026-05-30T01:00:00.000Z" -> "30/05/2026 08:00"
export const fmtDateTime = (v) =>
  v
    ? new Date(v).toLocaleString('vi-VN', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
      })
    : '—';

// Màu theo điểm (thang 10)
export const diemTone = (d) =>
  d === null || d === undefined ? 'text-slate-400'
  : d >= 8 ? 'text-emerald-600'
  : d >= 5 ? 'text-amber-600'
  : 'text-rose-600';

/** 1200 -> "20:00" */
export function formatTime(totalSeconds) {
  const s = Math.max(0, totalSeconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/** Id tăng dần, không trùng kể cả sau khi xóa */
export function nextNumericId(items, start = 0) {
  return items.reduce((max, it) => Math.max(max, it.id), start) + 1;
}


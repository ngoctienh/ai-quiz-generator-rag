// Bản đồ màu tĩnh: thay cho các class ghép động trong bản HTML gốc
// (vd. `bg-${col}-50`) vì Tailwind bản build không nhận ra chuỗi ghép.
export const TONES = {
  indigo:  { iconBox: 'bg-indigo-50 text-indigo-600',   text: 'text-indigo-600' },
  emerald: { iconBox: 'bg-emerald-50 text-emerald-600', text: 'text-emerald-600' },
  amber:   { iconBox: 'bg-amber-50 text-amber-600',     text: 'text-amber-600' },
  purple:  { iconBox: 'bg-purple-50 text-purple-600',   text: 'text-purple-600' },
  rose:    { iconBox: 'bg-rose-50 text-rose-600',       text: 'text-rose-600' },
};

import { ArrowDownRight, ArrowUpRight, BookOpen, Minus, RotateCcw, Target } from 'lucide-react';

// Phải khớp với backend/src/utils/recommend.js
export const MIN_EVENTS = 5;

export const MUC_DO = {
  cao:        { label: 'Ưu tiên cao', cls: 'badge-rose',  node: 'bg-rose-500 text-white',  edge: 'border-l-rose-400' },
  trung_binh: { label: 'Nên ôn',      cls: 'badge-amber', node: 'bg-amber-500 text-white', edge: 'border-l-amber-400' },
  thap:       { label: 'Gợi ý thêm',  cls: 'badge-slate', node: 'bg-slate-400 text-white', edge: 'border-l-slate-300' },
};

export const KIND = {
  cung_co: { label: 'Củng cố', icon: Target },
  on_lai:  { label: 'Ôn lại',  icon: RotateCcw },
  chua_hoc:{ label: 'Chưa học', icon: BookOpen },
};

// Thứ tự hiển thị: yếu -> khá -> chưa đủ dữ liệu -> vững
export const TRANG_THAI = {
  yeu: {
    label: 'Cần củng cố', hint: 'dưới 60%', order: 0,
    cls: 'badge-rose', bar: 'bg-rose-500', dot: 'bg-rose-500',
    tile: 'bg-rose-50 border-rose-200 hover:border-rose-300', num: 'text-rose-600',
  },
  kha: {
    label: 'Khá', hint: '60–79%', order: 1,
    cls: 'badge-amber', bar: 'bg-amber-500', dot: 'bg-amber-500',
    tile: 'bg-amber-50 border-amber-200 hover:border-amber-300', num: 'text-amber-600',
  },
  chua_du_du_lieu: {
    label: 'Chưa đủ dữ liệu', hint: `dưới ${MIN_EVENTS} lượt`, order: 2,
    cls: 'badge-slate', bar: 'bg-slate-300', dot: 'bg-slate-300',
    tile: 'bg-slate-50 border-slate-200 hover:border-slate-300', num: 'text-slate-500',
  },
  vung: {
    label: 'Nắm vững', hint: 'từ 80%', order: 3,
    cls: 'badge-emerald', bar: 'bg-emerald-500', dot: 'bg-emerald-500',
    tile: 'bg-emerald-50 border-emerald-200 hover:border-emerald-300', num: 'text-emerald-600',
  },
};
export const TT_KEYS = Object.keys(TRANG_THAI).sort((a, b) => TRANG_THAI[a].order - TRANG_THAI[b].order);

export const itemKey = (monId, id) => `${monId}:${id}`;
export const daysText = (n) => (n <= 0 ? 'hôm nay' : `${n} ngày trước`);
export const toneOf = (v) => (v >= 80 ? 'text-emerald-500' : v >= 60 ? 'text-amber-500' : 'text-rose-500');

export const levelOf = (v) =>
  v === null ? { label: 'Chưa xếp hạng', emoji: '🌱' }
  : v >= 90 ? { label: 'Xuất sắc', emoji: '🏆' }
  : v >= 80 ? { label: 'Vững vàng', emoji: '🚀' }
  : v >= 60 ? { label: 'Đang tiến bộ', emoji: '📈' }
  : { label: 'Cần cố gắng', emoji: '💪' };

// Vòng tròn phần trăm. light = dùng trên nền gradient tối
export function Ring({ value, size = 'lg', light = false }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  const dim = size === 'xl' ? 'w-32 h-32' : size === 'lg' ? 'w-28 h-28' : 'w-12 h-12';
  const big = size !== 'sm';
  return (
    <div className={`relative shrink-0 ${dim}`}>
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth={big ? 9 : 11}
          className={light ? 'stroke-white/20' : 'stroke-slate-100'} />
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth={big ? 9 : 11} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)}
          className={`transition-all duration-700 ${light ? 'stroke-white' : `stroke-current ${toneOf(value)}`}`} />
      </svg>
      <div className={`absolute inset-0 flex items-center justify-center font-extrabold ${light ? 'text-white' : ''} ${big ? 'text-2xl' : 'text-[0.8125rem]'}`}>
        {value}%
      </div>
    </div>
  );
}

export function Trend({ value }) {
  if (value === 'tang') return <span className="inline-flex items-center gap-0.5 text-[0.75rem] font-semibold text-emerald-600"><ArrowUpRight className="w-3 h-3" />Tiến bộ</span>;
  if (value === 'giam') return <span className="inline-flex items-center gap-0.5 text-[0.75rem] font-semibold text-rose-600"><ArrowDownRight className="w-3 h-3" />Đang giảm</span>;
  if (value === 'on_dinh') return <span className="inline-flex items-center gap-0.5 text-[0.75rem] font-semibold text-slate-400"><Minus className="w-3 h-3" />Ổn định</span>;
  return null;
}

export function PanelHead({ title, sub, right }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[1.0625rem] font-bold leading-tight">{title}</h2>
        {sub && <p className="text-[0.8125rem] text-slate-500 mt-1 leading-relaxed">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function StatTile({ icon: Icon, tone, value, label, hint }) {
  return (
    <div className="card card-hover p-4 flex items-center gap-3.5">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <div className="text-2xl font-extrabold leading-none tabular-nums">{value}</div>
        <div className="text-[0.8125rem] font-semibold text-slate-600 mt-1.5 truncate">{label}</div>
        {hint && <div className="text-[0.75rem] text-slate-400 truncate">{hint}</div>}
      </div>
    </div>
  );
}

// Thanh thành thạo, có vạch mốc 60% / 80%
export function MasteryBar({ g }) {
  const tt = TRANG_THAI[g.trang_thai];
  const thieu = Math.max(0, MIN_EVENTS - g.so_luot);
  if (g.trang_thai === 'chua_du_du_lieu') {
    return (
      <>
        <div className="h-2 rounded-full overflow-hidden"
          style={{ backgroundImage: 'repeating-linear-gradient(135deg,#e2e8f0 0 6px,#f1f5f9 6px 12px)' }} />
        <div className="text-[0.75rem] text-slate-400 mt-1.5">
          Mới có {g.so_luot} lượt · làm thêm {thieu} lượt nữa để đánh giá · gần nhất {daysText(g.so_ngay_chua_on)}
        </div>
      </>
    );
  }
  return (
    <>
      <div className="relative h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${tt.bar}`}
          style={{ width: `${Math.max(g.do_thanh_thao, 2)}%` }} />
        <span className="absolute top-0 bottom-0 left-[60%] w-px bg-white/90" />
        <span className="absolute top-0 bottom-0 left-[80%] w-px bg-white/90" />
      </div>
      <div className="text-[0.75rem] text-slate-400 mt-1.5">
        Thành thạo <b className="text-slate-600">{g.do_thanh_thao}%</b> · đúng {g.so_dung}/{g.so_luot} lượt · gần nhất {daysText(g.so_ngay_chua_on)}
      </div>
    </>
  );
}

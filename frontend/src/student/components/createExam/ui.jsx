import { Check, CheckCircle2 } from 'lucide-react';

export const LETTERS = 'ABCDEF';

/* Thanh các bước nằm trên banner */
export function Stepper({ steps, step, maxStep, onGo }) {
  return (
    <ol className="flex items-center">
      {steps.map((s, i) => {
        const done = step > s.n;
        const active = step === s.n;
        return (
          <li key={s.n} className="flex items-center flex-1 last:flex-none min-w-0">
            <button
              type="button"
              disabled={s.n > maxStep}
              onClick={() => onGo(s.n)}
              aria-current={active ? 'step' : undefined}
              className="group flex items-center gap-3 text-left disabled:cursor-default"
            >
              <span
                className={`w-10 h-10 rounded-2xl flex items-center justify-center text-sm font-extrabold shrink-0 transition-all ${
                  active ? 'bg-white text-indigo-700 shadow-lg shadow-indigo-950/25 scale-105'
                    : done ? 'bg-emerald-400 text-white shadow-md shadow-emerald-900/20'
                    : 'bg-white/15 text-white/80 ring-1 ring-white/20'
                }`}
              >
                {done ? <Check className="w-4 h-4" strokeWidth={3} /> : s.n}
              </span>
              <span className="hidden sm:block min-w-0">
                <span className={`block text-[0.8125rem] font-bold leading-tight ${active ? 'text-white' : 'text-white/85'}`}>{s.title}</span>
                <span className="block text-xs text-white/60 leading-tight mt-0.5">{s.sub}</span>
              </span>
            </button>
            {i < steps.length - 1 && (
              <span className="flex-1 h-1 mx-3 sm:mx-4 rounded-full bg-white/20 overflow-hidden">
                <span className={`block h-full rounded-full bg-emerald-300 transition-all duration-500 ${done ? 'w-full' : 'w-0'}`} />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/* Ô thống kê nhỏ trong banner */
export function HeroStat({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-white/10 ring-1 ring-white/15 backdrop-blur px-3.5 py-2.5 min-w-0">
      <Icon className="w-4 h-4 text-white/70 shrink-0" />
      <div className="min-w-0">
        <div className="text-[0.6875rem] uppercase tracking-wider font-bold text-white/55 leading-none">{label}</div>
        <div className="text-sm font-bold text-white truncate mt-1 leading-none">{value}</div>
      </div>
    </div>
  );
}

const TONES = {
  indigo: 'bg-indigo-50 text-indigo-600',
  purple: 'bg-purple-50 text-purple-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
};

/* Khung mỗi khu vực: tiêu đề có icon + nội dung */
export function Panel({ icon: Icon, title, sub, right, children, tone = 'indigo', className = '' }) {
  return (
    <section className={`card overflow-hidden ${className}`}>
      <header className="flex items-center gap-3 px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 to-white">
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${TONES[tone]}`}>
          <Icon className="w-[18px] h-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold leading-tight">{title}</h2>
          {sub && <p className="text-[0.8125rem] text-slate-500 mt-0.5">{sub}</p>}
        </div>
        {right}
      </header>
      {children}
    </section>
  );
}

/* Nhãn nhỏ phía trên ô nhập (có thể kèm bộ đếm ký tự) */
export const Label = ({ children, hint, count, max }) => (
  <span className="flex items-baseline justify-between gap-2 text-xs font-semibold text-slate-600">
    <span>{children} {hint && <span className="font-normal text-slate-400">{hint}</span>}</span>
    {max ? (
      <span className={`font-normal tabular-nums ${count >= max ? 'text-rose-500' : 'text-slate-400'}`}>{count}/{max}</span>
    ) : null}
  </span>
);

/* Ô tick tuỳ biến */
export const Tick = ({ on }) => (
  <span className={`mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition ${
    on ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 bg-white'
  }`}>
    {on && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
  </span>
);

/* Danh sách đáp án (đáp án đúng chỉ hiện khi có trường la_dung) */
export function OptionList({ dapan, compact = false }) {
  if (!dapan?.length) return <p className="text-xs text-slate-400">Câu này chưa có đáp án.</p>;
  return (
    <ul className={compact ? 'space-y-1' : 'space-y-1.5'}>
      {dapan.map((o, i) => (
        <li key={i} className={`flex items-start gap-2.5 rounded-lg px-2.5 py-1.5 text-[0.8125rem] leading-snug ${
          o.la_dung ? 'bg-emerald-50 text-emerald-800 font-semibold ring-1 ring-emerald-200' : 'bg-slate-50 text-slate-700'
        }`}>
          <span className={`w-5 h-5 rounded-md text-[0.6875rem] font-bold flex items-center justify-center shrink-0 ${
            o.la_dung ? 'bg-emerald-600 text-white' : 'bg-white text-slate-500 border border-slate-200'
          }`}>{o.ky_tu || LETTERS[i]}</span>
          <span className="min-w-0 break-words flex-1">{o.ndda}</span>
          {o.la_dung && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />}
        </li>
      ))}
    </ul>
  );
}

/* Thanh phân bố nhiều đoạn (độ khó, nguồn câu…) */
export function StackBar({ parts }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
      {total > 0 && parts.map((p) => (
        p.value > 0 && <div key={p.label} title={`${p.label}: ${p.value}`} className={`h-full transition-all ${p.cls}`} style={{ width: `${(p.value / total) * 100}%` }} />
      ))}
    </div>
  );
}

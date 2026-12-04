import { useId } from 'react';

// Vòng tròn tiến độ (SVG) — dùng cho mục tiêu tuần
export function ProgressRing({ value, max, size = 112, stroke = 10, children }) {
  const id = useId();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef2ff" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
          style={{ transition: 'stroke-dashoffset .6s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

// Biểu đồ đường xu hướng điểm (thang 10)
export function ScoreTrend({ data }) {
  const id = useId();
  if (!data || data.length < 2) {
    return (
      <p className="text-xs text-slate-400 py-8 text-center">
        Làm ít nhất 2 bài ôn tập để xem xu hướng điểm của bạn.
      </p>
    );
  }
  const W = 480, H = 160, L = 28, R = 12, T = 14, B = 22;
  const x = (i) => L + (i * (W - L - R)) / (data.length - 1);
  const y = (v) => T + (1 - Math.max(0, Math.min(10, v)) / 10) * (H - T - B);
  const pts = data.map((d, i) => [x(i), y(d.diem)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0]},${H - B} L${pts[0][0]},${H - B} Z`;
  const last = data[data.length - 1].diem;
  const prev = data[data.length - 2].diem;
  const delta = Math.round((last - prev) * 10) / 10;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Biểu đồ xu hướng điểm">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity=".25" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 5, 10].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#e2e8f0" strokeDasharray={v === 5 ? '4 4' : '0'} />
            <text x={L - 6} y={y(v) + 3} textAnchor="end" fontSize="9" fill="#94a3b8">{v}</text>
          </g>
        ))}
        <path d={area} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke="#6366f1" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map(([px, py], i) => (
          <g key={data[i].id ?? i}>
            <circle cx={px} cy={py} r={i === pts.length - 1 ? 5 : 3.5} fill="#fff" stroke="#6366f1" strokeWidth="2" />
            <title>{`Điểm ${data[i].diem}`}</title>
          </g>
        ))}
        <text x={pts[pts.length - 1][0]} y={pts[pts.length - 1][1] - 10} textAnchor="end" fontSize="11" fontWeight="700" fill="#4338ca">
          {last}
        </text>
      </svg>
      <p className="text-[0.8125rem] text-slate-500 mt-1">
        Bài gần nhất:{' '}
        <b className={delta > 0 ? 'text-emerald-600' : delta < 0 ? 'text-rose-600' : 'text-slate-600'}>
          {delta > 0 ? `tăng ${delta}` : delta < 0 ? `giảm ${Math.abs(delta)}` : 'không đổi'} điểm
        </b>{' '}so với bài trước.
      </p>
    </div>
  );
}

const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

// 14 ngày gần nhất: cột cao = nhiều bài nộp trong ngày
export function ActivityBars({ data }) {
  const max = Math.max(1, ...data.map((d) => d.soBai));
  return (
    <div className="flex items-end gap-1.5 h-24">
      {data.map((d, i) => {
        const date = new Date(`${d.ngay}T00:00:00`);
        const h = d.soBai ? 18 + (d.soBai / max) * 82 : 8;
        const isToday = i === data.length - 1;
        return (
          <div key={d.ngay} className="flex-1 flex flex-col items-center justify-end gap-1 h-full" title={`${date.toLocaleDateString('vi-VN')}: ${d.soBai} bài`}>
            <div
              className={`w-full rounded-md transition-all ${
                d.soBai ? 'bg-gradient-to-t from-indigo-500 to-violet-400' : 'bg-slate-100'
              } ${isToday ? 'ring-2 ring-indigo-300 ring-offset-1' : ''}`}
              style={{ height: `${h}%` }}
            />
            <span className={`text-[0.625rem] ${isToday ? 'font-bold text-indigo-600' : 'text-slate-400'}`}>{THU[date.getDay()]}</span>
          </div>
        );
      })}
    </div>
  );
}

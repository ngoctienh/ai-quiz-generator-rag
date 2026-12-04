import { useEffect, useRef, useState } from 'react';
import { Coffee, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { fmtTime } from '../../../utils/format';

const MODES = {
  focus: { label: 'Tập trung', min: 25, icon: Timer, bar: 'from-indigo-500 to-violet-500' },
  short: { label: 'Nghỉ ngắn', min: 5, icon: Coffee, bar: 'from-emerald-500 to-teal-500' },
  long:  { label: 'Nghỉ dài',  min: 15, icon: Coffee, bar: 'from-sky-500 to-cyan-500' },
};

// Đồng hồ Pomodoro: 25 phút học – 5 phút nghỉ. Đếm số phiên tập trung đã hoàn thành trong ngày.
export default function FocusTimer({ onDone }) {
  const [mode, setMode] = useState('focus');
  const [left, setLeft] = useState(MODES.focus.min * 60);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const total = MODES[mode].min * 60;

  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (left > 0) return;
    setRunning(false);
    if (modeRef.current === 'focus') {
      setDone((d) => d + 1);
      onDone?.();
    }
  }, [left, onDone]);

  const pick = (m) => { setMode(m); setRunning(false); setLeft(MODES[m].min * 60); };
  const reset = () => { setRunning(false); setLeft(total); };
  const pct = Math.round(((total - left) / total) * 100);
  const M = MODES[mode];

  return (
    <div className="card p-6 space-y-5">
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {Object.entries(MODES).map(([k, v]) => (
          <button key={k} onClick={() => pick(k)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              mode === k ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
            {v.label} · {v.min}′
          </button>
        ))}
      </div>

      <div className="text-center">
        <div className="text-6xl font-extrabold tabular-nums tracking-tight">{fmtTime(Math.max(0, left))}</div>
        <div className="text-[0.8125rem] text-slate-400 mt-1.5">
          {left <= 0 ? 'Hết giờ! Nghỉ một chút nhé.' : running ? `Đang ${M.label.toLowerCase()}…` : 'Sẵn sàng bắt đầu'}
        </div>
      </div>

      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full bg-gradient-to-r ${M.bar} transition-all duration-1000`} style={{ width: `${pct}%` }} />
      </div>

      <div className="flex items-center justify-center gap-2.5">
        <button onClick={() => (left <= 0 ? reset() : setRunning((r) => !r))} className="btn-primary">
          {running ? <><Pause className="w-4 h-4" />Tạm dừng</> : <><Play className="w-4 h-4" />{left <= 0 ? 'Làm lại' : 'Bắt đầu'}</>}
        </button>
        <button onClick={reset} className="btn-secondary"><RotateCcw className="w-4 h-4" />Đặt lại</button>
      </div>

      <div className="text-center text-[0.8125rem] text-slate-500">
        Phiên tập trung hoàn thành trong lần mở trang này: <b className="text-slate-700">{done}</b>
      </div>
    </div>
  );
}

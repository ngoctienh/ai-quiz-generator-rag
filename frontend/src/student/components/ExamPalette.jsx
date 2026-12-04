import { useState } from 'react';
import { Flag, Send, Zap } from 'lucide-react';

const FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'todo', label: 'Chưa làm' },
  { key: 'flag', label: 'Đã đánh dấu' },
];

// Bảng chọn câu: thống kê + lọc + lưới số câu (dùng ở cột phải và bottom-sheet trên mobile)
export default function ExamPalette({
  order, idx, answers, feedback, flags, instant, stats, onGo, onSubmit,
}) {
  const [filter, setFilter] = useState('all');

  const stateOf = (qid) => {
    const fb = feedback[qid];
    if (fb) return fb.la_dung ? 'answered' : 'wrong';
    return answers[qid] !== undefined ? 'answered' : '';
  };
  const visible = (qid) =>
    filter === 'all' ? true : filter === 'todo' ? answers[qid] === undefined : !!flags[qid];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat value={stats.answered} label="Đã làm" tone="text-emerald-600" />
        <Stat value={stats.todo} label="Chưa làm" tone="text-slate-700" />
        <Stat value={stats.flagged} label="Đánh dấu" tone="text-amber-600" />
      </div>

      {instant && (
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-100 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-emerald-800"><Zap className="w-3.5 h-3.5" /> Đúng ngay</span>
          <b className="text-emerald-700">{stats.dung}/{stats.daKiemTra}</b>
        </div>
      )}

      <div className="flex gap-1 p-1 rounded-xl bg-slate-100">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`flex-1 px-2 py-1.5 rounded-lg text-[0.75rem] font-semibold transition ${
              filter === f.key ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-5 gap-2 max-h-[40vh] overflow-y-auto p-1 -m-1">
        {order.map((qid, i) => (
          <button
            key={qid}
            onClick={() => onGo(i)}
            title={`Câu ${i + 1}`}
            className={`pal-btn ${stateOf(qid)} ${i === idx ? 'active' : ''} ${visible(qid) ? '' : 'pal-dim'}`}
          >
            {i + 1}
            {flags[qid] && <span className="flag-dot" />}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[0.75rem] text-slate-500">
        <Legend cls="bg-emerald-100 border-emerald-300" label="Đã chọn" />
        <Legend cls="bg-white border-slate-300" label="Chưa làm" />
        <Legend cls="bg-indigo-600 border-indigo-600" label="Đang xem" />
        <span className="inline-flex items-center gap-1"><Flag className="w-3 h-3 text-amber-500 fill-amber-400" /> Xem lại</span>
        {instant && <Legend cls="bg-rose-100 border-rose-300" label="Sai" />}
      </div>

      {onSubmit && (
        <button onClick={onSubmit} className="btn-success w-full !py-2.5 text-sm">
          <Send className="w-4 h-4" /> Nộp bài
        </button>
      )}
    </div>
  );
}

const Stat = ({ value, label, tone }) => (
  <div className="py-2.5 rounded-xl bg-gradient-to-b from-white to-slate-50 border border-slate-200 shadow-sm">
    <div className={`text-lg font-extrabold leading-none ${tone}`}>{value}</div>
    <div className="text-[0.6875rem] text-slate-400 mt-1">{label}</div>
  </div>
);

const Legend = ({ cls, label }) => (
  <span className="inline-flex items-center gap-1">
    <span className={`w-3 h-3 rounded border ${cls}`} /> {label}
  </span>
);

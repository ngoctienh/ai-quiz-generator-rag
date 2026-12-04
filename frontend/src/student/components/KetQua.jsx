import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2, XCircle, MinusCircle, Clock, RotateCcw, BookOpen, Lightbulb, EyeOff,
  Bookmark, BookmarkCheck, ChevronDown, Search, Printer, Copy, Check, Trophy, Target,
  Timer, TrendingUp, TrendingDown, Minus, Loader2, ListRestart, StickyNote, ArrowUp,
  ChevronsUpDown, X, Medal, Sparkles,
} from 'lucide-react';
import { DO_KHO, fmtTime, fmtDateTime, lamBaiUrl } from '../../utils/format';
import { practiceExamService } from '../../services/practiceExamService';

/* ---------- Lưu cục bộ: đánh dấu + ghi chú theo câu hỏi ---------- */
const BM_KEY = 'ontap-bookmarks';
const NOTE_KEY = 'ontap-notes';
const readJson = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* bỏ qua */ } };

/* ---------- Xếp loại theo % đúng ---------- */
// Banner dùng chung màu chủ đạo của web (giống banner trang chủ); màu trạng thái chỉ nằm ở vòng điểm & huy hiệu
const HERO = 'bg-indigo-600';
const GRADES = [
  { min: 90, label: 'Xuất sắc', emoji: '🏆', msg: 'Tuyệt vời! Bạn nắm rất chắc nội dung này.', color: '#059669', hero: HERO, soft: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { min: 80, label: 'Giỏi', emoji: '🎯', msg: 'Rất tốt! Chỉ cần xem lại vài câu nữa là hoàn hảo.', color: '#059669', hero: HERO, soft: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { min: 65, label: 'Khá', emoji: '👍', msg: 'Khá tốt! Hãy xem lại các câu sai để hoàn thiện hơn.', color: '#4f46e5', hero: HERO, soft: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { min: 50, label: 'Trung bình', emoji: '💪', msg: 'Đã qua mức trung bình — ôn thêm phần giải thích sẽ lên nhanh.', color: '#d97706', hero: HERO, soft: 'bg-amber-50 text-amber-700 border-amber-200' },
  { min: 0, label: 'Cần cố gắng', emoji: '📚', msg: 'Cần ôn thêm. Đọc kỹ phần giải thích rồi làm lại nhé!', color: '#e11d48', hero: HERO, soft: 'bg-rose-50 text-rose-700 border-rose-200' },
];
const gradeOf = (p) => GRADES.find((g) => p >= g.min) || GRADES[GRADES.length - 1];

/* ---------- Hiệu ứng số đếm lên ---------- */
function useCountUp(target, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const to = Number(target) || 0;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setV(to); return undefined; }
    let raf;
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min((t - t0) / ms, 1);
      setV(to * (1 - (1 - p) ** 3));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/* ---------- Vòng tròn điểm ---------- */
function Ring({ percent, diem, color }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const [go, setGo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGo(true), 80); return () => clearTimeout(t); }, []);
  const shown = useCountUp(diem);
  return (
    <div className="relative w-40 h-40 shrink-0">
      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#eef2f7" strokeWidth="10" />
        <circle
          cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={go ? c * (1 - percent / 100) : c}
          style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(.22,1,.36,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-extrabold tabular-nums leading-none" style={{ color }}>
          {(Math.round(shown * 10) / 10).toString()}
        </span>
        <span className="text-[0.8125rem] text-slate-400 font-medium mt-1">/ 10 điểm</span>
      </div>
    </div>
  );
}

/* ---------- Pháo giấy cho kết quả tốt ---------- */
function Confetti() {
  const pieces = useMemo(
    () => Array.from({ length: 28 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.6,
      dur: 2.2 + Math.random() * 1.6,
      size: 6 + Math.random() * 6,
      rot: Math.random() * 360,
      color: ['#fbbf24', '#f472b6', '#60a5fa', '#34d399', '#a78bfa', '#fb7185'][i % 6],
    })),
    []
  );
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none no-print" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${p.left}%`, width: p.size, height: p.size * 0.5, background: p.color,
            animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, transform: `rotate(${p.rot}deg)`,
          }}
        />
      ))}
    </div>
  );
}

/* ---------- Thẻ thống kê nhỏ ---------- */
function Stat({ icon: Icon, tone, bg, label, value, hint }) {
  return (
    <div className="p-3.5 rounded-2xl bg-white/90 border border-white/60 shadow-sm text-left flex items-center gap-3">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${bg}`}>
        <Icon className={`w-[18px] h-[18px] ${tone}`} />
      </div>
      <div className="min-w-0">
        <div className="text-xl font-extrabold leading-none tabular-nums text-slate-800">{value}</div>
        <div className="text-[0.7812rem] text-slate-500 mt-1 truncate">{label}{hint ? ` · ${hint}` : ''}</div>
      </div>
    </div>
  );
}

/* ---------- Phân tích theo độ khó ---------- */
function DifficultyBreakdown({ chiTiet }) {
  const rows = [1, 2, 3].map((k) => {
    const qs = chiTiet.filter((x) => x.do_kho === k);
    const dung = qs.filter((x) => x.la_dung).length;
    return { k, tong: qs.length, dung, pct: qs.length ? Math.round((dung / qs.length) * 100) : 0 };
  }).filter((r) => r.tong > 0);
  if (!rows.length) return null;
  const bar = { 1: 'bg-emerald-500', 2: 'bg-amber-500', 3: 'bg-rose-500' };
  return (
    <div className="card p-5">
      <h3 className="text-sm font-bold flex items-center gap-2 mb-3.5"><Target className="w-4 h-4 text-indigo-500" /> Theo độ khó</h3>
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.k}>
            <div className="flex items-center justify-between text-[0.8125rem] mb-1">
              <span className={`badge ${DO_KHO[r.k].cls}`}>{DO_KHO[r.k].label}</span>
              <span className="text-slate-500 tabular-nums"><b className="text-slate-800">{r.dung}</b>/{r.tong} câu · {r.pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className={`h-full rounded-full ${bar[r.k]} transition-all duration-700`} style={{ width: `${r.pct}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- So sánh với các lần làm trước ---------- */
function Progress({ meta, loai, noidungId, currentId, diem }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let off = false;
    if (!loai || !noidungId) { setRows([]); return undefined; }
    practiceExamService.history()
      .then((r) => {
        if (off) return;
        const same = (r.results || [])
          .filter((x) => x.loai === loai && String(x.noidung_id) === String(noidungId))
          .sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id)
          .slice(-6);
        setRows(same);
      })
      .catch(() => !off && setRows([]));
    return () => { off = true; };
  }, [loai, noidungId]);

  if (!rows || rows.length < 2) return null;
  const idx = currentId ? rows.findIndex((x) => x.id === Number(currentId)) : rows.length - 1;
  const cur = idx >= 0 ? idx : rows.length - 1;
  const prev = cur > 0 ? rows[cur - 1] : null;
  const delta = prev && prev.diem != null ? Math.round((Number(diem) - Number(prev.diem)) * 10) / 10 : null;
  const best = Math.max(...rows.map((x) => Number(x.diem) || 0));
  const DeltaIcon = delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : Minus;
  const dTone = delta > 0 ? 'text-emerald-600 bg-emerald-50' : delta < 0 ? 'text-rose-600 bg-rose-50' : 'text-slate-500 bg-slate-100';

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-2 mb-3">
        <h3 className="text-sm font-bold flex items-center gap-2"><TrendingUp className="w-4 h-4 text-indigo-500" /> Tiến bộ qua các lần làm</h3>
        {delta !== null && (
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.7812rem] font-bold ${dTone}`}>
            <DeltaIcon className="w-3 h-3" /> {delta > 0 ? '+' : ''}{delta} điểm
          </span>
        )}
      </div>
      <div className="flex items-end gap-2 h-24">
        {rows.map((x, i) => {
          const d = Number(x.diem) || 0;
          const isCur = i === cur;
          return (
            <div key={x.id} className="flex-1 flex flex-col items-center gap-1 min-w-0" title={`${fmtDateTime(x.created_at)} · ${d} điểm`}>
              <span className={`text-[0.7188rem] font-bold tabular-nums ${isCur ? 'text-indigo-600' : 'text-slate-400'}`}>{d}</span>
              <div className="w-full flex-1 flex items-end">
                <div
                  className={`w-full rounded-t-lg transition-all duration-700 ${isCur ? 'bg-gradient-to-t from-indigo-600 to-violet-500' : 'bg-slate-200'}`}
                  style={{ height: `${Math.max(d * 10, 6)}%` }}
                />
              </div>
              <span className="text-[0.6562rem] text-slate-400">L{i + 1}</span>
            </div>
          );
        })}
      </div>
      <p className="text-[0.7812rem] text-slate-500 mt-2.5 flex items-center gap-1.5">
        <Medal className="w-3.5 h-3.5 text-amber-500" /> Điểm cao nhất: <b className="text-slate-700">{best}</b>
        {Number(diem) >= best && <span className="badge badge-amber !py-0 !text-[0.7188rem]">Kỷ lục mới</span>}
      </p>
    </div>
  );
}

/* ---------- Bảng điều hướng câu hỏi ---------- */
function Navigator({ chiTiet, bookmarks, onJump }) {
  return (
    <div className="card p-5 no-print">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold">Bảng câu hỏi</h3>
        <div className="flex gap-2.5 text-[0.7188rem] text-slate-500">
          <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded bg-emerald-400" />Đúng</span>
          <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded bg-rose-400" />Sai</span>
          <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded bg-slate-300" />Trống</span>
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.4rem,1fr))] gap-1.5">
        {chiTiet.map((x, i) => {
          const st = x.la_dung ? 'dung' : x.da_chon === null ? 'trong' : 'sai';
          const cls = st === 'dung' ? 'pal-btn answered' : st === 'sai' ? 'pal-btn wrong' : 'pal-btn';
          return (
            <button key={x.cauhoi_id} type="button" className={cls} onClick={() => onJump(x.cauhoi_id)} title={`Câu ${i + 1}`}>
              {i + 1}
              {bookmarks[x.cauhoi_id] && <span className="flag-dot" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Từng câu trong phần xem lại ---------- */
const STATUS = {
  dung:  { label: 'Đúng',         cls: 'badge-emerald', icon: CheckCircle2, stripe: 'bg-emerald-500' },
  sai:   { label: 'Sai',          cls: 'badge-rose',    icon: XCircle,      stripe: 'bg-rose-500' },
  trong: { label: 'Chưa trả lời', cls: 'badge-amber',   icon: MinusCircle,  stripe: 'bg-amber-400' },
};

function ReviewItem({ item, index, showAnswer, open, onToggle, marked, onMark, note, onNote, onAskAi }) {
  const st = item.la_dung ? 'dung' : item.da_chon === null ? 'trong' : 'sai';
  const { label, cls, icon: Icon, stripe } = STATUS[st];
  const [noteOpen, setNoteOpen] = useState(!!note);

  const optClass = (d) => {
    const chosen = item.da_chon === d.id;
    if (showAnswer) {
      if (d.la_dung) return 'border-emerald-300 bg-emerald-50';
      if (chosen) return 'border-rose-300 bg-rose-50';
    } else if (chosen) {
      return item.la_dung ? 'border-emerald-300 bg-emerald-50' : 'border-rose-300 bg-rose-50';
    }
    return 'border-slate-200 bg-white';
  };

  return (
    <div id={`q-${item.cauhoi_id}`} className="card relative overflow-hidden scroll-mt-24 slide-in">
      <span className={`absolute left-0 top-0 bottom-0 w-1 ${stripe}`} />
      <div className="flex items-start gap-3 p-5 pl-6">
        <button type="button" onClick={onToggle} className="flex-1 text-left min-w-0" aria-expanded={open}>
          <p className="text-[0.9375rem] font-semibold leading-relaxed">
            <span className="text-indigo-600">Câu {index + 1}.</span> {item.nd}
          </p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            <span className={`badge ${DO_KHO[item.do_kho]?.cls || 'badge-slate'}`}>{DO_KHO[item.do_kho]?.label}</span>
            <span className={`badge ${cls}`}><Icon className="w-3 h-3" />{label}</span>
            {note && <span className="badge badge-purple"><StickyNote className="w-3 h-3" />Có ghi chú</span>}
          </div>
        </button>
        <div className="flex items-center gap-0.5 shrink-0 no-print">
          <button
            type="button" onClick={onMark} className={`icon-btn ${marked ? 'on' : ''}`}
            title={marked ? 'Bỏ đánh dấu' : 'Đánh dấu để xem lại'} aria-pressed={marked}
          >
            {marked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          </button>
          <button type="button" onClick={onToggle} className="icon-btn" aria-label={open ? 'Thu gọn' : 'Mở rộng'}>
            <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      <div className={`${open ? 'block' : 'hidden'} print:block px-5 pl-6 pb-5 space-y-3`}>
        <div className="space-y-2">
          {item.dapan.map((d) => {
            const chosen = item.da_chon === d.id;
            return (
              <div key={d.id} className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border-[1.5px] text-sm ${optClass(d)}`}>
                <span className="opt-key">{d.ky_tu}</span>
                <span className="flex-1 text-slate-700">{d.ndda}</span>
                {chosen && <span className="text-[0.8125rem] font-bold text-slate-500">Bạn chọn</span>}
                {showAnswer && d.la_dung && <span className="text-[0.8125rem] font-bold text-emerald-700">Đáp án đúng</span>}
              </div>
            );
          })}
          {st === 'trong' && <p className="text-[0.8125rem] text-amber-700 pl-1">Bạn chưa chọn đáp án cho câu này.</p>}
        </div>

        {showAnswer && item.giai_thich && (
          <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-100 text-[0.8125rem] text-slate-700 leading-relaxed flex gap-2">
            <Lightbulb className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
            <span><b className="text-indigo-700">Giải thích: </b>{item.giai_thich}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          {!noteOpen ? (
            <button type="button" onClick={() => setNoteOpen(true)} className="text-[0.8125rem] font-semibold text-slate-500 hover:text-indigo-600 inline-flex items-center gap-1.5">
              <StickyNote className="w-3.5 h-3.5" /> Thêm ghi chú cá nhân
            </button>
          ) : (
            <span className="text-[0.78rem] font-semibold text-slate-500 inline-flex items-center gap-1">
              <StickyNote className="w-3.5 h-3.5" /> Ghi chú cá nhân
            </span>
          )}

          {showAnswer && onAskAi && (
            <button
              type="button"
              onClick={() => onAskAi(item, index)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[0.78rem] font-semibold transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {st === 'dung' ? 'Hỏi AI mở rộng câu này' : 'Hỏi AI vì sao câu này sai'}
            </button>
          )}
        </div>

        {noteOpen && (
          <div className="no-print">
            <textarea
              value={note} onChange={(e) => onNote(e.target.value)} rows={2} maxLength={500}
              placeholder="Ghi chú của bạn (lưu trên thiết bị này)…" className="input text-[0.8125rem] resize-y"
            />
          </div>
        )}
      </div>
    </div>
  );
}

/* ================= TRANG KẾT QUẢ ================= */
export default function KetQua({ result, onRetry }) {
  const navigate = useNavigate();
  const { meta } = result;
  const tong = result.tongSo || result.chiTiet.length || 1;
  const percent = Math.round((result.soDung / tong) * 100);
  const soBoTrong = result.soBoTrong ?? result.chiTiet.filter((x) => x.da_chon === null).length;
  const soSai = Math.max(0, tong - result.soDung - soBoTrong);
  const grade = gradeOf(percent);
  const canRetry = meta.cho_lam_lai;
  const ketquaId = result.ketquaId;
  const avgSec = result.thoiGian ? Math.round(result.thoiGian / tong) : 0;

  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [openSet, setOpenSet] = useState(() => new Set(result.chiTiet.filter((x) => !x.la_dung).map((x) => x.cauhoi_id)));
  const [bookmarks, setBookmarks] = useState(() => readJson(BM_KEY, {}));
  const [notes, setNotes] = useState(() => readJson(NOTE_KEY, {}));
  const [copied, setCopied] = useState(false);
  const [making, setMaking] = useState(false);
  const [makeErr, setMakeErr] = useState('');
  const [showTop, setShowTop] = useState(false);
  const noteTimer = useRef(null);

  useEffect(() => {
    const h = () => setShowTop(window.scrollY > 600);
    window.addEventListener('scroll', h, { passive: true });
    return () => window.removeEventListener('scroll', h);
  }, []);
  useEffect(() => () => clearTimeout(noteTimer.current), []);

  const counts = useMemo(() => ({
    all: result.chiTiet.length,
    sai: result.chiTiet.filter((x) => !x.la_dung && x.da_chon !== null).length,
    trong: result.chiTiet.filter((x) => x.da_chon === null).length,
    dung: result.chiTiet.filter((x) => x.la_dung).length,
    mark: result.chiTiet.filter((x) => bookmarks[x.cauhoi_id]).length,
  }), [result, bookmarks]);

  const list = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return result.chiTiet
      .map((item, i) => ({ item, i }))
      .filter(({ item }) => {
        if (filter === 'sai' && !(!item.la_dung && item.da_chon !== null)) return false;
        if (filter === 'trong' && item.da_chon !== null) return false;
        if (filter === 'dung' && !item.la_dung) return false;
        if (filter === 'mark' && !bookmarks[item.cauhoi_id]) return false;
        if (kw && !(item.nd + ' ' + item.dapan.map((d) => d.ndda).join(' ')).toLowerCase().includes(kw)) return false;
        return true;
      });
  }, [result, filter, q, bookmarks]);

  const toggleOpen = (id) => setOpenSet((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOpen = list.length > 0 && list.every(({ item }) => openSet.has(item.cauhoi_id));
  const toggleAll = () => setOpenSet(allOpen ? new Set() : new Set(result.chiTiet.map((x) => x.cauhoi_id)));

  const toggleMark = (id) => setBookmarks((b) => {
    const n = { ...b };
    if (n[id]) delete n[id]; else n[id] = true;
    writeJson(BM_KEY, n);
    return n;
  });
  const setNote = (id, text) => setNotes((m) => {
    const n = { ...m };
    if (text.trim()) n[id] = text; else delete n[id];
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => writeJson(NOTE_KEY, n), 300);
    return n;
  });

  const jump = (id) => {
    setFilter('all');
    setQ('');
    setOpenSet((s) => new Set(s).add(id));
    setTimeout(() => document.getElementById(`q-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  const copySummary = async () => {
    const text = [
      `📘 ${meta.title} (${meta.tenmon})`,
      `Điểm: ${result.diem}/10 — ${grade.label} (${percent}%)`,
      `Đúng ${result.soDung} · Sai ${soSai} · Bỏ trống ${soBoTrong} · ${fmtTime(result.thoiGian)}`,
    ].join('\n');
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* bỏ qua */ }
  };

  // Mở Trợ lý AI kèm đầy đủ ngữ cảnh câu hỏi để giải thích theo giáo trình
  const askAiForQuestion = (item, idx) => {
    const chosenOpt = item.dapan.find((d) => d.id === item.da_chon);
    const correctOpt = item.dapan.find((d) => d.la_dung);
    window.dispatchEvent(
      new CustomEvent('edusmart:ask-ai', {
        detail: {
          subjectId: meta.mon_id || null,
          subjectName: meta.tenmon || '',
          question: `Giải thích chi tiết theo giáo trình cho Câu ${idx + 1}: "${item.nd}"`,
          explainContext: {
            questionId: item.cauhoi_id,
            attemptId: ketquaId || null,
            questionText: item.nd,
            options: item.dapan.map((d) => `${d.ky_tu}. ${d.ndda}`),
            chosenAnswer: chosenOpt ? `${chosenOpt.ky_tu}. ${chosenOpt.ndda}` : null,
            correctAnswer: correctOpt ? `${correctOpt.ky_tu}. ${correctOpt.ndda}` : null,
            teacherExplanation: item.giai_thich || null,
          },
        },
      })
    );
  };

  // Tạo đề riêng chỉ gồm các câu sai/bỏ trống rồi chuyển sang làm ngay
  const retryWrong = async () => {
    setMaking(true);
    setMakeErr('');
    try {
      const out = await practiceExamService.createExamFromAttempt(ketquaId, 'sai');
      navigate(lamBaiUrl('dethi', out.id));
    } catch (e) {
      setMakeErr(e.message);
    } finally {
      setMaking(false);
    }
  };

  const chips = [
    ['all', 'Tất cả', counts.all],
    ['sai', 'Sai', counts.sai],
    ['trong', 'Bỏ trống', counts.trong],
    ['dung', 'Đúng', counts.dung],
    ['mark', 'Đã đánh dấu', counts.mark],
  ];

  return (
    <div className="space-y-5 pb-10">
      {/* ===== Hero ===== */}
      <div className="card overflow-hidden relative">
        <div className={`relative ${grade.hero} px-6 sm:px-10 pt-8 pb-24 text-white text-center`}>
          <div className="absolute inset-0 opacity-30" style={{ background: 'radial-gradient(circle at 20% 10%, #fff3, transparent 45%), radial-gradient(circle at 90% 90%, #fff3, transparent 40%)' }} />
          {percent >= 80 && <Confetti />}
          <div className="relative space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur text-[0.8125rem] font-semibold">
              <BookOpen className="w-3.5 h-3.5" /> {meta.tenmon}
            </span>
            <h1 className="text-lg sm:text-xl font-extrabold leading-snug">{meta.title}</h1>
            {result.ngay && <p className="text-[0.8125rem] text-white/80">Làm lúc {fmtDateTime(result.ngay)}</p>}
          </div>
        </div>

        <div className="relative -mt-16 px-5 sm:px-8 pb-7">
          <div className="flex flex-col md:flex-row items-center gap-6 md:gap-8 bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-900/5 p-6">
            <Ring percent={percent} diem={result.diem} color={grade.color} />
            <div className="flex-1 text-center md:text-left space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                <span className={`badge !text-sm !px-3 !py-1 ${grade.soft}`}>{grade.emoji} {grade.label}</span>
                <span className="badge badge-slate"><Trophy className="w-3 h-3" /> {percent}% chính xác</span>
              </div>
              <p className="text-[0.9375rem] text-slate-600">{grade.msg}</p>
              <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
                <div className="bg-emerald-500 transition-all duration-700" style={{ width: `${(result.soDung / tong) * 100}%` }} />
                <div className="bg-rose-500 transition-all duration-700" style={{ width: `${(soSai / tong) * 100}%` }} />
                <div className="bg-amber-400 transition-all duration-700" style={{ width: `${(soBoTrong / tong) * 100}%` }} />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-left">
                <Stat icon={CheckCircle2} tone="text-emerald-600" bg="bg-emerald-50" label="Đúng" value={result.soDung} />
                <Stat icon={XCircle} tone="text-rose-600" bg="bg-rose-50" label="Sai" value={soSai} />
                <Stat icon={MinusCircle} tone="text-amber-600" bg="bg-amber-50" label="Bỏ trống" value={soBoTrong} />
                <Stat icon={Clock} tone="text-slate-600" bg="bg-slate-100" label="Thời gian" value={fmtTime(result.thoiGian)} hint={avgSec ? `${avgSec}s/câu` : ''} />
              </div>
            </div>
          </div>

          {result.daLuu && (
            <p className="text-[0.8125rem] text-emerald-700 text-center mt-4 no-print">
              ✓ Kết quả đã được lưu — xem lại ở mục <Link to="/ket-qua" className="font-bold underline">Kết quả thi</Link>.
            </p>
          )}

          <div className="flex flex-wrap justify-center gap-2.5 pt-4 no-print">
            <button onClick={onRetry} disabled={!canRetry} className="btn-primary" title={canRetry ? '' : 'Bài này không cho làm lại'}>
              <RotateCcw className="w-4 h-4" /> Làm lại
            </button>
            {ketquaId && (counts.sai + counts.trong) > 0 && (
              <button onClick={retryWrong} disabled={making} className="btn-success">
                {making ? <Loader2 className="w-4 h-4 animate-spin" /> : <ListRestart className="w-4 h-4" />}
                Luyện lại {counts.sai + counts.trong} câu chưa đúng
              </button>
            )}
            <Link to="/on-tap" className="btn-secondary"><BookOpen className="w-4 h-4" /> Chọn nội dung khác</Link>
            <button onClick={copySummary} className="btn-secondary">
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />} {copied ? 'Đã chép' : 'Chép kết quả'}
            </button>
            <button onClick={() => window.print()} className="btn-secondary"><Printer className="w-4 h-4" /> In</button>
          </div>
          {makeErr && <p className="text-[0.8125rem] text-rose-600 text-center mt-3">{makeErr}</p>}
        </div>
      </div>

      {/* ===== Phân tích ===== */}
      <div className="grid gap-4 md:grid-cols-2">
        <DifficultyBreakdown chiTiet={result.chiTiet} />
        <Progress meta={meta} loai={result.loai || meta.loai} noidungId={result.noidungId || meta.id} currentId={ketquaId} diem={result.diem} />
      </div>

      <Navigator chiTiet={result.chiTiet} bookmarks={bookmarks} onJump={jump} />

      {/* ===== Xem lại bài làm ===== */}
      <div className="sticky top-0 z-20 -mx-1 px-1 py-2 bg-slate-50/90 backdrop-blur no-print">
        <div className="card p-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold mr-auto pl-1">Xem lại bài làm</h2>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm trong câu hỏi…"
                className="input !py-1.5 !pl-8 !pr-7 text-[0.8125rem] !w-44 sm:!w-56"
              />
              {q && (
                <button type="button" onClick={() => setQ('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Xoá tìm kiếm">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button type="button" onClick={toggleAll} className="btn-secondary !py-1.5 !px-3 !text-[0.8125rem]">
              <ChevronsUpDown className="w-3.5 h-3.5" /> {allOpen ? 'Thu gọn' : 'Mở rộng'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {chips.map(([k, l, n]) => (
              <button
                key={k} type="button" onClick={() => setFilter(k)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition inline-flex items-center gap-1.5 ${
                  filter === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-200'
                }`}
              >
                {l}
                <span className={`px-1.5 rounded-full text-[0.6875rem] tabular-nums ${filter === k ? 'bg-white/25' : 'bg-slate-100 text-slate-500'}`}>{n}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {!meta.hien_dap_an && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-100 text-xs text-amber-800 flex items-center gap-2">
          <EyeOff className="w-4 h-4 shrink-0" /> Giảng viên đã tắt hiển thị đáp án đúng cho bài này.
        </div>
      )}

      <div className="space-y-3">
        {list.length === 0 && (
          <div className="card p-10 text-center text-sm text-slate-400">
            {filter === 'sai' && counts.sai === 0 && counts.trong === 0 ? '🎉 Bạn không sai câu nào!' : 'Không có câu nào phù hợp.'}
          </div>
        )}
        {list.map(({ item, i }) => (
          <ReviewItem
            key={item.cauhoi_id} item={item} index={i} showAnswer={meta.hien_dap_an}
            open={openSet.has(item.cauhoi_id)} onToggle={() => toggleOpen(item.cauhoi_id)}
            marked={!!bookmarks[item.cauhoi_id]} onMark={() => toggleMark(item.cauhoi_id)}
            note={notes[item.cauhoi_id] || ''} onNote={(t) => setNote(item.cauhoi_id, t)}
            onAskAi={meta.hien_dap_an ? askAiForQuestion : null}
          />
        ))}
      </div>

      {showTop && (
        <button
          type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-6 left-6 lg:left-72 w-10 h-10 rounded-full bg-white border border-slate-200 shadow-lg text-slate-600 hover:text-indigo-600 flex items-center justify-center z-30 no-print"
          aria-label="Lên đầu trang"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Clock, Loader2, RotateCcw, Search, Target, TrendingUp, ClipboardCheck, Eye, Trophy, Flame, Timer,
  FilePlus2, Download, MoreHorizontal, XCircle, Copy, ChevronDown, ArrowUpRight, ArrowDownRight, Minus,
  LayoutList, Layers, X, CheckCircle2, AlertTriangle, History, Award, Play,
} from 'lucide-react';
import { practiceExamService } from '../../services/practiceExamService';
import { diemTone, fmtTime, lamBaiUrl } from '../../utils/format';

// Khớp loai server trả về (PracticeResult.LOAI_SQL): baitap = nội dung ôn tập của giảng viên,
// chude = ôn theo chủ đề, dethi = đề do chính sinh viên tạo (CSDL mới không còn "chương")
const LOAI = {
  baitap: { label: 'Bài ôn tập', cls: 'badge-indigo' },
  chude: { label: 'Chủ đề', cls: 'badge-amber' },
  dethi: { label: 'Đề của tôi', cls: 'badge-emerald' },
};
const MUC = {
  gioi: { label: 'Giỏi (≥ 8)', test: (d) => d >= 8 },
  dat: { label: 'Đạt (5 – 7.9)', test: (d) => d >= 5 && d < 8 },
  yeu: { label: 'Cần ôn (< 5)', test: (d) => d < 5 },
};
const KHOANG = { 0: 'Mọi lúc', 7: '7 ngày qua', 30: '30 ngày qua', 90: '90 ngày qua' };
const SAP_XEP = { moi: 'Mới nhất', cu: 'Cũ nhất', cao: 'Điểm cao nhất', thap: 'Điểm thấp nhất' };
const PAGE = 20;

const fmt = (v, suffix = '') => (v === null || v === undefined ? '—' : `${v}${suffix}`);
const num = (v) => Number(v || 0);
const r1 = (v) => Math.round(v * 10) / 10;
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (v) => { const d = new Date(v); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const examKey = (r) => `${r.loai}:${r.noidung_id ?? r.id}`;
const fmtHour = (v) => new Date(v).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const shortDate = (v) => new Date(v).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
const fullDate = (v) => new Date(v).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

// "Hôm nay" / "Hôm qua" / "30/05/2026"
function dayLabel(v) {
  const now = new Date();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (dayKey(v) === dayKey(now)) return 'Hôm nay';
  if (dayKey(v) === dayKey(yest)) return 'Hôm qua';
  return fullDate(v);
}

// 5400 -> "1 giờ 30 phút"
const fmtTong = (sec) => {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} phút`;
  return `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}`;
};

const scoreRing = (d) => (d >= 8 ? '#059669' : d >= 5 ? '#d97706' : '#e11d48');

/* ───────────── Các khối nhỏ ───────────── */

function StatCard({ icon: Icon, tone, label, value, sub }) {
  return (
    <div className="card p-4 flex items-center gap-3.5 min-w-0">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <div className="text-xs text-slate-500 font-medium truncate">{label}</div>
        <div className="text-2xl font-extrabold mt-0.5 leading-none tabular-nums">{value}</div>
        {sub && <div className="text-[0.75rem] text-slate-400 mt-1 truncate">{sub}</div>}
      </div>
    </div>
  );
}

// Vòng tròn điểm nhỏ
function Ring({ diem }) {
  const d = diem === null || diem === undefined ? null : Number(diem);
  const r = 20;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative w-[52px] h-[52px] shrink-0">
      <svg viewBox="0 0 48 48" className="w-full h-full -rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" stroke="#f1f5f9" strokeWidth="5" />
        {d !== null && (
          <circle cx="24" cy="24" r={r} fill="none" stroke={scoreRing(d)} strokeWidth="5" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(d, 10) / 10)} />
        )}
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center text-[0.9375rem] font-extrabold tabular-nums ${diemTone(d)}`}>{fmt(d)}</span>
    </div>
  );
}

// Thanh đúng / sai / bỏ trống
function ResultBar({ r }) {
  const tong = r.so_cau || 1;
  const parts = [
    { v: r.so_dung, cls: 'bg-emerald-500', t: 'Đúng' },
    { v: Math.max(0, r.so_sai - r.so_bo_trong), cls: 'bg-rose-400', t: 'Sai' },
    { v: r.so_bo_trong, cls: 'bg-slate-300', t: 'Bỏ trống' },
  ];
  return (
    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden flex w-full max-w-[220px]">
      {parts.map((p) => p.v > 0 && (
        <div key={p.t} title={`${p.t}: ${p.v}`} className={`h-full ${p.cls}`} style={{ width: `${(p.v / tong) * 100}%` }} />
      ))}
    </div>
  );
}

// So với lần làm trước của cùng đề
function Delta({ now, prev }) {
  if (prev === null || prev === undefined || now === null || now === undefined) return null;
  const d = r1(Number(now) - Number(prev));
  if (d === 0) return <span className="inline-flex items-center gap-0.5 text-[0.75rem] font-bold text-slate-400"><Minus className="w-3 h-3" />0</span>;
  const up = d > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[0.75rem] font-bold ${up ? 'text-emerald-600' : 'text-rose-600'}`} title="So với lần làm trước của cùng đề">
      <Icon className="w-3.5 h-3.5" />{up ? '+' : ''}{d}
    </span>
  );
}

// Lịch hoạt động 16 tuần gần nhất: bấm 1 ô để lọc theo ngày
function Heatmap({ results, day, onPick }) {
  const WEEKS = 16;
  const { cols, counts } = useMemo(() => {
    const counts = new Map();
    results.forEach((r) => { const k = dayKey(r.created_at); counts.set(k, (counts.get(k) || 0) + 1); });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(today);
    start.setDate(today.getDate() - ((today.getDay() + 6) % 7) - (WEEKS - 1) * 7); // thứ Hai của tuần đầu
    const cols = [];
    for (let w = 0; w < WEEKS; w++) {
      const col = [];
      for (let d = 0; d < 7; d++) {
        const x = new Date(start);
        x.setDate(start.getDate() + w * 7 + d);
        col.push({ date: x, key: dayKey(x), future: x > today });
      }
      cols.push(col);
    }
    return { cols, counts };
  }, [results]);

  const shade = (n) => (n === 0 ? 'bg-slate-100' : n === 1 ? 'bg-indigo-200' : n === 2 ? 'bg-indigo-400' : 'bg-indigo-600');
  const monthOf = (col) => col[0].date.getMonth();

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <div className="text-sm font-bold">Hoạt động ôn tập</div>
          <div className="text-[0.8125rem] text-slate-400 mt-0.5">{WEEKS} tuần gần nhất — bấm vào một ngày để lọc</div>
        </div>
        <div className="flex items-center gap-1.5 text-[0.75rem] text-slate-400">
          Ít {[0, 1, 2, 3].map((n) => <span key={n} className={`w-3 h-3 rounded-[3px] ${shade(n)}`} />)} Nhiều
        </div>
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-2">
          <div className="grid grid-rows-7 gap-1 pt-[18px] text-[0.6875rem] text-slate-400 font-medium">
            {['T2', '', 'T4', '', 'T6', '', 'CN'].map((t, i) => <span key={i} className="h-3.5 leading-[14px]">{t}</span>)}
          </div>
          <div className="flex gap-1">
            {cols.map((col, ci) => (
              <div key={ci} className="flex flex-col gap-1">
                <span className="h-3.5 text-[0.6875rem] leading-[14px] text-slate-400 font-medium whitespace-nowrap">
                  {ci === 0 || monthOf(col) !== monthOf(cols[ci - 1]) ? `Th${monthOf(col) + 1}` : ''}
                </span>
                {col.map((c) => {
                  const n = counts.get(c.key) || 0;
                  if (c.future) return <span key={c.key} className="w-3.5 h-3.5" />;
                  const on = day === c.key;
                  return (
                    <button key={c.key} type="button" disabled={n === 0}
                      onClick={() => onPick(on ? '' : c.key)}
                      title={`${fullDate(c.date)}: ${n} lần làm bài`}
                      className={`w-3.5 h-3.5 rounded-[3px] transition ${shade(n)} ${on ? 'ring-2 ring-offset-1 ring-indigo-600' : ''} ${n ? 'hover:ring-2 hover:ring-indigo-300 cursor-pointer' : 'cursor-default'}`} />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Biểu đồ cột điểm các lần làm gần nhất (cũ -> mới): trục điểm 0–10, vạch mốc 5 (đạt) và 8 (giỏi),
// đường điểm trung bình, màu cột theo mức điểm, rê chuột vào cột để xem chi tiết
const BAR = {
  gioi: 'from-emerald-400 to-emerald-600',
  dat: 'from-amber-300 to-amber-500',
  yeu: 'from-rose-400 to-rose-500',
};
const barOf = (d) => (d >= 8 ? BAR.gioi : d >= 5 ? BAR.dat : BAR.yeu);

function Trend({ items }) {
  const last = [...items].slice(0, 12).reverse();
  if (last.length < 2) return null;
  const scores = last.map((r) => Number(r.diem || 0));
  const avg = r1(scores.reduce((s, x) => s + x, 0) / scores.length);
  const best = Math.max(...scores);
  const colCls = 'flex-1 max-w-[72px] min-w-0';

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 mb-5">
        <div>
          <div className="text-sm font-bold">Điểm {last.length} lần làm gần nhất</div>
          <div className="text-[0.8125rem] text-slate-400 mt-0.5">
            Trung bình <b className="text-slate-600">{avg}</b> · cao nhất <b className="text-slate-600">{best}</b>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[0.75rem] text-slate-500">
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm bg-emerald-500" />Từ 8</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm bg-amber-500" />5 – 7.9</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm bg-rose-500" />Dưới 5</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3 border-t-2 border-dashed border-indigo-400" />Trung bình</span>
        </div>
      </div>

      <div className="flex gap-2 mt-6">
        <div className="relative w-5 h-44 shrink-0 text-[0.75rem] text-slate-400 font-medium tabular-nums">
          {[0, 5, 10].map((v) => (
            <span key={v} className="absolute right-0 translate-y-1/2" style={{ bottom: `${v * 10}%` }}>{v}</span>
          ))}
        </div>

        <div className="flex-1 min-w-0">
          <div className="relative h-44">
            {[0, 5, 10].map((v) => (
              <div key={v} className={`absolute inset-x-0 border-t ${v === 0 ? 'border-slate-200' : 'border-dashed border-slate-200'}`}
                style={{ bottom: `${v * 10}%` }} />
            ))}
            <div className="absolute inset-x-0 border-t-2 border-dashed border-indigo-400/70 z-10 pointer-events-none"
              style={{ bottom: `${avg * 10}%` }}>
              <span className="absolute right-0 -top-5 text-[0.75rem] font-bold text-indigo-600 bg-indigo-50 rounded px-1.5 py-0.5">
                TB {avg}
              </span>
            </div>

            <div className="relative h-full flex items-end justify-around gap-2 px-1">
              {last.map((r, i) => {
                const d = scores[i];
                return (
                  <div key={r.id} className={`group relative h-full flex items-end justify-center ${colCls}`}>
                    <div className={`relative w-full rounded-t-lg bg-gradient-to-t ${barOf(d)} shadow-sm transition-all duration-300 group-hover:brightness-110`}
                      style={{ height: `${Math.max(d * 10, 3)}%` }}>
                      <span className="absolute -top-5 inset-x-0 text-center text-[0.8125rem] font-extrabold text-slate-600 tabular-nums">{d}</span>
                    </div>
                    <div className="hidden group-hover:block absolute bottom-full mb-8 left-1/2 -translate-x-1/2 z-20 w-40 rounded-lg bg-slate-800 text-white text-[0.75rem] leading-snug p-2.5 shadow-lg pointer-events-none">
                      <div className="font-bold truncate">{r.tieu_de}</div>
                      <div className="text-slate-300 mt-0.5">{fmtHour(r.created_at)} · {shortDate(r.created_at)} · {fmtTime(r.thoi_gian_giay)}</div>
                      <div className="mt-1 font-semibold">Điểm {d}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-around gap-2 px-1 mt-2">
            {last.map((r) => (
              <div key={r.id} className={`${colCls} text-center text-[0.75rem] text-slate-400 font-medium truncate`}>
                {shortDate(r.created_at)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Mũi tên nhỏ thể hiện tiến bộ qua các lần làm của 1 đề
function Spark({ scores }) {
  if (scores.length < 2) return null;
  const w = 90;
  const h = 28;
  const pts = scores.map((s, i) => `${(i / (scores.length - 1)) * (w - 6) + 3},${h - 3 - (Math.min(s, 10) / 10) * (h - 6)}`).join(' ');
  const up = scores[scores.length - 1] >= scores[0];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-[90px] h-7 shrink-0" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={up ? '#059669' : '#e11d48'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {scores.map((s, i) => (
        <circle key={i} cx={(i / (scores.length - 1)) * (w - 6) + 3} cy={h - 3 - (Math.min(s, 10) / 10) * (h - 6)} r="2" fill={up ? '#059669' : '#e11d48'} />
      ))}
    </svg>
  );
}

// Menu "…" của 1 lần làm: tạo đề từ lần làm này
function MoreMenu({ r, open, onToggle, onMake, busy }) {
  const sai = r.so_cau - r.so_dung;
  return (
    <div className="relative" data-menu>
      <button type="button" onClick={onToggle} aria-haspopup="menu" aria-expanded={open} title="Tạo đề từ lần làm này"
        className="btn-secondary !p-0 w-8 h-8 !rounded-lg">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <MoreHorizontal className="w-4 h-4" />}
      </button>
      {open && (
        <div role="menu" className="slide-in absolute right-0 top-full mt-1.5 z-30 w-72 card p-1.5 shadow-xl shadow-slate-900/10">
          <div className="px-3 pt-2 pb-1.5 text-[0.6875rem] font-extrabold uppercase tracking-wider text-slate-400">Tạo đề từ lần làm này</div>
          <button type="button" role="menuitem" disabled={sai === 0} onClick={() => onMake(r, 'sai')}
            className="w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-lg hover:bg-indigo-50 disabled:opacity-40 disabled:hover:bg-transparent">
            <span className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0"><XCircle className="w-4 h-4" /></span>
            <span className="min-w-0">
              <span className="block text-[0.8125rem] font-bold">Ôn lại câu sai</span>
              <span className="block text-xs text-slate-500 mt-0.5 leading-snug">
                {sai === 0 ? 'Bạn đã làm đúng tất cả.' : `Tạo đề riêng từ ${sai} câu sai / bỏ trống.`}
              </span>
            </span>
          </button>
          <button type="button" role="menuitem" onClick={() => onMake(r, 'tat_ca')}
            className="w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-lg hover:bg-indigo-50">
            <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><Copy className="w-4 h-4" /></span>
            <span className="min-w-0">
              <span className="block text-[0.8125rem] font-bold">Lưu thành đề của tôi</span>
              <span className="block text-xs text-slate-500 mt-0.5 leading-snug">Sao chép cả {r.so_cau} câu để tự ôn lại sau.</span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

// 1 lần làm bài
function AttemptCard({ r, meta, menuId, setMenuId, onMake, busy, onRetry, compact = false }) {
  const l = LOAI[r.loai];
  const percent = r.so_cau ? Math.round((r.so_dung / r.so_cau) * 100) : 0;
  const open = menuId === r.id;
  return (
    <div className={`card ${compact ? 'p-3.5 !rounded-xl' : 'card-hover p-4'} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
      <div className="flex items-center gap-3.5 min-w-0">
        <Ring diem={r.diem} />
        <div className="min-w-0 space-y-1.5">
          {!compact && (
            <div className="flex items-center gap-2 flex-wrap">
              {l && <span className={`badge ${l.cls}`}>{l.label}</span>}
              <span className="text-[0.8125rem] text-slate-400">{r.tenmon}</span>
            </div>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <div className="text-sm font-bold truncate">{compact ? `Lần ${meta.n}` : r.tieu_de}</div>
            {!compact && meta.total > 1 && <span className="text-[0.75rem] text-slate-400 shrink-0">Lần {meta.n}/{meta.total}</span>}
            {meta.best && <span className="badge badge-amber shrink-0 !py-0"><Trophy className="w-3 h-3" />Cao nhất</span>}
            <Delta now={r.diem} prev={meta.prev?.diem} />
          </div>
          <ResultBar r={r} />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.8125rem] text-slate-400">
            <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{compact ? `${shortDate(r.created_at)} ` : ''}{fmtHour(r.created_at)} · {fmtTime(r.thoi_gian_giay)}</span>
            <span>{r.so_dung}/{r.so_cau} đúng ({percent}%)</span>
            {r.so_bo_trong > 0 && <span>{r.so_bo_trong} bỏ trống</span>}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0 sm:justify-end">
        <Link to={`/ket-qua/on-tap/${r.id}`} className="btn-secondary text-xs !py-1.5 !px-3">
          <Eye className="w-3.5 h-3.5" /> Xem lại
        </Link>
        <button onClick={() => onRetry(r)} disabled={!r.lam_lai}
          title={r.lam_lai ? '' : 'Lượt làm này không gắn với nội dung ôn tập nên không làm lại được'}
          className="btn-primary text-xs !py-1.5 !px-3 disabled:opacity-40 disabled:cursor-not-allowed">
          <RotateCcw className="w-3.5 h-3.5" /> Làm lại
        </button>
        <MoreMenu r={r} open={open} busy={busy === r.id} onToggle={() => setMenuId(open ? null : r.id)} onMake={onMake} />
      </div>
    </div>
  );
}

// 1 đề (gộp các lần làm) ở chế độ "Theo đề"
function ExamGroup({ g, expanded, onExpand, menuId, setMenuId, onMake, busy, onRetry, metaOf }) {
  const l = LOAI[g.latest.loai];
  const scores = g.list.map((x) => num(x.diem));
  const tienBo = g.list.length > 1 ? r1(scores[scores.length - 1] - scores[0]) : null;
  return (
    <div className="card overflow-hidden">
      <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0">
          <Ring diem={g.best} />
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              {l && <span className={`badge ${l.cls}`}>{l.label}</span>}
              <span className="text-[0.8125rem] text-slate-400">{g.latest.tenmon}</span>
            </div>
            <div className="text-sm font-bold truncate">{g.latest.tieu_de}</div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.8125rem] text-slate-400">
              <span><b className="text-slate-600">{g.list.length}</b> lần làm</span>
              <span>Lần cuối {shortDate(g.latest.created_at)}</span>
              <span>Điểm TB <b className="text-slate-600">{g.avg}</b></span>
              {tienBo !== null && (
                <span className={`font-bold ${tienBo > 0 ? 'text-emerald-600' : tienBo < 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                  {tienBo > 0 ? `Tăng ${tienBo} điểm` : tienBo < 0 ? `Giảm ${Math.abs(tienBo)} điểm` : 'Không đổi'} so với lần đầu
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 lg:justify-end">
          <Spark scores={scores} />
          <button onClick={() => onRetry(g.latest)} disabled={!g.latest.lam_lai}
            className="btn-primary text-xs !py-1.5 !px-3 disabled:opacity-40 disabled:cursor-not-allowed">
            <Play className="w-3.5 h-3.5 fill-current" /> Làm lại
          </button>
          <MoreMenu r={g.latest} open={menuId === g.latest.id} busy={busy === g.latest.id}
            onToggle={() => setMenuId(menuId === g.latest.id ? null : g.latest.id)} onMake={onMake} />
          <button type="button" onClick={onExpand} aria-expanded={expanded} title={expanded ? 'Thu gọn' : 'Xem các lần làm'}
            className="btn-secondary !p-0 w-8 h-8 !rounded-lg">
            <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
      {expanded && (
        <div className="slide-in border-t border-slate-100 bg-slate-50/60 p-3 space-y-2">
          {[...g.list].reverse().map((r) => (
            <AttemptCard key={r.id} r={r} meta={metaOf(r)} compact menuId={menuId} setMenuId={setMenuId}
              onMake={onMake} busy={busy} onRetry={onRetry} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────────── Trang chính ───────────── */

// Lịch sử các lần làm bài ôn tập: thống kê, lịch hoạt động, biểu đồ điểm, lọc/sắp xếp, xem theo ngày hoặc
// theo đề (tiến bộ qua các lần), xuất CSV và tạo đề riêng (ôn câu sai / bản sao) từ một lần làm.
export default function HistoryPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const [loai, setLoai] = useState('');
  const [mon, setMon] = useState('');
  const [muc, setMuc] = useState('');
  const [khoang, setKhoang] = useState(0);
  const [day, setDay] = useState('');
  const [sort, setSort] = useState('moi');
  const [view, setView] = useState('ngay'); // 'ngay' | 'de'
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [expanded, setExpanded] = useState(() => new Set());

  const [menuId, setMenuId] = useState(null);
  const [busy, setBusy] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  useEffect(() => {
    let cancelled = false;
    practiceExamService
      .history()
      .then((r) => !cancelled && setData(r))
      .catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
  }, []);

  // Đóng menu "…" khi bấm ra ngoài / nhấn Esc
  useEffect(() => {
    if (menuId === null) return undefined;
    const onDown = (e) => { if (!e.target.closest?.('[data-menu]')) setMenuId(null); };
    const onKey = (e) => { if (e.key === 'Escape') setMenuId(null); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [menuId]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);
  useEffect(() => { setLimit(PAGE); }, [loai, mon, muc, khoang, day, sort, view, q]);

  const showToast = (t) => {
    setToast(t);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 9000);
  };

  const results = useMemo(() => data?.results || [], [data]);

  const monList = useMemo(() => [...new Set(results.map((r) => r.tenmon).filter(Boolean))], [results]);

  // Mỗi lần làm trong bối cảnh toàn bộ các lần của cùng đề: thứ tự, lần trước, có phải điểm cao nhất
  const metaMap = useMemo(() => {
    const groups = new Map();
    [...results]
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id)
      .forEach((r) => {
        const k = examKey(r);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r);
      });
    const m = new Map();
    groups.forEach((list) => {
      const best = Math.max(...list.map((x) => num(x.diem)));
      list.forEach((r, i) => m.set(r.id, {
        n: i + 1, total: list.length, prev: i > 0 ? list[i - 1] : null, best: list.length > 1 && num(r.diem) === best,
      }));
    });
    return m;
  }, [results]);
  const metaOf = (r) => metaMap.get(r.id) || { n: 1, total: 1, prev: null, best: false };

  // Số liệu thêm (tính trên các lượt đã tải)
  const extra = useMemo(() => {
    const days = new Set(results.map((r) => dayKey(r.created_at)));
    const d = new Date();
    if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
    let streak = 0;
    while (days.has(dayKey(d))) { streak += 1; d.setDate(d.getDate() - 1); }
    return {
      best: results.length ? Math.max(...results.map((r) => num(r.diem))) : null,
      tongGiay: results.reduce((s, r) => s + num(r.thoi_gian_giay), 0),
      streak,
    };
  }, [results]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const since = khoang ? Date.now() - khoang * 86400000 : 0;
    const out = results.filter((r) =>
      (!loai || r.loai === loai) &&
      (!mon || r.tenmon === mon) &&
      (!muc || MUC[muc].test(num(r.diem))) &&
      (!since || new Date(r.created_at).getTime() >= since) &&
      (!day || dayKey(r.created_at) === day) &&
      (!kw || (r.tieu_de || '').toLowerCase().includes(kw)));
    const byTime = (a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id;
    if (sort === 'cu') out.sort((a, b) => byTime(b, a));
    else if (sort === 'cao') out.sort((a, b) => num(b.diem) - num(a.diem) || byTime(a, b));
    else if (sort === 'thap') out.sort((a, b) => num(a.diem) - num(b.diem) || byTime(a, b));
    else out.sort(byTime);
    return out;
  }, [results, loai, mon, muc, khoang, day, sort, q]);

  // Chế độ "Theo ngày": nhóm theo ngày khi sắp theo thời gian
  const groups = useMemo(() => {
    const shown = filtered.slice(0, limit);
    if (sort !== 'moi' && sort !== 'cu') return [['Kết quả', shown]];
    const map = new Map();
    shown.forEach((r) => {
      const k = dayLabel(r.created_at);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    });
    return [...map.entries()];
  }, [filtered, limit, sort]);

  // Chế độ "Theo đề": gộp các lần làm (đã lọc) của cùng 1 đề
  const exams = useMemo(() => {
    const map = new Map();
    [...filtered].sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id).forEach((r) => {
      const k = examKey(r);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    });
    const arr = [...map.entries()].map(([key, list]) => {
      const scores = list.map((x) => num(x.diem));
      return {
        key, list, latest: list[list.length - 1],
        best: Math.max(...scores), avg: r1(scores.reduce((s, x) => s + x, 0) / scores.length),
      };
    });
    const t = (g) => new Date(g.latest.created_at).getTime();
    if (sort === 'cao') arr.sort((a, b) => b.best - a.best);
    else if (sort === 'thap') arr.sort((a, b) => a.best - b.best);
    else if (sort === 'cu') arr.sort((a, b) => t(a) - t(b));
    else arr.sort((a, b) => t(b) - t(a));
    return arr;
  }, [filtered, sort]);

  // Biểu đồ luôn lấy theo thời gian (mới nhất trước), không phụ thuộc kiểu sắp xếp đang chọn
  const trendItems = useMemo(
    () => [...filtered].sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id),
    [filtered]
  );

  const coLoc = !!(loai || mon || muc || khoang || day || q.trim());
  const resetFilters = () => { setLoai(''); setMon(''); setMuc(''); setKhoang(0); setDay(''); setQ(''); };

  const retry = (r) => navigate(lamBaiUrl(r.loai, r.noidung_id));

  const makeExam = async (r, cheDo) => {
    setMenuId(null);
    setBusy(r.id);
    try {
      const out = await practiceExamService.createExamFromAttempt(r.id, cheDo);
      showToast({ ok: true, out, cheDo });
    } catch (e) {
      showToast({ ok: false, text: e.message });
    } finally {
      setBusy(null);
    }
  };

  const exportCsv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['Ngày làm', 'Loại', 'Môn', 'Tên bài', 'Số câu', 'Đúng', 'Sai', 'Bỏ trống', 'Điểm', 'Thời gian (giây)'];
    const rows = filtered.map((r) => [
      new Date(r.created_at).toLocaleString('vi-VN'), LOAI[r.loai]?.label || r.loai, r.tenmon, r.tieu_de,
      r.so_cau, r.so_dung, r.so_sai, r.so_bo_trong, r.diem ?? '', r.thoi_gian_giay,
    ]);
    const csv = `\uFEFF${[head, ...rows].map((row) => row.map(esc).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `lich-su-on-tap-${dayKey(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const tk = data?.thongKe;
  const chip = (active) =>
    `px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
      active
        ? 'bg-indigo-600 text-white border-indigo-600'
        : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-200 hover:text-indigo-600'
    }`;
  const select = 'input !w-auto !py-2 !pr-8 text-xs font-semibold cursor-pointer';

  return (
    <>
      {/* ── Tiêu đề ── */}
      <div className="hero-mesh relative overflow-hidden rounded-3xl text-white p-6 sm:p-8 shadow-xl shadow-indigo-500/20">
        <div className="pointer-events-none absolute -right-10 -top-12 w-52 h-52 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-wrap items-center gap-5">
          <div className="w-14 h-14 rounded-2xl bg-white/15 ring-1 ring-white/30 flex items-center justify-center shrink-0 floaty">
            <History className="w-7 h-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight">Lịch sử ôn tập</h1>
            <p className="text-base text-white/85 mt-1.5">Xem lại bài đã làm, theo dõi tiến bộ và biến lần làm chưa tốt thành đề ôn mới.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {data && extra.streak > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 ring-1 ring-white/20 px-4 py-2.5 text-base font-bold">
                <Flame className="w-5 h-5 text-amber-300" /> {extra.streak} ngày liên tiếp
              </span>
            )}
          </div>
        </div>
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}
      {!data && !error && (
        <div className="flex justify-center py-12 text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
            <StatCard icon={ClipboardCheck} tone="bg-indigo-50 text-indigo-600" label="Số lần ôn tập" value={tk.soLan} />
            <StatCard icon={TrendingUp} tone="bg-emerald-50 text-emerald-600" label="Điểm trung bình" value={fmt(tk.diemTrungBinh)} />
            <StatCard icon={Target} tone="bg-purple-50 text-purple-600" label="Tỉ lệ trả lời đúng" value={fmt(tk.tiLeDung, '%')} />
            <StatCard icon={Award} tone="bg-amber-50 text-amber-600" label="Điểm cao nhất" value={fmt(extra.best)} />
            <StatCard icon={Timer} tone="bg-sky-50 text-sky-600" label="Tổng thời gian ôn" value={results.length ? fmtTong(extra.tongGiay) : '—'} />
          </div>

          {results.length === 0 ? (
            <div className="card p-10 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><History className="w-6 h-6" /></div>
              <p className="text-sm font-bold">Bạn chưa nộp bài ôn tập nào</p>
              <p className="text-xs text-slate-400">Làm một bài ôn tập hoặc tự tạo đề riêng để bắt đầu theo dõi tiến bộ.</p>
              <div className="flex justify-center gap-2 pt-1">
                <Link to="/on-tap" className="btn-primary text-xs !py-2">Chọn nội dung ôn tập</Link>
                <Link to="/tao-de-on-tap" className="btn-secondary text-xs !py-2"><FilePlus2 className="w-3.5 h-3.5" /> Tạo đề mới</Link>
              </div>
            </div>
          ) : (
            <>
              <Heatmap results={results} day={day} onPick={setDay} />
              <Trend items={trendItems} />

              {/* ── Bộ lọc ── */}
              <div className="card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input className="input !pl-10" placeholder="Tìm theo tên bài / chủ đề / đề của tôi..." value={q} onChange={(e) => setQ(e.target.value)} />
                  </div>
                  <select className={select} value={khoang} onChange={(e) => setKhoang(Number(e.target.value))} aria-label="Khoảng thời gian">
                    {Object.entries(KHOANG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <select className={select} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sắp xếp">
                    {Object.entries(SAP_XEP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => setLoai('')} className={chip(loai === '')}>Tất cả loại</button>
                  {Object.entries(LOAI).map(([k, v]) => (
                    <button key={k} onClick={() => setLoai(k)} className={chip(loai === k)}>{v.label}</button>
                  ))}
                  <span className="w-px h-5 bg-slate-200 mx-1 hidden sm:block" />
                  <button onClick={() => setMuc('')} className={chip(muc === '')}>Mọi điểm</button>
                  {Object.entries(MUC).map(([k, v]) => (
                    <button key={k} onClick={() => setMuc(k)} className={chip(muc === k)}>{v.label}</button>
                  ))}
                </div>

                {monList.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => setMon('')} className={chip(mon === '')}>Tất cả môn</button>
                    {monList.map((m) => (
                      <button key={m} onClick={() => setMon(m)} className={chip(mon === m)}>{m}</button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
                  <div className="inline-flex p-1 rounded-xl bg-slate-100 text-xs font-semibold">
                    <button type="button" onClick={() => setView('ngay')}
                      className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition ${view === 'ngay' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}>
                      <LayoutList className="w-3.5 h-3.5" /> Theo ngày
                    </button>
                    <button type="button" onClick={() => setView('de')}
                      className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition ${view === 'de' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}>
                      <Layers className="w-3.5 h-3.5" /> Theo đề
                    </button>
                  </div>
                  <span className="text-xs text-slate-500">
                    <b className="text-slate-800">{filtered.length}</b> lần làm
                    {view === 'de' && <> · <b className="text-slate-800">{exams.length}</b> đề</>}
                  </span>
                  {day && (
                    <span className="badge badge-indigo">Ngày {fullDate(day)}
                      <button type="button" onClick={() => setDay('')} aria-label="Bỏ lọc ngày" className="ml-0.5 hover:text-rose-600"><X className="w-3 h-3" /></button>
                    </span>
                  )}
                  <div className="ml-auto flex items-center gap-3">
                    {coLoc && <button type="button" onClick={resetFilters} className="text-xs font-bold text-slate-400 hover:text-rose-600">Xoá bộ lọc</button>}
                    <button type="button" onClick={exportCsv} disabled={!filtered.length} className="btn-secondary !py-1.5 !px-3 text-xs disabled:opacity-40">
                      <Download className="w-3.5 h-3.5" /> Xuất CSV
                    </button>
                  </div>
                </div>
              </div>

              {filtered.length === 0 && (
                <div className="card p-8 text-center text-xs text-slate-400">Không có lần làm bài nào khớp bộ lọc.</div>
              )}

              {/* ── Danh sách ── */}
              {view === 'ngay' && groups.map(([label, items]) => (
                <section key={label} className="space-y-2.5">
                  <h2 className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">{label}</h2>
                  {items.map((r) => (
                    <AttemptCard key={r.id} r={r} meta={metaOf(r)} menuId={menuId} setMenuId={setMenuId}
                      onMake={makeExam} busy={busy} onRetry={retry} />
                  ))}
                </section>
              ))}

              {view === 'de' && (
                <div className="space-y-3">
                  {exams.slice(0, limit).map((g) => (
                    <ExamGroup key={g.key} g={g} expanded={expanded.has(g.key)} metaOf={metaOf}
                      onExpand={() => setExpanded((cur) => { const n = new Set(cur); if (n.has(g.key)) n.delete(g.key); else n.add(g.key); return n; })}
                      menuId={menuId} setMenuId={setMenuId} onMake={makeExam} busy={busy} onRetry={retry} />
                  ))}
                </div>
              )}

              {(view === 'ngay' ? filtered.length : exams.length) > limit && (
                <div className="text-center">
                  <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="btn-secondary text-xs">
                    Xem thêm ({(view === 'ngay' ? filtered.length : exams.length) - limit} còn lại)
                  </button>
                </div>
              )}
              {results.length >= 500 && (
                <p className="text-center text-[0.8125rem] text-slate-400">Chỉ hiển thị 500 lần làm gần nhất.</p>
              )}
            </>
          )}
        </>
      )}

      {/* ── Thông báo sau khi tạo đề ── */}
      {toast && (
        <div role="status" className={`slide-in fixed bottom-5 right-5 left-5 sm:left-auto sm:w-[400px] z-50 card p-4 shadow-xl shadow-slate-900/15 border-l-4 ${
          toast.ok ? 'border-l-emerald-500' : 'border-l-rose-500'
        }`}>
          <div className="flex items-start gap-3">
            {toast.ok
              ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              : <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />}
            <div className="min-w-0 flex-1 space-y-2.5">
              {toast.ok ? (
                <>
                  <div>
                    <div className="text-sm font-bold">{toast.out.moi ? 'Đã tạo đề mới' : 'Đã làm mới đề'}</div>
                    <p className="text-xs text-slate-500 mt-0.5 break-words">“{toast.out.ten_de}” · {toast.out.so_cau} câu</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => navigate(lamBaiUrl('dethi', toast.out.id))} className="btn-primary !py-1.5 !px-3 text-xs">
                      <Play className="w-3 h-3 fill-current" /> Làm ngay
                    </button>
                    <Link to="/on-tap?tab=dethi" className="btn-secondary !py-1.5 !px-3 text-xs">Xem đề của tôi</Link>
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-700">{toast.text}</p>
              )}
            </div>
            <button type="button" onClick={() => setToast(null)} aria-label="Đóng" className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}
    </>
  );
}

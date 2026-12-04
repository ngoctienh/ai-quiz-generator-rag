import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpenCheck, CalendarDays, ChevronRight, Clock, ListChecks, ListTodo, Loader2, Lock,
  Target, TrendingUp, Trophy, Layers, FileCheck2,
} from 'lucide-react';
import { practiceExamService } from '../../services/practiceExamService';
import { fmtDateTime, fmtTime } from '../../utils/format';

// CSDL mới: mỗi lượt nộp là 1 dòng bai_on_tap — gắn với nội dung ôn tập của giảng viên ('baitap'),
// với chủ đề ('chude') hoặc với đề do chính sinh viên tạo ('dethi'). Khớp loai server trả về (PracticeResult.LOAI_SQL).
const LOAI_ON_TAP = {
  baitap: { label: 'Bài ôn tập', cls: 'badge-indigo' },
  chude: { label: 'Chủ đề', cls: 'badge-amber' },
  dethi: { label: 'Đề của tôi', cls: 'badge-emerald' },
};

const fmt = (v, suffix = '') => (v === null || v === undefined ? '—' : `${v}${suffix}`);
const avg = (arr) => (arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null);

/* ---------- Thành phần dùng chung ---------- */
function StatCard({ icon: Icon, tone, label, value, hint }) {
  return (
    <div className="card relative overflow-hidden p-4 flex items-center gap-3.5">
      <div className={`absolute -right-5 -top-5 w-20 h-20 rounded-full opacity-60 ${tone}`} />
      <div className={`relative w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="relative min-w-0">
        <div className="text-[0.8125rem] text-slate-500 font-medium">{label}</div>
        <div className="text-2xl font-extrabold leading-tight tabular-nums">{value}</div>
        {hint && <div className="text-[0.75rem] text-slate-400">{hint}</div>}
      </div>
    </div>
  );
}

// Màu theo thang điểm: nền ô điểm + vạch trái của thẻ
const scoreStyle = (diem, locked) =>
  locked || diem === null || diem === undefined
    ? { box: 'bg-slate-50 text-slate-400 border-slate-200', stripe: 'bg-slate-200' }
    : diem >= 8 ? { box: 'bg-gradient-to-br from-emerald-50 to-emerald-100/60 text-emerald-600 border-emerald-200', stripe: 'bg-emerald-500' }
    : diem >= 5 ? { box: 'bg-gradient-to-br from-amber-50 to-amber-100/60 text-amber-600 border-amber-200', stripe: 'bg-amber-500' }
    : { box: 'bg-gradient-to-br from-rose-50 to-rose-100/60 text-rose-600 border-rose-200', stripe: 'bg-rose-500' };

// Ô điểm, màu theo thang điểm
function ScoreBox({ diem, locked }) {
  const st = scoreStyle(diem, locked);
  return (
    <div className={`w-16 h-16 rounded-2xl border flex flex-col items-center justify-center shrink-0 ${st.box}`}>
      {locked ? <Lock className="w-5 h-5" /> : (
        <>
          <span className="text-xl font-extrabold leading-none tabular-nums">{diem === null || diem === undefined ? '—' : diem}</span>
          <span className="text-[0.6875rem] font-semibold opacity-70 mt-1">/ 10</span>
        </>
      )}
    </div>
  );
}

function Progress({ dung, tong, hidden }) {
  if (hidden || !tong) return null;
  const pct = Math.round((dung / tong) * 100);
  const bar = pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500';
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[0.8125rem] font-semibold text-slate-500 shrink-0 tabular-nums">
        {dung}/{tong} câu · {pct}%
      </span>
    </div>
  );
}

function ResultRow({ to, linkLabel, title, badges, subject, date, time, diem, dung, tong, locked }) {
  return (
    <Link to={to} className="card card-hover relative overflow-hidden pl-5 pr-4 py-4 flex items-center gap-4 group">
      <span className={`absolute left-0 top-0 bottom-0 w-1 ${scoreStyle(diem, locked).stripe}`} />
      <ScoreBox diem={diem} locked={locked} />
      <div className="flex-1 min-w-0 space-y-2">
        <div>
          <div className="text-[0.9375rem] font-bold truncate">{title}</div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            {badges}
            {subject && <span className="text-[0.8125rem] text-slate-400">{subject}</span>}
            {locked && <span className="badge badge-slate">Chưa công bố điểm</span>}
          </div>
        </div>
        <Progress dung={dung} tong={tong} hidden={locked} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-slate-400">
          <span className="inline-flex items-center gap-1"><CalendarDays className="w-3 h-3" />{date}</span>
          {time && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{time}</span>}
        </div>
      </div>
      <span className="hidden sm:inline-flex items-center gap-0.5 text-xs font-bold text-indigo-600 shrink-0 group-hover:gap-1.5 transition-all">
        {linkLabel}<ChevronRight className="w-4 h-4" />
      </span>
      <ChevronRight className="w-4 h-4 text-slate-300 sm:hidden shrink-0" />
    </Link>
  );
}

function Empty({ icon: Icon, children }) {
  return (
    <div className="card p-12 text-center space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-slate-50 text-slate-400 flex items-center justify-center mx-auto">
        <Icon className="w-6 h-6" />
      </div>
      <p className="text-xs text-slate-500">{children}</p>
    </div>
  );
}

function Loading() {
  return <div className="flex justify-center py-12 text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>;
}

/* ---------- Danh sách các lượt làm bài đã nộp (bai_on_tap) ---------- */
function PracticeList({ rows, empty, statLabel, serverStats }) {
  const stats = useMemo(() => {
    // Ưu tiên số liệu server (toàn bộ lượt đã nộp, khớp Trang chủ / Lịch sử)
    if (serverStats) return { soLan: serverStats.soLan, diemTB: serverStats.diemTrungBinh, tiLe: serverStats.tiLeDung };
    const tong = rows.reduce((a, r) => a + r.so_cau, 0);
    const dung = rows.reduce((a, r) => a + r.so_dung, 0);
    return {
      soLan: rows.length,
      diemTB: avg(rows.filter((r) => r.diem !== null && r.diem !== undefined).map((r) => Number(r.diem))),
      tiLe: tong ? Math.round((dung / tong) * 100) : null,
    };
  }, [rows, serverStats]);

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard icon={ListChecks} tone="bg-indigo-50 text-indigo-600" label={statLabel} value={stats.soLan} />
        <StatCard icon={TrendingUp} tone="bg-emerald-50 text-emerald-600" label="Điểm trung bình" value={fmt(stats.diemTB)} hint="thang 10" />
        <StatCard icon={Target} tone="bg-purple-50 text-purple-600" label="Tỉ lệ trả lời đúng" value={fmt(stats.tiLe, '%')} />
      </div>

      {rows.length === 0 ? (
        <Empty icon={BookOpenCheck}>{empty}</Empty>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => {
            const loai = LOAI_ON_TAP[r.loai];
            return (
              <ResultRow
                key={r.id}
                to={`/ket-qua/on-tap/${r.id}`}
                linkLabel="Xem lại"
                title={r.tieu_de}
                badges={loai && <span className={`badge ${loai.cls}`}>{loai.label}</span>}
                subject={r.tenmon}
                date={fmtDateTime(r.created_at)}
                time={fmtTime(r.thoi_gian_giay)}
                diem={r.diem === null || r.diem === undefined ? null : Number(r.diem)}
                dung={r.so_dung}
                tong={r.so_cau}
              />
            );
          })}
        </div>
      )}
    </>
  );
}

const TABS = [
  { key: 'tatca', label: 'Tất cả', icon: Layers, match: () => true,
    sub: 'Mọi lần làm bài đã nộp — bấm vào để xem lại từng câu đúng / sai.',
    statLabel: 'Số lần làm bài' },
  { key: 'baitap', label: 'Bài ôn tập', icon: BookOpenCheck, match: (r) => r.loai === 'baitap',
    sub: 'Các lần làm bài ôn tập do giảng viên đăng.',
    statLabel: 'Số lần ôn tập' },
  { key: 'chude', label: 'Theo chủ đề', icon: ListTodo, match: (r) => r.loai === 'chude',
    sub: 'Các lần ôn tập theo từng chủ đề.',
    statLabel: 'Số lần ôn tập' },
  { key: 'dethi', label: 'Đề của tôi', icon: FileCheck2, match: (r) => r.loai === 'dethi',
    sub: 'Các lần làm đề do chính bạn tạo.',
    statLabel: 'Số lần làm đề' },
];

/* ---------- Trang kết quả ---------- */
export default function ExamResultsPage() {
  const [tab, setTab] = useState('tatca');
  const [state, setState] = useState({ data: null, error: '' });

  useEffect(() => {
    let cancelled = false;
    practiceExamService.history()
      .then((data) => !cancelled && setState({ data, error: '' }))
      .catch((e) => !cancelled && setState({ data: null, error: e.message }));
    return () => { cancelled = true; };
  }, []);

  const current = TABS.find((t) => t.key === tab);
  const rows = useMemo(
    () => (state.data ? state.data.results.filter(current.match) : []),
    [state.data, current],
  );

  return (
    <div className="space-y-6">
      <div className="hero-mesh relative overflow-hidden rounded-3xl text-white p-6 sm:p-8 shadow-xl shadow-indigo-500/20">
        <div className="pointer-events-none absolute -right-10 -top-12 w-56 h-56 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-center gap-5">
          <div className="w-14 h-14 rounded-2xl bg-white/15 ring-1 ring-white/30 flex items-center justify-center shrink-0 floaty">
            <Trophy className="w-7 h-7" />
          </div>
          <div className="min-w-0">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight">Kết quả ôn tập</h1>
            <p className="text-base text-white/85 mt-1.5">{current.sub}</p>
          </div>
        </div>
      </div>

      <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100/80">
        {TABS.map(({ key, label, icon: Icon, match }) => {
          const tk = state.data?.thongKe;
          const count = tk ? (key === 'tatca' ? tk.soLan : tk.theoLoai?.[key]?.soLan) : undefined;
          return (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                tab === key ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
              {count !== undefined && (
                <span className={`px-1.5 py-0.5 rounded-full text-[0.75rem] font-bold ${
                  tab === key ? 'bg-indigo-50 text-indigo-600' : 'bg-white text-slate-500'
                }`}>{count}</span>
              )}
            </button>
          );
        })}
      </div>

      {state.error ? (
        <p className="text-sm text-rose-600">{state.error}</p>
      ) : !state.data ? (
        <Loading />
      ) : (
        <PracticeList
          rows={rows}
          statLabel={current.statLabel}
          serverStats={state.data?.thongKe && (tab === 'tatca' ? state.data.thongKe : state.data.thongKe.theoLoai?.[tab])}
          empty={<>Chưa có lần làm bài nào ở mục này. <Link to="/on-tap" className="font-bold text-indigo-600 hover:underline">Chọn nội dung ôn tập</Link></>}
        />
      )}
    </div>
  );
}

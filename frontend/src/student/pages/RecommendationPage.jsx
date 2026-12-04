import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, Check, CheckCircle2, ChevronDown, Compass, EyeOff, LayoutGrid,
  List, Loader2, Minus, Pin, PinOff, Plus, RotateCcw, Search, Sparkles, Target, Timer,
  TrendingUp, Undo2, Flag, Flame,
} from 'lucide-react';
import { recommendationService } from '../../services/recommendationService';
import { DO_KHO, lamBaiUrl } from '../../utils/format';
import { useStored } from '../components/recommend/useStored';
import FocusTimer from '../components/recommend/FocusTimer';
import {
  KIND, MIN_EVENTS, MUC_DO, TRANG_THAI, TT_KEYS, MasteryBar, PanelHead, Ring, StatTile, Trend,
  itemKey, levelOf,
} from '../components/recommend/shared';

const SHOW_WRONG = 5;
const MAX_PLAN = 3;
const today = () => new Date().toISOString().slice(0, 10);

function ChapterRow({ g }) {
  const tt = TRANG_THAI[g.trang_thai];
  const manh = g.trang_thai === 'yeu' || g.trang_thai === 'kha';
  return (
    <div className="py-3.5 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold truncate">{g.ten_chuong}</div>
          <div className="mt-0.5 min-h-[14px]"><Trend value={g.xu_huong} /></div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`badge ${tt.cls} text-[0.75rem]`}>{tt.label}</span>
          {g.co_the_luyen && (
            <Link to={lamBaiUrl('chuong', g.chuong_id)}
              className={`${manh ? 'btn-primary' : 'btn-secondary'} text-[0.8125rem] !py-1 !px-2.5`}>Luyện</Link>
          )}
        </div>
      </div>
      <MasteryBar g={g} />
    </div>
  );
}

// Ô "bản đồ nhiệt": mỗi chủ đề một ô, tô màu theo mức thành thạo
function HeatTile({ g }) {
  const tt = TRANG_THAI[g.trang_thai];
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className={`w-2 h-2 rounded-full mt-1.5 ${tt.dot}`} />
        <Trend value={g.xu_huong} />
      </div>
      <div className={`text-2xl font-extrabold tabular-nums mt-2 ${tt.num}`}>
        {g.trang_thai === 'chua_du_du_lieu' ? '—' : `${g.do_thanh_thao}%`}
      </div>
      <div className="text-[0.8125rem] font-semibold text-slate-700 leading-snug mt-1 line-clamp-2">{g.ten_chuong}</div>
      <div className="text-[0.75rem] text-slate-400 mt-0.5 truncate">{g.tenmon} · {g.so_luot} lượt</div>
    </>
  );
  const cls = `block rounded-xl border p-3.5 transition ${tt.tile} ${g.co_the_luyen ? 'hover:-translate-y-0.5 hover:shadow-md' : ''}`;
  return g.co_the_luyen
    ? <Link to={lamBaiUrl('chuong', g.chuong_id)} className={cls} title="Bấm để luyện chủ đề này">{inner}</Link>
    : <div className={cls}>{inner}</div>;
}

function Empty({ icon: Icon = CheckCircle2, children }) {
  return (
    <div className="card p-8 text-center text-xs text-slate-500">
      <Icon className="w-8 h-8 mx-auto text-emerald-500 mb-2" />
      {children}
    </div>
  );
}

export default function RecommendationPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busyMon, setBusyMon] = useState(null);
  const [actionError, setActionError] = useState('');
  const [expanded, setExpanded] = useState({});
  const [tab, setTab] = useState('kehoach');

  // Bộ lọc & tuỳ chọn cá nhân (lưu trên máy)
  const [mon, setMon] = useState('all');
  const [target, setTarget] = useStored('goiy:target', 80);
  const [dismissed, setDismissed] = useStored('goiy:dismissed', []);
  const [plan, setPlan] = useStored('goiy:plan', { date: today(), pinned: [], done: [] });
  const [showDismissed, setShowDismissed] = useState(false);
  const [q, setQ] = useState('');
  const [dk, setDk] = useState('all');
  const [sortSai, setSortSai] = useState('nhieu');
  const [view, setView] = useState('luoi');
  const [ttFilter, setTtFilter] = useState('all');

  useEffect(() => {
    let cancelled = false;
    recommendationService.get()
      .then((r) => !cancelled && setData(r))
      .catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
  }, []);

  // Sang ngày mới -> kế hoạch hôm nay được làm mới
  const curPlan = plan.date === today() ? plan : { date: today(), pinned: [], done: [] };

  const monList = useMemo(() => {
    const m = new Map();
    (data?.nhom || []).forEach((g) => m.set(g.mon_id, g.tenmon));
    (data?.goiY || []).forEach((g) => m.set(g.mon_id, g.tenmon));
    return [...m.entries()].map(([id, ten]) => ({ id, ten }));
  }, [data]);

  const inMon = (id) => mon === 'all' || String(id) === String(mon);
  const nhomF = useMemo(() => (data?.nhom || []).filter((g) => inMon(g.mon_id)), [data, mon]); // eslint-disable-line
  const goiYAll = data?.goiY || [];
  const goiYF = goiYAll.filter((g) => inMon(g.mon_id));
  const visible = goiYF.filter((g) => !dismissed.includes(itemKey(g.mon_id, g.id)));
  const hidden = goiYF.filter((g) => dismissed.includes(itemKey(g.mon_id, g.id)));
  const top = visible[0];
  const rest = visible.slice(1);

  // Tổng hợp: độ thành thạo trung bình (có trọng số) + số chủ đề theo mức
  const dem = useMemo(() => {
    const c = { yeu: 0, kha: 0, chua_du_du_lieu: 0, vung: 0 };
    nhomF.forEach((g) => { c[g.trang_thai] += 1; });
    return c;
  }, [nhomF]);

  const tb = useMemo(() => {
    const ok = nhomF.filter((g) => g.trang_thai !== 'chua_du_du_lieu');
    const tong = ok.reduce((s, g) => s + g.so_luot, 0);
    return tong ? Math.round(ok.reduce((s, g) => s + g.do_thanh_thao * g.so_luot, 0) / tong) : null;
  }, [nhomF]);

  const theoMon = useMemo(() => {
    const map = new Map();
    nhomF.forEach((g) => {
      if (!map.has(g.mon_id)) map.set(g.mon_id, { mon_id: g.mon_id, tenmon: g.tenmon, list: [] });
      map.get(g.mon_id).list.push(g);
    });
    const groups = [...map.values()];
    groups.forEach((m) => {
      m.list.sort((a, b) => TRANG_THAI[a.trang_thai].order - TRANG_THAI[b.trang_thai].order || b.uu_tien - a.uu_tien);
      const ok = m.list.filter((g) => g.trang_thai !== 'chua_du_du_lieu');
      const tong = ok.reduce((s, g) => s + g.so_luot, 0);
      m.tb = tong ? Math.round(ok.reduce((s, g) => s + g.do_thanh_thao * g.so_luot, 0) / tong) : null;
      m.dem = { yeu: 0, kha: 0, chua_du_du_lieu: 0, vung: 0 };
      m.list.forEach((g) => { m.dem[g.trang_thai] += 1; });
    });
    return groups.sort((a, b) => b.dem.yeu - a.dem.yeu);
  }, [nhomF]);

  const chudeFiltered = nhomF
    .filter((g) => ttFilter === 'all' || g.trang_thai === ttFilter)
    .sort((a, b) => TRANG_THAI[a.trang_thai].order - TRANG_THAI[b.trang_thai].order || b.uu_tien - a.uu_tien);

  // Câu sai: lọc theo môn / độ khó / từ khoá, rồi sắp xếp
  const saiAll = data?.cauSai.danhSach || [];
  const saiF = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const l = saiAll.filter((c) =>
      inMon(c.mon_id) && (dk === 'all' || String(c.do_kho) === dk) &&
      (!kw || c.nd.toLowerCase().includes(kw) || c.ten_chuong.toLowerCase().includes(kw)));
    l.sort((a, b) =>
      sortSai === 'moi' ? b.lan_cuoi.localeCompare(a.lan_cuoi)
      : sortSai === 'kho' ? b.do_kho - a.do_kho
      : b.so_lan_sai - a.so_lan_sai);
    return l;
  }, [saiAll, q, dk, sortSai, mon]); // eslint-disable-line

  const saiTheoMon = useMemo(() => {
    const monInfo = (data?.cauSai.theoMon || []).filter((m) => inMon(m.mon_id));
    return monInfo
      .map((m) => ({ ...m, list: saiF.filter((c) => c.mon_id === m.mon_id) }))
      .filter((m) => m.list.length > 0 || (!q && dk === 'all'));
  }, [data, saiF, mon, q, dk]); // eslint-disable-line
  const tongSaiMon = saiTheoMon.reduce((s, m) => s + m.so_cau, 0);

  // ── Kế hoạch hôm nay ──
  const planItems = curPlan.pinned.map((k) => goiYAll.find((g) => itemKey(g.mon_id, g.id) === k)).filter(Boolean);
  const planDone = planItems.filter((g) => curPlan.done.includes(itemKey(g.mon_id, g.id))).length;
  const isPinned = (g) => curPlan.pinned.includes(itemKey(g.mon_id, g.id));
  const togglePin = (g) => {
    const k = itemKey(g.mon_id, g.id);
    setPlan({
      ...curPlan,
      pinned: isPinned(g) ? curPlan.pinned.filter((x) => x !== k) : [...curPlan.pinned, k].slice(-MAX_PLAN),
      done: curPlan.done.filter((x) => x !== k),
    });
  };
  const toggleDone = (g) => {
    const k = itemKey(g.mon_id, g.id);
    setPlan({ ...curPlan, done: curPlan.done.includes(k) ? curPlan.done.filter((x) => x !== k) : [...curPlan.done, k] });
  };
  const autoPlan = () => setPlan({ date: today(), pinned: visible.slice(0, MAX_PLAN).map((g) => itemKey(g.mon_id, g.id)), done: [] });
  const dismiss = (g) => {
    const k = itemKey(g.mon_id, g.id);
    setDismissed([...dismissed, k]);
    if (isPinned(g)) togglePin(g);
  };
  const restore = (g) => setDismissed(dismissed.filter((x) => x !== itemKey(g.mon_id, g.id)));

  async function taoDeCauSai(monId) {
    setActionError('');
    setBusyMon(monId);
    try {
      const r = await recommendationService.createReviewExam(monId);
      navigate(lamBaiUrl('dethi', r.id));
    } catch (e) {
      setActionError(e.message);
      setBusyMon(null);
    }
  }

  const tq = data?.tongQuan;
  const lv = levelOf(tb);
  const gap = tb === null ? null : Math.max(0, target - tb);
  const tabs = data?.coDuLieu
    ? [
        { key: 'kehoach', label: 'Nên ôn gì', icon: Sparkles, count: visible.length },
        { key: 'causai', label: 'Câu đang sai', icon: AlertTriangle, count: tongSaiMon },
        { key: 'chude', label: 'Theo chủ đề', icon: TrendingUp, count: nhomF.length },
        { key: 'tapchung', label: 'Tập trung', icon: Timer },
      ]
    : [];

  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-rose-600">{error}</p>}
      {!data && !error && <div className="flex justify-center py-16 text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>}

      {/* ── CHƯA CÓ DỮ LIỆU ── */}
      {data && !data.coDuLieu && (
        <>
          <div className="hero-mesh rounded-2xl p-8 text-white relative overflow-hidden">
            <Compass className="absolute -right-4 -bottom-6 w-44 h-44 text-white/10 floaty" />
            <h1 className="text-xl font-extrabold">Gợi ý ôn tập cá nhân</h1>
            <p className="text-sm text-indigo-100 mt-2 max-w-md">
              Chưa có dữ liệu để phân tích. Làm vài bài ôn tập — gợi ý sẽ xuất hiện ngay sau đó.
            </p>
            <Link to="/on-tap" className="inline-flex mt-5 items-center gap-2 px-5 py-2.5 rounded-[10px] bg-white text-indigo-700 text-[0.9375rem] font-semibold hover:bg-indigo-50 transition">
              Chọn nội dung ôn tập <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          {data.goiY?.length > 0 && (
            <div className="card p-6 space-y-3">
              <div className="text-[0.8125rem] font-extrabold text-slate-400 uppercase tracking-wider">Chủ đề nên bắt đầu</div>
              {data.goiY.map((g) => (
                <div key={itemKey(g.mon_id, g.id)} className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="min-w-0">
                    <div className="text-[0.9375rem] font-bold truncate">{g.ten}</div>
                    <div className="text-[0.8125rem] text-slate-400 truncate">{g.tenmon} · {g.ly_do}</div>
                  </div>
                  <button onClick={() => navigate(lamBaiUrl('chuong', g.id))} className="btn-primary text-[0.8125rem] !py-1.5 !px-3 shrink-0">Làm bài</button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {data?.coDuLieu && (
        <>
          {/* ── HERO: tổng quan + mục tiêu ── */}
          <div className="hero-mesh relative overflow-hidden rounded-2xl p-6 sm:p-8 text-white shadow-lg shadow-indigo-200/60">
            <div className="absolute -right-12 -top-12 w-52 h-52 rounded-full bg-white/10" />
            <div className="absolute right-24 -bottom-16 w-40 h-40 rounded-full bg-white/5" />
            <div className="relative flex flex-col md:flex-row md:items-center gap-6 md:gap-9">
              <div className="flex items-center gap-5">
                <Ring value={tb ?? 0} size="xl" light />
                <div className="md:hidden">
                  <div className="text-2xl">{lv.emoji}</div>
                  <div className="font-bold">{lv.label}</div>
                </div>
              </div>
              <div className="flex-1 min-w-0 space-y-3">
                <div className="inline-flex items-center gap-1.5 text-[0.75rem] font-bold uppercase tracking-wider bg-white/15 rounded-full px-2.5 py-1">
                  <Compass className="w-3 h-3" /> Gợi ý ôn tập cá nhân
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight leading-tight">
                  {lv.emoji} {lv.label}
                  <span className="font-medium text-indigo-200 text-base ml-2">
                    {tb === null ? '· cần thêm dữ liệu' : `· thành thạo trung bình ${tb}%`}
                  </span>
                </h1>
                <p className="text-[0.9375rem] text-indigo-100 max-w-xl leading-relaxed">
                  {gap === null ? 'Làm thêm vài lượt để hệ thống đánh giá chính xác hơn.'
                    : gap === 0 ? 'Bạn đã đạt mục tiêu! Giữ phong độ bằng cách ôn lại các chủ đề lâu chưa làm.'
                    : `Còn ${gap}% nữa là đạt mục tiêu ${target}%. ${dem.yeu > 0 ? `Tập trung ${dem.yeu} chủ đề yếu trước nhé.` : 'Củng cố các chủ đề ở mức Khá để lên Nắm vững.'}`}
                </p>
                {/* Thanh mục tiêu */}
                <div className="max-w-xl">
                  <div className="relative h-2.5 rounded-full bg-white/20">
                    <div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${tb ?? 0}%` }} />
                    <span className="absolute -top-1 bottom-[-4px] w-0.5 bg-amber-300 rounded" style={{ left: `${target}%` }} />
                  </div>
                  <div className="flex items-center justify-between mt-2 text-[0.75rem] text-indigo-100">
                    <span className="inline-flex items-center gap-1.5"><Flag className="w-3 h-3 text-amber-300" /> Mục tiêu của bạn</span>
                    <span className="inline-flex items-center gap-1 bg-white/15 rounded-full p-0.5">
                      <button onClick={() => setTarget(Math.max(50, target - 5))} aria-label="Giảm mục tiêu"
                        className="w-5 h-5 rounded-full hover:bg-white/20 flex items-center justify-center"><Minus className="w-3 h-3" /></button>
                      <b className="w-9 text-center tabular-nums">{target}%</b>
                      <button onClick={() => setTarget(Math.min(100, target + 5))} aria-label="Tăng mục tiêu"
                        className="w-5 h-5 rounded-full hover:bg-white/20 flex items-center justify-center"><Plus className="w-3 h-3" /></button>
                    </span>
                  </div>
                </div>
              </div>
              {top && (
                <button onClick={() => navigate(lamBaiUrl('chuong', top.id))}
                  className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-indigo-700 text-[0.9375rem] font-bold hover:bg-indigo-50 transition shadow-md shadow-indigo-900/20 self-start md:self-center">
                  <Flame className="w-4 h-4" /> Luyện ngay <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* ── BỘ LỌC MÔN ── */}
          {monList.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[0.8125rem] font-semibold text-slate-400 mr-1">Môn học:</span>
              {[{ id: 'all', ten: 'Tất cả' }, ...monList].map((m) => (
                <button key={m.id} onClick={() => setMon(String(m.id))}
                  className={`px-3.5 py-1.5 rounded-full text-[0.8125rem] font-semibold border transition ${
                    String(mon) === String(m.id)
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-300 hover:text-indigo-600'}`}>
                  {m.ten}
                </button>
              ))}
            </div>
          )}

          {/* ── DẢI SỐ LIỆU + ĐỘ KHÓ ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile icon={AlertTriangle} tone="bg-rose-50 text-rose-500" value={tongSaiMon} label="Câu đang sai" hint="lần gần nhất là sai" />
            <StatTile icon={Target} tone="bg-amber-50 text-amber-600" value={dem.yeu + dem.kha} label="Chủ đề cần ôn" hint={`${dem.yeu} yếu · ${dem.kha} khá`} />
            <StatTile icon={CheckCircle2} tone="bg-emerald-50 text-emerald-600" value={dem.vung} label="Chủ đề nắm vững" hint="từ 80% trở lên" />
            <div className="card p-4 col-span-2 lg:col-span-1">
              <div className="text-[0.8125rem] font-semibold text-slate-600 mb-2.5">Đúng theo độ khó</div>
              <div className="space-y-2">
                {(tq.theoDoKho || []).map((d) => (
                  <div key={d.do_kho} className="flex items-center gap-2">
                    <span className="w-16 text-[0.75rem] text-slate-500">{DO_KHO[d.do_kho].label}</span>
                    <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full ${d.ti_le_dung >= 80 ? 'bg-emerald-500' : d.ti_le_dung >= 60 ? 'bg-amber-500' : 'bg-rose-500'}`}
                        style={{ width: `${d.ti_le_dung ?? 0}%` }} />
                    </div>
                    <span className="w-9 text-right text-[0.75rem] font-bold tabular-nums text-slate-600">{d.ti_le_dung === null ? '—' : `${d.ti_le_dung}%`}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── TAB ── */}
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-fit">
            {tabs.map(({ key, label, icon: Icon, count }) => (
              <button key={key} onClick={() => setTab(key)}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition ${
                  tab === key ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                <Icon className="w-3.5 h-3.5" />
                {label}
                {count !== undefined && (
                  <span className={`text-[0.75rem] px-1.5 py-0.5 rounded-full tabular-nums ${tab === key ? 'bg-indigo-50 text-indigo-600' : 'bg-white text-slate-500'}`}>{count}</span>
                )}
              </button>
            ))}
          </div>

          {/* ── TAB 1: NÊN ÔN GÌ ── */}
          {tab === 'kehoach' && (
            <div className="space-y-6">
              {/* Kế hoạch hôm nay */}
              <div className="card p-5 sm:p-6 space-y-4">
                <PanelHead title="Kế hoạch hôm nay"
                  sub={`Ghim tối đa ${MAX_PLAN} chủ đề để tập trung trong ngày. Tự làm mới vào ngày hôm sau.`}
                  right={
                    <button onClick={autoPlan} disabled={!visible.length} className="btn-secondary text-[0.8125rem] !py-1.5 !px-3 shrink-0">
                      <Sparkles className="w-3.5 h-3.5" /> Tự lập kế hoạch
                    </button>
                  } />
                {planItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-[0.8125rem] text-slate-400">
                    Chưa có mục nào. Bấm <Pin className="inline w-3.5 h-3.5 -mt-0.5" /> ở các gợi ý bên dưới, hoặc “Tự lập kế hoạch”.
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 progress-track !h-2"><div className="progress-fill" style={{ width: `${(planDone / planItems.length) * 100}%` }} /></div>
                      <span className="text-[0.8125rem] font-bold tabular-nums text-slate-600">{planDone}/{planItems.length}</span>
                    </div>
                    <div className="space-y-2">
                      {planItems.map((g) => {
                        const done = curPlan.done.includes(itemKey(g.mon_id, g.id));
                        return (
                          <div key={itemKey(g.mon_id, g.id)}
                            className={`flex items-center gap-3 p-3 rounded-xl border transition ${done ? 'bg-emerald-50/60 border-emerald-100' : 'bg-white border-slate-200'}`}>
                            <button onClick={() => toggleDone(g)} aria-label={done ? 'Bỏ đánh dấu' : 'Đánh dấu đã xong'}
                              className={`w-6 h-6 shrink-0 rounded-full border-2 flex items-center justify-center transition ${done ? 'bg-emerald-500 border-emerald-500 text-white pop' : 'border-slate-300 hover:border-indigo-400'}`}>
                              {done && <Check className="w-3.5 h-3.5" />}
                            </button>
                            <div className="min-w-0 flex-1">
                              <div className={`text-[0.9375rem] font-semibold truncate ${done ? 'line-through text-slate-400' : ''}`}>{g.ten}</div>
                              <div className="text-[0.75rem] text-slate-400 truncate">{g.tenmon}</div>
                            </div>
                            {!done && (
                              <button onClick={() => navigate(lamBaiUrl('chuong', g.id))} className="btn-primary text-[0.8125rem] !py-1 !px-3">Luyện</button>
                            )}
                            <button onClick={() => togglePin(g)} aria-label="Bỏ ghim" className="p-1.5 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition"><PinOff className="w-4 h-4" /></button>
                          </div>
                        );
                      })}
                    </div>
                    {planDone === planItems.length && (
                      <div className="pop rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700 text-[0.8125rem] font-semibold text-center py-2.5">
                        🎉 Hoàn thành kế hoạch hôm nay — làm tốt lắm!
                      </div>
                    )}
                  </>
                )}
              </div>

              <PanelHead title="Gợi ý dành cho bạn"
                sub="Sắp theo mức ưu tiên: củng cố chủ đề yếu → ôn lại chủ đề lâu chưa làm → học chủ đề mới." />

              {!top ? (
                <Empty>{hidden.length ? 'Bạn đã ẩn hết gợi ý trong mục này.' : 'Bạn đang làm tốt — chưa có nội dung nào cần ưu tiên lúc này.'}</Empty>
              ) : (
                <>
                  {/* Gợi ý số 1 */}
                  <div className="relative overflow-hidden rounded-2xl p-6 sm:p-7 bg-white border border-indigo-100 shadow-sm">
                    <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-indigo-500 to-violet-500" />
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                      <div className="min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-[0.75rem] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 rounded-full px-2.5 py-1">
                          <Sparkles className="w-3 h-3" /> Bắt đầu từ đây
                        </div>
                        <div className="text-xl font-extrabold mt-3 leading-snug">{top.ten}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          <span className="badge badge-slate text-[0.75rem]">{top.tenmon}</span>
                          <span className={`badge ${(MUC_DO[top.muc_do] || MUC_DO.thap).cls} text-[0.75rem]`}>{(MUC_DO[top.muc_do] || MUC_DO.thap).label}</span>
                          <span className="badge badge-indigo text-[0.75rem]">{KIND[top.kind]?.label}</span>
                        </div>
                        <p className="text-[0.9375rem] text-slate-600 mt-3 leading-relaxed max-w-xl">{top.ly_do}</p>
                      </div>
                      <div className="flex sm:flex-col gap-2 shrink-0">
                        <button onClick={() => navigate(lamBaiUrl('chuong', top.id))} className="btn-primary flex-1">Luyện ngay <ArrowRight className="w-4 h-4" /></button>
                        <button onClick={() => togglePin(top)} className="btn-secondary flex-1 !py-2">
                          {isPinned(top) ? <><PinOff className="w-4 h-4" />Bỏ ghim</> : <><Pin className="w-4 h-4" />Ghim hôm nay</>}
                        </button>
                      </div>
                    </div>
                  </div>

                  {rest.length > 0 && (
                    <div className="space-y-3">
                      <div className="text-[0.8125rem] font-extrabold text-slate-400 uppercase tracking-wider pl-1">Tiếp theo · {rest.length} gợi ý</div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {rest.map((g, i) => {
                          const muc = MUC_DO[g.muc_do] || MUC_DO.thap;
                          const k = KIND[g.kind] || KIND.cung_co;
                          const KIcon = k.icon;
                          const pinned = isPinned(g);
                          return (
                            <div key={itemKey(g.mon_id, g.id)} className={`card card-hover border-l-4 ${muc.edge} p-4 flex flex-col gap-3`}>
                              <div className="flex items-start gap-3">
                                <div className={`w-7 h-7 rounded-full text-[0.8125rem] font-bold flex items-center justify-center shrink-0 ${muc.node}`}>{i + 2}</div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-[0.9375rem] font-bold leading-snug">{g.ten}</div>
                                  <div className="text-[0.8125rem] text-slate-400 mt-0.5 truncate">{g.tenmon}</div>
                                </div>
                                <button onClick={() => dismiss(g)} title="Ẩn gợi ý này" aria-label="Ẩn gợi ý"
                                  className="p-1.5 -m-1 rounded-lg text-slate-300 hover:text-slate-600 hover:bg-slate-100 transition"><EyeOff className="w-4 h-4" /></button>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`badge ${muc.cls} text-[0.75rem]`}>{muc.label}</span>
                                <span className="badge badge-indigo text-[0.75rem]"><KIcon className="w-3 h-3" />{k.label}</span>
                              </div>
                              <p className="text-[0.8125rem] text-slate-600 leading-relaxed flex-1">{g.ly_do}</p>
                              <div className="flex items-center gap-2">
                                <button onClick={() => navigate(lamBaiUrl('chuong', g.id))} className="btn-secondary text-[0.8125rem] !py-1.5 !px-3">Luyện ngay</button>
                                <button onClick={() => togglePin(g)}
                                  className={`inline-flex items-center gap-1 text-[0.8125rem] font-semibold px-2.5 py-1.5 rounded-lg transition ${pinned ? 'text-indigo-700 bg-indigo-50' : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-50'}`}>
                                  {pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}{pinned ? 'Đã ghim' : 'Ghim'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              {hidden.length > 0 && (
                <div className="card px-5 py-3">
                  <button onClick={() => setShowDismissed((v) => !v)} className="w-full flex items-center justify-between text-[0.8125rem] font-semibold text-slate-500">
                    Đã ẩn ({hidden.length})
                    <ChevronDown className={`w-4 h-4 transition ${showDismissed ? 'rotate-180' : ''}`} />
                  </button>
                  {showDismissed && (
                    <div className="mt-3 space-y-2">
                      {hidden.map((g) => (
                        <div key={itemKey(g.mon_id, g.id)} className="flex items-center justify-between gap-3 text-[0.8125rem]">
                          <span className="truncate text-slate-600">{g.ten} <span className="text-slate-400">· {g.tenmon}</span></span>
                          <button onClick={() => restore(g)} className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline shrink-0"><Undo2 className="w-3.5 h-3.5" />Hiện lại</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── TAB 2: CÂU ĐANG SAI ── */}
          {tab === 'causai' && (
            <div className="space-y-5">
              <PanelHead title="Câu bạn đang làm sai"
                sub="Là các câu mà lần trả lời gần nhất là sai. Làm lại đúng thì câu đó tự rời khỏi danh sách."
                right={<span className="badge badge-rose shrink-0">{tongSaiMon} câu</span>} />

              <div className="card p-3 flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm trong câu hỏi hoặc chủ đề…" className="input !pl-9" />
                </div>
                <select value={dk} onChange={(e) => setDk(e.target.value)} className="input !w-auto" aria-label="Lọc độ khó">
                  <option value="all">Mọi độ khó</option>
                  {Object.entries(DO_KHO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
                <select value={sortSai} onChange={(e) => setSortSai(e.target.value)} className="input !w-auto" aria-label="Sắp xếp">
                  <option value="nhieu">Sai nhiều nhất</option>
                  <option value="moi">Mới làm gần đây</option>
                  <option value="kho">Khó nhất</option>
                </select>
              </div>

              {actionError && <p className="text-xs text-rose-600">{actionError}</p>}
              {saiTheoMon.length === 0 || (tongSaiMon === 0) ? (
                <Empty>Hiện không có câu nào đang sai{mon !== 'all' ? ' ở môn này' : ''}. Tuyệt vời!</Empty>
              ) : (
                <div className="space-y-4">
                  {saiTheoMon.map((m) => {
                    const open = !!expanded[m.mon_id];
                    const shown = open ? m.list : m.list.slice(0, SHOW_WRONG);
                    return (
                      <div key={m.mon_id} className="card overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-slate-50/70 border-b border-slate-100">
                          <div className="text-xs font-bold">{m.tenmon}<span className="ml-2 badge badge-rose text-[0.75rem]">{m.so_cau} câu sai</span></div>
                          <button onClick={() => taoDeCauSai(m.mon_id)} disabled={busyMon !== null} className="btn-primary text-[0.8125rem] !py-1.5 !px-3">
                            {busyMon === m.mon_id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                            Ôn lại {Math.min(m.so_cau, 30)} câu sai
                          </button>
                        </div>
                        {m.list.length === 0 ? (
                          <div className="px-5 py-5 text-[0.8125rem] text-slate-400">Không có câu khớp bộ lọc.</div>
                        ) : (
                          <div className="divide-y divide-slate-100">
                            {shown.map((c, i) => (
                              <div key={c.cauhoi_id} className="flex items-start gap-3 px-5 py-3.5 hover:bg-slate-50/60 transition">
                                <div className="w-6 h-6 rounded-md bg-rose-50 text-rose-500 text-[0.75rem] font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-medium leading-relaxed">{c.nd}</div>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                    <span className="badge badge-slate text-[0.75rem]">{c.ten_chuong}</span>
                                    {DO_KHO[c.do_kho] && <span className={`badge ${DO_KHO[c.do_kho].cls} text-[0.75rem]`}>{DO_KHO[c.do_kho].label}</span>}
                                    <span className="text-[0.75rem] text-slate-400 ml-auto">Sai {c.so_lan_sai}/{c.so_lan_lam} lần</span>
                                  </div>
                                  <div className="flex gap-0.5 mt-2" aria-hidden="true">
                                    {Array.from({ length: Math.min(c.so_lan_lam, 10) }).map((_, j) => (
                                      <span key={j} className={`h-1 flex-1 max-w-[18px] rounded-full ${j < Math.min(c.so_lan_sai, 10) ? 'bg-rose-400' : 'bg-emerald-300'}`} />
                                    ))}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        {m.list.length > SHOW_WRONG && (
                          <button onClick={() => setExpanded((s) => ({ ...s, [m.mon_id]: !open }))}
                            className="w-full flex items-center justify-center gap-1 py-2.5 border-t border-slate-100 text-[0.8125rem] font-semibold text-indigo-600 hover:bg-indigo-50/50 transition">
                            {open ? 'Thu gọn' : `Xem thêm ${m.list.length - SHOW_WRONG} câu`}
                            <ChevronDown className={`w-3.5 h-3.5 transition ${open ? 'rotate-180' : ''}`} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {data.cauSai.tong > data.cauSai.danhSach.length && (
                    <p className="text-[0.8125rem] text-slate-400">Chỉ hiển thị {data.cauSai.danhSach.length} câu sai nhiều nhất; đề “Ôn lại câu sai” vẫn tính trên toàn bộ.</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── TAB 3: THEO CHỦ ĐỀ ── */}
          {tab === 'chude' && (
            <div className="space-y-5">
              <PanelHead title="Độ thành thạo theo chủ đề"
                sub="Chủ đề yếu nhất nằm trên cùng. Vạch trắng trên thanh là mốc 60% (đạt Khá) và 80% (Nắm vững)."
                right={
                  <div className="flex gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                    {[['luoi', LayoutGrid, 'Bản đồ nhiệt'], ['ds', List, 'Theo môn']].map(([k, Icon, t]) => (
                      <button key={k} onClick={() => setView(k)} title={t} aria-label={t}
                        className={`p-1.5 rounded-md transition ${view === k ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-400 hover:text-slate-700'}`}><Icon className="w-4 h-4" /></button>
                    ))}
                  </div>
                } />
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setTtFilter('all')}
                  className={`px-3 py-1 rounded-full text-[0.8125rem] font-semibold border transition ${ttFilter === 'all' ? 'bg-slate-800 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                  Tất cả · {nhomF.length}
                </button>
                {TT_KEYS.map((k) => (
                  <button key={k} onClick={() => setTtFilter(ttFilter === k ? 'all' : k)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[0.8125rem] font-semibold border transition ${ttFilter === k ? 'bg-slate-800 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                    <span className={`w-2 h-2 rounded-full ${TRANG_THAI[k].dot}`} />{TRANG_THAI[k].label} · {dem[k]}
                  </button>
                ))}
              </div>

              {view === 'luoi' ? (
                chudeFiltered.length === 0
                  ? <Empty icon={Search}>Không có chủ đề nào ở mức này.</Empty>
                  : <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">{chudeFiltered.map((g) => <HeatTile key={`${g.mon_id}-${g.chuong_id}`} g={g} />)}</div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                  {theoMon.map((m) => {
                    const list = m.list.filter((g) => ttFilter === 'all' || g.trang_thai === ttFilter);
                    if (!list.length) return null;
                    return (
                      <div key={m.mon_id} className="card p-5">
                        <div className="flex items-center gap-3.5 pb-4 mb-4 border-b border-slate-100">
                          {m.tb !== null ? <Ring value={m.tb} size="sm" />
                            : <div className="w-12 h-12 rounded-full bg-slate-50 border border-slate-200 text-slate-300 flex items-center justify-center shrink-0 text-lg">—</div>}
                          <div className="min-w-0 flex-1">
                            <div className="text-[0.9375rem] font-bold truncate">{m.tenmon}</div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1">
                              {TT_KEYS.filter((k) => m.dem[k] > 0).map((k) => (
                                <span key={k} className="inline-flex items-center gap-1.5 text-[0.75rem] text-slate-500">
                                  <span className={`w-1.5 h-1.5 rounded-full ${TRANG_THAI[k].dot}`} />{m.dem[k]} {TRANG_THAI[k].label.toLowerCase()}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                        <div className="divide-y divide-slate-100">{list.map((g) => <ChapterRow key={`${g.mon_id}-${g.chuong_id}`} g={g} />)}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── TAB 4: TẬP TRUNG ── */}
          {tab === 'tapchung' && (
            <div className="space-y-5">
              <PanelHead title="Học tập trung với Pomodoro"
                sub="Học 25 phút – nghỉ 5 phút. Kết hợp với kế hoạch hôm nay để ôn hiệu quả hơn." />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                <FocusTimer />
                <div className="card p-5 space-y-3">
                  <div className="text-[0.8125rem] font-extrabold text-slate-400 uppercase tracking-wider">Đang trong kế hoạch</div>
                  {planItems.length === 0 ? (
                    <p className="text-[0.8125rem] text-slate-400">Chưa ghim chủ đề nào. Sang tab “Nên ôn gì” để lập kế hoạch.</p>
                  ) : planItems.map((g) => {
                    const done = curPlan.done.includes(itemKey(g.mon_id, g.id));
                    return (
                      <div key={itemKey(g.mon_id, g.id)} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <span className={`w-2 h-2 rounded-full ${done ? 'bg-emerald-500' : 'bg-indigo-500'}`} />
                        <span className={`flex-1 truncate text-[0.9375rem] font-semibold ${done ? 'line-through text-slate-400' : ''}`}>{g.ten}</span>
                        {!done && <button onClick={() => navigate(lamBaiUrl('chuong', g.id))} className="btn-primary text-[0.8125rem] !py-1 !px-3">Luyện</button>}
                      </div>
                    );
                  })}
                  <div className="rounded-xl bg-indigo-50/60 border border-indigo-100 p-3.5 text-[0.8125rem] text-slate-600 leading-relaxed">
                    💡 Mẹo: ôn <b>câu đang sai</b> trước khi học chủ đề mới — não nhớ lâu hơn khi bạn sửa đúng lỗi vừa mắc.
                  </div>
                </div>
              </div>
            </div>
          )}

          <details className="card px-5 py-3.5 text-[0.8125rem] text-slate-500 leading-relaxed">
            <summary className="cursor-pointer font-semibold text-slate-600">Điểm được tính như thế nào?</summary>
            <p className="mt-2">
              Dựa trên các câu bạn đã trả lời trong các bài ôn tập đã nộp ({tq.soLuotTraLoi} lượt, tỉ lệ đúng {tq.tiLeDung}%). Kết quả gần đây
              có trọng số lớn hơn kết quả cũ. Chủ đề có dưới {MIN_EVENTS} lượt trả lời chưa đủ dữ liệu để kết luận. Câu bỏ trống không được tính.
              Mục tiêu, kế hoạch và gợi ý đã ẩn chỉ lưu trên trình duyệt này.
            </p>
          </details>
        </>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search, Play, Loader2, BookMarked, Layers, FileCheck2, Plus, Trash2, Zap, Copy, Pencil, Eye,
  LayoutGrid, List as ListIcon, ArrowUpDown, CheckCircle2, X, Clock, Trophy, Target, Sparkles,
  CheckSquare, Square, AlertTriangle, Shuffle, GraduationCap, FilePlus2, RotateCcw,
} from 'lucide-react';
import { studentService } from '../../services/studentService';
import { practiceExamService } from '../../services/practiceExamService';
import { deOnTapService } from '../../services/deOnTapService';
import { fmtDateTime, lamBaiUrl, diemTone } from '../../utils/format';

/* ───────────── Tiện ích ───────────── */

const MAX_DE_NHANH = 100; // khớp giới hạn số câu / đề ở backend
const PHUT_MOI_CAU = 1;   // ước tính thời gian làm bài

// Mỗi môn một màu để dễ phân biệt (class viết đầy đủ để Tailwind nhận diện)
const MON_COLORS = [
  { bar: 'from-indigo-500 to-violet-500', soft: 'bg-indigo-50', text: 'text-indigo-700', ring: 'border-indigo-100' },
  { bar: 'from-emerald-500 to-teal-500', soft: 'bg-emerald-50', text: 'text-emerald-700', ring: 'border-emerald-100' },
  { bar: 'from-amber-500 to-orange-500', soft: 'bg-amber-50', text: 'text-amber-700', ring: 'border-amber-100' },
  { bar: 'from-rose-500 to-pink-500', soft: 'bg-rose-50', text: 'text-rose-700', ring: 'border-rose-100' },
  { bar: 'from-sky-500 to-cyan-500', soft: 'bg-sky-50', text: 'text-sky-700', ring: 'border-sky-100' },
  { bar: 'from-fuchsia-500 to-purple-500', soft: 'bg-fuchsia-50', text: 'text-fuchsia-700', ring: 'border-fuchsia-100' },
];
const monColor = (id) => MON_COLORS[Math.abs(Number(id) || 0) % MON_COLORS.length];

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const fmtMinutes = (n) => (n < 60 ? `${n} phút` : `${Math.floor(n / 60)} giờ${n % 60 ? ` ${n % 60} phút` : ''}`);
const ddmm = () => new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });

const SORTS = {
  baitap: [
    { key: 'moi', label: 'Mới nhất' },
    { key: 'ten', label: 'Tên A → Z' },
    { key: 'cau', label: 'Nhiều câu nhất' },
    { key: 'diem', label: 'Điểm cao nhất' },
  ],
  chuong: [
    { key: 'ten', label: 'Tên A → Z' },
    { key: 'cau', label: 'Nhiều câu nhất' },
    { key: 'kho', label: 'Nhiều câu khó nhất' },
  ],
  dethi: [
    { key: 'moi', label: 'Mới tạo' },
    { key: 'gan', label: 'Làm gần đây' },
    { key: 'ten', label: 'Tên A → Z' },
    { key: 'cau', label: 'Nhiều câu nhất' },
    { key: 'diem', label: 'Điểm cao nhất' },
  ],
};

const byText = (a, b) => String(a || '').localeCompare(String(b || ''), 'vi');
function sortList(list, tab, key) {
  const arr = [...list];
  const score = (x) => num(x.diem_cao_nhat) ?? -1;
  const when = (x) => (x.lan_cuoi_lam ? new Date(x.lan_cuoi_lam).getTime() : 0);
  if (tab === 'chuong') {
    if (key === 'ten') arr.sort((a, b) => byText(a.ten_chuong, b.ten_chuong));
    if (key === 'cau') arr.sort((a, b) => b.so_cau - a.so_cau);
    if (key === 'kho') arr.sort((a, b) => b.so_kho - a.so_kho);
    return arr;
  }
  if (key === 'moi') arr.sort((a, b) => b.id - a.id);
  if (key === 'ten') arr.sort((a, b) => byText(a.ten, b.ten));
  if (key === 'cau') arr.sort((a, b) => b.so_cau - a.so_cau);
  if (key === 'diem') arr.sort((a, b) => score(b) - score(a));
  if (key === 'gan') arr.sort((a, b) => when(b) - when(a) || b.id - a.id);
  return arr;
}

const STATUS_FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'new', label: 'Chưa làm' },
  { key: 'done', label: 'Đã làm' },
];

/* ───────────── Thành phần nhỏ dùng chung ───────────── */

function DiffBar({ de = 0, tb = 0, kho = 0, showLegend = true }) {
  const total = de + tb + kho;
  if (!total) return null;
  const seg = (n, cls) => n > 0 && <div className={cls} style={{ width: `${(n / total) * 100}%` }} />;
  return (
    <div className="space-y-1.5">
      <div className="flex h-2 rounded-full overflow-hidden bg-slate-100">
        {seg(de, 'bg-emerald-400')}
        {seg(tb, 'bg-amber-400')}
        {seg(kho, 'bg-rose-400')}
      </div>
      {showLegend && (
        <div className="flex gap-3 text-[0.75rem] font-semibold text-slate-500">
          <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-emerald-400" />{de} dễ</span>
          <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-amber-400" />{tb} TB</span>
          <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-rose-400" />{kho} khó</span>
        </div>
      )}
    </div>
  );
}

function ScoreChips({ lan, diem }) {
  if (!lan) return <span className="badge badge-slate">Chưa làm</span>;
  const d = num(diem);
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className="badge badge-emerald"><CheckCircle2 className="w-3 h-3" /> Đã làm {lan} lần</span>
      {d !== null && (
        <span className="badge badge-amber">
          <Trophy className="w-3 h-3" /> <span className={diemTone(d)}>{d}</span>
        </span>
      )}
    </div>
  );
}

function StatTile({ icon: Icon, label, value, tone = 'indigo' }) {
  const tones = {
    indigo: 'bg-white/15 text-white',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    violet: 'bg-violet-50 text-violet-600',
  };
  return (
    <div className="flex items-center gap-3">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tones[tone]}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <div className="text-xl font-extrabold leading-tight">{value}</div>
        <div className="text-[0.8125rem] opacity-80">{label}</div>
      </div>
    </div>
  );
}

function Empty({ icon: Icon = Sparkles, children, action }) {
  return (
    <div className="card p-12 text-center space-y-3">
      <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mx-auto">
        <Icon className="w-7 h-7" />
      </div>
      <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">{children}</p>
      {action}
    </div>
  );
}

function Modal({ title, icon: Icon, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        className={`card w-full ${wide ? 'max-w-xl' : 'max-w-md'} max-h-[90vh] overflow-y-auto slide-in`}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h3 className="font-bold flex items-center gap-2">
            {Icon && <Icon className="w-4 h-4 text-indigo-600" />} {title}
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100" aria-label="Đóng">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/* ───────────── Thẻ nội dung ───────────── */

function CardShell({ monId, list, children }) {
  const c = monColor(monId);
  return (
    <div className={`card card-hover overflow-hidden flex ${list ? 'flex-row' : 'flex-col'}`}>
      <div className={`bg-gradient-to-r ${c.bar} ${list ? 'w-1.5 self-stretch bg-gradient-to-b' : 'h-1.5'} shrink-0`} />
      <div className="p-5 flex-1 min-w-0 flex flex-col gap-3">{children}</div>
    </div>
  );
}

/* Bài ôn tập do giảng viên đăng */
function BaiCard({ b, onStart, list }) {
  const c = monColor(b.mon_id);
  const daLam = b.so_lan_lam > 0;
  const khongLamLai = daLam && !b.cho_lam_lai;
  const trong = b.so_cau === 0;
  return (
    <CardShell monId={b.mon_id} list={list}>
      <div className="flex items-center justify-between gap-2">
        <span className={`badge ${c.soft} ${c.text} ${c.ring}`}>{b.tenmon}</span>
        <span className="text-[0.8125rem] text-slate-400 font-bold flex items-center gap-1">
          <Clock className="w-3.5 h-3.5" /> {b.so_cau} câu · ~{fmtMinutes(b.so_cau * PHUT_MOI_CAU)}
        </span>
      </div>
      <div className="space-y-1.5 flex-1">
        <h3 className="font-bold leading-snug">
          <Link to={`/on-tap/baitap/${b.id}`} state={{ title: b.ten }} className="hover:text-indigo-600">{b.ten}</Link>
        </h3>
        {b.mo_ta && <p className="text-sm text-slate-600 line-clamp-2">{b.mo_ta}</p>}
        {(b.ten_chuong || b.ten_chude) && (
          <p className="text-[0.8125rem] text-slate-400">{[b.ten_chuong, b.ten_chude].filter(Boolean).join(' › ')}</p>
        )}
      </div>
      <ScoreChips lan={b.so_lan_lam} diem={b.diem_cao_nhat} />
      <div className="flex items-center justify-between pt-3 border-t border-slate-100">
        <Link to={`/on-tap/baitap/${b.id}`} state={{ title: b.ten }} className="text-sm font-bold text-slate-500 hover:text-indigo-600 flex items-center gap-1.5">
          <Eye className="w-4 h-4" /> Xem trước
        </Link>
        <button
          onClick={onStart}
          disabled={trong || khongLamLai}
          title={khongLamLai ? 'Bài này không cho làm lại' : ''}
          className="btn-primary !py-1.5 !px-4"
        >
          <Play className="w-3.5 h-3.5 fill-current" /> {daLam ? 'Làm lại' : 'Làm bài'}
        </button>
      </div>
    </CardShell>
  );
}

/* Đề do chính sinh viên tạo */
function DeThiCard({
  d, list, busy, selectMode, picked, onPick, onStart, onEdit, onDuplicate, onDelete,
}) {
  const c = monColor(d.mon_id);
  const trong = d.so_cau === 0;
  return (
    <div className={`relative ${selectMode && picked ? 'ring-2 ring-indigo-500 rounded-2xl' : ''}`}>
      <CardShell monId={d.mon_id} list={list}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {selectMode && (
              <button onClick={onPick} className="text-indigo-600 shrink-0" aria-label="Chọn đề">
                {picked ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-slate-300" />}
              </button>
            )}
            <span className={`badge ${c.soft} ${c.text} ${c.ring} truncate`}>{d.tenmon}</span>
          </div>
          <span className="text-[0.8125rem] text-slate-400 font-bold flex items-center gap-1 shrink-0">
            <Clock className="w-3.5 h-3.5" /> {d.so_cau} câu · ~{fmtMinutes(d.so_cau * PHUT_MOI_CAU)}
          </span>
        </div>

        <div className="space-y-1.5 flex-1">
          <h3 className="font-bold leading-snug">
            <Link to={`/on-tap/dethi/${d.id}`} state={{ title: d.ten }} className="hover:text-indigo-600">{d.ten}</Link>
          </h3>
          {d.mo_ta && <p className="text-sm text-slate-600 line-clamp-2">{d.mo_ta}</p>}
          <p className="text-[0.8125rem] text-slate-400">Tạo lúc {fmtDateTime(d.created_at)}</p>
        </div>

        <DiffBar de={d.so_de} tb={d.so_tb} kho={d.so_kho} />
        <ScoreChips lan={d.so_lan_lam} diem={d.diem_cao_nhat} />

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-1">
            <IconBtn title="Sửa tên / mô tả" onClick={onEdit} disabled={busy}><Pencil className="w-4 h-4" /></IconBtn>
            <IconBtn title="Nhân bản đề" onClick={onDuplicate} disabled={busy}>
              {busy === 'dup' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
            </IconBtn>
            <IconBtn title="Xoá đề" onClick={onDelete} disabled={busy} danger>
              {busy === 'del' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            </IconBtn>
          </div>
          <button onClick={onStart} disabled={trong} className="btn-primary !py-1.5 !px-4">
            <Play className="w-3.5 h-3.5 fill-current" /> {d.so_lan_lam > 0 ? 'Làm lại' : 'Làm bài'}
          </button>
        </div>
      </CardShell>
    </div>
  );
}

function IconBtn({ children, danger, ...rest }) {
  return (
    <button
      type="button"
      className={`p-2 rounded-lg text-slate-400 transition disabled:opacity-40 ${
        danger ? 'hover:text-rose-600 hover:bg-rose-50' : 'hover:text-indigo-600 hover:bg-indigo-50'
      }`}
      {...rest}
    >
      {children}
    </button>
  );
}

/* Chủ đề (CSDL mới không có "chương": mỗi chủ đề là 1 mục) */
function ChuongCard({ c, onStart, onQuick, list }) {
  const col = monColor(c.mon_id);
  return (
    <CardShell monId={c.mon_id} list={list}>
      <div className="flex items-center justify-between gap-2">
        <span className={`badge ${col.soft} ${col.text} ${col.ring}`}>{c.tenmon}</span>
        <span className="text-[0.8125rem] text-slate-400 font-bold">{c.so_cau} câu</span>
      </div>
      <div className="space-y-1.5">
        <h3 className="font-bold leading-snug">{c.ten_chuong}</h3>
        {c.mo_ta && <p className="text-sm text-slate-600 line-clamp-2">{c.mo_ta}</p>}
      </div>
      <DiffBar de={c.so_de} tb={c.so_tb} kho={c.so_kho} />

      {c.chude.length > 0 && (
        <ul className="space-y-1.5">
          {c.chude.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 text-sm px-3 py-2 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-slate-700 min-w-0 truncate">
                {d.ten_chude} <span className="text-slate-400">· {d.so_cau} câu</span>
              </span>
              <button
                onClick={() => onStart('chude', d.id)}
                disabled={!d.so_cau}
                className="font-bold text-indigo-600 hover:underline disabled:opacity-40 shrink-0"
              >
                Làm
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 mt-auto">
        <button
          onClick={() => onQuick(c)}
          disabled={!c.so_cau}
          className="text-sm font-bold text-slate-500 hover:text-indigo-600 flex items-center gap-1.5 disabled:opacity-40"
          title="Tạo nhanh một đề ngẫu nhiên từ chủ đề này"
        >
          <Zap className="w-4 h-4" /> Tạo đề
        </button>
        <button onClick={() => onStart('chuong', c.id)} disabled={!c.so_cau} className="btn-primary !py-1.5 !px-4">
          <Play className="w-3.5 h-3.5 fill-current" /> Làm cả chủ đề
        </button>
      </div>
    </CardShell>
  );
}

/* ───────────── Hộp thoại: tạo đề nhanh ───────────── */

const MIX_OPTIONS = [
  { key: 'all', label: 'Ngẫu nhiên' },
  { key: 'mix', label: 'Cân bằng 4-4-2' },
  { key: 1, label: 'Chỉ dễ' },
  { key: 2, label: 'Chỉ TB' },
  { key: 3, label: 'Chỉ khó' },
];

function pickQuestions(bank, n, mode) {
  if (mode === 'mix') {
    const by = { 1: shuffle(bank.filter((x) => x.do_kho === 1)), 2: shuffle(bank.filter((x) => x.do_kho === 2)), 3: shuffle(bank.filter((x) => x.do_kho === 3)) };
    const w1 = Math.round(n * 0.4);
    const w2 = Math.round(n * 0.4);
    const want = { 1: w1, 2: w2, 3: Math.max(0, n - w1 - w2) };
    const out = [1, 2, 3].flatMap((l) => by[l].slice(0, want[l]));
    if (out.length < n) {
      const used = new Set(out.map((x) => x.id));
      out.push(...shuffle(bank).filter((x) => !used.has(x.id)).slice(0, n - out.length));
    }
    return shuffle(out);
  }
  const pool = mode === 'all' ? bank : bank.filter((x) => x.do_kho === mode);
  return shuffle(pool).slice(0, n);
}

function QuickCreateModal({ monList, chuongAll, initial, onClose, onCreated }) {
  const [monId, setMonId] = useState(String(initial?.monId || monList[0]?.id || ''));
  const [chuongId, setChuongId] = useState(String(initial?.chuongId || ''));
  const [soCau, setSoCau] = useState(10);
  const [mode, setMode] = useState('all');
  const [ten, setTen] = useState('');
  const [tenTouched, setTenTouched] = useState(false);
  const [bank, setBank] = useState([]);
  const [loadingBank, setLoadingBank] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const chuongOfMon = useMemo(() => chuongAll.filter((c) => String(c.mon_id) === String(monId)), [chuongAll, monId]);
  const mon = monList.find((m) => String(m.id) === String(monId));
  const chuong = chuongOfMon.find((c) => String(c.id) === String(chuongId));

  useEffect(() => {
    if (!monId) return undefined;
    let cancelled = false;
    setLoadingBank(true);
    setError('');
    deOnTapService
      .questions({ monId, chuongId })
      .then((r) => !cancelled && setBank(r))
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoadingBank(false));
    return () => { cancelled = true; };
  }, [monId, chuongId]);

  // Tên đề tự gợi ý theo môn / chủ đề (người dùng sửa tay thì giữ nguyên)
  useEffect(() => {
    if (tenTouched || !mon) return;
    setTen(`Đề nhanh – ${chuong ? chuong.ten_chuong : mon.tenmon} (${ddmm()})`.slice(0, 200));
  }, [mon, chuong, tenTouched]);

  const avail = mode === 'all' || mode === 'mix' ? bank.length : bank.filter((x) => x.do_kho === mode).length;
  const max = Math.min(MAX_DE_NHANH, avail);
  const n = Math.max(1, Math.min(Number(soCau) || 1, Math.max(max, 1)));

  const submit = async (startNow) => {
    if (!ten.trim()) return setError('Vui lòng nhập tên đề');
    if (!avail) return setError('Không có câu hỏi phù hợp để tạo đề');
    setSaving(true);
    setError('');
    try {
      const chosen = pickQuestions(bank, n, mode);
      const res = await deOnTapService.create({
        ten_de: ten.trim(),
        mo_ta: `Đề tạo nhanh: ${chosen.length} câu${chuong ? ` thuộc chủ đề “${chuong.ten_chuong}”` : ''}.`,
        mon_id: Number(monId),
        cauhoi_ids: chosen.map((x) => x.id),
      });
      onCreated(res, startNow);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <Modal title="Tạo đề nhanh" icon={Zap} onClose={onClose} wide>
      <div className="space-y-4">
        <p className="text-sm text-slate-500 leading-relaxed">
          Hệ thống tự bốc ngẫu nhiên câu hỏi từ ngân hàng theo lựa chọn của bạn. Muốn tự chọn từng câu hoặc tự soạn thì dùng “Tạo đề mới”.
        </p>

        <div className="grid sm:grid-cols-2 gap-3">
          <label className="space-y-1.5 block">
            <span className="text-[0.8125rem] font-bold text-slate-500">Môn học</span>
            <select className="input" value={monId} onChange={(e) => { setMonId(e.target.value); setChuongId(''); }}>
              {monList.map((m) => <option key={m.id} value={m.id}>{m.tenmon}</option>)}
            </select>
          </label>
          <label className="space-y-1.5 block">
            <span className="text-[0.8125rem] font-bold text-slate-500">Chủ đề</span>
            <select className="input" value={chuongId} onChange={(e) => setChuongId(e.target.value)}>
              <option value="">Tất cả chủ đề</option>
              {chuongOfMon.map((c) => <option key={c.id} value={c.id}>{c.ten_chuong}</option>)}
            </select>
          </label>
        </div>

        <div className="space-y-2">
          <span className="text-[0.8125rem] font-bold text-slate-500">Độ khó</span>
          <div className="flex flex-wrap gap-2">
            {MIX_OPTIONS.map((o) => (
              <button
                key={String(o.key)}
                type="button"
                onClick={() => setMode(o.key)}
                className={`px-3.5 py-1.5 rounded-full text-sm font-semibold border transition ${
                  mode === o.key ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-200'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[0.8125rem] font-bold text-slate-500">Số câu</span>
            <span className="text-sm font-bold text-indigo-600">{loadingBank ? '…' : `${n} câu · ~${fmtMinutes(n * PHUT_MOI_CAU)}`}</span>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range" min="1" max={Math.max(max, 1)} value={n} disabled={!max}
              onChange={(e) => setSoCau(e.target.value)}
              className="flex-1 accent-indigo-600"
            />
            <input
              type="number" min="1" max={Math.max(max, 1)} value={n} disabled={!max}
              onChange={(e) => setSoCau(e.target.value)}
              className="input !w-20 text-center"
            />
          </div>
          <div className="flex gap-2">
            {[5, 10, 20, 30].map((x) => (
              <button key={x} type="button" disabled={!max} onClick={() => setSoCau(Math.min(x, max))} className="badge badge-slate hover:border-indigo-200 disabled:opacity-40">
                {x} câu
              </button>
            ))}
            <button type="button" disabled={!max} onClick={() => setSoCau(max)} className="badge badge-slate hover:border-indigo-200 disabled:opacity-40">
              Tối đa ({max})
            </button>
          </div>
          <p className="text-[0.8125rem] text-slate-400">
            {loadingBank ? 'Đang đếm câu hỏi…' : `Có ${avail} câu phù hợp trong ngân hàng.`}
          </p>
        </div>

        <label className="space-y-1.5 block">
          <span className="text-[0.8125rem] font-bold text-slate-500">Tên đề</span>
          <input className="input" maxLength={200} value={ten} onChange={(e) => { setTen(e.target.value); setTenTouched(true); }} />
        </label>

        {error && (
          <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> {error}</p>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button onClick={onClose} className="btn-secondary">Huỷ</button>
          <button onClick={() => submit(false)} disabled={saving || loadingBank || !avail} className="btn-secondary">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <FilePlus2 className="w-4 h-4" />} Chỉ tạo đề
          </button>
          <button onClick={() => submit(true)} disabled={saving || loadingBank || !avail} className="btn-primary">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />} Tạo & làm ngay
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ───────────── Hộp thoại: sửa tên / mô tả đề ───────────── */

function EditExamModal({ d, onClose, onSaved }) {
  const [ten, setTen] = useState(d.ten || '');
  const [moTa, setMoTa] = useState(d.mo_ta || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (!ten.trim()) return setError('Vui lòng nhập tên đề');
    setSaving(true);
    setError('');
    try {
      await deOnTapService.update(d.id, { ten_de: ten.trim(), mo_ta: moTa.trim() });
      onSaved();
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <Modal title="Sửa thông tin đề" icon={Pencil} onClose={onClose}>
      <div className="space-y-4">
        <label className="space-y-1.5 block">
          <span className="text-[0.8125rem] font-bold text-slate-500">Tên đề</span>
          <input className="input" maxLength={200} value={ten} onChange={(e) => setTen(e.target.value)} autoFocus />
        </label>
        <label className="space-y-1.5 block">
          <span className="flex justify-between text-[0.8125rem] font-bold text-slate-500">
            Mô tả <span className="font-normal text-slate-400">{moTa.length}/1000</span>
          </span>
          <textarea className="input min-h-[96px] resize-y" maxLength={1000} value={moTa} onChange={(e) => setMoTa(e.target.value)} placeholder="Ghi chú ngắn về đề (không bắt buộc)" />
        </label>
        <p className="text-[0.8125rem] text-slate-400">Muốn thêm / bớt câu hỏi? Hãy nhân bản đề rồi tạo đề mới với danh sách câu bạn muốn.</p>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="btn-secondary">Huỷ</button>
          <button onClick={save} disabled={saving} className="btn-primary">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu thay đổi
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ───────────── Trang chọn nội dung ôn tập ───────────── */

export default function StudyPage() {
  const navigate = useNavigate();
  const [monList, setMonList] = useState([]);
  const [monLoaded, setMonLoaded] = useState(false);
  const [monId, setMonId] = useState('');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [tab, setTab] = useState(['baitap', 'chuong', 'dethi'].includes(tabParam) ? tabParam : null);
  const [data, setData] = useState({ baitap: [], chuong: [], dethi: [] });
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [sortBy, setSortBy] = useState({ baitap: 'moi', chuong: 'ten', dethi: 'moi' });
  const [status, setStatus] = useState('all');
  const [view, setView] = useState(() => localStorage.getItem('on_tap_view') || 'grid');

  const [busy, setBusy] = useState({}); // { [deId]: 'dup' | 'del' }
  const [editing, setEditing] = useState(null);
  const [quick, setQuick] = useState(null); // null | { monId?, chuongId? }
  const [selectMode, setSelectMode] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const flash = useCallback((text, tone = 'ok') => {
    setToast({ text, tone });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3800);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  useEffect(() => { localStorage.setItem('on_tap_view', view); }, [view]);

  useEffect(() => {
    studentService.monList().then((r) => { setMonList(r); setMonLoaded(true); }).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    practiceExamService
      .list({ monId, q: debouncedQ })
      .then((r) => {
        if (cancelled) return;
        setData({ ...r, dethi: r.dethi || [] });
        setTab((cur) => cur ?? (r.baitap.length ? 'baitap' : 'chuong'));
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [monId, debouncedQ, reloadKey]);

  // Đổi tab -> thoát chế độ chọn nhiều, đặt lại bộ lọc trạng thái
  useEffect(() => { setSelectMode(false); setPicked(new Set()); setStatus('all'); }, [tab]);

  const reload = () => setReloadKey((k) => k + 1);
  const start = (loai, id) => navigate(lamBaiUrl(loai, id));

  /* ----- dữ liệu hiển thị: lọc trạng thái + sắp xếp ----- */
  const shown = useMemo(() => {
    if (!tab) return [];
    let list = data[tab] || [];
    if (tab !== 'chuong' && status !== 'all') {
      list = list.filter((x) => (status === 'done' ? x.so_lan_lam > 0 : !(x.so_lan_lam > 0)));
    }
    return sortList(list, tab, sortBy[tab]);
  }, [data, tab, status, sortBy]);

  const chuongTheoMon = useMemo(() => {
    const map = new Map();
    shown.forEach((c) => {
      if (!map.has(c.mon_id)) map.set(c.mon_id, { tenmon: c.tenmon, mon_id: c.mon_id, items: [] });
      map.get(c.mon_id).items.push(c);
    });
    return [...map.values()];
  }, [shown]);

  const stats = useMemo(() => {
    const own = data.dethi;
    const tongCau = own.reduce((s, d) => s + (d.so_cau || 0), 0);
    const daLam = own.filter((d) => d.so_lan_lam > 0).length;
    const best = own.map((d) => num(d.diem_cao_nhat)).filter((v) => v !== null);
    return {
      de: own.length,
      cau: tongCau,
      daLam,
      tb: best.length ? Math.round((best.reduce((a, b) => a + b, 0) / best.length) * 10) / 10 : null,
    };
  }, [data.dethi]);

  /* ----- thao tác trên đề của tôi ----- */
  const setBusyOf = (id, v) => setBusy((b) => { const n = { ...b }; if (v) n[id] = v; else delete n[id]; return n; });

  const removeDe = async (d) => {
    if (!window.confirm(`Xoá đề "${d.ten}"? Lịch sử làm bài của đề này cũng sẽ bị xoá.`)) return;
    setBusyOf(d.id, 'del');
    try {
      await deOnTapService.remove(d.id);
      flash(`Đã xoá đề “${d.ten}”`);
      reload();
    } catch (e) {
      flash(e.message, 'err');
    } finally {
      setBusyOf(d.id, null);
    }
  };

  const duplicateDe = async (d) => {
    setBusyOf(d.id, 'dup');
    try {
      const r = await deOnTapService.duplicate(d.id);
      flash(`Đã nhân bản thành “${r.ten_de}”`);
      setSortBy((s) => ({ ...s, dethi: 'moi' }));
      reload();
    } catch (e) {
      flash(e.message, 'err');
    } finally {
      setBusyOf(d.id, null);
    }
  };

  const togglePick = (id) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const bulkDelete = async () => {
    if (!picked.size) return;
    if (!window.confirm(`Xoá ${picked.size} đề đã chọn? Lịch sử làm bài của các đề này cũng sẽ bị xoá.`)) return;
    setBulkBusy(true);
    let ok = 0;
    for (const id of picked) {
      try { await deOnTapService.remove(id); ok += 1; } catch { /* bỏ qua đề lỗi, tiếp tục */ }
    }
    setBulkBusy(false);
    setSelectMode(false);
    setPicked(new Set());
    flash(ok === picked.size ? `Đã xoá ${ok} đề` : `Đã xoá ${ok}/${picked.size} đề`, ok ? 'ok' : 'err');
    reload();
  };

  // Làm ngẫu nhiên 1 đề chưa làm (hoặc bất kỳ đề nào còn câu)
  const randomExam = () => {
    const pool = data.dethi.filter((d) => d.so_cau > 0);
    if (!pool.length) return;
    const fresh = pool.filter((d) => !(d.so_lan_lam > 0));
    const d = shuffle(fresh.length ? fresh : pool)[0];
    start('dethi', d.id);
  };

  const onQuickCreated = (res, startNow) => {
    setQuick(null);
    flash(`Đã tạo đề “${res.ten_de}” (${res.so_cau} câu)`);
    if (startNow) return start('dethi', res.id);
    setTab('dethi');
    setSortBy((s) => ({ ...s, dethi: 'moi' }));
    reload();
    return undefined;
  };

  const tabs = [
    { key: 'baitap', label: 'Bài của giảng viên', icon: BookMarked, count: data.baitap.length },
    { key: 'chuong', label: 'Theo chủ đề', icon: Layers, count: data.chuong.length },
    { key: 'dethi', label: 'Đề của tôi', icon: FileCheck2, count: data.dethi.length },
  ];

  const totalBaiCau = data.baitap.reduce((s, b) => s + (b.so_cau || 0), 0);
  const gridCls = view === 'list' ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4';
  const isList = view === 'list';

  return (
    <>
      {/* ── Banner ── */}
      <div className="relative overflow-hidden rounded-3xl p-6 md:p-7 text-white bg-indigo-600 shadow-lg shadow-indigo-200/60">
        <div className="absolute -right-10 -top-12 w-56 h-56 rounded-full bg-white/10" />
        <div className="absolute right-24 -bottom-16 w-40 h-40 rounded-full bg-white/10" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-indigo-100 text-[0.8125rem] font-bold uppercase tracking-widest">
              <GraduationCap className="w-4 h-4" /> Ôn tập
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">Chọn nội dung ôn tập</h1>
            <p className="text-sm text-indigo-100 leading-relaxed">
              Làm bài của giảng viên, luyện theo chủ đề hoặc tự tạo đề thi riêng — chọn câu, tự soạn hoặc để hệ thống bốc ngẫu nhiên.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-5 lg:gap-7 shrink-0">
            <StatTile icon={BookMarked} label="Bài giảng viên" value={data.baitap.length} />
            <StatTile icon={Layers} label="Chủ đề" value={data.chuong.length} />
            <StatTile icon={FileCheck2} label="Đề của tôi" value={data.dethi.length} />
          </div>
        </div>
      </div>

      {/* ── Bộ lọc ── */}
      <div className="card p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="input !pl-10 !pr-9"
              placeholder="Tìm bài ôn tập, chủ đề, đề của tôi..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {q && (
              <button onClick={() => setQ('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:bg-slate-100" aria-label="Xoá tìm kiếm">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <label className="relative flex items-center">
              <ArrowUpDown className="w-4 h-4 absolute left-3 text-slate-400 pointer-events-none" />
              <select
                className="input !pl-9 !w-auto"
                value={sortBy[tab || 'baitap']}
                onChange={(e) => setSortBy((s) => ({ ...s, [tab || 'baitap']: e.target.value }))}
                aria-label="Sắp xếp"
              >
                {SORTS[tab || 'baitap'].map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
            <div className="flex rounded-[10px] border border-slate-200 overflow-hidden bg-white">
              {[{ k: 'grid', i: LayoutGrid, t: 'Dạng lưới' }, { k: 'list', i: ListIcon, t: 'Dạng danh sách' }].map(({ k, i: Icon, t }) => (
                <button
                  key={k}
                  onClick={() => setView(k)}
                  title={t}
                  className={`px-3 transition ${view === k ? 'bg-indigo-50 text-indigo-600' : 'text-slate-400 hover:text-slate-700'}`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {[{ id: '', tenmon: 'Tất cả môn' }, ...monList].map((m) => {
            const active = String(monId) === String(m.id);
            return (
              <button
                key={m.id}
                onClick={() => setMonId(m.id)}
                className={`px-3.5 py-1.5 rounded-full text-sm font-semibold border transition ${
                  active ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-200 hover:text-indigo-600'
                }`}
              >
                {m.tenmon}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Tabs dạng phân đoạn ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-slate-100 gap-1 w-fit max-w-full overflow-x-auto">
          {tabs.map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
                tab === key ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
              <span className={`px-2 rounded-full text-[0.75rem] font-bold ${tab === key ? 'bg-indigo-50 text-indigo-600' : 'bg-white/70 text-slate-500'}`}>{count}</span>
            </button>
          ))}
        </div>

        {tab && tab !== 'chuong' && (
          <div className="flex gap-1.5">
            {STATUS_FILTERS.map((s) => (
              <button
                key={s.key}
                onClick={() => setStatus(s.key)}
                className={`px-3 py-1.5 rounded-lg text-[0.8125rem] font-semibold border transition ${
                  status === s.key ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> {error}</p>
      )}

      {monLoaded && monList.length === 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800 leading-relaxed">
          <b>Tài khoản chưa được xếp vào lớp / môn học nào.</b> Nội dung ôn tập chỉ hiển thị theo môn của lớp bạn đang học.
          Hãy liên hệ giảng viên hoặc quản trị viên để được thêm vào lớp.
        </div>
      )}

      {/* ── Nội dung ── */}
      {loading ? (
        <div className="flex justify-center py-16 text-slate-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : tab === 'dethi' ? (
        <div className="space-y-4">
          {data.dethi.length > 0 && (
            <div className="card p-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatTile icon={FileCheck2} tone="indigo" label="Tổng số đề" value={stats.de} />
              <StatTile icon={Target} tone="violet" label="Tổng số câu" value={stats.cau} />
              <StatTile icon={CheckCircle2} tone="emerald" label="Đề đã làm" value={`${stats.daLam}/${stats.de}`} />
              <StatTile icon={Trophy} tone="amber" label="Điểm cao nhất TB" value={stats.tb ?? '—'} />
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-sm text-slate-500">Các đề do bạn tạo — chỉ tài khoản của bạn nhìn thấy.</p>
            <div className="flex flex-wrap gap-2">
              {data.dethi.length > 1 && !selectMode && (
                <button onClick={randomExam} className="btn-secondary !py-2 !px-3.5" title="Làm ngẫu nhiên một đề (ưu tiên đề chưa làm)">
                  <Shuffle className="w-4 h-4" /> Làm ngẫu nhiên
                </button>
              )}
              {data.dethi.length > 0 && (
                <button
                  onClick={() => { setSelectMode((v) => !v); setPicked(new Set()); }}
                  className={`btn-secondary !py-2 !px-3.5 ${selectMode ? '!bg-indigo-50 !border-indigo-200 !text-indigo-700' : ''}`}
                >
                  <CheckSquare className="w-4 h-4" /> {selectMode ? 'Thoát chọn' : 'Chọn nhiều'}
                </button>
              )}
              <Link to="/tao-de-on-tap" className="btn-primary !py-2 !px-4"><Plus className="w-4 h-4" /> Tạo đề mới</Link>
            </div>
          </div>

          {selectMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-indigo-50 border border-indigo-100 text-sm">
              <span className="font-semibold text-indigo-700">Đã chọn {picked.size}/{shown.length} đề</span>
              <div className="flex gap-2">
                <button
                  onClick={() => setPicked(picked.size === shown.length ? new Set() : new Set(shown.map((d) => d.id)))}
                  className="font-bold text-indigo-600 hover:underline"
                >
                  {picked.size === shown.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                </button>
                <button onClick={bulkDelete} disabled={!picked.size || bulkBusy} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-40">
                  {bulkBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} Xoá đã chọn
                </button>
              </div>
            </div>
          )}

          {data.dethi.length === 0 ? (
            <Empty
              icon={FilePlus2}
              action={
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button onClick={() => setQuick({ monId: monId || undefined })} disabled={!monList.length} className="btn-secondary"><Zap className="w-4 h-4" /> Tạo đề nhanh</button>
                  <Link to="/tao-de-on-tap" className="btn-primary"><Plus className="w-4 h-4" /> Tạo đề mới</Link>
                </div>
              }
            >
              Bạn chưa có đề nào. Tạo đề nhanh để hệ thống bốc câu ngẫu nhiên, hoặc tự chọn / tự soạn từng câu hỏi.
            </Empty>
          ) : shown.length === 0 ? (
            <Empty icon={RotateCcw} action={<button onClick={() => { setStatus('all'); setQ(''); }} className="btn-secondary">Xoá bộ lọc</button>}>
              Không có đề nào khớp bộ lọc hiện tại.
            </Empty>
          ) : (
            <div className={gridCls}>
              {shown.map((d) => (
                <DeThiCard
                  key={d.id}
                  d={d}
                  list={isList}
                  busy={busy[d.id]}
                  selectMode={selectMode}
                  picked={picked.has(d.id)}
                  onPick={() => togglePick(d.id)}
                  onStart={() => (selectMode ? togglePick(d.id) : start('dethi', d.id))}
                  onEdit={() => setEditing(d)}
                  onDuplicate={() => duplicateDe(d)}
                  onDelete={() => removeDe(d)}
                />
              ))}
            </div>
          )}
        </div>
      ) : tab === 'baitap' ? (
        data.baitap.length === 0 ? (
          <Empty icon={BookMarked}>Giảng viên chưa đăng bài ôn tập nào cho các môn của bạn. Hãy thử tab “Theo chủ đề” hoặc tự tạo đề của riêng mình.</Empty>
        ) : shown.length === 0 ? (
          <Empty icon={RotateCcw} action={<button onClick={() => setStatus('all')} className="btn-secondary">Xoá bộ lọc</button>}>
            Không có bài nào khớp bộ lọc hiện tại.
          </Empty>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">{shown.length} bài · tổng {totalBaiCau} câu hỏi</p>
            <div className={gridCls}>
              {shown.map((b) => <BaiCard key={b.id} b={b} list={isList} onStart={() => start('baitap', b.id)} />)}
            </div>
          </div>
        )
      ) : chuongTheoMon.length === 0 ? (
        <Empty icon={Layers}>Không tìm thấy chủ đề nào.</Empty>
      ) : (
        <div className="space-y-7">
          {chuongTheoMon.map((g) => (
            <section key={g.mon_id} className="space-y-3">
              <h2 className="flex items-center gap-2 text-[0.8125rem] font-extrabold text-slate-400 uppercase tracking-widest">
                <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-br ${monColor(g.mon_id).bar}`} />
                {g.tenmon} <span className="text-slate-300">· {g.items.length} chủ đề</span>
              </h2>
              <div className={gridCls}>
                {g.items.map((c) => (
                  <ChuongCard
                    key={c.id}
                    c={c}
                    list={isList}
                    onStart={start}
                    onQuick={(x) => setQuick({ monId: x.mon_id, chuongId: x.id })}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* ── Hộp thoại ── */}
      {quick && (
        <QuickCreateModal
          monList={monList}
          chuongAll={data.chuong}
          initial={quick}
          onClose={() => setQuick(null)}
          onCreated={onQuickCreated}
        />
      )}
      {editing && (
        <EditExamModal
          d={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); flash('Đã cập nhật thông tin đề'); reload(); }}
        />
      )}

      {/* ── Thông báo nhỏ ── */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] px-5 py-3 rounded-xl shadow-lg text-sm font-semibold flex items-center gap-2 slide-in ${
            toast.tone === 'err' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
          }`}
        >
          {toast.tone === 'err' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
          {toast.text}
        </div>
      )}
    </>
  );
}

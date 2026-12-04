import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Loader2, Save, CheckCircle2, AlertCircle, Mail, CalendarDays, Phone, MapPin, RotateCcw, KeyRound,
  ChevronRight, Lock, Award, Target, BookOpen, Clock, Copy, Check, Users, GraduationCap, Monitor,
  Smartphone, LogOut, ShieldCheck, Circle, Layers, History, Palette,
} from 'lucide-react';
import { studentService } from '../../services/studentService';
import { useAuth } from '../../context/AuthContext';

const NAME_MIN = 2;
const NAME_MAX = 100; // khớp quy tắc khi đăng ký
const ADDR_MAX = 255; // khớp backend (nguoi_dung.dia_chi)
const PHONE_RE = /^\+?[0-9][0-9 .-]{6,18}[0-9]$/; // khớp backend

// Màu ảnh đại diện (lưu ở nguoi_dung.anh_dai_dien dạng "mau:<tên>"). Class viết đầy đủ để Tailwind nhận diện.
const AVATARS = [
  { key: 'indigo', grad: 'from-indigo-500 to-violet-500', dot: 'bg-indigo-500' },
  { key: 'emerald', grad: 'from-emerald-500 to-teal-500', dot: 'bg-emerald-500' },
  { key: 'amber', grad: 'from-amber-500 to-orange-500', dot: 'bg-amber-500' },
  { key: 'rose', grad: 'from-rose-500 to-pink-500', dot: 'bg-rose-500' },
  { key: 'sky', grad: 'from-sky-500 to-cyan-500', dot: 'bg-sky-500' },
  { key: 'violet', grad: 'from-violet-500 to-fuchsia-500', dot: 'bg-violet-500' },
  { key: 'teal', grad: 'from-teal-500 to-emerald-400', dot: 'bg-teal-500' },
  { key: 'slate', grad: 'from-slate-600 to-slate-800', dot: 'bg-slate-600' },
];
const avatarOf = (v) => AVATARS.find((a) => `mau:${a.key}` === v) || AVATARS[0];

/* ---------- tiện ích ---------- */
const initials = (name = '') =>
  name.trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase() || '?';
const normName = (s = '') => s.trim().replace(/\s+/g, ' ');
const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('vi-VN') : '—');
const fmtDateTime = (v) =>
  v ? new Date(v).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const toForm = (p) => ({
  fullname: p.fullname || '', sodienthoai: p.sodienthoai || '', diachi: p.diachi || '', avatar: p.avatar || '',
});

function validate(f) {
  const errs = {};
  const name = normName(f.fullname);
  if (!name) errs.fullname = 'Vui lòng nhập họ và tên';
  else if (name.length < NAME_MIN) errs.fullname = `Họ tên tối thiểu ${NAME_MIN} ký tự`;
  else if (name.length > NAME_MAX) errs.fullname = `Họ tên tối đa ${NAME_MAX} ký tự`;
  if (f.sodienthoai.trim() && !PHONE_RE.test(f.sodienthoai.trim())) errs.sodienthoai = 'Số điện thoại không hợp lệ';
  if (normName(f.diachi).length > ADDR_MAX) errs.diachi = `Địa chỉ tối đa ${ADDR_MAX} ký tự`;
  return errs;
}

// "Mozilla/5.0 (Windows NT 10.0...) Chrome/120" -> { name: 'Chrome trên Windows', mobile: false }
function parseUA(ua = '') {
  const s = String(ua);
  const browser = /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Firefox\//.test(s) ? 'Firefox'
    : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : 'Trình duyệt';
  const os = /Windows/.test(s) ? 'Windows' : /Android/.test(s) ? 'Android' : /iPhone|iPad|iOS/.test(s) ? 'iOS'
    : /Mac OS X|Macintosh/.test(s) ? 'macOS' : /Linux/.test(s) ? 'Linux' : '';
  return { name: os ? `${browser} trên ${os}` : browser, mobile: /Android|iPhone|iPad|Mobile/.test(s) };
}

/* ---------- thành phần nhỏ ---------- */
function Field({ label, error, hint, className = '', children }) {
  return (
    <label className={`space-y-1.5 block ${className}`}>
      <span className="text-sm font-semibold text-slate-600">{label}</span>
      {children}
      {error
        ? <span className="text-[0.8125rem] text-rose-600 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{error}</span>
        : hint && <span className="text-[0.8125rem] text-slate-400 block">{hint}</span>}
    </label>
  );
}

function Avatar({ name, avatar, size = 'w-24 h-24 text-3xl' }) {
  const a = avatarOf(avatar);
  return (
    <div className={`${size} rounded-3xl bg-gradient-to-br ${a.grad} text-white font-extrabold flex items-center justify-center ring-4 ring-white/40 shadow-lg`}>
      {initials(name)}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, tone, to }) {
  const inner = (
    <div className="card card-hover p-4 flex items-center gap-3.5 h-full">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${tone}`}><Icon className="w-5 h-5" /></div>
      <div>
        <div className="text-xl font-extrabold leading-tight">{value}</div>
        <div className="text-[0.8125rem] text-slate-500">{label}</div>
      </div>
    </div>
  );
  return to ? <Link to={to}>{inner}</Link> : inner;
}

function InfoRow({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3 text-sm">
      <Icon className="w-4 h-4 text-slate-400 mt-1 shrink-0" />
      <div className="min-w-0">
        <div className="text-[0.8125rem] text-slate-400">{label}</div>
        <div className="font-medium text-slate-700 break-words">{children}</div>
      </div>
    </div>
  );
}

function CopyChip({ text }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1600);
    } catch { /* trình duyệt chặn clipboard -> bỏ qua */ }
  };
  return (
    <button onClick={copy} title="Sao chép" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-base font-semibold transition">
      {text} {done ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

/* ---------- Banner đầu trang ---------- */
function Hero({ profile, form, lop }) {
  return (
    <div className="relative overflow-hidden rounded-3xl p-6 md:p-8 text-white bg-indigo-600 shadow-lg shadow-indigo-200/60">
      <div className="absolute -right-10 -top-14 w-64 h-64 rounded-full bg-white/10" />
      <div className="absolute right-32 -bottom-20 w-44 h-44 rounded-full bg-white/10" />
      <div className="relative flex flex-col sm:flex-row sm:items-center gap-5">
        <Avatar name={form.fullname || profile.fullname} avatar={form.avatar} />
        <div className="space-y-2.5 min-w-0">
          <h1 className="text-3xl font-extrabold tracking-tight break-words">{normName(form.fullname) || profile.fullname}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white text-indigo-700 text-base font-bold">
              <GraduationCap className="w-4 h-4" /> Sinh viên
            </span>
            {profile.code && <CopyChip text={profile.code} />}
            {lop.slice(0, 2).map((l) => (
              <span key={l.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 border border-white/25 text-base font-semibold">
                <Users className="w-4 h-4" /> {l.ten}
              </span>
            ))}
            {lop.length > 2 && <span className="text-base text-indigo-100">+{lop.length - 2} lớp</span>}
          </div>
          <p className="text-base text-indigo-100 flex flex-wrap gap-x-4 gap-y-1">
            <span className="flex items-center gap-1.5"><CalendarDays className="w-4 h-4" /> Tham gia {fmtDate(profile.created_at)}</span>
            {profile.last_login && <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> Đăng nhập gần nhất {fmtDateTime(profile.last_login)}</span>}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ---------- Cột trái: liên hệ, lớp - môn, mức hoàn thiện ---------- */
function SummaryCard({ profile, lop, mon }) {
  const items = [
    { label: 'Họ và tên', ok: !!profile.fullname },
    { label: 'Số điện thoại', ok: !!profile.sodienthoai },
    { label: 'Địa chỉ', ok: !!profile.diachi },
    { label: 'Ảnh đại diện', ok: !!profile.avatar },
  ];
  const pct = Math.round((items.filter((i) => i.ok).length / items.length) * 100);

  return (
    <div className="space-y-6">
      <div className="card p-5 space-y-4">
        <h2 className="font-bold">Liên hệ</h2>
        <InfoRow icon={Mail} label="Email">{profile.email}</InfoRow>
        <InfoRow icon={Phone} label="Số điện thoại">{profile.sodienthoai || '—'}</InfoRow>
        <InfoRow icon={MapPin} label="Địa chỉ">{profile.diachi || '—'}</InfoRow>
      </div>

      <div className="card p-5 space-y-4">
        <h2 className="font-bold">Lớp & môn học</h2>
        {lop.length === 0 && mon.length === 0 ? (
          <p className="text-sm text-slate-400 leading-relaxed">Bạn chưa được xếp vào lớp nào. Hãy liên hệ giảng viên hoặc quản trị viên.</p>
        ) : (
          <>
            {lop.length > 0 && (
              <div className="space-y-2">
                <div className="text-[0.8125rem] text-slate-400">Lớp đang học</div>
                <ul className="space-y-1.5">
                  {lop.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-2 text-sm px-3 py-2 rounded-lg bg-slate-50 border border-slate-100">
                      <span className="font-semibold text-slate-700 truncate">{l.ten}</span>
                      <span className="text-[0.75rem] text-slate-400 shrink-0">{l.nam_hoc || l.ma}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {mon.length > 0 && (
              <div className="space-y-2">
                <div className="text-[0.8125rem] text-slate-400">Môn học ({mon.length})</div>
                <div className="flex flex-wrap gap-1.5">
                  {mon.map((m) => <span key={m.id} className="badge badge-indigo">{m.tenmon}</span>)}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Mức hoàn thiện hồ sơ</h2>
          <span className={`font-extrabold ${pct === 100 ? 'text-emerald-600' : 'text-indigo-600'}`}>{pct}%</span>
        </div>
        <div className="progress-track !h-2"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
        <ul className="space-y-1.5 pt-1">
          {items.map((i) => (
            <li key={i.label} className={`flex items-center gap-2 text-sm ${i.ok ? 'text-slate-700' : 'text-slate-400'}`}>
              {i.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Circle className="w-4 h-4" />} {i.label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ---------- Form thông tin cá nhân ---------- */
function InfoForm({ profile, form, setForm, onSaved }) {
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ ok: false, text: '' });

  const errors = useMemo(() => validate(form), [form]);
  const dirty =
    normName(form.fullname) !== (profile.fullname || '') ||
    form.sodienthoai.trim() !== (profile.sodienthoai || '') ||
    normName(form.diachi) !== (profile.diachi || '') ||
    form.avatar !== (profile.avatar || '');

  // Cảnh báo khi đóng/tải lại tab lúc còn thay đổi chưa lưu
  useEffect(() => {
    if (!dirty) return undefined;
    const h = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  useEffect(() => {
    if (!msg.ok || !msg.text) return undefined;
    const t = setTimeout(() => setMsg({ ok: false, text: '' }), 3000);
    return () => clearTimeout(t);
  }, [msg]);

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setMsg({ ok: false, text: '' });
  };
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));
  const err = (k) => (touched[k] || touched.all ? errors[k] : undefined);

  const reset = () => { setForm(toForm(profile)); setTouched({}); setMsg({ ok: false, text: '' }); };

  const submit = async (e) => {
    e.preventDefault();
    if (saving || !dirty) return;
    if (Object.keys(errors).length) { setTouched({ all: true }); return; }
    setSaving(true);
    try {
      const r = await studentService.updateProfile({
        fullname: normName(form.fullname),
        sodienthoai: form.sodienthoai.trim(),
        diachi: normName(form.diachi),
        avatar: form.avatar,
      });
      onSaved(r.profile);
      setTouched({});
      setMsg({ ok: true, text: 'Đã lưu thay đổi' });
    } catch (e2) {
      setMsg({ ok: false, text: e2.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="card p-6 space-y-5" noValidate>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-bold">Thông tin cá nhân</h2>
          <p className="text-[0.8125rem] text-slate-400 mt-0.5">Các ô có dấu * là bắt buộc.</p>
        </div>
        {dirty && <span className="badge badge-amber">Chưa lưu</span>}
      </div>

      <div className="space-y-2">
        <span className="text-sm font-semibold text-slate-600 flex items-center gap-1.5"><Palette className="w-4 h-4 text-slate-400" /> Màu ảnh đại diện</span>
        <div className="flex flex-wrap gap-2.5">
          {AVATARS.map((a) => {
            const active = (form.avatar || 'mau:indigo') === `mau:${a.key}`;
            return (
              <button
                key={a.key}
                type="button"
                onClick={() => { setForm((f) => ({ ...f, avatar: `mau:${a.key}` })); setMsg({ ok: false, text: '' }); }}
                aria-label={`Màu ${a.key}`}
                aria-pressed={active}
                className={`w-9 h-9 rounded-full bg-gradient-to-br ${a.grad} flex items-center justify-center transition ${
                  active ? 'ring-2 ring-offset-2 ring-indigo-500 scale-105' : 'hover:scale-105'
                }`}
              >
                {active && <Check className="w-4 h-4 text-white" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Field label="Họ và tên *" error={err('fullname')}>
          <input
            className={`input ${err('fullname') ? '!border-rose-300' : ''}`} maxLength={NAME_MAX + 20}
            autoComplete="name" value={form.fullname} onChange={set('fullname')} onBlur={blur('fullname')}
          />
        </Field>

        <Field label="Mã sinh viên" hint="Do nhà trường cấp, không thể thay đổi.">
          <div className="relative">
            <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input className="input !bg-slate-50 !text-slate-500 !pr-9" value={profile.code || '—'} disabled readOnly />
          </div>
        </Field>

        <Field label="Email" hint="Dùng để đăng nhập, không thể thay đổi.">
          <div className="relative">
            <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input className="input !bg-slate-50 !text-slate-500 !pr-9" value={profile.email} disabled readOnly />
          </div>
        </Field>

        <Field label="Số điện thoại" error={err('sodienthoai')}>
          <input
            type="tel" className={`input ${err('sodienthoai') ? '!border-rose-300' : ''}`} maxLength={20}
            autoComplete="tel" value={form.sodienthoai} onChange={set('sodienthoai')} onBlur={blur('sodienthoai')}
            placeholder="VD: 0901234567"
          />
        </Field>

        <Field label="Địa chỉ" error={err('diachi')} className="md:col-span-2">
          <input
            className={`input ${err('diachi') ? '!border-rose-300' : ''}`} maxLength={ADDR_MAX + 20}
            autoComplete="street-address" value={form.diachi} onChange={set('diachi')} onBlur={blur('diachi')}
            placeholder="VD: 12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh"
          />
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
        <div className="min-h-[18px]" role="status" aria-live="polite">
          {msg.text && (
            <p className={`text-sm flex items-center gap-1.5 ${msg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
              {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}{msg.text}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 ml-auto">
          {dirty && !saving && (
            <button type="button" className="btn-secondary" onClick={reset}>
              <RotateCcw className="w-4 h-4" /> Hoàn tác
            </button>
          )}
          <button className="btn-primary" disabled={saving || !dirty}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Lưu thay đổi
          </button>
        </div>
      </div>
    </form>
  );
}

/* ---------- Tiến độ học tập ---------- */
function StatsRow({ stats, soMon }) {
  const dash = (v, suffix = '') => (v === null || v === undefined ? '—' : `${v}${suffix}`);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">Tiến độ học tập</h2>
        <div className="flex gap-4 text-sm font-bold">
          <Link to="/ket-qua" className="text-indigo-600 hover:underline flex items-center gap-1"><Target className="w-3.5 h-3.5" /> Kết quả</Link>
          <Link to="/lich-su" className="text-indigo-600 hover:underline flex items-center gap-1"><History className="w-3.5 h-3.5" /> Lịch sử</Link>
        </div>
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <StatCard icon={BookOpen} label="Bài đã làm" value={dash(stats?.baiHoanThanh)} tone="bg-indigo-50 text-indigo-600" to="/on-tap" />
        <StatCard icon={Award} label="Điểm trung bình" value={dash(stats?.diemTrungBinh)} tone="bg-amber-50 text-amber-600" to="/ket-qua" />
        <StatCard icon={Target} label="Tỉ lệ đúng" value={dash(stats?.tiLeDung, '%')} tone="bg-emerald-50 text-emerald-600" to="/ket-qua" />
        <StatCard icon={Layers} label="Môn đang học" value={dash(soMon)} tone="bg-violet-50 text-violet-600" to="/on-tap" />
      </div>
    </div>
  );
}

/* ---------- Thiết bị đang đăng nhập ---------- */
function SessionsCard() {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  const load = useCallback(() => {
    studentService.sessions().then((r) => setList(r.phien)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const others = (list || []).filter((s) => !s.hien_tai).length;

  const revoke = async () => {
    if (!window.confirm(`Đăng xuất ${others} thiết bị khác? Bạn vẫn ở lại trên thiết bị này.`)) return;
    setBusy(true);
    setError('');
    try {
      await studentService.revokeOtherSessions();
      setDone('Đã đăng xuất các thiết bị khác');
      setTimeout(() => setDone(''), 3000);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-bold flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-indigo-600" /> Thiết bị đang đăng nhập</h2>
          <p className="text-[0.8125rem] text-slate-400 mt-0.5">Nếu thấy thiết bị lạ, hãy đăng xuất và đổi mật khẩu ngay.</p>
        </div>
        {others > 0 && (
          <button onClick={revoke} disabled={busy} className="btn-secondary !py-1.5 !px-3.5 !text-sm shrink-0">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />} Đăng xuất thiết bị khác
          </button>
        )}
      </div>

      {error && <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" />{error}</p>}
      {done && <p className="text-sm text-emerald-600 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" />{done}</p>}

      {!list && !error ? (
        <div className="flex justify-center py-4 text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
      ) : (
        <ul className="space-y-2">
          {(list || []).map((s) => {
            const ua = parseUA(s.trinh_duyet);
            const Icon = ua.mobile ? Smartphone : Monitor;
            return (
              <li key={s.id} className="flex items-center gap-3.5 px-4 py-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-700 flex items-center gap-2 flex-wrap">
                    {ua.name}
                    {s.hien_tai && <span className="badge badge-emerald">Thiết bị này</span>}
                  </div>
                  <div className="text-[0.8125rem] text-slate-400">
                    {s.dia_chi_ip ? `${s.dia_chi_ip} · ` : ''}Đăng nhập {fmtDateTime(s.ngay_tao)}
                  </div>
                </div>
              </li>
            );
          })}
          {list && list.length === 0 && <li className="text-sm text-slate-400">Không có phiên nào.</li>}
        </ul>
      )}
    </div>
  );
}

/* ---------- Trang ---------- */
export default function StudentProfile() {
  const { updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [lop, setLop] = useState([]);
  const [mon, setMon] = useState([]);
  const [stats, setStats] = useState(null);
  const [soMon, setSoMon] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    studentService.profile()
      .then((r) => { setProfile(r.profile); setForm(toForm(r.profile)); setLop(r.lop || []); setMon(r.mon || []); })
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    load();
    // Thống kê chỉ là phần phụ: lỗi thì bỏ qua, không chặn trang hồ sơ
    studentService.dashboard().then((r) => { setStats(r.thongKe); setSoMon(r.soMon); }).catch(() => {});
  }, []);

  const onSaved = (p) => {
    setProfile(p);
    setForm(toForm(p)); // họ tên đã được chuẩn hoá khoảng trắng sau khi lưu
    updateUser({ fullname: p.fullname });
  };

  return (
    <>
      {error && (
        <div className="card p-4 flex items-center justify-between gap-3 text-sm text-rose-600">
          <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{error}</span>
          <button className="btn-secondary !py-1.5" onClick={load}>Thử lại</button>
        </div>
      )}
      {!profile && !error && (
        <div className="flex justify-center py-12 text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
      )}

      {profile && form && (
        <>
          <Hero profile={profile} form={form} lop={lop} />
          <StatsRow stats={stats} soMon={soMon ?? (mon.length || null)} />

          <div className="grid lg:grid-cols-3 gap-6 items-start">
            <SummaryCard profile={profile} lop={lop} mon={mon} />

            <div className="lg:col-span-2 space-y-6">
              <InfoForm profile={profile} form={form} setForm={setForm} onSaved={onSaved} />
              <SessionsCard />

              <Link to="/doi-mat-khau" className="card card-hover p-4 flex items-center gap-3.5 group">
                <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold">Mật khẩu & bảo mật</div>
                  <div className="text-sm text-slate-500 mt-0.5">Đổi mật khẩu đăng nhập của bạn.</div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition" />
              </Link>

              {profile.updated_at && (
                <p className="text-[0.8125rem] text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3 h-3" />Cập nhật lần cuối: {fmtDateTime(profile.updated_at)}
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}

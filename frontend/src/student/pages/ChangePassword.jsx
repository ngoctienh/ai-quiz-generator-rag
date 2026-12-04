import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle, Check, CheckCircle2, Circle, Copy, Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck,
  Sparkles, AlertTriangle, User,
} from 'lucide-react';
import { studentService } from '../../services/studentService';

const MIN_LEN = 8;   // khớp quy tắc đăng ký / backend
const MAX_LEN = 128; // khớp backend

/* ---------- tiện ích ---------- */

// Điểm độ mạnh 0..4 dựa trên độ dài + số loại ký tự; trừ điểm nếu quá dễ đoán
function strengthOf(pw) {
  if (!pw) return { score: 0, label: '', bar: 'bg-slate-200', text: 'text-slate-400' };
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  let score = 0;
  if (pw.length >= MIN_LEN) score += 1;
  if (pw.length >= 12) score += 1;
  if (kinds >= 3) score += 1;
  if (kinds === 4 && pw.length >= 10) score += 1;
  if (/^(.)\1+$/.test(pw) || /^(0123|1234|abcd|qwer|password|matkhau)/i.test(pw)) score = Math.min(score, 1);
  if (pw.length < MIN_LEN) score = Math.min(score, 1);
  const map = [
    { label: 'Rất yếu', bar: 'bg-rose-500', text: 'text-rose-600' },
    { label: 'Yếu', bar: 'bg-rose-500', text: 'text-rose-600' },
    { label: 'Trung bình', bar: 'bg-amber-500', text: 'text-amber-600' },
    { label: 'Khá mạnh', bar: 'bg-emerald-500', text: 'text-emerald-600' },
    { label: 'Rất mạnh', bar: 'bg-emerald-600', text: 'text-emerald-700' },
  ];
  return { score, ...map[score] };
}

// Sinh mật khẩu ngẫu nhiên an toàn (crypto), đủ 4 loại ký tự
function generatePassword(len = 14) {
  const sets = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%^&*?-_'];
  const all = sets.join('');
  const rnd = (n) => {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] % n;
  };
  const chars = sets.map((s) => s[rnd(s.length)]);
  while (chars.length < len) chars.push(all[rnd(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { // xáo trộn
    const j = rnd(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/* ---------- ô mật khẩu ---------- */
function PasswordField({
  id, label, value, onChange, autoComplete, placeholder, error, show, onToggle, onKeyEvent, children,
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-slate-600 block">{label}</label>
      <div className="relative">
        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={id}
          className={`input !pl-10 !pr-11 ${error ? '!border-rose-300' : ''}`}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          onKeyUp={onKeyEvent}
          onKeyDown={onKeyEvent}
          maxLength={MAX_LEN}
          aria-invalid={!!error}
        />
        <button
          type="button"
          onClick={onToggle}
          aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-600"
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {error && <p className="text-[0.8125rem] text-rose-600 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{error}</p>}
      {children}
    </div>
  );
}

function Rule({ ok, children }) {
  return (
    <li className={`flex items-center gap-2 text-sm transition-colors ${ok ? 'text-emerald-700' : 'text-slate-400'}`}>
      {ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Circle className="w-4 h-4" />} {children}
    </li>
  );
}

/* ---------- Trang ---------- */
export default function ChangePassword() {
  const [form, setForm] = useState({ cu: '', moi: '', nhapLai: '' });
  const [show, setShow] = useState({ cu: false, moi: false, nhapLai: false });
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ ok: false, text: '' });
  const [serverErr, setServerErr] = useState(''); // lỗi "mật khẩu hiện tại không đúng" hiện ngay dưới ô đó
  const [caps, setCaps] = useState(false);
  const [copied, setCopied] = useState(false);
  const [success, setSuccess] = useState(false);

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setMsg({ ok: false, text: '' });
    if (k === 'cu') setServerErr('');
  };
  const toggle = (k) => () => setShow((s) => ({ ...s, [k]: !s[k] }));
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));
  const onKeyEvent = (e) => setCaps(!!e.getModifierState?.('CapsLock'));

  const st = useMemo(() => strengthOf(form.moi), [form.moi]);
  const rules = useMemo(() => ({
    len: form.moi.length >= MIN_LEN,
    mix: /[a-z]/.test(form.moi) && /[A-Z]/.test(form.moi),
    num: /[0-9]/.test(form.moi),
    sym: /[^A-Za-z0-9]/.test(form.moi),
    diff: !!form.moi && form.moi !== form.cu,
  }), [form.moi, form.cu]);
  const match = form.nhapLai.length > 0 && form.moi === form.nhapLai;

  const errors = {
    cu: touched.cu && !form.cu ? 'Vui lòng nhập mật khẩu hiện tại' : serverErr,
    moi:
      touched.moi && !form.moi ? 'Vui lòng nhập mật khẩu mới'
      : touched.moi && form.moi && !rules.len ? `Mật khẩu mới tối thiểu ${MIN_LEN} ký tự`
      : touched.moi && form.moi && form.cu && !rules.diff ? 'Mật khẩu mới phải khác mật khẩu hiện tại'
      : '',
    nhapLai:
      touched.nhapLai && !form.nhapLai ? 'Vui lòng nhập lại mật khẩu mới'
      : touched.nhapLai && form.nhapLai && !match ? 'Mật khẩu nhập lại không khớp'
      : '',
  };

  const fillGenerated = () => {
    const pw = generatePassword();
    setForm((f) => ({ ...f, moi: pw, nhapLai: pw }));
    setShow((s) => ({ ...s, moi: true, nhapLai: true }));
    setMsg({ ok: false, text: '' });
    setCopied(false);
  };

  const copyNew = async () => {
    try {
      await navigator.clipboard.writeText(form.moi);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* trình duyệt chặn clipboard -> bỏ qua */ }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setTouched({ cu: true, moi: true, nhapLai: true });
    if (!form.cu || !form.moi || !form.nhapLai) {
      return setMsg({ ok: false, text: 'Vui lòng nhập đầy đủ các ô mật khẩu' });
    }
    if (!rules.len) return setMsg({ ok: false, text: `Mật khẩu mới tối thiểu ${MIN_LEN} ký tự` });
    if (!rules.diff) return setMsg({ ok: false, text: 'Mật khẩu mới phải khác mật khẩu hiện tại' });
    if (!match) return setMsg({ ok: false, text: 'Mật khẩu nhập lại không khớp' });

    setSaving(true);
    try {
      await studentService.changePassword(form.cu, form.moi);
      setForm({ cu: '', moi: '', nhapLai: '' });
      setShow({ cu: false, moi: false, nhapLai: false });
      setTouched({});
      setSuccess(true);
    } catch (err) {
      if (/hiện tại không đúng/i.test(err.message)) setServerErr(err.message);
      else setMsg({ ok: false, text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {/* ── Banner ── */}
      <div className="relative overflow-hidden rounded-3xl p-6 md:p-7 text-white bg-indigo-600 shadow-lg shadow-indigo-200/60">
        <div className="absolute -right-10 -top-12 w-56 h-56 rounded-full bg-white/10" />
        <div className="absolute right-28 -bottom-16 w-40 h-40 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Đổi mật khẩu</h1>
            <p className="text-sm text-indigo-100 mt-1 leading-relaxed">
              Cập nhật mật khẩu để bảo vệ tài khoản. Sau khi đổi, các thiết bị khác sẽ tự động bị đăng xuất.
            </p>
          </div>
        </div>
      </div>

      {success && (
        <div role="status" className="card p-5 flex flex-col sm:flex-row sm:items-center gap-4 border-emerald-200 bg-emerald-50/60">
          <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-emerald-800">Đổi mật khẩu thành công</div>
            <p className="text-sm text-emerald-700/80 mt-0.5">Các thiết bị khác đã bị đăng xuất. Lần đăng nhập sau hãy dùng mật khẩu mới.</p>
          </div>
          <div className="flex gap-2 shrink-0">
            <Link to="/ho-so" className="btn-secondary !py-2"><User className="w-4 h-4" /> Về hồ sơ</Link>
            <button onClick={() => setSuccess(false)} className="btn-secondary !py-2">Đóng</button>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <form onSubmit={submit} className="card p-6 space-y-5 lg:col-span-2" noValidate>
          <h2 className="font-bold flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-600" /> Thông tin mật khẩu
          </h2>

          <PasswordField
            id="pw-old" label="Mật khẩu hiện tại" autoComplete="current-password"
            placeholder="Nhập mật khẩu hiện tại" value={form.cu} onChange={set('cu')}
            show={show.cu} onToggle={toggle('cu')} error={errors.cu} onKeyEvent={onKeyEvent}
          />

          <div className="border-t border-slate-100" />

          <PasswordField
            id="pw-new" label="Mật khẩu mới" autoComplete="new-password"
            placeholder={`Tối thiểu ${MIN_LEN} ký tự`} value={form.moi} onChange={set('moi')}
            show={show.moi} onToggle={toggle('moi')} error={errors.moi} onKeyEvent={onKeyEvent}
          >
            {/* Thanh độ mạnh */}
            <div className="space-y-1.5 pt-1">
              <div className="flex gap-1.5">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${form.moi && st.score >= i ? st.bar : 'bg-slate-100'}`} />
                ))}
              </div>
              <div className="flex items-center justify-between text-[0.8125rem]">
                <span className={`font-semibold ${st.text}`}>{form.moi ? `Độ mạnh: ${st.label}` : 'Nhập mật khẩu để xem độ mạnh'}</span>
                <button type="button" onClick={fillGenerated} className="font-bold text-indigo-600 hover:underline flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Tạo mật khẩu mạnh
                </button>
              </div>
            </div>
          </PasswordField>

          <PasswordField
            id="pw-again" label="Nhập lại mật khẩu mới" autoComplete="new-password"
            placeholder="Nhập lại mật khẩu mới" value={form.nhapLai} onChange={set('nhapLai')}
            show={show.nhapLai} onToggle={toggle('nhapLai')} error={errors.nhapLai} onKeyEvent={onKeyEvent}
          >
            {match && !errors.nhapLai && (
              <p className="text-[0.8125rem] text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Mật khẩu khớp</p>
            )}
          </PasswordField>

          {caps && (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> Caps Lock đang bật — mật khẩu phân biệt chữ hoa, chữ thường.
            </p>
          )}

          {msg.text && (
            <p
              role="alert"
              className={`text-sm rounded-lg px-3 py-2 border flex items-center gap-1.5 ${
                msg.ok ? 'text-emerald-700 bg-emerald-50 border-emerald-100' : 'text-rose-600 bg-rose-50 border-rose-100'
              }`}
            >
              {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              {msg.text}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button className="btn-primary w-full sm:w-auto" disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
              Đổi mật khẩu
            </button>
            {form.moi && (
              <button type="button" onClick={copyNew} className="btn-secondary w-full sm:w-auto" title="Sao chép mật khẩu mới để lưu lại">
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />} {copied ? 'Đã sao chép' : 'Sao chép mật khẩu mới'}
              </button>
            )}
          </div>
        </form>

        <aside className="space-y-6">
          <div className="card p-5 space-y-3">
            <h2 className="font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Yêu cầu mật khẩu
            </h2>
            <ul className="space-y-2">
              <Rule ok={rules.len}>Tối thiểu {MIN_LEN} ký tự</Rule>
              <Rule ok={rules.mix}>Có chữ hoa và chữ thường</Rule>
              <Rule ok={rules.num}>Có ít nhất 1 chữ số</Rule>
              <Rule ok={rules.sym}>Có ký hiệu đặc biệt (!@#$…)</Rule>
              <Rule ok={rules.diff}>Khác mật khẩu hiện tại</Rule>
            </ul>
            <p className="text-[0.8125rem] text-slate-400 leading-relaxed pt-1">
              Chỉ bắt buộc dòng đầu và dòng cuối; các dòng còn lại giúp mật khẩu mạnh hơn.
            </p>
          </div>

          <div className="card p-5 space-y-3">
            <h2 className="font-bold">Lưu ý an toàn</h2>
            <ul className="text-sm text-slate-500 space-y-2 list-disc pl-4 leading-relaxed">
              <li>Không dùng ngày sinh hoặc email làm mật khẩu.</li>
              <li>Không dùng lại mật khẩu của các tài khoản khác.</li>
              <li>Không chia sẻ mật khẩu cho bất kỳ ai, kể cả giảng viên.</li>
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}

import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Check, Eye, EyeOff, GraduationCap, Loader2, Lock, LogIn, Mail, UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// 3 tài khoản mẫu lấy từ CSDL (xem README). Giảng viên chưa biết mật khẩu
// nên chỉ điền sẵn email, người dùng tự nhập mật khẩu.

const FEATURES = [
  'Hỏi đáp AI đối chiếu từ bài giảng',
  'Ôn tập bám sát giáo trình',
  'Bảo mật dữ liệu nội bộ 100%',
];

export default function Login() {
  const { login } = useAuth();
  const [searchParams] = useSearchParams();
  // Trang chủ dẫn tới /login?mode=register để mở sẵn tab đăng ký
  const [mode, setMode] = useState(searchParams.get('mode') === 'register' ? 'register' : 'login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const pwdRef = useRef(null);

  const doLogin = async (em, pw) => {
    if (busy) return;
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await login(em.trim(), pw, remember); // thành công -> App tự chuyển theo vai trò
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    doLogin(email, password);
  };



  const notReady = (text) => {
    setError('');
    setInfo(text);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 md:p-8 bg-slate-50">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden min-h-[600px] slide-in">
        {/* ── CỘT TRÁI: Branding ── */}
        <div className="lg:col-span-5 bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-800 text-white p-8 md:p-10 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -bottom-16 -right-16 w-60 h-60 bg-white/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute top-4 left-4 w-40 h-40 bg-indigo-400/10 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 space-y-8">
            <Link to="/" className="flex items-center gap-3 hover:opacity-90 transition w-fit">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                <GraduationCap className="w-5 h-5 text-white" />
              </div>
              <span className="font-extrabold text-xl">EduSmart</span>
            </Link>

            <div className="space-y-3">
              <h2 className="text-2xl font-bold leading-snug">
                {mode === 'register' ? 'Tạo tài khoản miễn phí!' : 'Chào mừng trở lại!'}
              </h2>
              <p className="text-sm text-indigo-100 leading-relaxed">
                {mode === 'register'
                  ? 'Tham gia EduSmart để bắt đầu hành trình học thông minh cùng AI.'
                  : 'Đăng nhập để tiếp tục hành trình học tập thông minh cùng Trợ lý AI.'}
              </p>
            </div>

            <div className="space-y-3">
              {FEATURES.map((f) => (
                <div key={f} className="flex items-center gap-3 text-sm text-indigo-100">
                  <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                  {f}
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 pt-6 border-t border-white/20">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-xs text-indigo-200 hover:text-white transition group"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 transition-transform" /> Quay lại trang giới thiệu
            </Link>
          </div>
        </div>

        {/* ── CỘT PHẢI: Form ── */}
        <div className="lg:col-span-7 p-7 md:p-10 flex flex-col justify-center">
          {mode === 'register' ? (
            <RegisterForm onSwitch={() => setMode('login')} onPending={(msg) => { setError(''); setInfo(msg); setMode('login'); }} />
          ) : (
            <>
          <div className="mb-5">
            <h3 className="text-xl font-bold text-slate-900">Đăng Nhập</h3>
            <p className="text-xs text-slate-500 mt-1">Vui lòng nhập thông tin tài khoản của bạn.</p>
          </div>

          <form onSubmit={submit} className="space-y-4 text-sm">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="font-semibold text-slate-700 block">
                Email / Tên đăng nhập
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  className="input pl-10"
                  type="text"
                  placeholder="VD: an.nv210048@edu.vn"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoFocus
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <label htmlFor="login-password" className="font-semibold text-slate-700">
                  Mật khẩu
                </label>
                <button
                  type="button"
                  onClick={() => notReady('Vui lòng liên hệ quản trị viên để được cấp lại mật khẩu.')}
                  className="text-xs text-indigo-600 hover:underline font-medium"
                >
                  Quên mật khẩu?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  ref={pwdRef}
                  className="input pl-10 pr-10"
                  type={showPwd ? 'text' : 'password'}
                  placeholder="Nhập mật khẩu"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              Ghi nhớ đăng nhập trong 30 ngày
            </label>

            {error && (
              <p role="alert" className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            {info && !error && (
              <p className="text-xs text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-2">
                {info}
              </p>
            )}

            <button className="btn-primary w-full py-3 text-sm mt-2" disabled={busy}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              Đăng nhập
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 mt-5">
            Chưa có tài khoản?
            <button
              type="button"
              onClick={() => { setError(''); setInfo(''); setMode('register'); }}
              className="text-indigo-600 font-bold hover:underline ml-1"
            >
              Đăng ký ngay →
            </button>
          </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── FORM ĐĂNG KÝ (chỉ tạo tài khoản sinh viên) ──────────────────────────
function RegisterForm({ onSwitch, onPending }) {
  const { register } = useAuth();
  const [form, setForm] = useState({ fullname: '', email: '', password: '', password2: '' });
  const [showPwd, setShowPwd] = useState(false);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const fullname = form.fullname.trim();
    const email = form.email.trim();
    if (!fullname || !email || !form.password || !form.password2) {
      return setError('Vui lòng điền đầy đủ thông tin bắt buộc!');
    }
    if (fullname.length > 100) return setError('Họ và tên tối đa 100 ký tự!');
    if (form.password.length < 8) return setError('Mật khẩu phải có tối thiểu 8 ký tự!');
    if (form.password.length > 72) return setError('Mật khẩu tối đa 72 ký tự!');
    if (form.password !== form.password2) return setError('Mật khẩu xác nhận không khớp!');
    if (!terms) return setError('Vui lòng đồng ý với điều khoản sử dụng!');

    setError('');
    setBusy(true);
    try {
      const r = await register(fullname, email, form.password, null, 'sinhvien');
      // Sinh viên: App tự chuyển vào khu vực sinh viên. Giảng viên: chờ duyệt, quay về đăng nhập.
      if (r.pending) onPending(r.message);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <>
      <div className="mb-5">
        <h3 className="text-xl font-bold text-slate-900">Tạo Tài Khoản Mới</h3>
        <p className="text-xs text-slate-500 mt-1">
          Điền đầy đủ thông tin để đăng ký tài khoản trên EduSmart.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-3.5 text-sm">
        <div className="space-y-1.5">
          <label htmlFor="reg-name" className="font-semibold text-slate-700 block">
            Họ và tên <span className="text-rose-500">*</span>
          </label>
          <input
            id="reg-name"
            className="input"
            type="text"
            placeholder="Nguyễn Văn A"
            autoComplete="name"
            maxLength={100}
            value={form.fullname}
            onChange={set('fullname')}
            autoFocus
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="reg-email" className="font-semibold text-slate-700 block">
            Email <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="reg-email"
              className="input pl-10"
              type="email"
              placeholder="email@edu.vn"
              autoComplete="email"
              value={form.email}
              onChange={set('email')}
              maxLength={150}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="reg-password" className="font-semibold text-slate-700 block">
            Mật khẩu <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="reg-password"
              className="input pl-10 pr-10"
              type={showPwd ? 'text' : 'password'}
              placeholder="Tối thiểu 8 ký tự"
              autoComplete="new-password"
              value={form.password}
              onChange={set('password')}
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="reg-password2" className="font-semibold text-slate-700 block">
            Xác nhận mật khẩu <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="reg-password2"
              className="input pl-10"
              type={showPwd ? 'text' : 'password'}
              placeholder="Nhập lại mật khẩu"
              autoComplete="new-password"
              value={form.password2}
              onChange={set('password2')}
            />
          </div>
        </div>

        <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={terms}
            onChange={(e) => setTerms(e.target.checked)}
            className="w-4 h-4 accent-indigo-600 rounded mt-0.5 shrink-0"
          />
          <span className="text-xs text-slate-500 leading-relaxed">
            Tôi đồng ý với <span className="text-indigo-600">Điều khoản sử dụng</span> và{' '}
            <span className="text-indigo-600">Chính sách quyền riêng tư</span> của EduSmart.
          </span>
        </label>

        {error && (
          <p role="alert" className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <button className="btn-success w-full py-3 text-sm mt-1" disabled={busy}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
          Tạo tài khoản
        </button>
      </form>

      <p className="text-center text-xs text-slate-500 mt-5">
        Đã có tài khoản?
        <button type="button" onClick={onSwitch} className="text-indigo-600 font-bold hover:underline ml-1">
          ← Đăng nhập
        </button>
      </p>
    </>
  );
}

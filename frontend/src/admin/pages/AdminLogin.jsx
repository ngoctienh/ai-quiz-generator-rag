import { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';

export default function AdminLogin() {
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('admin@edusmart.ai');
  const [password, setPassword] = useState('Admin@12345');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(identifier.trim(), password);
    } catch (err) {
      setError(err.message || 'Đăng nhập thất bại');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-5">
      <form onSubmit={submit} className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-7 space-y-5">
        <div className="text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-xl font-black">E</div>
          <h1 className="mt-3 text-xl font-extrabold text-slate-900">EduSmart Admin</h1>
          <p className="text-xs text-slate-500 mt-1">Đăng nhập khu vực quản trị</p>
        </div>
        {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email hoặc mã quản trị</label>
            <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mật khẩu</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </div>
        </div>
        <button disabled={busy} className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-60">
          {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
        <p className="text-[11px] text-slate-400 text-center">API: {import.meta.env.VITE_API_URL ?? 'http://localhost:8080'}</p>
      </form>
    </div>
  );
}

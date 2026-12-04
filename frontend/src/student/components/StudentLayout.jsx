import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { GraduationCap, KeyRound, LogOut, Menu, Search, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import StudentSidebar, { NAV, PROFILE, PASSWORD } from './StudentSidebar';
import AiDrawer from './AiDrawer';

const initials = (name = '') =>
  name.trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase();

export default function StudentLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  // Chữ to hơn một chút chỉ trong khu vực sinh viên
  useEffect(() => {
    document.documentElement.classList.add('sv-big');
    return () => document.documentElement.classList.remove('sv-big');
  }, []);

  const current =
    NAV.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to)))?.label ||
    (pathname.startsWith(PROFILE.to) ? 'Hồ sơ cá nhân' : pathname.startsWith(PASSWORD.to) ? PASSWORD.label : 'Trang chủ');

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#f8fafc]">
      {/* ── TOPBAR ── */}
      <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-5 shrink-0 z-30 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            className="md:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100"
            onClick={() => setOpen((v) => !v)}
            aria-label="Mở menu"
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="flex items-center gap-3.5 cursor-pointer" onClick={() => navigate('/')}>
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-sm">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-[1.0625rem] tracking-tight text-slate-900">EduSmart</span>
                <span className="badge badge-indigo">AI Tutor</span>
              </div>
              <div className="text-[0.75rem] text-slate-400 leading-none">{current}</div>
            </div>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-400 cursor-text">
          <Search className="w-3.5 h-3.5" />
          <span>Tìm kiếm chủ đề, câu hỏi...</span>
          <kbd className="ml-3 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[0.75rem] font-mono">⌘K</kbd>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(PASSWORD.to)}
            className="p-2 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition"
            title="Đổi mật khẩu"
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <div className="h-5 w-px bg-slate-200" />
          <div className="flex items-center gap-2.5 cursor-pointer group" onClick={() => navigate(PROFILE.to)}>
            <div className="text-right hidden sm:block">
              <div className="flex items-center justify-end gap-1.5">
                <span className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition">{user?.fullname}</span>
                <span className="badge badge-indigo text-[0.75rem]">Sinh viên</span>
              </div>
              <div className="text-[0.8125rem] text-slate-400">{user?.email}</div>
            </div>
            <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 text-[0.8125rem] font-bold flex items-center justify-center ring-2 ring-slate-200 group-hover:ring-indigo-400 transition">
              {initials(user?.fullname)}
            </div>
          </div>
          <button
            onClick={logout}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-100 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden relative">
        <StudentSidebar open={open} onClose={() => setOpen(false)} onLogout={logout} />
        {open && <div className="md:hidden absolute inset-0 bg-slate-900/30 z-10" onClick={() => setOpen(false)} />}

        {/* ── NỘI DUNG ── */}
        <main className="flex-1 min-w-0 overflow-y-auto p-5 md:p-8">
          <div className="w-full space-y-5 slide-in" key={pathname}>
            <Outlet />
          </div>
        </main>
      </div>

      <AiDrawer />
    </div>
  );
}

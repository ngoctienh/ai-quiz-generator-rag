import { useApp } from '../../context/AppContext.jsx';
import { useModals } from '../../context/ModalContext.jsx';
import { NAV } from '../../data/mockData.js';
import Badge from '../ui/Badge.jsx';
import Icon from '../ui/Icon.jsx';

export default function Topbar() {
  const { user, role, view, navigate, navigateHome, logout } = useApp();
  const { openForgot } = useModals();
  const breadcrumb = NAV[role].find((n) => n.id === view)?.label ?? 'Trang chủ';

  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-5 shrink-0 z-30 shadow-sm">
      <div className="flex items-center gap-3.5 cursor-pointer" onClick={navigateHome}>
        <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-sm">
          <Icon name="graduation-cap" className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-[15px] tracking-tight text-slate-900">EduSmart</span>
            <Badge tone="indigo">AI Tutor</Badge>
          </div>
          <div className="text-[10px] text-slate-400 leading-none">{breadcrumb}</div>
        </div>
      </div>

      {/* Gợi ý tìm kiếm */}
      <div className="hidden md:flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-400 cursor-text">
        <Icon name="search" className="w-3.5 h-3.5" />
        <span>Tìm kiếm chuyên đề, câu hỏi...</span>
        <kbd className="ml-3 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono">⌘K</kbd>
      </div>

      {/* Người dùng + đăng xuất */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => openForgot(user.email)}
          className="p-2 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition"
          title="Đổi / Khôi phục mật khẩu"
        >
          <Icon name="key" className="w-4 h-4" />
        </button>
        <div className="h-5 w-px bg-slate-200" />
        <div className="flex items-center gap-2.5 cursor-pointer group" onClick={() => navigate('profile')}>
          <div className="text-right hidden sm:block">
            <div className="flex items-center justify-end gap-1.5">
              <span className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition">{user.name}</span>
              <Badge tone={user.tone} className="text-[10px]">{user.badge}</Badge>
            </div>
            <div className="text-[11px] text-slate-400">{user.roleText}</div>
          </div>
          <img
            src={user.avatar}
            alt="avatar"
            className="w-8 h-8 rounded-full object-cover ring-2 ring-slate-200 group-hover:ring-indigo-400 transition"
          />
        </div>
        <button
          onClick={logout}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-100 transition"
        >
          <Icon name="log-out" className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Đăng xuất</span>
        </button>
      </div>
    </header>
  );
}

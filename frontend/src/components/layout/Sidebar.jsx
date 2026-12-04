import { useApp } from '../../context/AppContext.jsx';
import { useModals } from '../../context/ModalContext.jsx';
import { SIDEBAR_LABELS } from '../../data/mockData.js';
import Icon from '../ui/Icon.jsx';

function SidebarItem({ icon, label, active = false, onClick, className = '', iconClassName = '' }) {
  return (
    <button onClick={onClick} className={`sidebar-btn w-full text-left ${active ? 'active' : ''} ${className}`}>
      <Icon name={icon} className={`nav-icon shrink-0 ${iconClassName}`} />
      <span className="flex-1 text-left whitespace-nowrap">{label}</span>
    </button>
  );
}

export default function Sidebar() {
  const { role, view, user, navItems, navigate, logout } = useApp();
  const { openForgot } = useModals();

  return (
    <aside className="w-64 bg-white border-r border-slate-200 flex flex-col shrink-0 overflow-y-auto">
      <div className="p-4 space-y-4">
        <div className="px-2 text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">
          {SIDEBAR_LABELS[role]}
        </div>
        <nav className="space-y-0.5">
          {navItems.map((item) => (
            <SidebarItem
              key={item.id}
              icon={item.icon}
              label={item.label}
              active={view === item.id}
              onClick={() => navigate(item.id)}
            />
          ))}
        </nav>
      </div>

      <div className="mt-auto p-3 border-t border-slate-100 bg-slate-50/70 space-y-0.5">
        <SidebarItem icon="user-cog" label="Xem & Cập nhật hồ sơ" onClick={() => navigate('profile')} />
        <SidebarItem icon="shield-check" label="Đổi / Khôi phục mật khẩu" onClick={() => openForgot(user.email)} />
        <SidebarItem
          icon="log-out"
          label="Đăng xuất"
          onClick={logout}
          className="!text-rose-600 hover:!bg-rose-50"
          iconClassName="!text-rose-400"
        />
      </div>
    </aside>
  );
}

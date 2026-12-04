import { NavLink } from 'react-router-dom';
import {
  Home, BookOpen, FilePlus2, Award, Clock, Compass,
  UserCog, ShieldCheck, LogOut,
} from 'lucide-react';

// Menu giống demo_he_thong.html (vai trò sinh viên)
export const NAV = [
  { to: '/',               icon: Home,          label: 'Trang chủ', end: true },
  { to: '/on-tap',         icon: BookOpen,      label: 'Chọn nội dung ôn tập' },
  { to: '/ket-qua',        icon: Award,         label: 'Kết quả ôn tập' },
  { to: '/lich-su',        icon: Clock,         label: 'Lịch sử ôn tập' },
  { to: '/tao-de-on-tap',   icon: FilePlus2,     label: 'Tạo đề ôn tập' },
  { to: '/goi-y',          icon: Compass,       label: 'Gợi ý ôn tập cá nhân' },
];

export const PROFILE = { to: '/ho-so', icon: UserCog, label: 'Hồ sơ cá nhân' };
export const PASSWORD = { to: '/doi-mat-khau', icon: ShieldCheck, label: 'Đổi mật khẩu' };

export default function StudentSidebar({ open, onClose, onLogout }) {
  const link = ({ isActive }) => `sidebar-btn ${isActive ? 'active' : ''}`;

  return (
    <aside
      className={`w-64 bg-white border-r border-slate-200 flex flex-col shrink-0 overflow-y-auto
        max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-20 max-md:shadow-xl max-md:transition-transform
        ${open ? 'max-md:translate-x-0' : 'max-md:-translate-x-full'}`}
    >
      <div className="p-4 space-y-4">
        <div className="px-2 text-[0.75rem] font-extrabold text-slate-400 uppercase tracking-widest">
          Tính năng sinh viên
        </div>
        <nav className="space-y-0.5">
          {NAV.map(({ to, icon: Icon, label, end }) => (
            <NavLink key={to} to={to} end={end} onClick={onClose} className={link}>
              <Icon className="nav-icon" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="mt-auto p-3 border-t border-slate-100 bg-slate-50/70 space-y-0.5">
        {[PROFILE].map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} onClick={onClose} className={link}>
            <Icon className="nav-icon" />
            <span>{label}</span>
          </NavLink>
        ))}
        <button onClick={onLogout} className="sidebar-btn !text-rose-600 hover:!bg-rose-50">
          <LogOut className="nav-icon !text-rose-400" />
          <span>Đăng xuất</span>
        </button>
      </div>
    </aside>
  );
}

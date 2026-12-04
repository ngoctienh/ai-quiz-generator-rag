import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { NAV, SIDEBAR_LABELS } from '../data/mockData.js';
import { useAuth } from './AuthContext.jsx';

const AppContext = createContext(null);

function viewUser(user) {
  return {
    ...user,
    name: user?.hoTen ?? 'Quản Trị Viên',
    roleText: 'Quản trị hệ thống',
    badge: 'Quản trị viên',
    tone: 'purple',
    avatar: user?.anhDaiDien || 'https://ui-avatars.com/api/?name=EduSmart&background=4f46e5&color=fff',
  };
}

export function AppProvider({ children }) {
  const { user: authUser, logout: authLogout } = useAuth();
  const [view, setView] = useState(NAV.admin[0].id);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navigate = useCallback((viewId) => setView(viewId), []);
  const navigateHome = useCallback(() => setView(NAV.admin[0].id), []);
  const toggleDrawer = useCallback(() => setDrawerOpen((open) => !open), []);
  const logout = useCallback(() => authLogout(), [authLogout]);

  const user = viewUser(authUser);
  const value = useMemo(() => ({
    role: 'admin',
    view,
    drawerOpen,
    user,
    navItems: NAV.admin,
    sidebarLabel: SIDEBAR_LABELS.admin,
    navigate,
    navigateHome,
    toggleDrawer,
    logout,
  }), [view, drawerOpen, user, navigate, navigateHome, toggleDrawer, logout]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp phải nằm trong <AppProvider>');
  return ctx;
}

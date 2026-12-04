import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Home from './pages/Home';
import StudentRoutes from './routes/StudentRoutes';
import TeacherRoutes from './routes/TeacherRoutes';
import AdminRoutes from './routes/AdminRoutes';

// "/" chưa đăng nhập -> trang chủ giới thiệu; các đường dẫn khác -> bắt đăng nhập
function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  if (loading) {
    return <div className="h-screen flex items-center justify-center text-sm text-slate-400">Đang tải...</div>;
  }
  if (user) return children;
  return pathname === '/' ? <Home /> : <Navigate to="/login" replace />;
}

// Mỗi vai trò vào một khu vực riêng sau khi đăng nhập
function RoleRouter() {
  const { user } = useAuth();
  switch (user.role) {
    case 'sinhvien':
      return <StudentRoutes />;
    case 'giaovien':
      return <TeacherRoutes />; // quản lý đề + kết quả sinh viên
    case 'admin':
      return <AdminRoutes />;   // khu vực quản trị viên
    default:
      return <Navigate to="/login" replace />;
  }
}

export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route
        path="/admin/*"
        element={
          <RequireAuth>
            <AdminRoutes />
          </RequireAuth>
        }
      />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <RoleRouter />
          </RequireAuth>
        }
      />
    </Routes>
  );
}

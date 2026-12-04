import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { authService } from '../services/authService';
import { getToken, setToken, setRefreshToken, getRefreshToken, clearSession } from '../utils/http';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function normalizeUser(rawUser) {
  if (!rawUser) return null;
  const roleMap = {
    QUAN_TRI: 'admin',
    GIANG_VIEN: 'giaovien',
    SINH_VIEN: 'sinhvien',
    admin: 'admin',
    giaovien: 'giaovien',
    sinhvien: 'sinhvien',
  };
  const role = roleMap[rawUser.vaiTro] || roleMap[rawUser.role] || rawUser.role || 'sinhvien';
  const fullname = rawUser.fullname || rawUser.hoTen || rawUser.name || 'Người dùng';
  return {
    ...rawUser,
    id: rawUser.id,
    email: rawUser.email,
    hoTen: rawUser.hoTen || fullname,
    fullname,
    name: fullname,
    role,
    vaiTro: rawUser.vaiTro || (role === 'admin' ? 'QUAN_TRI' : role === 'giaovien' ? 'GIANG_VIEN' : 'SINH_VIEN'),
  };
}

// user = { id, role: 'admin' | 'giaovien' | 'sinhvien', fullname, email, ... }
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());

  // Khôi phục phiên đăng nhập khi tải lại trang
  useEffect(() => {
    if (!getToken()) return;
    authService
      .me()
      .then((r) => setUser(normalizeUser(r.user)))
      .catch((err) => {
        // Chỉ xoá token khi server từ chối; lỗi mạng thì giữ lại để thử lại sau
        if ([401, 403, 404].includes(err.status)) {
          clearSession();
        }
      })
      .finally(() => setLoading(false));
  }, []);

  // Token hết hạn giữa chừng (do utils/http phát sự kiện) -> về màn đăng nhập
  useEffect(() => {
    const onExpired = () => {
      clearSession();
      setUser(null);
    };
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const login = useCallback(async (email, password, remember = true) => {
    const r = await authService.login(email, password, remember);
    const token = r.token || r.accessToken;
    setToken(token, remember);
    setRefreshToken(r.refreshToken, remember);
    const normalized = normalizeUser(r.user);
    setUser(normalized);
    return normalized;
  }, []);

  // Đăng ký sinh viên mới, thành công thì đăng nhập luôn
  // Giảng viên đăng ký xong phải chờ duyệt: server trả { pending: true } và không có token
  const register = useCallback(async (fullname, email, password, code, role = 'sinhvien') => {
    const r = await authService.register(fullname, email, password, code, role);
    if (r.pending) return r;
    const token = r.token || r.accessToken;
    setToken(token, true);
    setRefreshToken(r.refreshToken, true);
    const normalized = normalizeUser(r.user);
    setUser(normalized);
    return r;
  }, []);

  // Cập nhật thông tin hiển thị (vd đổi tên ở trang hồ sơ) mà không cần đăng nhập lại
  const updateUser = useCallback((patch) => setUser((u) => (u ? normalizeUser({ ...u, ...patch }) : u)), []);

  const logout = useCallback(() => {
    // Thu hồi phiên ở server (không chờ, lỗi mạng cũng vẫn đăng xuất phía client)
    const refreshToken = getRefreshToken();
    if (refreshToken) authService.logout(refreshToken).catch(() => {});
    clearSession();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

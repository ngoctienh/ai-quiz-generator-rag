import { request } from '../utils/http';

export const studentService = {
  me: () => request('/student/me'),
  dashboard: () => request('/student/dashboard'),
  monList: () => request('/student/mon'),
  profile: () => request('/student/ho-so'),
  updateProfile: (payload) =>
    request('/student/ho-so', { method: 'PUT', body: JSON.stringify(payload) }),
  // Các thiết bị / phiên đang đăng nhập + đăng xuất các thiết bị khác
  sessions: () => request('/student/ho-so/phien'),
  revokeOtherSessions: () => request('/student/ho-so/phien/dang-xuat-khac', { method: 'POST' }),
  changePassword: (mat_khau_cu, mat_khau_moi) =>
    request('/student/doi-mat-khau', { method: 'PUT', body: JSON.stringify({ mat_khau_cu, mat_khau_moi }) }),
};

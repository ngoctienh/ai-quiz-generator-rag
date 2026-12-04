import { request } from '../utils/http';

export const authService = {
  login: (email, password, remember = false) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: email,
        password,
        remember,
      }),
    }),

  register: (fullname, email, password, code = null, role = 'sinhvien') =>
    request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullname,
        email,
        password,
        code,
        role,
      }),
    }),

  me: () =>
    request('/auth/me', {
      method: 'GET',
    }),

  refresh: (refreshToken) =>
    request('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({
        refreshToken,
      }),
    }),

  logout: (refreshToken) =>
    request('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({
        refreshToken,
      }),
    }),

  changePassword: (matKhauHienTai, matKhauMoi) =>
    request('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({
        matKhauHienTai,
        matKhauMoi,
      }),
    }),
};
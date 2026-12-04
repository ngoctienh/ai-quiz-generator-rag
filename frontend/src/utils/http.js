const BASE = import.meta.env.VITE_API_URL || '/api';

// Ghi nhớ đăng nhập: localStorage; chỉ phiên tab hiện tại: sessionStorage.
export const getToken = () => localStorage.getItem('token') || localStorage.getItem('accessToken') || sessionStorage.getItem('token');
export const getRefreshToken = () => localStorage.getItem('refreshToken') || sessionStorage.getItem('refreshToken');
export const clearSession = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('refreshToken');
};
export const setToken = (t, remember = true) => {
  localStorage.removeItem('token');
  localStorage.removeItem('accessToken');
  sessionStorage.removeItem('token');
  if (t) {
    (remember ? localStorage : sessionStorage).setItem('token', t);
    if (remember) localStorage.setItem('accessToken', t);
  }
};
export const setRefreshToken = (t, remember = true) => {
  localStorage.removeItem('refreshToken');
  sessionStorage.removeItem('refreshToken');
  if (t) (remember ? localStorage : sessionStorage).setItem('refreshToken', t);
};

// Một lần refresh cho nhiều yêu cầu đồng thời (backend luân phiên refresh token).
let refreshInFlight = null;
function refreshSession() {
  if (refreshInFlight) return refreshInFlight;
  const storedRefresh = getRefreshToken();
  if (!storedRefresh) return Promise.resolve('missing');
  const remember = Boolean(localStorage.getItem('refreshToken'));
  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: storedRefresh }),
      });
      if (res.status === 401 || res.status === 403) return 'invalid';
      if (!res.ok) return 'unavailable';
      const data = await res.json();
      const token = data.accessToken || data.token;
      if (!token || !data.refreshToken) return 'unavailable';
      setToken(token, remember);
      setRefreshToken(data.refreshToken, remember);
      return 'ok';
    } catch {
      // Sự cố kết nối server không đồng nghĩa với phiên đăng nhập không hợp lệ.
      return 'unavailable';
    }
  })().finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

const PUBLIC_AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

// Gửi API, thử gia hạn access token một lần trước khi buộc đăng nhập lại.
export async function request(path, options = {}) {
  const makeRequest = () => {
    const token = getToken();
    return fetch(`${BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  };

  const sentToken = getToken();
  let res = await makeRequest();
  if (res.status === 401 && sentToken && !PUBLIC_AUTH_PATHS.includes(path)) {
    // Có thể một request khác đã refresh trước khi response này trả về.
    const status = getToken() !== sentToken && getToken() ? 'ok' : await refreshSession();
    if (status === 'ok') {
      res = await makeRequest();
    } else if (status === 'invalid' || status === 'missing') {
      window.dispatchEvent(new Event('auth:expired'));
    }
    // Mất mạng lúc refresh: giữ phiên để người dùng có thể thử lại.
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.detail || 'Có lỗi xảy ra');
    err.status = res.status;
    throw err;
  }
  return data;
}

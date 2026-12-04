const base = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '') + '/api';

export async function api(path, options = {}) {
  const token =
    sessionStorage.getItem('edusmart_token') ||
    localStorage.getItem('token') ||
    localStorage.getItem('accessToken') ||
    sessionStorage.getItem('token');
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const normalizedPath = path.startsWith('/api/') ? path.slice(4) : path;
  const response = await fetch(`${base}${normalizedPath.startsWith('/') ? '' : '/'}${normalizedPath}`, {
    ...options,
    headers: {
      ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  if (response.status === 401 && !path.includes('/auth/login')) {
    sessionStorage.removeItem('edusmart_token');
    localStorage.removeItem('token');
    window.dispatchEvent(new CustomEvent('edusmart:unauthorized'));
    window.dispatchEvent(new Event('auth:expired'));
  }

  const data = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data?.message ||
      data?.detail ||
      data?.error ||
      (data?.details ? JSON.stringify(data.details) : 'Yêu cầu không thành công.')
    );
  }
  return data;
}

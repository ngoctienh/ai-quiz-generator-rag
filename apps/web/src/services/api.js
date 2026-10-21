const base = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export async function api(path, options = {}) {
  const token = sessionStorage.getItem('edusmart_token');
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  if (response.status === 401 && !path.includes('/auth/login')) {
    sessionStorage.removeItem('edusmart_token');
    window.dispatchEvent(new CustomEvent('edusmart:unauthorized'));
  }

  const data = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || (data?.details ? JSON.stringify(data.details) : 'Yêu cầu không thành công.'));
  }
  return data;
}

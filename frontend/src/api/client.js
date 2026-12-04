const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

const getAccess = () => localStorage.getItem('accessToken') || localStorage.getItem('token') || sessionStorage.getItem('token');
const getRefresh = () => localStorage.getItem('refreshToken');

export const setTokens = ({ accessToken, refreshToken, token }) => {
  const at = accessToken || token;
  if (at) {
    localStorage.setItem('accessToken', at);
    localStorage.setItem('token', at);
  }
  if (refreshToken) localStorage.setItem('refreshToken', refreshToken);
};

export const clearTokens = () => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('token');
  sessionStorage.removeItem('token');
};

async function refreshTokens() {
  const refreshToken = getRefresh();
  if (!refreshToken) return false;

  const res = await fetch(`${API_BASE}/api/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) {
    clearTokens();
    return false;
  }

  const data = await res.json();
  setTokens(data);
  return true;
}

export async function api(path, { method = 'GET', body, retry = true, headers = {} } = {}) {
  const makeRequest = () => fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(getAccess() ? { Authorization: `Bearer ${getAccess()}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let res = await makeRequest();

  if (res.status === 401 && retry && getRefresh()) {
    const refreshed = await refreshTokens();
    if (refreshed) res = await makeRequest();
  }

  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.message ?? 'Lỗi kết nối API');
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}

export async function login(identifier, password) {
  const data = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier, password },
    retry: false,
  });
  if (data.user?.vaiTro !== 'QUAN_TRI') {
    clearTokens();
    throw new Error('Tài khoản này không có quyền quản trị viên.');
  }
  setTokens(data);
  return data;
}

export async function logout() {
  const refreshToken = getRefresh();
  try {
    if (refreshToken) {
      await api('/api/auth/logout', { method: 'POST', body: { refreshToken }, retry: false });
    }
  } finally {
    clearTokens();
  }
}

export const authApi = {
  me: () => api('/api/auth/me'),
  changePassword: (matKhauHienTai, matKhauMoi) =>
    api('/api/auth/change-password', { method: 'POST', body: { matKhauHienTai, matKhauMoi } }),
};

export const adminApi = {
  dashboard: () => api('/api/admin/dashboard'),
  students: (params = {}) => api(`/api/admin/students?${new URLSearchParams({ page: 0, size: 200, ...params })}`),
  createStudent: (body) => api('/api/admin/students', { method: 'POST', body }),
  updateStudent: (id, body) => api(`/api/admin/students/${id}`, { method: 'PUT', body }),
  deleteStudent: (id) => api(`/api/admin/students/${id}`, { method: 'DELETE' }),
  teachers: (params = {}) => api(`/api/admin/teachers?${new URLSearchParams({ page: 0, size: 200, ...params })}`),
  createTeacher: (body) => api('/api/admin/teachers', { method: 'POST', body }),
  updateTeacher: (id, body) => api(`/api/admin/teachers/${id}`, { method: 'PUT', body }),
  deleteTeacher: (id) => api(`/api/admin/teachers/${id}`, { method: 'DELETE' }),
  classes: (params = {}) => api(`/api/admin/classes?${new URLSearchParams({ page: 0, size: 200, ...params })}`),
  assignableTeachers: () => api('/api/admin/classes/assignable-teachers'),
  classStudents: (id) => api(`/api/admin/classes/${id}/students`),
  classSubjects: (id) => api(`/api/admin/classes/${id}/subjects`),
  createClassSubject: (id, body) => api(`/api/admin/classes/${id}/subjects`, { method: 'POST', body }),
  updateClassSubject: (id, body) => api(`/api/admin/class-subjects/${id}`, { method: 'PUT', body }),
  deleteClassSubject: (id) => api(`/api/admin/class-subjects/${id}`, { method: 'DELETE' }),
  createClass: (body) => api('/api/admin/classes', { method: 'POST', body }),
  updateClass: (id, body) => api(`/api/admin/classes/${id}`, { method: 'PUT', body }),
  deleteClass: (id) => api(`/api/admin/classes/${id}`, { method: 'DELETE' }),
  subjects: (params = {}) => api(`/api/admin/subjects?${new URLSearchParams({ page: 0, size: 200, ...params })}`),
  createSubject: (body) => api('/api/admin/subjects', { method: 'POST', body }),
  updateSubject: (id, body) => api(`/api/admin/subjects/${id}`, { method: 'PUT', body }),
  deleteSubject: (id) => api(`/api/admin/subjects/${id}`, { method: 'DELETE' }),
  permissions: () => api('/api/admin/permissions'),
  setRolePermissions: (role, quyen) => api(`/api/admin/permissions/roles/${role}`, { method: 'PUT', body: { quyen } }),
  aiConfig: () => api('/api/admin/ai-config'),
  saveAiConfig: (body) => api('/api/admin/ai-config', { method: 'PUT', body }),
  monitorSummary: (hours = 24) => api(`/api/admin/monitor/summary?gio=${hours}`),
  monitorRuns: (params = {}) => api(`/api/admin/monitor/runs?${new URLSearchParams({ page: 0, size: 50, ...params })}`),
  knowledgeOverview: () => api('/api/admin/knowledge-base'),
  reindexAll: (monHocId) => api('/api/admin/knowledge-base/reindex', { method: 'POST', body: monHocId ? { monHocId } : {} }),
  knowledgeDocuments: (params = {}) => api(`/api/admin/knowledge-base/documents?${new URLSearchParams({ page: 0, size: 200, ...params })}`),
  knowledgeJobs: (params = {}) => api(`/api/admin/knowledge-base/jobs?${new URLSearchParams({ page: 0, size: 100, ...params })}`),
  reindexDocument: (id) => api(`/api/admin/knowledge-base/documents/${id}/reindex`, { method: 'POST' }),
  removeDocumentIndex: (id) => api(`/api/admin/knowledge-base/documents/${id}/remove-index`, { method: 'POST' }),
};

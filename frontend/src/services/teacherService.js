import { request } from '../utils/http';

export const teacherService = {
  meta: () => request('/giaovien/meta'),
  listQuestions: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return request(`/giaovien/cauhoi${qs ? `?${qs}` : ''}`);
  },
  importQuestions: (body) => request('/giaovien/cauhoi/import', { method: 'POST', body: JSON.stringify(body) }),
  listExams: () => request('/giaovien/de'),
  createExam: (body) => request('/giaovien/de', { method: 'POST', body: JSON.stringify(body) }),
  setStatus: (id, trang_thai) =>
    request(`/giaovien/de/${id}/trang-thai`, { method: 'PATCH', body: JSON.stringify({ trang_thai }) }),
};

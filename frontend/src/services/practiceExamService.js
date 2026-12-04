import { request } from '../utils/http';

export const practiceExamService = {
  // Danh sách bài ôn tập + chương/chủ đề (lọc theo môn, từ khoá)
  list: ({ monId, q } = {}) => {
    const p = new URLSearchParams();
    if (monId) p.set('mon_id', monId);
    if (q) p.set('q', q);
    return request(`/student/on-tap?${p}`);
  },
  meta: (loai, id) => request(`/student/on-tap/meta?loai=${loai}&id=${id}`),
  // Các lần làm bài ôn tập đã nộp (hiện ở Kết quả thi) + chi tiết 1 lần
  history: () => request('/student/on-tap/lich-su'),
  historyDetail: (id) => request(`/student/on-tap/lich-su/${id}`),
  // Tạo đề riêng từ 1 lần làm bài: cheDo 'sai' (câu làm sai/bỏ trống) | 'tat_ca' (bản sao)
  createExamFromAttempt: (id, cheDo) =>
    request(`/student/on-tap/lich-su/${id}/tao-de`, { method: 'POST', body: JSON.stringify({ che_do: cheDo }) }),
  preview: (loai, id) => request(`/student/on-tap/preview?loai=${loai}&id=${id}`),
  getAttempt: (loai, id) => request(`/student/lam-bai?loai=${loai}&id=${id}`),
  // Kiểm tra đúng/sai 1 câu ngay lúc làm (chế độ luyện tập)
  check: (payload) =>
    request('/student/lam-bai/kiem-tra', { method: 'POST', body: JSON.stringify(payload) }),
  submit: (payload) =>
    request('/student/lam-bai/nop', { method: 'POST', body: JSON.stringify(payload) }),
};

import { request } from '../utils/http';

// Đề ôn tập do sinh viên tự tạo (chỉ chính tài khoản tạo mới thấy).
// Danh sách đề lấy qua practiceExamService.list() -> trường `dethi`.
export const deOnTapService = {
  // Ngân hàng câu hỏi để tích chọn: { monId, chuongId, doKho, q }
  questions: ({ monId, chuongId, doKho, q } = {}) => {
    const p = new URLSearchParams();
    if (monId) p.set('mon_id', monId);
    if (chuongId) p.set('chuong_id', chuongId);
    if (doKho) p.set('do_kho', doKho);
    if (q) p.set('q', q);
    return request(`/student/de-on-tap/cau-hoi?${p}`);
  },
  // payload: { ten_de, mo_ta, mon_id, cauhoi_ids }
  create: (payload) =>
    request('/student/de-on-tap', { method: 'POST', body: JSON.stringify(payload) }),
  // payload: { ten_de, mo_ta } — đổi tên / mô tả đề của mình
  update: (id, payload) =>
    request(`/student/de-on-tap/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  // Nhân bản đề -> { id, ten_de, so_cau }
  duplicate: (id) => request(`/student/de-on-tap/${id}/nhan-ban`, { method: 'POST' }),
  remove: (id) => request(`/student/de-on-tap/${id}`, { method: 'DELETE' }),
};

import { request } from '../utils/http';

export const recommendationService = {
  // Phân tích lịch sử làm bài -> độ thành thạo theo chương + gợi ý ưu tiên + câu hay sai
  get: () => request('/student/goi-y-on-tap'),
  // Tạo / làm mới đề "Ôn lại câu sai – <môn>" -> { id, loai:'dethi', ten_de, so_cau, moi }
  createReviewExam: (mon_id) =>
    request('/student/goi-y-on-tap/tao-de', { method: 'POST', body: JSON.stringify({ mon_id }) }),
};

import PracticeQuestion from '../models/PracticeQuestion.js';
import PracticeExam from '../models/PracticeExam.js';
import { parseTarget } from '../utils/parseTarget.js';

// Xem trước câu hỏi (KHÔNG trả đáp án đúng / giải thích để tránh lộ đáp án)
// GET /api/student/on-tap/preview?loai=baitap|chuong|chude|dethi&id=1
export async function preview(req, res, next) {
  try {
    const t = parseTarget(req.query);
    if (!t) return res.status(400).json({ message: 'Tham số không hợp lệ' });

    // Chỉ xem được nội dung thuộc môn mình được học (không có quyền = như không tồn tại)
    if (!(await PracticeExam.getMeta(t.loai, t.id, req.user.id))) {
      return res.status(404).json({ message: 'Không tìm thấy nội dung ôn tập' });
    }

    const cauhoi = await PracticeQuestion.findByTarget(t.loai, t.id, req.user.id);
    if (!cauhoi.length) return res.json([]);

    const dapan = await PracticeQuestion.findAnswers(cauhoi.map((q) => q.id));
    res.json(
      cauhoi.map((q) => ({
        id: q.id,
        nd: q.nd,
        do_kho: q.do_kho,
        dapan: dapan
          .filter((d) => d.cauhoi_id === q.id)
          .map(({ ky_tu, ndda }) => ({ ky_tu, ndda })),
      }))
    );
  } catch (err) {
    next(err);
  }
}

import Recommendation from '../models/Recommendation.js';
import StudentExam from '../models/StudentExam.js';
import { buildRecommendations } from '../utils/recommend.js';

const MAX_CAU_SAI_TRONG_DE = 30;
const MAX_DE = 50;
const HIEN_THI_CAU_SAI = 20;

async function analyse(svId) {
  const events = await Recommendation.loadEvents(svId);
  // môn đã làm bài + môn đang học (sinh viên mới chưa có lịch sử vẫn nhận gợi ý "chủ đề chưa học")
  const monIds = [...new Set([...events.map((e) => e.mon_id), ...(await Recommendation.subjectsOfStudent(svId))])];
  const chuongChuaOn = await Recommendation.chaptersOfSubjects(monIds);
  return buildRecommendations(events, { chuongChuaOn });
}

// GET /api/student/goi-y-on-tap
// Phân tích lịch sử làm bài của chính sinh viên -> độ thành thạo theo chương + gợi ý ưu tiên.
// Không trả đáp án đúng / giải thích: chỉ trả nội dung câu hỏi + thống kê.
export async function getRecommendations(req, res, next) {
  try {
    const r = await analyse(req.user.id);
    res.json({
      coDuLieu: r.coDuLieu,
      tongQuan: r.tongQuan,
      nhom: r.nhom,
      goiY: r.goiY,
      cauSai: {
        tong: r.cauSai.length,
        theoMon: r.cauSaiTheoMon,
        danhSach: r.cauSai.slice(0, HIEN_THI_CAU_SAI),
      },
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/student/goi-y-on-tap/tao-de   { mon_id }
// Tạo (hoặc làm mới) đề riêng "Ôn lại câu sai – <môn>" từ các câu sinh viên đang sai.
// Danh sách câu sai được tính lại ở server, không nhận từ client.
export async function createReviewExam(req, res, next) {
  try {
    const svId = req.user.id;
    const monId = Number(req.body?.mon_id);
    if (!Number.isInteger(monId) || monId <= 0) {
      return res.status(400).json({ message: 'Môn học không hợp lệ' });
    }

    const r = await analyse(svId);
    const sai = r.cauSai.filter((c) => c.mon_id === monId).slice(0, MAX_CAU_SAI_TRONG_DE);
    if (!sai.length) {
      return res.status(400).json({ message: 'Hiện không có câu sai nào cần ôn lại ở môn này' });
    }

    const valid = new Set(await StudentExam.filterValidQuestionIds(svId, monId, sai.map((c) => c.cauhoi_id)));
    const ids = sai.map((c) => c.cauhoi_id).filter((id) => valid.has(id));
    if (!ids.length) {
      return res.status(400).json({ message: 'Các câu sai không còn hợp lệ để tạo đề' });
    }

    const ten = `Ôn lại câu sai – ${sai[0].tenmon}`.slice(0, 200);
    const moTa = 'Tạo tự động từ các câu bạn đang làm sai. Làm lại đúng sẽ tự rời khỏi danh sách.';

    // Chỉ kiểm tra hạn mức khi thật sự phải tạo đề mới
    const out = await StudentExam.upsertAuto(svId, { ten, moTa, monId, questionIds: ids }, MAX_DE);
    res.status(out.created ? 201 : 200).json({ id: out.id, loai: 'dethi', ten_de: ten, so_cau: ids.length, moi: out.created });
  } catch (err) {
    if (err.code === 'GIOI_HAN_DE') return res.status(400).json({ message: err.message });
    next(err);
  }
}

import PracticeExam from '../models/PracticeExam.js';
import PracticeQuestion from '../models/PracticeQuestion.js';
import PracticeResult from '../models/PracticeResult.js';
import { parseTarget } from '../utils/parseTarget.js';

const KHONG_LAM_LAI = 'Bài ôn tập này không cho phép làm lại.';

/* ------------------------------------------------------------------ */
/*  CHỌN NỘI DUNG ÔN TẬP                                               */
/* ------------------------------------------------------------------ */

// GET /api/student/on-tap?mon_id=1&q=tcp
// Trả về { baitap: [...bài ôn tập giáo viên tạo], chuong: [...chương kèm chủ đề], dethi: [...đề của chính mình] }
export async function listContents(req, res, next) {
  try {
    const monId = req.query.mon_id ? Number(req.query.mon_id) : null;
    const keyword = (req.query.q || '').toString().trim();

    const [baitap, chuong, dethi] = await Promise.all([
      PracticeExam.listForStudent(req.user.id, { monId, keyword }),
      PracticeQuestion.listChapters({ svId: req.user.id, monId, keyword }),
      PracticeExam.listOwn(req.user.id, { monId, keyword }), // chỉ đề do chính sinh viên này tạo
    ]);
    res.json({ baitap, chuong, dethi });
  } catch (err) {
    next(err);
  }
}

// GET /api/student/on-tap/meta?loai=&id=  -> { loai, id, title, tenmon }
export async function getContentMeta(req, res, next) {
  try {
    const t = parseTarget(req.query);
    if (!t) return res.status(400).json({ message: 'Tham số không hợp lệ' });
    const meta = await PracticeExam.getMeta(t.loai, t.id, req.user.id);
    if (!meta) return res.status(404).json({ message: 'Không tìm thấy nội dung ôn tập' });
    res.json({ loai: t.loai, id: t.id, title: meta.title, tenmon: meta.tenmon });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/*  LÀM BÀI ÔN TẬP                                                     */
/* ------------------------------------------------------------------ */

// Nạp thông tin + câu hỏi + đáp án (có la_dung) của 1 lượt làm bài
async function loadAttempt(loai, id, svId) {
  const meta = await PracticeExam.getMeta(loai, id, svId);
  if (!meta) return null;

  const soLanLam = loai === 'baitap' ? await PracticeResult.countAttempts(id, svId) : 0;
  const questions = await PracticeQuestion.findByTarget(loai, id, svId);
  const dapan = await PracticeQuestion.findAnswers(questions.map((q) => q.id));

  return {
    monHocId: meta.mon_hoc_id,
    chuDeId: meta.chu_de_id,
    meta: {
      loai, id, mon_id: meta.mon_hoc_id, title: meta.title, tenmon: meta.tenmon,
      cho_lam_lai: !!meta.cho_lam_lai,
      hien_dap_an: !!meta.hien_dap_an,
      // Cho kiểm tra đúng/sai từng câu ngay khi làm: chỉ khi bài hiện đáp án
      // VÀ cho làm lại (bài chỉ được làm 1 lần coi như bài kiểm tra, không lộ đáp án giữa chừng)
      kiem_tra_ngay: !!meta.hien_dap_an && !!meta.cho_lam_lai,
      so_lan_lam: soLanLam,
    },
    questions,
    dapan,
  };
}

// Lấy đề để làm bài (KHÔNG kèm đáp án đúng / giải thích)
// GET /api/student/lam-bai?loai=baitap|chuong|chude&id=1
export async function getAttempt(req, res, next) {
  try {
    const t = parseTarget(req.query);
    if (!t) return res.status(400).json({ message: 'Tham số không hợp lệ' });

    const data = await loadAttempt(t.loai, t.id, req.user.id);
    if (!data) return res.status(404).json({ message: 'Không tìm thấy nội dung ôn tập' });
    if (!data.questions.length) {
      return res.status(404).json({ message: 'Nội dung này chưa có câu hỏi' });
    }
    if (t.loai === 'baitap' && !data.meta.cho_lam_lai && data.meta.so_lan_lam > 0) {
      return res.status(403).json({ message: KHONG_LAM_LAI });
    }

    res.json({
      meta: data.meta,
      questions: data.questions.map((q) => ({
        id: q.id,
        nd: q.nd,
        do_kho: q.do_kho,
        dapan: data.dapan
          .filter((d) => d.cauhoi_id === q.id)
          .map(({ id, ky_tu, ndda }) => ({ id, ky_tu, ndda })),
      })),
    });
  } catch (err) {
    next(err);
  }
}

// Kiểm tra 1 câu ngay lúc làm (chế độ luyện tập). Chỉ trả đáp án đúng + giải thích
// khi bài cho phép (hien_dap_an && cho_lam_lai) -> không thể dùng để dò đáp án bài kiểm tra.
// POST /api/student/lam-bai/kiem-tra   { loai, id, cauhoi_id, dapan_id }
export async function checkAnswer(req, res, next) {
  try {
    const body = req.body || {};
    const t = parseTarget(body);
    const cauhoiId = Number(body.cauhoi_id);
    const dapanId = Number(body.dapan_id);
    if (!t || !Number.isInteger(cauhoiId) || !Number.isInteger(dapanId)) {
      return res.status(400).json({ message: 'Tham số không hợp lệ' });
    }

    const meta = await PracticeExam.getMeta(t.loai, t.id, req.user.id);
    if (!meta) return res.status(404).json({ message: 'Không tìm thấy nội dung ôn tập' });
    if (!meta.hien_dap_an || !meta.cho_lam_lai) {
      return res.status(403).json({ message: 'Bài này không cho kiểm tra đáp án trong lúc làm.' });
    }

    // Câu hỏi phải thuộc đúng nội dung ôn tập đang làm
    const questions = await PracticeQuestion.findByTarget(t.loai, t.id, req.user.id);
    const q = questions.find((x) => x.id === cauhoiId);
    if (!q) return res.status(404).json({ message: 'Câu hỏi không thuộc nội dung này' });

    const dapan = await PracticeQuestion.findAnswers([q.id]);
    const chon = dapan.find((d) => d.id === dapanId);
    if (!chon) return res.status(400).json({ message: 'Đáp án không thuộc câu hỏi này' });
    const dung = dapan.find((d) => d.la_dung);

    res.json({
      cauhoi_id: q.id,
      da_chon: chon.id,
      la_dung: !!chon.la_dung,
      dapan_dung_id: dung ? dung.id : null,
      giai_thich: q.giai_thich || null,
    });
  } catch (err) {
    next(err);
  }
}

// Chấm điểm 1 lượt làm bài từ đề trong DB + đáp án sinh viên chọn
function grade(data, answers) {
  const { meta } = data;
  let soDung = 0;
  let soBoTrong = 0;
  const chiTiet = data.questions.map((q) => {
    const opts = data.dapan.filter((d) => d.cauhoi_id === q.id);
    const chon = opts.find((d) => d.id === Number(answers[q.id]));
    const laDung = !!chon && !!chon.la_dung;
    if (laDung) soDung++;
    if (!chon) soBoTrong++;
    return {
      cauhoi_id: q.id,
      nd: q.nd,
      do_kho: q.do_kho,
      da_chon: chon ? chon.id : null,
      la_dung: laDung,
      giai_thich: meta.hien_dap_an ? q.giai_thich : null,
      dapan: opts.map((d) => ({
        id: d.id,
        ky_tu: d.ky_tu,
        ndda: d.ndda,
        // chỉ lộ đáp án đúng khi bài cho phép hiện đáp án
        ...(meta.hien_dap_an ? { la_dung: !!d.la_dung } : {}),
      })),
    };
  });
  return { soDung, soBoTrong, chiTiet };
}

// Nộp bài: chấm điểm ở server, lưu tiến độ (chỉ với bài ôn tập của giảng viên)
// POST /api/student/lam-bai/nop   { loai, id, answers: { [cauhoi_id]: dapan_id }, thoi_gian_giay }
export async function submitAttempt(req, res, next) {
  try {
    const svId = req.user.id;
    const body = req.body || {};
    const t = parseTarget(body);
    if (!t) return res.status(400).json({ message: 'Tham số không hợp lệ' });

    const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
    const thoiGian = Math.max(0, Math.floor(Number(body.thoi_gian_giay) || 0));

    const data = await loadAttempt(t.loai, t.id, svId);
    if (!data || !data.questions.length) {
      return res.status(404).json({ message: 'Không tìm thấy nội dung ôn tập' });
    }
    const { meta } = data;
    if (t.loai === 'baitap' && !meta.cho_lam_lai && meta.so_lan_lam > 0) {
      return res.status(403).json({ message: KHONG_LAM_LAI });
    }

    // Chấm điểm dựa trên đề lấy từ DB, không tin dữ liệu client gửi lên
    const { soDung, soBoTrong, chiTiet } = grade(data, answers);

    const tong = data.questions.length;
    const soSai = tong - soDung;
    const diem = Math.round((soDung / tong) * 100) / 10; // thang 10

    // Lưu 1 lượt nộp (bai_on_tap + bai_on_tap_tra_loi + thống kê chủ đề) trong 1 transaction.
    // Thứ tự chiTiet trùng thứ tự câu trong đề (grade dùng map trên data.questions).
    const details = data.questions.map((q, i) => ({
      cauhoiId: q.id,
      chuDeId: q.chu_de_id || data.chuDeId,
      thuTu: i + 1,
      chonId: chiTiet[i].da_chon,
      dung: chiTiet[i].la_dung,
    }));
    const ketquaId = await PracticeResult.saveAttempt({
      svId,
      monHocId: data.monHocId,
      chuDeId: data.chuDeId,
      // đề tự tạo ('dethi') cũng là 1 dòng noi_dung_on_tap nên lưu chung cột noi_dung_on_tap_id
      noiDungId: t.loai === 'baitap' || t.loai === 'dethi' ? t.id : null,
      tongSo: tong, soDung, soSai, diem, thoiGian, details,
    });

    res.json({ meta, tongSo: tong, soDung, soSai, soBoTrong, diem, thoiGian, daLuu: true, ketquaId, chiTiet });
  } catch (err) {
    next(err);
  }
}

// GET /api/student/on-tap/lich-su — các lần làm bài ôn tập + thống kê
export async function listHistory(req, res, next) {
  try {
    const [results, tk] = await Promise.all([
      PracticeResult.listHistory(req.user.id),
      PracticeResult.summary(req.user.id), // tính trên toàn bộ lượt đã nộp, khớp Trang chủ
    ]);
    res.json({
      thongKe: { ...tk.tatca, theoLoai: { baitap: tk.baitap, chude: tk.chude, dethi: tk.dethi } },
      results,
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/student/on-tap/lich-su/:id — xem lại 1 lần làm bài (cùng định dạng với kết quả sau khi nộp)
// Đọc trực tiếp từ bai_on_tap + bai_on_tap_tra_loi: giữ đúng bộ câu, thứ tự, đáp án đã chọn và
// đúng/sai tại thời điểm nộp, kể cả khi nội dung ôn tập sau đó bị sửa, gỡ hoặc là bài không gắn nội dung.
export async function getHistory(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ message: 'Tham số không hợp lệ' });

    const row = await PracticeResult.findHistory(req.user.id, id);
    if (!row) return res.status(404).json({ message: 'Không tìm thấy kết quả' });

    const items = await PracticeResult.listAnswerDetails(id);
    const dapan = await PracticeQuestion.findAnswers(items.map((x) => x.cau_hoi_id));

    const chiTiet = items.map((x) => ({
      cauhoi_id: x.cau_hoi_id,
      nd: x.nd,
      do_kho: x.do_kho,
      da_chon: x.da_chon,
      la_dung: !!x.dung,
      giai_thich: x.giai_thich || null,
      dapan: dapan
        .filter((d) => d.cauhoi_id === x.cau_hoi_id)
        .map((d) => ({ id: d.id, ky_tu: d.ky_tu, ndda: d.ndda, la_dung: !!d.la_dung })),
    }));

    const lamLai = !!row.lam_lai;
    res.json({
      meta: {
        loai: row.loai, id: row.noidung_id, mon_id: row.mon_id, title: row.tieu_de, tenmon: row.tenmon,
        cho_lam_lai: lamLai, hien_dap_an: true, kiem_tra_ngay: false, so_lan_lam: 0,
      },
      loai: row.loai,
      noidungId: row.noidung_id,
      tongSo: row.so_cau,
      soDung: row.so_dung,
      soSai: row.so_sai,
      soBoTrong: row.so_bo_trong,
      diem: row.diem,
      thoiGian: row.thoi_gian_giay,
      ngay: row.created_at,
      daLuu: true,
      chiTiet,
    });
  } catch (err) {
    next(err);
  }
}

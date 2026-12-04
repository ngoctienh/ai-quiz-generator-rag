import StudentExam from '../models/StudentExam.js';
import PracticeResult from '../models/PracticeResult.js';

const MAX_CAU = 100;      // khớp LIMIT 100 khi nạp câu hỏi để làm bài
const MAX_DE = 50;        // số đề tối đa mỗi sinh viên
const MAX_TU_SOAN = 300;  // số câu hỏi tự soạn tối đa mỗi sinh viên
const MIN_DAP_AN = 2;
const MAX_DAP_AN = 6;     // A..F
const MAX_NOI_DUNG = 255; // giới hạn giao diện cho nội dung câu / đáp án (cột DB là TEXT)
const MAX_GIAI_THICH = 1000;
const posInt = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);

// Kiểm tra + chuẩn hoá các câu hỏi sinh viên tự soạn.
// Trả về { error } hoặc { list }. Không tin client: tự gán ký tự A, B, C... theo thứ tự.
function parseCustomQuestions(raw) {
  if (raw === undefined || raw === null) return { list: [] };
  if (!Array.isArray(raw)) return { error: 'Dữ liệu câu hỏi tự soạn không hợp lệ' };

  const list = [];
  for (let i = 0; i < raw.length; i++) {
    const n = i + 1;
    const q = raw[i] || {};
    const nd = String(q.nd || '').trim();
    if (!nd) return { error: `Câu tự soạn ${n}: vui lòng nhập nội dung câu hỏi` };
    if (nd.length > MAX_NOI_DUNG) {
      return { error: `Câu tự soạn ${n}: nội dung tối đa ${MAX_NOI_DUNG} ký tự` };
    }

    const giaiThich = String(q.giai_thich || '').trim();
    if (giaiThich.length > MAX_GIAI_THICH) {
      return { error: `Câu tự soạn ${n}: giải thích tối đa ${MAX_GIAI_THICH} ký tự` };
    }
    const doKho = [1, 2, 3].includes(Number(q.do_kho)) ? Number(q.do_kho) : 1;

    // Bỏ các ô đáp án để trống; phải còn ít nhất 2 đáp án
    const dapan = (Array.isArray(q.dapan) ? q.dapan : [])
      .map((d) => ({ ndda: String((d && d.ndda) || '').trim(), la_dung: !!(d && d.la_dung) }))
      .filter((d) => d.ndda);
    if (dapan.length < MIN_DAP_AN) {
      return { error: `Câu tự soạn ${n}: cần ít nhất ${MIN_DAP_AN} đáp án` };
    }
    if (dapan.length > MAX_DAP_AN) {
      return { error: `Câu tự soạn ${n}: tối đa ${MAX_DAP_AN} đáp án` };
    }
    if (dapan.some((d) => d.ndda.length > MAX_NOI_DUNG)) {
      return { error: `Câu tự soạn ${n}: mỗi đáp án tối đa ${MAX_NOI_DUNG} ký tự` };
    }
    if (new Set(dapan.map((d) => d.ndda.toLowerCase())).size !== dapan.length) {
      return { error: `Câu tự soạn ${n}: các đáp án không được trùng nhau` };
    }
    if (dapan.filter((d) => d.la_dung).length !== 1) {
      return { error: `Câu tự soạn ${n}: phải chọn đúng 1 đáp án đúng` };
    }
    list.push({ nd, do_kho: doKho, giai_thich: giaiThich, dapan });
  }
  return { list };
}

// Kiểm tra thứ tự câu client gửi: mảng { src:'bank', id } | { src:'custom', idx }.
// Phải chứa ĐÚNG mỗi câu ngân hàng và mỗi câu tự soạn một lần; sai -> null (dùng thứ tự mặc định).
function parseOrder(raw, bankIds, customCount) {
  if (!Array.isArray(raw) || raw.length !== bankIds.length + customCount) return null;
  const bank = new Set(bankIds);
  const seenB = new Set();
  const seenC = new Set();
  const out = [];
  for (const o of raw) {
    if (o && o.src === 'bank' && bank.has(Number(o.id)) && !seenB.has(Number(o.id))) {
      seenB.add(Number(o.id));
      out.push({ src: 'bank', id: Number(o.id) });
    } else if (o && o.src === 'custom' && Number.isInteger(o.idx)
               && o.idx >= 0 && o.idx < customCount && !seenC.has(o.idx)) {
      seenC.add(o.idx);
      out.push({ src: 'custom', idx: o.idx });
    } else {
      return null;
    }
  }
  return out;
}

// GET /api/student/de-on-tap/cau-hoi?mon_id=&chuong_id=(=chủ đề)&do_kho=&q=
// Danh sách câu hỏi trong ngân hàng để sinh viên tích chọn vào đề
export async function questionBank(req, res, next) {
  try {
    const monId = posInt(req.query.mon_id);
    if (!monId) return res.status(400).json({ message: 'Vui lòng chọn môn học' });
    if (!(await StudentExam.subjectAllowed(req.user.id, monId))) {
      return res.status(403).json({ message: 'Bạn không được học môn này' });
    }
    const doKho = [1, 2, 3].includes(Number(req.query.do_kho)) ? Number(req.query.do_kho) : null;

    const rows = await StudentExam.searchQuestions({
      svId: req.user.id,
      monId,
      // giao diện cũ gọi "chương" = chủ đề ở CSDL mới
      chuDeId: posInt(req.query.chude_id) || posInt(req.query.chuong_id),
      doKho,
      keyword: (req.query.q || '').toString().trim(),
    });
    res.json(rows);
  } catch (err) {
    next(err);
  }
}

// POST /api/student/de-on-tap
//   { ten_de, mo_ta?, mon_id, cauhoi_ids?: [..],
//     cau_hoi_moi?: [{ nd, do_kho?, giai_thich?, dapan: [{ ndda, la_dung }] }],
//     thu_tu?: [{ src:'bank', id } | { src:'custom', idx }]  -- thứ tự câu trong đề }
// Cần ít nhất 1 câu (chọn từ ngân hàng và/hoặc tự soạn).
// Đề tạo ra gắn với sinh_vien_id lấy từ token -> chỉ chính tài khoản này thấy.
export async function createExam(req, res, next) {
  try {
    const svId = req.user.id;
    const body = req.body || {};
    const ten = String(body.ten_de || '').trim();
    const moTa = String(body.mo_ta || '').trim();
    const monId = posInt(body.mon_id);

    if (!ten) return res.status(400).json({ message: 'Vui lòng nhập tên đề' });
    if (ten.length > 200) return res.status(400).json({ message: 'Tên đề tối đa 200 ký tự' });
    if (moTa.length > 1000) return res.status(400).json({ message: 'Mô tả tối đa 1000 ký tự' });
    if (!monId || !(await StudentExam.subjectAllowed(svId, monId))) {
      return res.status(400).json({ message: 'Môn học không hợp lệ' });
    }

    const ids = [...new Set((Array.isArray(body.cauhoi_ids) ? body.cauhoi_ids : []).map(Number))];
    if (ids.some((n) => !Number.isInteger(n) || n <= 0)) {
      return res.status(400).json({ message: 'Danh sách câu hỏi không hợp lệ' });
    }
    const custom = parseCustomQuestions(body.cau_hoi_moi);
    if (custom.error) return res.status(400).json({ message: custom.error });

    const tong = ids.length + custom.list.length;
    if (tong === 0) {
      return res.status(400).json({ message: 'Vui lòng chọn hoặc tự soạn ít nhất 1 câu hỏi' });
    }
    if (tong > MAX_CAU) {
      return res.status(400).json({ message: `Mỗi đề tối đa ${MAX_CAU} câu` });
    }
    if (custom.list.length
        && (await StudentExam.countCustomQuestions(svId)) + custom.list.length > MAX_TU_SOAN) {
      return res.status(400).json({ message: `Bạn chỉ được tự soạn tối đa ${MAX_TU_SOAN} câu hỏi` });
    }
    if ((await StudentExam.countByStudent(svId)) >= MAX_DE) {
      return res.status(400).json({ message: `Bạn đã tạo tối đa ${MAX_DE} đề. Hãy xoá bớt đề cũ.` });
    }

    // Không tin client: chỉ nhận câu hỏi có thật, hợp lệ và thuộc đúng môn đã chọn
    const valid = await StudentExam.filterValidQuestionIds(svId, monId, ids);
    if (valid.length !== ids.length) {
      return res.status(400).json({ message: 'Có câu hỏi không hợp lệ hoặc không thuộc môn đã chọn' });
    }

    const out = await StudentExam.create(svId, {
      ten, moTa, monId, questionIds: ids, newQuestions: custom.list,
      order: parseOrder(body.thu_tu, ids, custom.list.length),
    });
    res.status(201).json({ id: out.id, ten_de: ten, so_cau: out.soCau, so_tu_soan: custom.list.length });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/student/de-on-tap/:id  — chỉ xoá được đề của chính mình
export async function removeExam(req, res, next) {
  try {
    const id = posInt(req.params.id);
    if (!id) return res.status(400).json({ message: 'Tham số không hợp lệ' });
    const ok = await StudentExam.remove(req.user.id, id);
    if (!ok) return res.status(404).json({ message: 'Không tìm thấy đề' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/student/de-on-tap/:id   { ten_de, mo_ta? }  — đổi tên / mô tả đề của chính mình
export async function updateExam(req, res, next) {
  try {
    const id = posInt(req.params.id);
    if (!id) return res.status(400).json({ message: 'Tham số không hợp lệ' });
    const ten = String(req.body?.ten_de || '').trim();
    const moTa = String(req.body?.mo_ta || '').trim();
    if (!ten) return res.status(400).json({ message: 'Vui lòng nhập tên đề' });
    if (ten.length > 200) return res.status(400).json({ message: 'Tên đề tối đa 200 ký tự' });
    if (moTa.length > 1000) return res.status(400).json({ message: 'Mô tả tối đa 1000 ký tự' });
    const ok = await StudentExam.update(req.user.id, id, { ten, moTa });
    if (!ok) return res.status(404).json({ message: 'Không tìm thấy đề' });
    res.json({ ok: true, id, ten_de: ten, mo_ta: moTa || null });
  } catch (err) {
    next(err);
  }
}

// POST /api/student/de-on-tap/:id/nhan-ban  — nhân bản đề của chính mình
export async function duplicateExam(req, res, next) {
  try {
    const id = posInt(req.params.id);
    if (!id) return res.status(400).json({ message: 'Tham số không hợp lệ' });
    const out = await StudentExam.duplicate(req.user.id, id, MAX_DE);
    if (!out) return res.status(404).json({ message: 'Không tìm thấy đề' });
    res.status(201).json({ id: out.id, ten_de: out.ten, so_cau: out.soCau });
  } catch (err) {
    if (err.code === 'GIOI_HAN_DE') return res.status(400).json({ message: err.message });
    next(err);
  }
}

// POST /api/student/on-tap/lich-su/:id/tao-de   { che_do: 'sai' | 'tat_ca' }
// Tạo (hoặc làm mới) đề riêng từ MỘT lần làm bài của chính sinh viên:
//   che_do 'sai'    -> "Ôn lại câu sai – <tên>": các câu làm sai / bỏ trống ở lần đó
//   che_do 'tat_ca' -> "Bản sao – <tên>": toàn bộ câu của lần đó (lưu thành đề của tôi)
// Danh sách câu lấy từ DB theo lượt làm bài (không nhận từ client) và chỉ giữ câu còn hợp lệ.
export async function createExamFromAttempt(req, res, next) {
  try {
    const svId = req.user.id;
    const id = posInt(req.params.id);
    if (!id) return res.status(400).json({ message: 'Tham số không hợp lệ' });
    const cheDo = req.body?.che_do === 'sai' ? 'sai' : req.body?.che_do === 'tat_ca' ? 'tat_ca' : null;
    if (!cheDo) return res.status(400).json({ message: 'Chế độ tạo đề không hợp lệ' });

    const row = await PracticeResult.findHistory(svId, id);
    if (!row) return res.status(404).json({ message: 'Không tìm thấy kết quả' });

    const items = await PracticeResult.listAnswerDetails(id);
    const want = items.filter((x) => (cheDo === 'sai' ? !x.dung : true)).map((x) => x.cau_hoi_id);
    if (!want.length) {
      return res.status(400).json({ message: 'Lần làm này không có câu sai nào — bạn đã làm đúng tất cả!' });
    }

    const valid = new Set(await StudentExam.filterValidQuestionIds(svId, row.mon_id, want));
    const ids = [...new Set(want.filter((q) => valid.has(q)))].slice(0, MAX_CAU);
    if (!ids.length) {
      return res.status(400).json({ message: 'Các câu hỏi này không còn hợp lệ để tạo đề' });
    }

    const goc = String(row.tieu_de || row.tenmon).replace(/^((Ôn lại câu sai|Bản sao) – )+/u, '');
    const ten = `${cheDo === 'sai' ? 'Ôn lại câu sai' : 'Bản sao'} – ${goc}`.slice(0, 200);
    const ngay = new Date(row.created_at).toLocaleDateString('vi-VN');
    const moTa = cheDo === 'sai'
      ? `Tạo từ ${ids.length} câu làm sai / bỏ trống trong lần làm ngày ${ngay}.`
      : `Bản sao các câu hỏi của lần làm ngày ${ngay}.`;

    const out = await StudentExam.upsertAuto(svId, { ten, moTa, monId: row.mon_id, questionIds: ids }, MAX_DE);
    res.status(out.created ? 201 : 200).json({ id: out.id, loai: 'dethi', ten_de: ten, so_cau: ids.length, moi: out.created });
  } catch (err) {
    if (err.code === 'GIOI_HAN_DE') return res.status(400).json({ message: err.message });
    next(err);
  }
}

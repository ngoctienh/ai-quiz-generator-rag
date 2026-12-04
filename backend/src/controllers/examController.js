import Exam from '../models/Exam.js';

// Ẩn điểm nếu kỳ thi không cho sinh viên xem điểm
function toResult(r) {
  const xemDiem = !!r.cho_xem_diem;
  return {
    id: r.id,
    de_id: r.de_id,
    ma_de: r.ma_de,
    ten_de: r.ten_de,
    loai_de: r.loai_de,
    tenmon: r.tenmon,
    thoigian: r.thoigian,
    so_cau: r.so_cau,
    batdau: r.batdau,
    ketthuc: r.ketthuc,
    cho_xem_diem: xemDiem,
    cho_xem_dap_an: !!r.cho_xem_dap_an,
    diem: xemDiem ? r.diem : null,
    socaudung: xemDiem ? r.socaudung : null,
    socausai: xemDiem ? r.socausai : null,
  };
}

// GET /api/student/exams/results  — danh sách kết quả thi + thống kê
export async function listResults(req, res, next) {
  try {
    const results = (await Exam.listResults(req.user.id)).map(toResult);
    const coDiem = results.filter((r) => r.diem !== null);

    res.json({
      thongKe: {
        soBaiThi: results.length,
        diemTrungBinh: coDiem.length
          ? Math.round((coDiem.reduce((s, r) => s + r.diem, 0) / coDiem.length) * 10) / 10
          : null,
        diemCaoNhat: coDiem.length ? Math.max(...coDiem.map((r) => r.diem)) : null,
      },
      results,
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/student/exams/results/:id  — chi tiết 1 bài thi
// Chỉ lộ đáp án đúng / giải thích / câu đúng-sai khi kỳ thi cho phép xem đáp án.
export async function getResult(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ message: 'Tham số không hợp lệ' });

    const row = await Exam.findResult(req.user.id, id);
    if (!row) return res.status(404).json({ message: 'Không tìm thấy kết quả thi' });
    const result = toResult(row);

    const questions = await Exam.listResultQuestions(row.de_id, row.id);
    const dapan = [];
    const lo = result.cho_xem_dap_an;

    const chiTiet = questions.map((q) => {
      const opts = dapan.filter((d) => d.cauhoi_id === q.cauhoi_id);
      const chon = opts.find((d) => d.id === q.da_chon);
      return {
        cauhoi_id: q.cauhoi_id,
        nd: q.nd,
        do_kho: q.do_kho,
        da_chon: chon ? chon.id : null,
        ...(lo ? { la_dung: !!chon && !!chon.la_dung, giai_thich: q.giai_thich } : {}),
        dapan: opts.map((d) => ({
          id: d.id,
          ky_tu: d.ky_tu,
          ndda: d.ndda,
          ...(lo ? { la_dung: !!d.la_dung } : {}),
        })),
      };
    });

    res.json({ result, chiTiet });
  } catch (err) {
    next(err);
  }
}

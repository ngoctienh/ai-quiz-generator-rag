import Student from '../models/Student.js';
import Session from '../models/Session.js';
import Dashboard from '../models/Dashboard.js';
import { checkPassword } from '../utils/password.js';

// GET /api/student/me
export async function me(req, res, next) {
  try {
    const user = await Student.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'Không tìm thấy sinh viên' });
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

// GET /api/student/mon
export async function listSubjects(req, res, next) {
  try {
    res.json(await Student.listSubjects(req.user.id));
  } catch (err) {
    next(err);
  }
}

// Từ danh sách ngày có nộp bài -> chuỗi ngày học liên tiếp + hoạt động 14 ngày gần nhất.
// Chuỗi vẫn giữ nếu hôm nay chưa học nhưng hôm qua có học (còn cả ngày để duy trì).
const dayMs = 86_400_000;
const toKey = (ms) => new Date(ms).toISOString().slice(0, 10);
function tinhHoatDong({ homNay, ngay }) {
  const map = new Map(ngay.map((d) => [d.ngay, d.so_bai]));
  const today = Date.parse(`${homNay}T00:00:00Z`);
  let cursor = map.has(homNay) ? today : today - dayMs;
  let chuoiNgay = 0;
  while (map.has(toKey(cursor))) { chuoiNgay += 1; cursor -= dayMs; }
  const hoatDong14Ngay = Array.from({ length: 14 }, (_, i) => {
    const k = toKey(today - (13 - i) * dayMs);
    return { ngay: k, soBai: map.get(k) || 0 };
  });
  return {
    chuoiNgay,
    hocHomNay: map.has(homNay),
    soNgayHoc14: hoatDong14Ngay.filter((d) => d.soBai > 0).length,
    hoatDong14Ngay,
  };
}

// GET /api/student/dashboard  — dữ liệu trang chủ (CSDL mới: bai_on_tap, noi_dung_on_tap, chu_de...)
export async function dashboard(req, res, next) {
  try {
    const svId = req.user.id;
    const [stats, soCauHoiAI, noiDung, ketQuaGanDay, soMon, hoatDong, baiTuanNay, xuHuongDiem, chuDeYeu, monHoc] =
      await Promise.all([
        Dashboard.getStats(svId),
        Dashboard.countAiQuestions(svId),
        Dashboard.listSuggestedContents(svId, 3),
        Dashboard.listRecentResults(svId, 4),
        Dashboard.countSubjects(svId),
        Dashboard.listActivity(svId, 60),
        Dashboard.countThisWeek(svId),
        Dashboard.listScoreTrend(svId, 8),
        Dashboard.listWeakTopics(svId, 4),
        Dashboard.listSubjectProgress(svId),
      ]);
    const tongCau = Number(stats.tong_cau);

    // Đề xuất 1: nội dung ôn tập GV đã đăng mà sinh viên chưa làm
    const deXuat = noiDung.map((n) => ({ ...n, loai: 'noidung' }));

    // Đề xuất 2: nếu chưa đủ 3, bổ sung các chủ đề có nhiều câu hỏi
    if (deXuat.length < 3) {
      const chuDe = await Dashboard.listTopTopics(svId, 3 - deXuat.length);
      chuDe.forEach((c) => deXuat.push({ ...c, loai: 'chude' }));
    }

    res.json({
      thongKe: {
        baiHoanThanh: stats.bai_hoan_thanh,
        diemTrungBinh: stats.diem_tb, // null nếu chưa nộp bài nào
        tiLeDung: tongCau ? Math.round((stats.tong_dung / tongCau) * 100) : null,
        soCauHoiAI,
      },
      soMon,
      ...tinhHoatDong(hoatDong),
      baiTuanNay,
      xuHuongDiem,
      chuDeYeu,
      monHoc,
      chuaCoLop: soMon === 0, // chưa có môn nào -> trang chủ hiển thị hướng dẫn thay vì số 0 khó hiểu
      deXuat,
      ketQuaGanDay,
    });
  } catch (err) {
    next(err);
  }
}

/* ------------------------------------------------------------------ */
/*  HỒ SƠ CÁ NHÂN                                                      */
/* ------------------------------------------------------------------ */

// GET /api/student/ho-so
export async function getProfile(req, res, next) {
  try {
    const [profile, lop, mon] = await Promise.all([
      Student.findProfile(req.user.id),
      Student.listClasses(req.user.id),
      Student.listSubjects(req.user.id),
    ]);
    if (!profile) return res.status(404).json({ message: 'Không tìm thấy sinh viên' });
    res.json({ profile, lop, mon });
  } catch (err) {
    next(err);
  }
}

// PUT /api/student/ho-so   { fullname, sodienthoai?, diachi? }   (email, mã SV không đổi được)
const PHONE_RE = /^\+?[0-9][0-9 .-]{6,18}[0-9]$/; // nguoi_dung.so_dien_thoai: VARCHAR(20)
const AVATAR_RE = /^mau:(indigo|emerald|amber|rose|sky|violet|teal|slate)$/; // nguoi_dung.anh_dai_dien: VARCHAR(255)

export async function updateProfile(req, res, next) {
  try {
    const body = req.body || {};
    const fullname = String(body.fullname ?? '').trim().replace(/\s+/g, ' ');
    const sodienthoai = String(body.sodienthoai ?? '').trim();
    const diachi = String(body.diachi ?? '').trim().replace(/\s+/g, ' ');

    if (!fullname) return res.status(400).json({ message: 'Vui lòng nhập họ và tên' });
    if (fullname.length < 2 || fullname.length > 100) {
      return res.status(400).json({ message: 'Họ và tên phải từ 2 đến 100 ký tự' }); // khớp quy tắc đăng ký
    }
    if (sodienthoai && !PHONE_RE.test(sodienthoai)) {
      return res.status(400).json({ message: 'Số điện thoại không hợp lệ' });
    }

    if (diachi.length > 255) return res.status(400).json({ message: 'Địa chỉ tối đa 255 ký tự' }); // nguoi_dung.dia_chi: VARCHAR(255)

    // Ảnh đại diện: chỉ nhận 'mau:<màu có sẵn>' hoặc rỗng (xoá); không gửi = giữ nguyên
    let avatar;
    if (body.avatar !== undefined) {
      const a = String(body.avatar ?? '').trim();
      if (a && !AVATAR_RE.test(a)) return res.status(400).json({ message: 'Ảnh đại diện không hợp lệ' });
      avatar = a || null;
    }

    await Student.updateProfile(req.user.id, { fullname, sodienthoai: sodienthoai || null, diachi: diachi || null, avatar });
    res.json({ profile: await Student.findProfile(req.user.id) });
  } catch (err) {
    next(err);
  }
}

// GET /api/student/ho-so/phien  — các thiết bị / phiên đang đăng nhập
export async function listSessions(req, res, next) {
  try {
    res.json({ phien: await Session.listActive(req.user.id, req.user.jti) });
  } catch (err) {
    next(err);
  }
}

// POST /api/student/ho-so/phien/dang-xuat-khac  — đăng xuất mọi thiết bị khác, giữ phiên hiện tại
export async function revokeOtherSessions(req, res, next) {
  try {
    if (!req.user.jti) return res.status(400).json({ message: 'Phiên hiện tại không hợp lệ' });
    await Session.revokeOthers(req.user.id, req.user.jti);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

// PUT /api/student/doi-mat-khau   { mat_khau_cu, mat_khau_moi }
export async function changePassword(req, res, next) {
  try {
    const cu = String(req.body?.mat_khau_cu ?? '');
    const moi = String(req.body?.mat_khau_moi ?? '');

    if (!cu || !moi) return res.status(400).json({ message: 'Vui lòng nhập đầy đủ mật khẩu' });
    if (moi.length < 8) return res.status(400).json({ message: 'Mật khẩu mới tối thiểu 8 ký tự' }); // khớp quy tắc đăng ký
    if (moi.length > 128) return res.status(400).json({ message: 'Mật khẩu mới tối đa 128 ký tự' });
    if (moi === cu) return res.status(400).json({ message: 'Mật khẩu mới phải khác mật khẩu cũ' });

    const hash = await Student.getPasswordHash(req.user.id);
    if (cu.length > 128 || !(await checkPassword(cu, hash))) {
      return res.status(400).json({ message: 'Mật khẩu hiện tại không đúng' });
    }

    await Student.setPassword(req.user.id, moi);
    await Session.revokeOthers(req.user.id, req.user.jti); // đăng xuất các thiết bị khác
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

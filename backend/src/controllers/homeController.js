import Dashboard from '../models/Dashboard.js';

// GET /api/sinhvien/trang-chu  — gom toàn bộ dữ liệu trang chủ sinh viên trong 1 lần gọi.
// Chỉ đọc theo req.user.id (từ token), không nhận id từ client.
const MUC_TIEU_NGAY = 20; // mục tiêu: số câu mỗi ngày

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function tinhChuoi(days) {
  const set = new Set(days.map((d) => d.ngay));
  const cur = new Date();
  if (!set.has(ymd(cur))) cur.setDate(cur.getDate() - 1); // hôm nay chưa làm thì chưa tính là đứt chuỗi
  let n = 0;
  while (set.has(ymd(cur))) { n += 1; cur.setDate(cur.getDate() - 1); }
  return n;
}

function tuanNay(days) {
  const map = new Map(days.map((d) => [d.ngay, d.so_cau]));
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push({ ngay: ymd(d), thu: d.getDay(), so_cau: map.get(ymd(d)) || 0 });
  }
  return out;
}

export async function trangChu(req, res, next) {
  try {
    const id = req.user.id;
    const [hoTen, stats, soMon, soCauAi, goiY, chuDe, ketQua, hoatDong, xuHuong, yeu, tienDo, kehoach, chats] =
      await Promise.all([
        Dashboard.getHoTen(id), Dashboard.getStats(id), Dashboard.countSubjects(id),
        Dashboard.countAiQuestions(id), Dashboard.listSuggestedContents(id, 3), Dashboard.listTopTopics(id, 3),
        Dashboard.listRecentResults(id, 4), Dashboard.getDailyActivity(id), Dashboard.getScoreTrend(id, 8),
        Dashboard.listWeakTopics(id, 4), Dashboard.listSubjectProgress(id), Dashboard.listPlanItems(id, 4),
        Dashboard.listRecentChats(id, 3),
      ]);

    const tuan = tuanNay(hoatDong);
    const homNay = tuan[tuan.length - 1].so_cau;
    const tongCau = Number(stats.tong_cau) || 0;

    res.json({
      hoTen,
      thongKe: {
        baiHoanThanh: Number(stats.bai_hoan_thanh) || 0,
        diemTb: stats.diem_tb === null ? null : Number(stats.diem_tb),
        tyLeDung: tongCau ? Math.round((Number(stats.tong_dung) / tongCau) * 100) : null,
        tongCau, soMon, soCauAi,
      },
      chuoiNgay: tinhChuoi(hoatDong),
      mucTieuNgay: { dat: homNay, mucTieu: MUC_TIEU_NGAY },
      hoatDongTuan: tuan,
      xuHuongDiem: xuHuong,
      chuDeYeu: yeu,
      tienDoMon: tienDo,
      goiY: { noiDung: goiY, chuDe },
      ketQuaGanDay: ketQua,
      keHoach: kehoach,
      hoiThoaiGanDay: chats,
    });
  } catch (err) {
    next(err);
  }
}

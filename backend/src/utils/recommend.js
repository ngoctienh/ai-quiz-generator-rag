// Phân tích lịch sử trả lời của 1 sinh viên -> gợi ý ôn tập cá nhân hoá.
// Hàm THUẦN (không đụng DB) để dễ kiểm thử; dữ liệu do models/Recommendation.js nạp.
//
// Đầu vào `events`: mỗi phần tử là 1 lượt trả lời đã được chấm
//   { cauhoi_id, dung: boolean, at: number(ms), seq?: number, mon_id, tenmon,
//     chuong_id|null, ten_chuong|null, do_kho, nd }
// Chỉ các câu sinh viên ĐÃ trả lời mới có dữ liệu (câu bỏ trống không được lưu theo từng câu).

export const HALF_LIFE_DAYS = 14;  // kết quả cũ hơn 14 ngày chỉ còn nửa trọng số
export const MIN_EVENTS = 5;       // ít hơn 5 lượt trả lời trong chủ đề -> chưa đủ dữ liệu để kết luận
export const WEAK_BELOW = 0.6;     // độ thành thạo < 60%  -> cần củng cố
export const STRONG_FROM = 0.8;    // độ thành thạo >= 80% -> đã nắm vững
export const STALE_DAYS = 21;      // quá 21 ngày chưa ôn lại -> nhắc ôn lại
export const MAX_SUGGESTIONS = 8;

const DAY = 86400000;
const pct = (x) => Math.round(x * 100);
// Cũ -> mới; created_at chỉ chính xác tới giây nên dùng seq (id lượt làm) để phá hòa
const byTime = (a, b) => a.at - b.at || (a.seq || 0) - (b.seq || 0);

function groupKey(e) {
  return `${e.mon_id}:${e.chuong_id ?? 0}`;
}

// Xu hướng: so sánh nửa các LẦN LÀM cũ với nửa mới (không chia theo từng câu —
// các câu trong cùng một lần làm không có thứ tự trước/sau). Cần >= 4 lần làm và >= 6 lượt.
function trendOf(sorted) {
  if (sorted.length < 6) return null;
  const order = [];
  const byAttempt = new Map();
  for (const e of sorted) {
    const k = `${e.seq ?? ''}|${e.at}`;
    if (!byAttempt.has(k)) { byAttempt.set(k, []); order.push(k); }
    byAttempt.get(k).push(e);
  }
  if (order.length < 4) return null;
  const mid = Math.floor(order.length / 2);
  const rate = (keys) => {
    const l = keys.flatMap((k) => byAttempt.get(k));
    return l.filter((e) => e.dung).length / l.length;
  };
  const diff = rate(order.slice(mid)) - rate(order.slice(0, mid));
  if (diff >= 0.15) return 'tang';
  if (diff <= -0.15) return 'giam';
  return 'on_dinh';
}

export function buildRecommendations(events, { chuongChuaOn = [], now = Date.now() } = {}) {
  const lambda = Math.log(2) / (HALF_LIFE_DAYS * DAY);
  const weight = (at) => Math.exp(-lambda * Math.max(0, now - at));

  /* ---------- Gom theo chủ đề ---------- */
  const groups = new Map();
  for (const e of events) {
    const k = groupKey(e);
    if (!groups.has(k)) {
      groups.set(k, {
        mon_id: e.mon_id,
        tenmon: e.tenmon,
        chuong_id: e.chuong_id ?? null,
        ten_chuong: e.ten_chuong || 'Chưa phân chủ đề',
        list: [],
      });
    }
    groups.get(k).list.push(e);
  }

  const nhom = [...groups.values()].map((g) => {
    const list = [...g.list].sort(byTime);
    const n = list.length;
    const dung = list.filter((e) => e.dung).length;
    let wDung = 0;
    let wAll = 0;
    for (const e of list) {
      const w = weight(e.at);
      wAll += w;
      if (e.dung) wDung += w;
    }
    const thanhThao = wAll ? wDung / wAll : 0;
    const lanCuoi = list[n - 1].at;

    let trangThai;
    if (n < MIN_EVENTS) trangThai = 'chua_du_du_lieu';
    else if (thanhThao >= STRONG_FROM) trangThai = 'vung';
    else if (thanhThao < WEAK_BELOW) trangThai = 'yeu';
    else trangThai = 'kha';

    return {
      mon_id: g.mon_id,
      tenmon: g.tenmon,
      chuong_id: g.chuong_id,
      ten_chuong: g.ten_chuong,
      co_the_luyen: g.chuong_id !== null,
      so_luot: n,
      so_dung: dung,
      so_cau_khac_nhau: new Set(list.map((e) => e.cauhoi_id)).size,
      ti_le_dung: pct(dung / n),
      do_thanh_thao: pct(thanhThao),
      xu_huong: trendOf(list),
      lan_cuoi: new Date(lanCuoi).toISOString(),
      so_ngay_chua_on: Math.floor((now - lanCuoi) / DAY),
      trang_thai: trangThai,
      // Điểm ưu tiên: càng yếu và càng nhiều dữ liệu thì càng đáng ôn trước
      uu_tien: Math.round((1 - thanhThao) * (0.5 + 0.5 * Math.min(1, n / 10)) * 1000) / 1000,
    };
  });
  nhom.sort((a, b) => b.uu_tien - a.uu_tien);

  /* ---------- Câu hay sai (lượt gần nhất của câu đó là sai) ---------- */
  const byQ = new Map();
  for (const e of events) {
    if (!byQ.has(e.cauhoi_id)) byQ.set(e.cauhoi_id, []);
    byQ.get(e.cauhoi_id).push(e);
  }
  const cauSai = [];
  for (const list of byQ.values()) {
    list.sort(byTime);
    const last = list[list.length - 1];
    if (last.dung) continue;
    cauSai.push({
      cauhoi_id: last.cauhoi_id,
      nd: last.nd,
      do_kho: last.do_kho,
      mon_id: last.mon_id,
      tenmon: last.tenmon,
      chuong_id: last.chuong_id ?? null,
      ten_chuong: last.ten_chuong || 'Chưa phân chủ đề',
      so_lan_sai: list.filter((e) => !e.dung).length,
      so_lan_lam: list.length,
      lan_cuoi: new Date(last.at).toISOString(),
    });
  }
  cauSai.sort((a, b) => b.so_lan_sai - a.so_lan_sai || b.lan_cuoi.localeCompare(a.lan_cuoi));

  const theoMonMap = new Map();
  for (const c of cauSai) {
    const m = theoMonMap.get(c.mon_id) || { mon_id: c.mon_id, tenmon: c.tenmon, so_cau: 0 };
    m.so_cau += 1;
    theoMonMap.set(c.mon_id, m);
  }

  /* ---------- Gợi ý: mỗi chủ đề chỉ xuất hiện 1 lần, ưu tiên yếu > khá > lâu chưa ôn > chưa học ---------- */
  const goiY = [];
  const used = new Set();
  const push = (g, kind, muc_do, ly_do) => {
    const k = `${g.mon_id}:${g.chuong_id}`;
    if (used.has(k)) return;
    used.add(k);
    goiY.push({
      loai: 'chuong', id: g.chuong_id, ten: g.ten_chuong,
      mon_id: g.mon_id, tenmon: g.tenmon, kind, muc_do, ly_do,
    });
  };

  const luyenDuoc = nhom.filter((g) => g.co_the_luyen);

  luyenDuoc.filter((g) => g.trang_thai === 'yeu').slice(0, 5).forEach((g) => {
    const giam = g.xu_huong === 'giam' ? ', và đang có xu hướng giảm' : '';
    push(g, 'cung_co', g.do_thanh_thao < 40 ? 'cao' : 'trung_binh',
      `Đúng ${g.ti_le_dung}% (${g.so_dung}/${g.so_luot} lượt trả lời)${giam}.`);
  });
  luyenDuoc.filter((g) => g.trang_thai === 'kha').slice(0, 2).forEach((g) => {
    push(g, 'cung_co', 'thap',
      `Gần đạt: đúng ${g.ti_le_dung}% (${g.so_dung}/${g.so_luot}). Thêm một lượt ôn để chắc hơn.`);
  });
  luyenDuoc
    .filter((g) => ['vung', 'kha'].includes(g.trang_thai) && g.so_ngay_chua_on >= STALE_DAYS)
    .sort((a, b) => b.so_ngay_chua_on - a.so_ngay_chua_on)
    .slice(0, 2)
    .forEach((g) => push(g, 'on_lai', 'thap',
      `Đã ${g.so_ngay_chua_on} ngày chưa ôn lại — ôn nhanh để khỏi quên.`));

  const daOn = new Set(nhom.map((g) => `${g.mon_id}:${g.chuong_id}`));
  chuongChuaOn
    .filter((c) => !daOn.has(`${c.mon_id}:${c.id}`))
    .slice(0, 2)
    .forEach((c) => push(
      { mon_id: c.mon_id, tenmon: c.tenmon, chuong_id: c.id, ten_chuong: c.ten_chuong },
      'chua_hoc', 'thap', `Bạn chưa làm câu nào trong chủ đề này (${c.so_cau} câu).`
    ));

  /* ---------- Tổng quan ---------- */
  const tong = events.length;
  const dungTong = events.filter((e) => e.dung).length;
  const theoDoKho = [1, 2, 3].map((dk) => {
    const l = events.filter((e) => Number(e.do_kho) === dk);
    return { do_kho: dk, so_luot: l.length, ti_le_dung: l.length ? pct(l.filter((e) => e.dung).length / l.length) : null };
  });

  return {
    coDuLieu: tong > 0,
    tongQuan: {
      soLuotTraLoi: tong,
      tiLeDung: tong ? pct(dungTong / tong) : null,
      soChuongCanCungCo: nhom.filter((g) => g.trang_thai === 'yeu').length,
      soChuongVungVang: nhom.filter((g) => g.trang_thai === 'vung').length,
      theoDoKho,
    },
    nhom,
    goiY: goiY.slice(0, MAX_SUGGESTIONS),
    cauSai,
    cauSaiTheoMon: [...theoMonMap.values()],
  };
}

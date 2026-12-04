import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRecommendations, MIN_EVENTS } from '../utils/recommend.js';

const NOW = Date.UTC(2026, 9, 11);
const DAY = 86400000;
let qid = 0;
// Tạo `attempts` lần làm, mỗi lần gồm `perAttempt` câu với kết quả lấy từ `results[i]` (true/false)
function ev({ chuong = 1, mon = 1, daysAgo = 0, dung, seq, cauhoi_id, do_kho = 1 }) {
  return {
    cauhoi_id: cauhoi_id ?? ++qid, dung, at: NOW - daysAgo * DAY, seq,
    mon_id: mon, tenmon: `Môn ${mon}`, chuong_id: chuong, ten_chuong: chuong === null ? null : `Chương ${chuong}`,
    do_kho, nd: 'Câu hỏi',
  };
}
const many = (n, o) => Array.from({ length: n }, (_, i) => ev({ ...o, seq: o.seq ?? i + 1 }));

test('không có dữ liệu', () => {
  const r = buildRecommendations([], { now: NOW });
  assert.equal(r.coDuLieu, false);
  assert.deepEqual(r.goiY, []);
});

test('phân loại yếu / vững / chưa đủ dữ liệu', () => {
  const events = [
    ...many(6, { chuong: 1, dung: false }),
    ...many(6, { chuong: 2, dung: true }),
    ...many(MIN_EVENTS - 1, { chuong: 3, dung: false }),
  ];
  const r = buildRecommendations(events, { now: NOW });
  const st = Object.fromEntries(r.nhom.map((g) => [g.chuong_id, g.trang_thai]));
  assert.deepEqual(st, { 1: 'yeu', 2: 'vung', 3: 'chua_du_du_lieu' });
  assert.equal(r.goiY[0].id, 1);
  assert.equal(r.goiY[0].muc_do, 'cao');
  assert.ok(!r.goiY.some((g) => g.id === 3), 'chưa đủ dữ liệu thì không kết luận là yếu');
});

test('kết quả mới nặng hơn kết quả cũ', () => {
  // 5 sai cách đây 60 ngày, 5 đúng hôm nay -> độ thành thạo > tỉ lệ đúng thô (50%)
  const events = [...many(5, { dung: false, daysAgo: 60 }), ...many(5, { dung: true, seq: 99 })];
  const g = buildRecommendations(events, { now: NOW }).nhom[0];
  assert.equal(g.ti_le_dung, 50);
  assert.ok(g.do_thanh_thao > 90, `got ${g.do_thanh_thao}`);
});

test('câu sai: lượt gần nhất quyết định, hòa giây thì dùng seq', () => {
  const t = (seq, dung) => ev({ cauhoi_id: 7, dung, seq });
  // cùng thời điểm; seq 3 là lượt cuối. Cố ý đưa vào theo thứ tự đảo
  const sai = buildRecommendations([t(3, true), t(2, false), t(1, false)], { now: NOW });
  assert.equal(sai.cauSai.length, 0, 'lượt cuối đúng -> không còn là câu sai');
  const van = buildRecommendations([t(3, false), t(2, true), t(1, true)], { now: NOW });
  assert.equal(van.cauSai.length, 1);
  assert.equal(van.cauSai[0].so_lan_sai, 1);
});

test('xu hướng so theo lần làm, không theo từng câu', () => {
  // 3 lần làm, mỗi lần 1 đúng + 1 sai: không đủ 4 lần -> không kết luận
  const mixed = [];
  for (let a = 1; a <= 3; a++) mixed.push(ev({ dung: true, seq: a }), ev({ dung: false, seq: a }));
  assert.equal(buildRecommendations(mixed, { now: NOW }).nhom[0].xu_huong, null);

  // 4 lần làm: 2 lần đầu sai hết, 2 lần sau đúng hết -> tăng
  const up = [];
  for (let a = 1; a <= 4; a++) up.push(ev({ dung: a > 2, seq: a, daysAgo: 5 - a }), ev({ dung: a > 2, seq: a, daysAgo: 5 - a }));
  assert.equal(buildRecommendations(up, { now: NOW }).nhom[0].xu_huong, 'tang');
});

test('nhắc ôn lại chương vững nhưng lâu chưa làm, và gợi ý chương chưa học', () => {
  const events = many(6, { chuong: 1, dung: true, daysAgo: 40 });
  const r = buildRecommendations(events, {
    now: NOW,
    chuongChuaOn: [
      { id: 1, mon_id: 1, tenmon: 'Môn 1', ten_chuong: 'Chương 1', so_cau: 5 }, // đã học -> bỏ
      { id: 2, mon_id: 1, tenmon: 'Môn 1', ten_chuong: 'Chương 2', so_cau: 4 },
    ],
  });
  assert.deepEqual(r.goiY.map((g) => [g.id, g.kind]), [[1, 'on_lai'], [2, 'chua_hoc']]);
});

test('mỗi chương chỉ gợi ý một lần', () => {
  const events = many(6, { chuong: 1, dung: false, daysAgo: 40 }); // vừa yếu vừa lâu chưa ôn
  const r = buildRecommendations(events, { now: NOW });
  assert.equal(r.goiY.filter((g) => g.id === 1).length, 1);
  assert.equal(r.goiY[0].kind, 'cung_co');
});

test('câu chưa phân chương vẫn được thống kê nhưng không thành gợi ý luyện theo chương', () => {
  const r = buildRecommendations(many(6, { chuong: null, dung: false }), { now: NOW });
  assert.equal(r.nhom[0].co_the_luyen, false);
  assert.equal(r.nhom[0].ten_chuong, 'Chưa phân chương');
  assert.equal(r.goiY.length, 0);
  assert.equal(r.cauSai.length, 6);
});

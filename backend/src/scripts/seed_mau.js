// Dữ liệu mẫu cho CSDL mới (on_tap_trac_nghiem_rag). Chạy sau khi nạp schema_tieng_viet.sql:
//   cd backend && npm run seed
// Chạy lại an toàn: nếu đã có tài khoản mẫu thì bỏ qua.
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool } from '../config/database.js';

const q = async (sql, params = []) => (await pool.execute(sql, params))[0];

async function main() {
  // Vai trò (bảng tra cứu, an toàn khi chạy lại)
  for (const [ma, ten] of [['SINH_VIEN', 'Sinh viên'], ['GIANG_VIEN', 'Giảng viên'], ['QUAN_TRI', 'Quản trị viên']]) {
    await q('INSERT IGNORE INTO vai_tro (ma, ten) VALUES (?, ?)', [ma, ten]);
  }
  const roleId = Object.fromEntries((await q('SELECT id, ma FROM vai_tro')).map((r) => [r.ma, r.id]));

  if ((await q('SELECT 1 FROM nguoi_dung WHERE email = ?', ['an.nv@gmail.com'])).length) {
    console.log('Đã có dữ liệu mẫu, bỏ qua.');
    return;
  }

  // Người dùng (mật khẩu băm bcrypt)
  const addUser = async (role, ma, email, pw, hoTen) =>
    (await q(
      'INSERT INTO nguoi_dung (vai_tro_id, ma_nguoi_dung, email, mat_khau_ma_hoa, ho_ten) VALUES (?,?,?,?,?)',
      [roleId[role], ma, email, await bcrypt.hash(pw, 10), hoTen]
    )).insertId;
  const sv = await addUser('SINH_VIEN', 'SV001', 'an.nv@gmail.com', '123456', 'Nguyễn Văn An');
  const gv = await addUser('GIANG_VIEN', 'GV001', 'giaovien@school.edu.vn', '123456', 'Trần Thị Giảng');
  await addUser('QUAN_TRI', null, 'admin@gmail.com', '123456789', 'Quản trị viên');

  // Lớp, môn, phân công (nền tảng phân quyền: SV chỉ thấy môn của lớp mình)
  const lop = (await q("INSERT INTO lop_hoc (ma, ten, nam_hoc) VALUES ('CNTT-K21', 'Công nghệ thông tin K21', '2025-2026')")).insertId;
  await q('INSERT INTO lop_sinh_vien (lop_id, sinh_vien_id) VALUES (?, ?)', [lop, sv]);
  const mon = (await q("INSERT INTO mon_hoc (ma, ten, mo_ta) VALUES ('AI101', 'Trí tuệ nhân tạo ứng dụng', 'AI Agent và RAG')")).insertId;
  await q("INSERT INTO lop_mon_hoc (lop_id, mon_hoc_id, giang_vien_id, hoc_ky) VALUES (?,?,?, 'HK1-2025')", [lop, mon, gv]);

  // Chủ đề + câu hỏi + đáp án
  const topics = [];
  for (const [i, ten] of ['Kiến trúc RAG', 'Vector Embeddings'].entries()) {
    topics.push((await q('INSERT INTO chu_de (mon_hoc_id, ten, thu_tu) VALUES (?,?,?)', [mon, ten, i + 1])).insertId);
  }
  const bank = [
    ['RAG là viết tắt của gì?', ['Retrieval-Augmented Generation', 'Random Access Generation', 'Rapid AI Gateway', 'Recursive Agent Graph']],
    ['Thành phần nào lưu vector embedding?', ['Vector database (vd: Qdrant)', 'Bảng cache DNS', 'Hệ thống tệp log', 'Bộ định tuyến mạng']],
    ['Bước rerank trong RAG nhằm mục đích gì?', ['Sắp xếp lại đoạn truy xuất theo độ liên quan', 'Nén mô hình LLM', 'Mã hóa tài liệu', 'Xóa đoạn trùng lặp']],
    ['Embedding biểu diễn văn bản dưới dạng gì?', ['Vector số thực nhiều chiều', 'Ảnh bitmap', 'Cây nhị phân', 'Chuỗi băm SHA-256']],
    ['Độ đo thường dùng so khớp vector là gì?', ['Cosine similarity', 'Độ dài chuỗi', 'Tổng kiểm CRC', 'Hamming trên ảnh']],
  ];
  const qIds = [];
  for (const [i, [nd, opts]] of bank.entries()) {
    const id = (await q(
      `INSERT INTO cau_hoi (mon_hoc_id, chu_de_id, noi_dung, do_kho, trang_thai, nguoi_tao_id)
       VALUES (?,?,?, 'TRUNG_BINH', 'DA_DANG', ?)`,
      [mon, topics[i < 3 ? 0 : 1], nd, gv]
    )).insertId;
    qIds.push(id);
    for (const [k, text] of opts.entries()) {
      await q('INSERT INTO dap_an (cau_hoi_id, nhan, noi_dung, la_dap_an_dung, thu_tu) VALUES (?,?,?,?,?)',
        [id, 'ABCD'[k], text, k === 0 ? 1 : 0, k + 1]);
    }
  }

  // Nội dung ôn tập (2 bài đã đăng) — bài 1 sinh viên đã làm, bài 2 chưa làm => hiện ở "đề xuất"
  const nd1 = (await q("INSERT INTO noi_dung_on_tap (mon_hoc_id, chu_de_id, tieu_de, trang_thai, nguoi_tao_id) VALUES (?,?,'Ôn tập Kiến trúc RAG','DA_DANG',?)", [mon, topics[0], gv])).insertId;
  const nd2 = (await q("INSERT INTO noi_dung_on_tap (mon_hoc_id, chu_de_id, tieu_de, trang_thai, nguoi_tao_id) VALUES (?,?,'Ôn tập Vector Embeddings','DA_DANG',?)", [mon, topics[1], gv])).insertId;
  for (const [i, id] of qIds.slice(0, 3).entries()) await q('INSERT INTO noi_dung_on_tap_cau_hoi VALUES (?,?,?)', [nd1, id, i + 1]);
  for (const [i, id] of qIds.slice(3).entries()) await q('INSERT INTO noi_dung_on_tap_cau_hoi VALUES (?,?,?)', [nd2, id, i + 1]);

  // 1 lượt làm bài đã nộp + 1 hội thoại AI, để trang chủ có số liệu
  await q(
    `INSERT INTO bai_on_tap (sinh_vien_id, mon_hoc_id, chu_de_id, noi_dung_on_tap_id, trang_thai,
                             tong_so_cau, so_cau_dung, so_cau_sai, diem, nop_luc, thoi_gian_lam_giay)
     VALUES (?,?,?,?, 'DA_NOP', 3, 2, 1, 6.67, NOW(), 240)`,
    [sv, mon, topics[0], nd1]
  );
  const cht = (await q("INSERT INTO cuoc_hoi_thoai (nguoi_dung_id, mon_hoc_id, tieu_de) VALUES (?,?,'Hỏi về RAG')", [sv, mon])).insertId;
  await q("INSERT INTO tin_nhan (cuoc_hoi_thoai_id, vai_tro, noi_dung) VALUES (?, 'NGUOI_DUNG', 'RAG hoạt động thế nào?'), (?, 'TRO_LY', 'RAG truy xuất đoạn liên quan rồi đưa vào prompt cho LLM.')", [cht, cht]);

  console.log('Đã tạo dữ liệu mẫu. Đăng nhập: an.nv@gmail.com / 123456');
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => pool.end());

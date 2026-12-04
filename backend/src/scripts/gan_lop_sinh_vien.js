// Xếp sinh viên vào lớp để trang chủ / ôn tập có dữ liệu.
//   cd backend
//   node src/scripts/gan_lop_sinh_vien.js duc1@gmail.com            # xếp vào lớp đầu tiên đã có môn học
//   node src/scripts/gan_lop_sinh_vien.js duc1@gmail.com CNTT-K21   # chỉ định mã lớp
// Sinh viên tự đăng ký chưa thuộc lớp nào (lop_sinh_vien) nên chưa thấy môn / nội dung ôn tập.
import 'dotenv/config';
import { pool } from '../config/database.js';

async function main() {
  const [email, maLop] = process.argv.slice(2);
  if (!email) {
    console.log('Cách dùng: node src/scripts/gan_lop_sinh_vien.js <email_sinh_vien> [ma_lop]');
    return;
  }

  const [[sv]] = await pool.execute(
    `SELECT u.id, u.ho_ten FROM nguoi_dung u JOIN vai_tro vt ON vt.id = u.vai_tro_id
      WHERE u.email = ? AND vt.ma = 'SINH_VIEN' AND u.ngay_xoa IS NULL`,
    [email.toLowerCase()]
  );
  if (!sv) { console.log(`Không tìm thấy sinh viên có email ${email}`); return; }

  const [lops] = maLop
    ? await pool.execute('SELECT id, ma, ten FROM lop_hoc WHERE ma = ?', [maLop])
    : await pool.query(
        `SELECT l.id, l.ma, l.ten FROM lop_hoc l
          WHERE EXISTS (SELECT 1 FROM lop_mon_hoc lm WHERE lm.lop_id = l.id)
          ORDER BY l.id LIMIT 1`
      );
  if (!lops.length) {
    console.log(maLop ? `Không có lớp mã ${maLop}` : 'Chưa có lớp nào được phân công môn học (lop_mon_hoc).');
    return;
  }
  const lop = lops[0];

  const [r] = await pool.execute(
    'INSERT IGNORE INTO lop_sinh_vien (lop_id, sinh_vien_id) VALUES (?, ?)',
    [lop.id, sv.id]
  );
  const [mon] = await pool.execute(
    `SELECT mh.ten FROM lop_mon_hoc lm JOIN mon_hoc mh ON mh.id = lm.mon_hoc_id WHERE lm.lop_id = ?`,
    [lop.id]
  );
  console.log(`${r.affectedRows ? 'Đã xếp' : 'Đã thuộc lớp'} ${sv.ho_ten} (${email}) -> ${lop.ma} · ${lop.ten}`);
  console.log(`Môn học: ${mon.map((m) => m.ten).join(', ') || '(lớp chưa có môn)'}`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => pool.end());

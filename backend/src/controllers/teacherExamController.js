import { pool } from '../db.js';

// Giảng viên tạo BÀI ÔN TẬP — CSDL mới (on_tap_trac_nghiem_rag):
//   "đề" = noi_dung_on_tap + noi_dung_on_tap_cau_hoi (sinh viên thấy khi trang_thai = 'DA_DANG').
//   "chương" của giao diện cũ = chu_de.
// Giảng viên chỉ thao tác trên môn mình dạy (lop_mon_hoc.giang_vien_id); quản trị viên thao tác mọi môn.
// Đề thi chính thức (mã đề, thời gian, mật khẩu, hoán vị mã đề) không còn trong schema mới.
const DO_KHO_TEN = { 1: 'de', 2: 'tb', 3: 'kho' };
const DO_KHO_ENUM = { 1: 'DE', 2: 'TRUNG_BINH', 3: 'KHO' };
const DO_KHO_SO = `ELT(FIELD(q.do_kho, 'DE', 'TRUNG_BINH', 'KHO'), 1, 2, 3)`;
const KY_TU = ['A', 'B', 'C', 'D', 'E', 'F'];
const MAX_SO_CAU = 100; // khớp LIMIT 100 khi sinh viên nạp câu hỏi để làm bài

// Câu đưa vào bài ôn tập: đã đăng, công khai, chưa xoá, có nội dung, >= 2 đáp án, có đáp án đúng
const VALID_Q = `q.ngay_xoa IS NULL AND q.trang_thai = 'DA_DANG' AND q.pham_vi = 'CONG_KHAI'
  AND TRIM(q.noi_dung) <> ''
  AND (SELECT COUNT(*) FROM dap_an a WHERE a.cau_hoi_id = q.id) >= 2
  AND EXISTS (SELECT 1 FROM dap_an a WHERE a.cau_hoi_id = q.id AND a.la_dap_an_dung = 1)`;

const MON_GV = '(SELECT mon_hoc_id FROM lop_mon_hoc WHERE giang_vien_id = ?)';
// Đề do sinh viên tự tạo cũng nằm trong noi_dung_on_tap (nguoi_tao_id = sinh viên): giảng viên không thấy / không đăng được
const KHONG_PHAI_DE_SV = `NOT EXISTS (SELECT 1 FROM nguoi_dung u JOIN vai_tro vt ON vt.id = u.vai_tro_id
                                      WHERE u.id = nd.nguoi_tao_id AND vt.ma = 'SINH_VIEN')`;
const isAdmin = (req) => req.user.role === 'admin';
const toInt = (v) => (Number.isInteger(Number(v)) && v !== '' && v !== null ? Number(v) : null);

// Điều kiện giới hạn môn theo vai trò: [sql, params]
function monScope(req, col) {
  return isAdmin(req) ? ['1 = 1', []] : [`${col} IN ${MON_GV}`, [req.user.id]];
}

async function monAllowed(conn, req, monId) {
  const [rows] = isAdmin(req)
    ? await conn.query("SELECT id FROM mon_hoc WHERE id = ? AND trang_thai = 'HOAT_DONG'", [monId])
    : await conn.query(
      `SELECT mh.id FROM mon_hoc mh JOIN lop_mon_hoc lm ON lm.mon_hoc_id = mh.id
        WHERE mh.id = ? AND lm.giang_vien_id = ? LIMIT 1`, [monId, req.user.id]);
  return rows.length > 0;
}

// GET /api/giaovien/meta — môn được phép, chủ đề (chương) và số câu theo độ khó trong ngân hàng
export async function meta(req, res, next) {
  try {
    const [sqlMon, pMon] = monScope(req, 'mh.id');
    const [mon] = await pool.query(
      `SELECT mh.id, mh.ten AS tenmon FROM mon_hoc mh
        WHERE mh.trang_thai = 'HOAT_DONG' AND ${sqlMon} ORDER BY mh.id`, pMon
    );
    const [sqlCd, pCd] = monScope(req, 'c.mon_hoc_id');
    const [chuong] = await pool.query(
      `SELECT c.id, c.mon_hoc_id AS mon_id, c.ten AS ten_chuong,
              COUNT(q.id) AS so_cau,
              COALESCE(SUM(q.do_kho = 'DE'), 0) AS so_de,
              COALESCE(SUM(q.do_kho = 'TRUNG_BINH'), 0) AS so_tb,
              COALESCE(SUM(q.do_kho = 'KHO'), 0) AS so_kho
         FROM chu_de c
         LEFT JOIN cau_hoi q ON q.chu_de_id = c.id AND ${VALID_Q}
        WHERE ${sqlCd}
        GROUP BY c.id, c.mon_hoc_id, c.ten, c.thu_tu ORDER BY c.mon_hoc_id, c.thu_tu, c.id`, pCd
    );
    res.json({ mon, chuong });
  } catch (err) {
    next(err);
  }
}

// GET /api/giaovien/cauhoi?mon_id=&chuong_id=&do_kho=&q=&limit=  — chọn tay từng câu
export async function listQuestions(req, res, next) {
  try {
    const [sqlMon, pMon] = monScope(req, 'q.mon_hoc_id');
    const where = [VALID_Q, sqlMon];
    const params = [...pMon];
    const monId = toInt(req.query.mon_id);
    const chuongId = toInt(req.query.chuong_id);
    const doKho = toInt(req.query.do_kho);
    if (monId) { where.push('q.mon_hoc_id = ?'); params.push(monId); }
    if (chuongId) { where.push('q.chu_de_id = ?'); params.push(chuongId); }
    if (DO_KHO_ENUM[doKho]) { where.push('q.do_kho = ?'); params.push(DO_KHO_ENUM[doKho]); }
    if (req.query.q) { where.push('q.noi_dung LIKE ?'); params.push(`%${String(req.query.q).slice(0, 100)}%`); }
    const limit = Math.min(toInt(req.query.limit) || 200, 500);

    const [rows] = await pool.query(
      `SELECT q.id, q.noi_dung AS nd, ${DO_KHO_SO} AS do_kho, q.chu_de_id AS chuong_id, q.mon_hoc_id AS mon_id
         FROM cau_hoi q
        WHERE ${where.join(' AND ')} ORDER BY q.id DESC LIMIT ?`,
      [...params, limit]
    );
    res.json({ questions: rows });
  } catch (err) {
    next(err);
  }
}

// Lấy ngẫu nhiên n câu theo bộ lọc; trả về mảng id
async function pickRandom(conn, { monId, chuongIds, doKho, n, exclude }) {
  if (n <= 0) return [];
  const where = ['q.mon_hoc_id = ?', VALID_Q];
  const params = [monId];
  if (chuongIds?.length) { where.push('q.chu_de_id IN (?)'); params.push(chuongIds); }
  if (doKho) { where.push('q.do_kho = ?'); params.push(DO_KHO_ENUM[doKho]); }
  if (exclude.length) { where.push('q.id NOT IN (?)'); params.push(exclude); }
  const [rows] = await conn.query(
    `SELECT q.id FROM cau_hoi q WHERE ${where.join(' AND ')} ORDER BY RAND() LIMIT ?`,
    [...params, n]
  );
  return rows.map((r) => r.id);
}

// POST /api/giaovien/de   — tạo bài ôn tập
// body: { ten_de, mon_id, mo_ta, trang_thai (true = đăng ngay),
//         mode: 'random' | 'manual',
//         random:  { so_cau, chuong_ids?: [], phan_bo?: { de, tb, kho } },
//         manual:  { cauhoi_ids: [] } }
export async function createExam(req, res, next) {
  const b = req.body || {};
  const tenDe = String(b.ten_de ?? '').trim().slice(0, 200); // noi_dung_on_tap.tieu_de VARCHAR(200)
  const monId = toInt(b.mon_id);

  if (!tenDe) return res.status(400).json({ message: 'Vui lòng nhập tên bài ôn tập' });
  if (!monId) return res.status(400).json({ message: 'Vui lòng chọn môn học' });

  const conn = await pool.getConnection();
  try {
    if (!(await monAllowed(conn, req, monId))) {
      return res.status(403).json({ message: 'Bạn không được phân công dạy môn này' });
    }

    let ids = [];
    let chuDeId = null;
    if (b.mode === 'manual') {
      const want = [...new Set((b.manual?.cauhoi_ids || []).map(Number).filter(Number.isInteger))];
      if (!want.length) return res.status(400).json({ message: 'Chưa chọn câu hỏi nào' });
      if (want.length > MAX_SO_CAU) return res.status(400).json({ message: `Mỗi bài tối đa ${MAX_SO_CAU} câu` });
      const [ok] = await conn.query(
        `SELECT q.id, q.chu_de_id FROM cau_hoi q WHERE q.mon_hoc_id = ? AND q.id IN (?) AND ${VALID_Q}`, [monId, want]
      );
      const okMap = new Map(ok.map((r) => [r.id, r.chu_de_id]));
      ids = want.filter((id) => okMap.has(id)); // giữ đúng thứ tự giảng viên chọn
      if (ids.length !== want.length) {
        return res.status(400).json({ message: 'Có câu hỏi không thuộc môn đã chọn hoặc chưa đủ điều kiện (đã đăng, công khai, có đáp án đúng)' });
      }
      const topics = new Set(ids.map((id) => okMap.get(id)));
      if (topics.size === 1) chuDeId = [...topics][0]; // cùng 1 chủ đề thì gắn luôn cho bài
    } else {
      const r = b.random || {};
      const soCau = toInt(r.so_cau);
      if (!soCau || soCau < 1 || soCau > MAX_SO_CAU) {
        return res.status(400).json({ message: `Số câu phải từ 1 đến ${MAX_SO_CAU}` });
      }
      const chuongIds = (r.chuong_ids || []).map(Number).filter(Number.isInteger);
      if (chuongIds.length === 1) chuDeId = chuongIds[0];

      if (r.phan_bo) {
        // Phân bổ theo độ khó: tổng phải bằng số câu
        const pb = { de: toInt(r.phan_bo.de) || 0, tb: toInt(r.phan_bo.tb) || 0, kho: toInt(r.phan_bo.kho) || 0 };
        if (pb.de + pb.tb + pb.kho !== soCau) {
          return res.status(400).json({ message: `Dễ + Trung bình + Khó phải bằng ${soCau} câu` });
        }
        for (const [k, level] of [['de', 1], ['tb', 2], ['kho', 3]]) {
          const got = await pickRandom(conn, { monId, chuongIds, doKho: level, n: pb[k], exclude: ids });
          if (got.length < pb[k]) {
            return res.status(400).json({
              message: `Ngân hàng chỉ có ${got.length} câu mức "${DO_KHO_TEN[level]}" (cần ${pb[k]}). Hãy nhập thêm câu hỏi.`,
            });
          }
          ids.push(...got);
        }
      } else {
        ids = await pickRandom(conn, { monId, chuongIds, n: soCau, exclude: [] });
        if (ids.length < soCau) {
          return res.status(400).json({
            message: `Ngân hàng chỉ có ${ids.length} câu phù hợp (cần ${soCau}). Hãy nhập thêm câu hỏi hoặc giảm số câu.`,
          });
        }
      }
    }

    await conn.beginTransaction();
    const [ins] = await conn.query(
      `INSERT INTO noi_dung_on_tap (mon_hoc_id, chu_de_id, tieu_de, noi_dung, trang_thai, nguoi_tao_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [monId, chuDeId, tenDe, b.mo_ta ? String(b.mo_ta).slice(0, 2000) : null,
        b.trang_thai ? 'DA_DANG' : 'NHAP', req.user.id]
    );
    await conn.query(
      'INSERT INTO noi_dung_on_tap_cau_hoi (noi_dung_on_tap_id, cau_hoi_id, thu_tu) VALUES ?',
      [ids.map((id, i) => [ins.insertId, id, i + 1])]
    );
    await conn.commit();

    res.status(201).json({ id: ins.insertId, ten_de: tenDe, so_cau: ids.length });
  } catch (err) {
    await conn.rollback().catch(() => {});
    next(err);
  } finally {
    conn.release();
  }
}

// GET /api/giaovien/de — bài ôn tập của các môn được phép (hoặc do chính mình tạo)
export async function listExams(req, res, next) {
  try {
    const scope = isAdmin(req)
      ? ['1 = 1', []]
      : [`(nd.nguoi_tao_id = ? OR nd.mon_hoc_id IN ${MON_GV})`, [req.user.id, req.user.id]];
    const [rows] = await pool.query(
      `SELECT nd.id, nd.tieu_de AS ten_de, (nd.trang_thai = 'DA_DANG') AS trang_thai,
              nd.ngay_tao AS created_at, mh.ten AS tenmon,
              (SELECT COUNT(*) FROM noi_dung_on_tap_cau_hoi x WHERE x.noi_dung_on_tap_id = nd.id) AS so_cau
         FROM noi_dung_on_tap nd JOIN mon_hoc mh ON mh.id = nd.mon_hoc_id
        WHERE nd.ngay_xoa IS NULL AND ${KHONG_PHAI_DE_SV} AND ${scope[0]}
        ORDER BY nd.id DESC LIMIT 200`,
      scope[1]
    );
    res.json({ exams: rows });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/giaovien/de/:id/trang-thai  body: { trang_thai: 0|1 } — đăng / gỡ (về nháp)
export async function setExamStatus(req, res, next) {
  try {
    const id = toInt(req.params.id);
    if (!id) return res.status(400).json({ message: 'Tham số không hợp lệ' });
    const scope = isAdmin(req)
      ? ['1 = 1', []]
      : [`(nd.nguoi_tao_id = ? OR nd.mon_hoc_id IN ${MON_GV})`, [req.user.id, req.user.id]];
    const [r] = await pool.query(
      `UPDATE noi_dung_on_tap nd SET nd.trang_thai = ?
        WHERE nd.id = ? AND nd.ngay_xoa IS NULL AND ${KHONG_PHAI_DE_SV} AND ${scope[0]}`,
      [req.body?.trang_thai ? 'DA_DANG' : 'NHAP', id, ...scope[1]]
    );
    if (!r.affectedRows) return res.status(404).json({ message: 'Không tìm thấy bài ôn tập' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

// POST /api/giaovien/cauhoi/import — nhập hàng loạt câu hỏi (vd từ file Excel/CSV chuẩn bị bên ngoài)
// body: { mon_id, chuong_id?, rows: [{ nd, do_kho, giai_thich?, dapan: ['A..','B..'], dung: 'A' }] }
// Câu nhập vào được đăng công khai ngay (DA_DANG / CONG_KHAI) để đưa được vào bài ôn tập.
export async function importQuestions(req, res, next) {
  const monId = toInt(req.body?.mon_id);
  const chuongId = toInt(req.body?.chuong_id);
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (!monId) return res.status(400).json({ message: 'Vui lòng chọn môn học' });
  if (!rows.length) return res.status(400).json({ message: 'Không có câu hỏi nào để nhập' });
  if (rows.length > 500) return res.status(400).json({ message: 'Mỗi lần nhập tối đa 500 câu' });

  // Kiểm tra toàn bộ trước, báo lỗi theo số dòng
  const errors = [];
  const clean = rows.map((r, i) => {
    const nd = String(r.nd ?? '').trim();
    const dapan = (r.dapan || []).map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, KY_TU.length);
    const dung = String(r.dung ?? '').trim().toUpperCase();
    const dungIdx = KY_TU.indexOf(dung);
    const doKho = [1, 2, 3].includes(Number(r.do_kho)) ? Number(r.do_kho) : 1;
    if (!nd) errors.push(`Dòng ${i + 1}: thiếu nội dung câu hỏi`);
    else if (nd.length > 255) errors.push(`Dòng ${i + 1}: câu hỏi dài quá 255 ký tự`);
    if (dapan.length < 2) errors.push(`Dòng ${i + 1}: cần ít nhất 2 đáp án`);
    else if (dapan.some((x) => x.length > 255)) errors.push(`Dòng ${i + 1}: đáp án dài quá 255 ký tự`);
    if (dungIdx < 0 || dungIdx >= dapan.length) errors.push(`Dòng ${i + 1}: đáp án đúng "${dung}" không hợp lệ`);
    return { nd, dapan, dungIdx, doKho, giaiThich: r.giai_thich ? String(r.giai_thich).slice(0, 2000) : null };
  });
  if (errors.length) return res.status(400).json({ message: errors.slice(0, 10).join('\n'), errors });

  const conn = await pool.getConnection();
  try {
    if (!(await monAllowed(conn, req, monId))) {
      return res.status(403).json({ message: 'Môn học không tồn tại hoặc bạn không được phân công dạy môn này' });
    }
    if (chuongId) {
      const [c] = await conn.query('SELECT id FROM chu_de WHERE id = ? AND mon_hoc_id = ?', [chuongId, monId]);
      if (!c.length) return res.status(400).json({ message: 'Chủ đề không thuộc môn đã chọn' });
    }

    await conn.beginTransaction();
    for (const q of clean) {
      const [ins] = await conn.query(
        `INSERT INTO cau_hoi
           (mon_hoc_id, chu_de_id, noi_dung, giai_thich, do_kho, nguon_goc, trang_thai, pham_vi, nguoi_tao_id)
         VALUES (?, ?, ?, ?, ?, 'THU_CONG', 'DA_DANG', 'CONG_KHAI', ?)`,
        [monId, chuongId, q.nd, q.giaiThich, DO_KHO_ENUM[q.doKho], req.user.id]
      );
      await conn.query(
        'INSERT INTO dap_an (cau_hoi_id, nhan, noi_dung, la_dap_an_dung, thu_tu) VALUES ?',
        [q.dapan.map((t, i) => [ins.insertId, KY_TU[i], t, i === q.dungIdx ? 1 : 0, i + 1])]
      );
    }
    await conn.commit();
    res.status(201).json({ imported: clean.length });
  } catch (err) {
    await conn.rollback().catch(() => {});
    next(err);
  } finally {
    conn.release();
  }
}

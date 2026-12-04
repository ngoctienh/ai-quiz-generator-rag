// Phân tích văn bản dán vào thành danh sách câu hỏi trắc nghiệm (chức năng "Nhập nhanh").
//
// Định dạng được hiểu:
//   Câu 1: Giao thức nào hoạt động ở tầng vận chuyển?     (hoặc "1." / "1)" / dòng trống ngăn cách)
//   A. IP
//   B. TCP
//   *C. HTTP                                              (đáp án đúng đánh dấu bằng dấu * ở đầu/cuối)
//   D. ARP
//   Đáp án: B                                             (hoặc ghi dòng "Đáp án: B" thay cho dấu *)
//   Giải thích: TCP nằm ở tầng 4                          (không bắt buộc)
//   Độ khó: dễ | trung bình | khó                         (không bắt buộc)
//
// Kết quả: [{ nd, do_kho, giai_thich, dapan:[{ndda,la_dung}], errors:[...], ok, line }]

export const SAMPLE_TEXT = `Câu 1: Giao thức nào hoạt động ở tầng vận chuyển?
A. IP
*B. TCP
C. HTTP
D. ARP
Giải thích: TCP và UDP nằm ở tầng vận chuyển (tầng 4).
Độ khó: dễ

Câu 2: Địa chỉ IPv4 gồm bao nhiêu bit?
A. 16
B. 32
C. 64
D. 128
Đáp án: B`;

const Q_START = [
  /^(?:câu(?:\s*hỏi)?|question|q)\s*(\d+)\s*[.:)\-–]\s*(.*)$/iu,
  /^(\d+)\s*[.:)]\s+(.*)$/u,
];
const OPT = /^(\*)?\s*([A-Fa-f])\s*[.)\]:]\s*(.*?)\s*(\*)?$/u;
const META_ANS = /^(?:đáp\s*án(?:\s*đúng)?|dap\s*an|answer|đ\/a)\s*[:：]\s*([A-Fa-f])\b/iu;
const META_EXP = /^(?:giải\s*thích|giai\s*thich|explanation)\s*[:：]\s*(.*)$/iu;
const META_LVL = /^(?:độ\s*khó|do\s*kho|level)\s*[:：]\s*(.*)$/iu;

const parseLevel = (t, fallback) => {
  const v = t.trim().toLowerCase();
  if (/^(dễ|de|easy|1)$/.test(v)) return 1;
  if (/^(trung\s*bình|trung binh|tb|medium|2)$/.test(v)) return 2;
  if (/^(khó|kho|hard|3)$/.test(v)) return 3;
  return fallback;
};

const matchStart = (line) => {
  for (const re of Q_START) {
    const m = line.match(re);
    if (m) return m[m.length - 1];
  }
  return null;
};

export function parseQuestions(text, { defaultDoKho = 1, maxLen = 255, maxOpts = 6 } = {}) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const blocks = [];
  let cur = null;
  let sawBlank = false;

  const open = (line, firstText) => {
    cur = { line, nd: firstText || '', opts: [], explain: '', level: null, ansLetter: null, hasQ: !!firstText };
    blocks.push(cur);
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    const lineNo = idx + 1;
    if (!line) { sawBlank = true; return; }

    const start = matchStart(line);
    const opt = line.match(OPT);
    const mAns = line.match(META_ANS);
    const mExp = line.match(META_EXP);
    const mLvl = line.match(META_LVL);

    // Mở câu mới: dòng "Câu N:" / "N." (không phải đáp án), hoặc dòng thường sau dòng trống khi câu trước đã có đáp án
    if (start !== null) {
      open(lineNo, start);
      sawBlank = false;
      return;
    }
    if (!cur || (sawBlank && cur.opts.length && !opt && !mAns && !mExp && !mLvl)) {
      open(lineNo, line);
      sawBlank = false;
      return;
    }
    sawBlank = false;

    if (mAns) { cur.ansLetter = mAns[1].toUpperCase(); return; }
    if (mExp) { cur.explain = mExp[1].trim(); return; }
    if (mLvl) { cur.level = parseLevel(mLvl[1], null); return; }
    if (opt && opt[3]) {
      cur.opts.push({ key: opt[2].toUpperCase(), ndda: opt[3].trim(), star: !!(opt[1] || opt[4]) });
      return;
    }
    // Dòng tiếp nối: thuộc nội dung câu (khi chưa có đáp án) hoặc đáp án gần nhất (khi bị xuống dòng)
    if (!cur.opts.length) cur.nd = `${cur.nd} ${line}`.trim();
    else cur.opts[cur.opts.length - 1].ndda += ` ${line}`;
  });

  return blocks.map((b) => {
    const errors = [];
    let dapan = b.opts.map((o) => ({ ndda: o.ndda, la_dung: o.star }));
    if (b.ansLetter) {
      const i = b.opts.findIndex((o) => o.key === b.ansLetter);
      if (i === -1) errors.push(`Đáp án "${b.ansLetter}" không có trong danh sách đáp án`);
      else dapan = dapan.map((d, j) => ({ ...d, la_dung: j === i }));
    }
    const nd = b.nd.trim();
    if (!nd) errors.push('Thiếu nội dung câu hỏi');
    else if (nd.length > maxLen) errors.push(`Nội dung dài quá ${maxLen} ký tự`);
    if (dapan.length < 2) errors.push('Cần ít nhất 2 đáp án (A., B., …)');
    if (dapan.length > maxOpts) errors.push(`Tối đa ${maxOpts} đáp án`);
    if (dapan.some((d) => d.ndda.length > maxLen)) errors.push(`Có đáp án dài quá ${maxLen} ký tự`);
    const lower = dapan.map((d) => d.ndda.toLowerCase());
    if (new Set(lower).size !== lower.length) errors.push('Có đáp án trùng nhau');
    const nDung = dapan.filter((d) => d.la_dung).length;
    if (nDung === 0) errors.push('Chưa đánh dấu đáp án đúng (thêm * hoặc dòng "Đáp án: B")');
    if (nDung > 1) errors.push('Có nhiều hơn 1 đáp án đúng');
    if (b.explain.length > 1000) errors.push('Giải thích dài quá 1000 ký tự');

    return {
      line: b.line,
      nd,
      do_kho: b.level || defaultDoKho,
      giai_thich: b.explain,
      dapan,
      errors,
      ok: errors.length === 0,
    };
  });
}

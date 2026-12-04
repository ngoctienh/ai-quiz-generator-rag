// Chặn dò mật khẩu: tối đa MAX lần sai / WINDOW cho mỗi cặp IP + email.
// Lưu trong RAM (đủ cho 1 server; nhiều server thì chuyển sang Redis).
const MAX = 8;
const WINDOW = 15 * 60 * 1000;
const hits = new Map(); // key -> { count, first }

const expired = (h) => Date.now() - h.first > WINDOW;

export const loginLimiter = {
  // Trả về số ms còn phải chờ (0 = được phép thử)
  check(key) {
    const h = hits.get(key);
    if (!h) return 0;
    if (expired(h)) {
      hits.delete(key);
      return 0;
    }
    return h.count >= MAX ? WINDOW - (Date.now() - h.first) : 0;
  },
  fail(key) {
    const h = hits.get(key);
    if (!h || expired(h)) hits.set(key, { count: 1, first: Date.now() });
    else h.count += 1;
  },
  reset(key) {
    hits.delete(key);
  },
};

// Dọn các khoá đã hết hạn để không phình bộ nhớ
setInterval(() => {
  for (const [k, h] of hits) if (expired(h)) hits.delete(k);
}, WINDOW).unref();

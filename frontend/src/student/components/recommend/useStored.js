import { useCallback, useState } from 'react';

// useState nhưng tự lưu vào localStorage (bọc try/catch: chế độ riêng tư có thể chặn)
export function useStored(key, initial) {
  const [val, setVal] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initial : JSON.parse(raw);
    } catch {
      return initial;
    }
  });
  const set = useCallback((next) => {
    setVal((prev) => {
      const v = typeof next === 'function' ? next(prev) : next;
      try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* bỏ qua */ }
      return v;
    });
  }, [key]);
  return [val, set];
}

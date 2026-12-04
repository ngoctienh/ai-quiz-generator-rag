import { one } from '../db.js';

export const ROLE = { STUDENT: 'SINH_VIEN', TEACHER: 'GIANG_VIEN', ADMIN: 'QUAN_TRI' };

const cache = new Map();

/** id của vai_tro theo mã (cache trong bộ nhớ). */
export async function roleId(ma) {
  if (!cache.has(ma)) {
    const row = await one('SELECT id FROM vai_tro WHERE ma = ?', [ma]);
    if (!row) throw new Error(`Thiếu vai_tro '${ma}' trong CSDL — hãy chạy "npm run seed"`);
    cache.set(ma, row.id);
  }
  return cache.get(ma);
}

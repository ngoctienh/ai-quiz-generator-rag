import { z } from 'zod';

export const pageQuery = {
  page: z.coerce.number().int().min(0).default(0),
  size: z.coerce.number().int().min(1).max(200).default(20),
};

export const boolQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

export const idParams = z.object({ id: z.coerce.number().int().positive() });

export function pageResult(items, total, page, size) {
  return { items, page, size, totalElements: total, totalPages: Math.ceil(total / size) };
}

/** Chuỗi dùng cho LIKE, đã escape % _ \ */
export const like = (s) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;

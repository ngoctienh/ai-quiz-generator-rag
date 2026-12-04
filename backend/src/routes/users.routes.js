import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import * as users from '../services/userService.js';
import { ROLE } from '../services/roles.js';
import { ctxOf } from '../utils/audit.js';
import { boolQuery, idParams, pageQuery } from '../utils/pagination.js';

const normalizedEmail = z.string().trim().toLowerCase().email().max(150);
const phone = z.string().trim().max(20).nullable();

const listQuery = z.object({
  ...pageQuery,
  q: z.string().trim().max(100).default(''),
  trangThai: z.enum(['HOAT_DONG', 'BI_KHOA']).optional(),
  daXoa: boolQuery.default('false'),
  sort: z.enum(['maNguoiDung', 'hoTen', 'email', 'ngayTao']).default('maNguoiDung'),
  dir: z.enum(['asc', 'desc']).default('asc'),
});

const createBody = z.object({
  maNguoiDung: z.string().trim().toUpperCase().min(1).max(20),
  email: normalizedEmail,
  hoTen: z.string().trim().min(1).max(100),
  soDienThoai: phone.optional(),
  anhDaiDien: z.string().trim().max(255).nullable().optional(),
  matKhau: z.string().min(8).max(72).optional(), // bỏ trống -> hệ thống sinh mật khẩu tạm
  lopIds: z.array(z.number().int().positive()).max(20).optional(), // chỉ dùng cho sinh viên
});

const updateBody = z.object({
  email: normalizedEmail.optional(),
  hoTen: z.string().trim().min(1).max(100).optional(),
  soDienThoai: phone.optional(),
  anhDaiDien: z.string().trim().max(255).nullable().optional(),
  trangThai: z.enum(['HOAT_DONG', 'BI_KHOA']).optional(),
  lopIds: z.array(z.number().int().positive()).max(20).optional(),
  matKhau: z.string().min(8).max(72).optional(), // admin đặt lại mật khẩu mới; bỏ trống -> giữ nguyên
});

/** Dùng chung cho sinh viên và giảng viên, khác nhau ở mã vai trò. */
function buildUserRouter(roleMa) {
  const router = Router();

  router.get('/', validate({ query: listQuery }), async (req, res) => {
    res.json(await users.listUsers(roleMa, req.valid.query));
  });

  router.post('/', validate({ body: createBody }), async (req, res) => {
    res.status(201).json(await users.createUser(roleMa, req.valid.body, ctxOf(req)));
  });

  router.get('/:id', validate({ params: idParams }), async (req, res) => {
    res.json(await users.getUser(roleMa, req.valid.params.id));
  });

  router.put('/:id', validate({ params: idParams, body: updateBody }), async (req, res) => {
    res.json(await users.updateUser(roleMa, req.valid.params.id, req.valid.body, ctxOf(req)));
  });

  router.delete('/:id', validate({ params: idParams }), async (req, res) => {
    await users.removeUser(roleMa, req.valid.params.id, ctxOf(req));
    res.status(204).end();
  });

  router.post('/:id/restore', validate({ params: idParams }), async (req, res) => {
    res.json(await users.restoreUser(roleMa, req.valid.params.id, ctxOf(req)));
  });

  router.post('/:id/reset-password', validate({ params: idParams }), async (req, res) => {
    res.json(await users.resetPassword(roleMa, req.valid.params.id, ctxOf(req)));
  });

  return router;
}

export const studentRoutes = buildUserRouter(ROLE.STUDENT);
export const teacherRoutes = buildUserRouter(ROLE.TEACHER);

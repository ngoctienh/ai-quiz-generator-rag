import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { authenticate } from '../middleware/Auth.js';
import { validate } from '../middleware/validate.js';
import * as auth from '../services/authService.js';

const router = Router();
const meta = (req) => ({ ip: req.ip, userAgent: req.get('user-agent') });

// Chống dò mật khẩu: chỉ đếm các lần đăng nhập thất bại
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.env === 'test',
  message: { status: 429, error: 'Too Many Requests', message: 'Thử đăng nhập quá nhiều lần, vui lòng thử lại sau' },
});

const loginBody = z.object({
  identifier: z.string().trim().min(1).max(150),
  password: z.string().min(1).max(200),
});

const registerBody = z.object({
  fullname: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(72),
  code: z.string().trim().nullable().optional(),
  role: z.literal('sinhvien').default('sinhvien'),
});

const refreshBody = z.object({ refreshToken: z.string().min(20).max(200) });
const changePasswordBody = z.object({
  matKhauHienTai: z.string().min(1).max(200),
  matKhauMoi: z.string().min(8).max(72),
});

router.post('/login', loginLimiter, validate({ body: loginBody }), async (req, res) => {
  res.json(await auth.login(req.valid.body, meta(req)));
});

router.post('/refresh', validate({ body: refreshBody }), async (req, res) => {
  res.json(await auth.refresh(req.valid.body.refreshToken, meta(req)));
});

router.post(
  '/register',
  validate({ body: registerBody }),
  async (req, res) => {
    const result = await auth.register(
      req.valid.body,
      meta(req),
    );

    res.status(201).json(result);
  },
);

router.post('/logout', validate({ body: refreshBody }), async (req, res) => {
  await auth.logout(req.valid.body.refreshToken);
  res.status(204).end();
});

router.get('/me', authenticate, async (req, res) => {
  res.json(await auth.me(req.user.id));
});

router.patch('/me', authenticate, async (req, res) => {
  res.json({ user: await auth.updateProfile(req.user.id, req.body) });
});

router.post('/change-password', authenticate, validate({ body: changePasswordBody }), async (req, res) => {
  await auth.changePassword(req.user.id, req.valid.body);
  res.status(204).end();
});

export default router;

import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import * as service from './auth.service.js';

export const authRouter = Router();

authRouter.post('/login', asyncHandler(async (req, res) => {
  res.json(await service.login(req.body, {
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip
  }));
}));

authRouter.post('/logout', authenticate, asyncHandler(async (req, res) => {
  res.json(await service.logout(req.user, { ipAddress: req.ip }));
}));

authRouter.post('/forgot-password', asyncHandler(async (req, res) => {
  res.json(await service.forgotPassword(req.body));
}));

authRouter.post('/reset-password', asyncHandler(async (req, res) => {
  res.json(await service.resetPassword(req.body));
}));

authRouter.get('/me', authenticate, asyncHandler(async (req, res) => {
  res.json({ user: await service.profile(req.user) });
}));

authRouter.patch('/me', authenticate, asyncHandler(async (req, res) => {
  res.json({ user: await service.updateProfile(req.user, req.body) });
}));

authRouter.post('/change-password', authenticate, asyncHandler(async (req, res) => {
  res.json(await service.changePassword(req.user, req.body));
}));

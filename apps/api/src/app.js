import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { learningRouter } from './modules/learning/learning.routes.js';
import { managementRouter } from './modules/management/management.routes.js';

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
const configuredOrigins = env.WEB_ORIGIN.split(',').map((item) => item.trim());
app.use(cors({
  origin(origin, callback) {
    const isLocalDevelopmentOrigin = env.NODE_ENV !== 'production'
      && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || '');
    callback(null, !origin || configuredOrigins.includes(origin) || isLocalDevelopmentOrigin);
  },
  credentials: false
}));
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false }), authRouter);
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'edusmart-api' }));
app.use('/api/learning', learningRouter);
app.use('/api/manage', managementRouter);
app.use((_req, res) => res.status(404).json({ error: 'Khong tim thay API.' }));
app.use(errorHandler);

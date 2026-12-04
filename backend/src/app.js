import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { pool } from './db.js';
import { authenticate, requireRole } from './middleware/Auth.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import adminRoutes from './routes/admin.routes.js';
import authRoutes from './routes/authRoutes.js';
import { ROLE } from './services/roles.js';

import publicRoutes from './routes/publicRoutes.js';
import studentRoutes from './routes/studentRoutes.js';
import practiceExamRoutes from './routes/practiceExamRoutes.js';
import examRoutes from './routes/examRoutes.js';
import studentExamRoutes from './routes/studentExamRoutes.js';
import recommendationRoutes from './routes/recommendationRoutes.js';
import teacherRoutes from './routes/teacherRoutes.js';
import geminiRagRoutes from './routes/geminiRag.routes.js';
import teacherResultRoutes from './routes/teacherResultRoutes.js';
import { runMigrations } from './models/migrations.js';
import { learningRouter } from './modules/learning/learning.routes.js';
import { managementRouter } from './modules/management/management.routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  if (process.env.TRUST_PROXY) {
    app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
  }

  app.use(helmet());
  app.use(cors({
    origin: config.cors,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 3600,
  }));
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'db_unavailable' });
    }
  });

  app.use('/api/public', publicRoutes);
  app.use('/api/auth', authRoutes);

  app.use('/api/student/exams', examRoutes);
  app.use('/api/student/de-on-tap', studentExamRoutes);
  app.use('/api/student/goi-y-on-tap', recommendationRoutes);
  app.use('/api/student', studentRoutes);
  app.use('/api/student', practiceExamRoutes);

  app.use('/api/giaovien/ket-qua-sinh-vien', teacherResultRoutes);
  app.use('/api/giaovien', teacherRoutes);
  app.use('/api/learning', learningRouter);
  app.use('/api/ai', geminiRagRoutes);
  app.use('/api/manage', managementRouter);

  app.use('/api/admin', authenticate, requireRole(ROLE.ADMIN), adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

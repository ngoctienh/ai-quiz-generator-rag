import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { getDashboard } from '../services/dashboardService.js';
import { listAuditLogs } from '../services/auditLogService.js';
import { pageQuery } from '../utils/pagination.js';
import aiConfigRoutes from './aiConfig.routes.js';
import { classRoutes, classSubjectRoutes } from './classes.routes.js';
import knowledgeBaseRoutes from './knowledgeBase.routes.js';
import monitorRoutes from './monitor.routes.js';
import permissionRoutes from './permissions.routes.js';
import subjectRoutes from './subjects.routes.js';
import { studentRoutes, teacherRoutes } from './users.routes.js';

const auditQuery = z.object({
  ...pageQuery,
  hanhDong: z.string().trim().max(50).optional(),
  loaiDoiTuong: z.string().trim().max(50).optional(),
  nguoiDungId: z.coerce.number().int().positive().optional(),
});

/** Toàn bộ /api/admin/** — đã được bảo vệ bởi authenticate + requireRole('QUAN_TRI') ở app.js */
const router = Router();

router.get('/dashboard', async (_req, res) => res.json(await getDashboard()));
router.get('/audit-logs', validate({ query: auditQuery }), async (req, res) => {
  res.json(await listAuditLogs(req.valid.query));
});

router.use('/students', studentRoutes);
router.use('/teachers', teacherRoutes);
router.use('/classes', classRoutes);
router.use('/class-subjects', classSubjectRoutes);
router.use('/subjects', subjectRoutes);
router.use('/permissions', permissionRoutes);
router.use('/ai-config', aiConfigRoutes);
router.use('/monitor', monitorRoutes);
router.use('/knowledge-base', knowledgeBaseRoutes);

export default router;

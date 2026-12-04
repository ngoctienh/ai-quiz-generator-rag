import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import * as permissions from '../services/permissionService.js';
import { ctxOf } from '../utils/audit.js';

const roleParams = z.object({ ma: z.enum(['SINH_VIEN', 'GIANG_VIEN', 'QUAN_TRI']) });
const rolePermissionsBody = z.object({
  quyen: z.array(z.string().trim().min(1).max(60)).max(200),
});

const router = Router();

router.get('/', async (_req, res) => {
  res.json(await permissions.getMatrix());
});

router.put('/roles/:ma', validate({ params: roleParams, body: rolePermissionsBody }), async (req, res) => {
  res.json(await permissions.setRolePermissions(req.valid.params.ma, req.valid.body.quyen, ctxOf(req)));
});

export default router;

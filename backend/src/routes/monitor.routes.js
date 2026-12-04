import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import * as monitor from '../services/monitorService.js';
import { idParams, pageQuery } from '../utils/pagination.js';

const summaryQuery = z.object({ gio: z.coerce.number().int().min(1).max(720).default(24) });
const runsQuery = z.object({
  ...pageQuery,
  trangThai: z.enum(['DANG_CHAY', 'THANH_CONG', 'LOI']).optional(),
  yDinh: z.enum(Object.keys(monitor.INTENT_LABELS)).optional(),
});

const router = Router();

router.get('/summary', validate({ query: summaryQuery }), async (req, res) => {
  res.json(await monitor.getSummary(req.valid.query.gio));
});

router.get('/runs', validate({ query: runsQuery }), async (req, res) => {
  res.json(await monitor.listRuns(req.valid.query));
});

router.get('/runs/:id', validate({ params: idParams }), async (req, res) => {
  res.json(await monitor.getRun(req.valid.params.id));
});

export default router;

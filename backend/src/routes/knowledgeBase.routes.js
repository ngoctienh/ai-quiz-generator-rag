import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import * as kb from '../services/knowledgeBaseService.js';
import { ctxOf } from '../utils/audit.js';
import { idParams, pageQuery } from '../utils/pagination.js';

const documentsQuery = z.object({
  ...pageQuery,
  monHocId: z.coerce.number().int().positive().optional(),
  trangThai: z.enum(['DA_TAI_LEN', 'CHO_XU_LY', 'DANG_XU_LY', 'DA_LAP_CHI_MUC', 'LOI']).optional(),
  q: z.string().trim().max(100).default(''),
});
const jobsQuery = z.object({
  ...pageQuery,
  trangThai: z.enum(['CHO', 'DANG_CHAY', 'HOAN_TAT', 'LOI']).optional(),
  loaiTacVu: z.enum(['LAP_CHI_MUC', 'LAP_LAI', 'XOA_CHI_MUC']).optional(),
});
const reindexBody = z.object({ monHocId: z.number().int().positive().optional() });

const router = Router();

router.get('/', async (_req, res) => {
  res.json(await kb.getOverview());
});

router.get('/documents', validate({ query: documentsQuery }), async (req, res) => {
  res.json(await kb.listDocuments(req.valid.query));
});

router.get('/jobs', validate({ query: jobsQuery }), async (req, res) => {
  res.json(await kb.listJobs(req.valid.query));
});

router.post('/reindex', validate({ body: reindexBody }), async (req, res) => {
  res.status(202).json(await kb.reindexAll(req.valid.body, ctxOf(req)));
});

router.post('/documents/:id/reindex', validate({ params: idParams }), async (req, res) => {
  res.status(202).json(await kb.reindexDocument(req.valid.params.id, ctxOf(req)));
});

router.post('/documents/:id/remove-index', validate({ params: idParams }), async (req, res) => {
  res.status(202).json(await kb.removeDocumentIndex(req.valid.params.id, ctxOf(req)));
});

export default router;

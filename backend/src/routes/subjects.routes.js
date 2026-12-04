import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import * as subjects from '../services/subjectService.js';
import { ctxOf } from '../utils/audit.js';
import { idParams, pageQuery } from '../utils/pagination.js';

const subjectStatus = z.enum(['HOAT_DONG', 'AN']);

const listQuery = z.object({
  ...pageQuery,
  size: z.coerce.number().int().min(1).max(200).default(50),
  q: z.string().trim().max(100).default(''),
  trangThai: subjectStatus.optional(),
});

const createBody = z.object({
  ma: z.string().trim().toUpperCase().min(1).max(30),
  ten: z.string().trim().min(1).max(150),
  moTa: z.string().trim().max(5000).nullable().optional(),
  trangThai: subjectStatus.optional(),
});
const updateBody = createBody.partial();

const router = Router();

router.get('/', validate({ query: listQuery }), async (req, res) => {
  res.json(await subjects.listSubjects(req.valid.query));
});
router.post('/', validate({ body: createBody }), async (req, res) => {
  res.status(201).json(await subjects.createSubject(req.valid.body, ctxOf(req)));
});
router.get('/:id', validate({ params: idParams }), async (req, res) => {
  res.json(await subjects.getSubject(req.valid.params.id));
});
router.put('/:id', validate({ params: idParams, body: updateBody }), async (req, res) => {
  res.json(await subjects.updateSubject(req.valid.params.id, req.valid.body, ctxOf(req)));
});
router.delete('/:id', validate({ params: idParams }), async (req, res) => {
  await subjects.deleteSubject(req.valid.params.id, ctxOf(req));
  res.status(204).end();
});

export default router;

import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import * as aiConfig from '../services/aiConfigService.js';
import { ctxOf } from '../utils/audit.js';
import { idParams, pageQuery } from '../utils/pagination.js';

const modelName = z.string().trim().min(1).max(100);

const configBody = z
  .object({
    moHinhLlm: modelName,
    moHinhEmbedding: modelName,
    moHinhReranker: modelName,
    kichThuocDoan: z.number().int().min(100).max(4000),
    doChongLap: z.number().int().min(0).max(1000),
    topK: z.number().int().min(1).max(100),
    topNRerank: z.number().int().min(1).max(50),
    nhietDo: z.number().min(0).max(2).transform((v) => Math.round(v * 100) / 100), // DECIMAL(3,2)
    promptHeThong: z.string().trim().min(1).max(20000),
  })
  .refine((c) => c.doChongLap < c.kichThuocDoan, {
    path: ['doChongLap'],
    message: 'Độ chồng lấp phải nhỏ hơn kích thước đoạn',
  })
  .refine((c) => c.topNRerank <= c.topK, {
    path: ['topNRerank'],
    message: 'Top-N rerank không được lớn hơn Top-K',
  });

const router = Router();

router.get('/', async (_req, res) => {
  res.json(await aiConfig.getActiveConfig());
});

router.put('/', validate({ body: configBody }), async (req, res) => {
  res.json(await aiConfig.saveConfig(req.valid.body, ctxOf(req)));
});

router.get('/history', validate({ query: z.object(pageQuery) }), async (req, res) => {
  res.json(await aiConfig.listConfigHistory(req.valid.query));
});

router.post('/:id/activate', validate({ params: idParams }), async (req, res) => {
  res.json(await aiConfig.activateConfig(req.valid.params.id, ctxOf(req)));
});

export default router;

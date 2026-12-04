import { Router } from 'express';
import { requireStudent } from '../middleware/Auth.js';
import {
  listContents, getContentMeta, listHistory, getHistory, getAttempt, checkAnswer, submitAttempt,
} from '../controllers/practiceExamController.js';
import { preview } from '../controllers/practiceQuestionController.js';
import { createExamFromAttempt } from '../controllers/studentExamController.js';

const router = Router();
router.use(requireStudent);

router.get('/on-tap', listContents);
router.get('/on-tap/preview', preview);
router.get('/on-tap/meta', getContentMeta);
router.get('/on-tap/lich-su', listHistory);
router.get('/on-tap/lich-su/:id', getHistory);
router.post('/on-tap/lich-su/:id/tao-de', createExamFromAttempt);
router.get('/lam-bai', getAttempt);
router.post('/lam-bai/kiem-tra', checkAnswer);
router.post('/lam-bai/nop', submitAttempt);

export default router;

import { Router } from 'express';
import { requireAuth } from '../middleware/Auth.js';
import {
  meta, listQuestions, createExam, listExams, setExamStatus, importQuestions,
} from '../controllers/teacherExamController.js';

const router = Router();
router.use(requireAuth('giaovien', 'admin'));

router.get('/meta', meta);
router.get('/cauhoi', listQuestions);
router.post('/cauhoi/import', importQuestions);
router.get('/de', listExams);
router.post('/de', createExam);
router.patch('/de/:id/trang-thai', setExamStatus);

export default router;

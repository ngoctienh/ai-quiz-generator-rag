import { Router } from 'express';
import { requireStudent } from '../middleware/Auth.js';
import { questionBank, createExam, updateExam, duplicateExam, removeExam } from '../controllers/studentExamController.js';

const router = Router();
router.use(requireStudent);

// Danh sách đề của chính mình lấy qua GET /api/student/on-tap (trường `dethi`)
router.get('/cau-hoi', questionBank);
router.post('/', createExam);
router.patch('/:id', updateExam);
router.post('/:id/nhan-ban', duplicateExam);
router.delete('/:id', removeExam);

export default router;

import { Router } from 'express';
import { requireStudent } from '../middleware/Auth.js';
import { getRecommendations, createReviewExam } from '../controllers/recommendationController.js';

const router = Router();
router.use(requireStudent);

router.get('/', getRecommendations);
router.post('/tao-de', createReviewExam);

export default router;

import { Router } from 'express';
import { requireStudent } from '../middleware/Auth.js';
import { listResults, getResult } from '../controllers/examController.js';

const router = Router();
router.use(requireStudent);

router.get('/results', listResults);
router.get('/results/:id', getResult);

export default router;

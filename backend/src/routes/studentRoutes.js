import { Router } from 'express';
import { requireStudent } from '../middleware/Auth.js';
import {
  me, listSubjects, dashboard, getProfile, updateProfile, changePassword,
  listSessions, revokeOtherSessions,
} from '../controllers/studentController.js';

const router = Router();

router.get('/me', requireStudent, me);
router.get('/mon', requireStudent, listSubjects);
router.get('/dashboard', requireStudent, dashboard);
router.get('/ho-so', requireStudent, getProfile);
router.put('/ho-so', requireStudent, updateProfile);
router.get('/ho-so/phien', requireStudent, listSessions);
router.post('/ho-so/phien/dang-xuat-khac', requireStudent, revokeOtherSessions);
router.put('/doi-mat-khau', requireStudent, changePassword);

export default router;

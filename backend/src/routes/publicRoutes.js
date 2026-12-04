import { Router } from 'express';
import { thongKe } from '../controllers/publicController.js';

const router = Router();
router.get('/thong-ke', thongKe); // công khai, không cần đăng nhập

export default router;

import { Router } from 'express';
// !! Dùng cùng middleware xác thực với các route giáo viên hiện có
//    (req.user = { id, role }, role === 'giaovien')
import { requireAuth } from '../middleware/Auth.js';
import { danhSach, chiTietSinhVien, chiTietBai } from '../controllers/teacherResultController.js';

const router = Router();
router.use(requireAuth('giaovien'));

router.get('/', danhSach);
router.get('/bai/:baiId', chiTietBai); // đặt trước /:svId
router.get('/:svId', chiTietSinhVien);

export default router;

import { query } from '../db.js';
import { getSummary } from './monitorService.js';
import { ROLE, roleId } from './roles.js';

export async function getDashboard() {
  const [studentRole, teacherRole] = await Promise.all([roleId(ROLE.STUDENT), roleId(ROLE.TEACHER)]);

  const [users] = await query(
    `SELECT COALESCE(SUM(vai_tro_id = ?), 0) AS sinh_vien,
            COALESCE(SUM(vai_tro_id = ?), 0) AS giang_vien,
            COALESCE(SUM(trang_thai = 'BI_KHOA'), 0) AS bi_khoa
       FROM nguoi_dung WHERE ngay_xoa IS NULL`,
    [studentRole, teacherRole],
  );
  const [classes] = await query(`SELECT COUNT(*) AS c FROM lop_hoc WHERE trang_thai = 'HOAT_DONG'`);
  const [subjects] = await query(`SELECT COUNT(*) AS c FROM mon_hoc WHERE trang_thai = 'HOAT_DONG'`);
  const [docs] = await query(`SELECT COUNT(*) AS c FROM tai_lieu WHERE ngay_xoa IS NULL AND trang_thai = 'DA_LAP_CHI_MUC'`);

  const ai = await getSummary(24);
  const degraded = (ai.tyLeLoi ?? 0) > 10 || ai.dangChayQuaLau > 0;

  return {
    sinhVien: users.sinh_vien,
    giangVien: users.giang_vien,
    taiKhoanBiKhoa: users.bi_khoa,
    lopHoc: classes.c,
    monHoc: subjects.c,
    taiLieuDaLapChiMuc: docs.c,
    ai: { yeuCauHomNay: ai.homNay, tyLeLoi: ai.tyLeLoi, dangChayQuaLau: ai.dangChayQuaLau },
    trangThaiHeThong: degraded ? 'SUY_GIAM' : 'BINH_THUONG',
  };
}

import { request } from '../utils/http';

export const publicService = {
  // { sinhVien, giangVien, cauHoi, taiLieu, monHoc, baiNop, tiLeHuuIch, capNhatLuc }
  thongKe: () => request('/public/thong-ke'),
};

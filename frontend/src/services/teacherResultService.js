import { request } from '../utils/http';

export const teacherResultService = {
  // { thongKe:{soSinhVien,soDaLamBai,diemTrungBinhLop}, boLoc:{lop:[{id,ten}],monHoc:[{id,ten}]},
  //   items:[{id,ma,hoTen,email,lop,soBai,diemTrungBinh,diemCaoNhat,lanCuoi,danhGia}] }
  danhSach: ({ monHocId, lopId, q } = {}) => {
    const p = new URLSearchParams();
    if (monHocId) p.set('monHocId', monHocId);
    if (lopId) p.set('lopId', lopId);
    if (q) p.set('q', q);
    const s = p.toString();
    return request(`/giaovien/ket-qua-sinh-vien${s ? `?${s}` : ''}`);
  },
  // { sinhVien:{id,ma,hoTen,email}, items:[{id,tieuDe,monHoc,laBaiAI,tongSoCau,soCauDung,diem,nopLuc,thoiGianLamGiay}] }
  chiTiet: (svId) => request(`/giaovien/ket-qua-sinh-vien/${svId}`),
  // { id, sinhVien, tieuDe, monHoc, tongSoCau, soCauDung, soCauSai, diem, nopLuc, thoiGianLamGiay, cau:[{stt,noiDung,giaiThich,chuDe,daTraLoi,dapAnChonId,dung,dapAn:[{id,nhan,noiDung,dung}]}] }
  chiTietBai: (baiId) => request(`/giaovien/ket-qua-sinh-vien/bai/${baiId}`),
};

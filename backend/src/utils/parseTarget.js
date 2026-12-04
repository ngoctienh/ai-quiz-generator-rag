// Nội dung ôn tập có 4 loại: bài ôn tập của giảng viên / chương / chủ đề / đề do sinh viên tự tạo
export const LOAI_HOP_LE = ['baitap', 'chuong', 'chude', 'dethi'];

// Trả về { loai, id } hợp lệ, hoặc null
export function parseTarget(src = {}) {
  const loai = src.loai;
  const id = Number(src.id);
  if (typeof loai !== 'string' || !LOAI_HOP_LE.includes(loai) || !Number.isInteger(id)) {
    return null;
  }
  return { loai, id };
}

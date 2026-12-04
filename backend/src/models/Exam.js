// Kết quả thi chính thức. CSDL mới (on_tap_trac_nghiem_rag) KHÔNG có bảng đề thi / kỳ thi / kết quả thi
// (ketqua, de, kythi, ketquachitiet đã bỏ) nên tab "Bài thi" tạm không có dữ liệu.
// Khi thêm bảng thi chính thức vào schema, chỉ cần viết lại 2 hàm này — controller + frontend giữ nguyên.
const Exam = {
  async listResults() {
    return [];
  },
  async findResult() {
    return null;
  },
  async listResultQuestions() {
    return [];
  },
};

export default Exam;

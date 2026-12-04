// ─── Người dùng demo ──────────────────────────────
export const USERS = {
  student: {
    name: 'Nguyễn Văn An',
    roleText: 'Lớp ĐTVT-K65',
    badge: 'Sinh viên',
    tone: 'indigo',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80&h=80&fit=crop&crop=faces',
    email: 'an.nv210048@edu.vn',
  },
  teacher: {
    name: 'ThS. Trần Nguyên Bảo',
    roleText: 'Bộ môn CNTT',
    badge: 'Giảng viên',
    tone: 'emerald',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=80&h=80&fit=crop&crop=faces',
    email: 'bao.tn@edu.vn',
  },
  admin: {
    name: 'Quản Trị Viên',
    roleText: 'Quản trị hệ thống',
    badge: 'Quản trị viên',
    tone: 'purple',
    avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=80&h=80&fit=crop&crop=faces',
    email: 'admin@edusmart.ai',
  },
};

export const SIDEBAR_LABELS = {
  student: 'Tính năng sinh viên',
  teacher: 'Tính năng giảng viên',
  admin: 'Tính năng quản trị',
};

// ─── Menu sidebar theo vai trò ────────────────────
export const NAV = {
  student: [
    { id: 'dashboard', icon: 'home', label: 'Trang chủ' },
    { id: 'topics', icon: 'book-open', label: 'Chọn nội dung ôn tập' },
    { id: 'quiz', icon: 'pen-line', label: 'Làm bài ôn tập' },
    { id: 'results', icon: 'award', label: 'Xem kết quả' },
    { id: 'history', icon: 'clock', label: 'Lịch sử ôn tập' },
    { id: 'ai-quiz', icon: 'sparkles', label: 'Luyện câu hỏi AI sinh' },
    { id: 'recommendations', icon: 'compass', label: 'Gợi ý ôn tập cá nhân' },
    { id: 'ai-chat-history', icon: 'message-square', label: 'Lịch sử hỏi đáp AI' },
  ],
  teacher: [
    { id: 't-dashboard', icon: 'home', label: 'Tổng quan' },
    { id: 't-questions', icon: 'list-checks', label: 'Quản lý câu hỏi' },
    { id: 't-topics', icon: 'folder-open', label: 'Quản lý nội dung ôn tập' },
    { id: 't-results', icon: 'users', label: 'Kết quả sinh viên' },
    { id: 't-rag', icon: 'file-up', label: 'Tài liệu & Chỉ mục RAG' },
    { id: 't-approve', icon: 'bot', label: 'Duyệt câu hỏi AI sinh' },
    { id: 't-analytics', icon: 'bar-chart-3', label: 'Thống kê & Phân tích' },
  ],
  admin: [
    { id: 'a-dashboard', icon: 'home', label: 'Tổng quan quản trị' },
    { id: 'a-students', icon: 'graduation-cap', label: 'Quản lý sinh viên' },
    { id: 'a-teachers', icon: 'user-cog', label: 'Quản lý giảng viên' },
    { id: 'a-classes', icon: 'layers', label: 'Lớp học & Môn học' },
    { id: 'a-perms', icon: 'shield-check', label: 'Phân quyền tài khoản' },
    { id: 'a-ai-config', icon: 'settings-2', label: 'Cấu hình AI' },
    { id: 'a-monitor', icon: 'activity', label: 'Giám sát AI Agent' },
    { id: 'a-vectordb', icon: 'database', label: 'Kho tri thức' },
  ],
};

// ─── Dữ liệu khởi tạo (sẽ nằm trong DataContext) ──
export const INITIAL_QUESTIONS = [
  { id: 101, ch: 'Chương 2', text: 'Trong kiến trúc RAG, thành phần nào chuyển đổi câu hỏi văn bản thành vector?', opts: { A: 'Mô hình ngôn ngữ lớn (LLM)', B: 'Mô hình Embedding (bge-m3)', C: 'Bộ nhớ đệm Redis Cache', D: 'Cơ sở dữ liệu quan hệ MySQL' }, ans: 'B', exp: 'Mô hình Embedding ánh xạ từ ngữ thành vector số thực để tính độ tương đồng.', cite: 'Slide 2: Tổng quan Vector Embeddings', page: 8 },
  { id: 102, ch: 'Chương 2', text: 'Ưu điểm lớn nhất của chạy AI cục bộ trong trường học so với gọi API đám mây là gì?', opts: { A: 'Tốc độ luôn nhanh hơn', B: 'Bảo mật dữ liệu nội bộ và không phát sinh chi phí', C: 'Không cần RAM', D: 'Tự động sửa lỗi phần cứng' }, ans: 'B', exp: 'Chạy cục bộ giúp dữ liệu đề thi và bài giảng lưu trữ nội bộ, an toàn và miễn phí.', cite: 'Chương 2: Bảo mật dữ liệu', page: 12 },
  { id: 103, ch: 'Chương 1', text: 'Cơ chế Self-Attention trong Transformer cho phép mô hình làm điều gì?', opts: { A: 'Chỉ nhìn từ đứng ngay cạnh', B: 'Tính toán mối quan hệ giữa tất cả các từ trong chuỗi', C: 'Nén toàn bộ văn bản thành 1 ký tự', D: 'Thay thế hoàn toàn bộ nhớ RAM' }, ans: 'B', exp: 'Self-Attention cho phép mỗi token chú ý tới tất cả token khác để hiểu ngữ cảnh toàn câu.', cite: 'Chương 1: Kiến trúc Attention', page: 5 },
  { id: 104, ch: 'Chương 2', text: 'Sliding Window Chunking mang lại lợi ích gì so với cắt cố định kích thước?', opts: { A: 'Tăng dung lượng lưu trữ', B: 'Bảo toàn ngữ cảnh trùng lặp ở biên giữa các đoạn', C: 'Không cần chia nhỏ tài liệu', D: 'Loại bỏ ký tự có dấu' }, ans: 'B', exp: 'Sliding window giúp các đoạn văn liền kề có phần trùng lặp, tránh đứt gãy ngữ nghĩa.', cite: 'Chương 2: Tiền xử lý tài liệu', page: 19 },
];

export const INITIAL_TOPICS = [
  { id: 1, title: 'Chương 1: Kiến trúc Transformer & Attention', count: 45, dur: '30 phút', desc: 'Tokenizer, Self-Attention, Multi-Head Attention và Feedforward Network.' },
  { id: 2, title: 'Chương 2: Vector Embeddings & Pipeline RAG', count: 60, dur: '45 phút', desc: 'Chunking, bge-m3, chỉ mục HNSW và đối chiếu tài liệu.' },
  { id: 3, title: 'Chương 3: Sinh Văn Bản & Prompting', count: 38, dur: '25 phút', desc: 'Temperature, Top-P, Top-K và Few-shot prompting.' },
  { id: 4, title: 'Chương 4: Đánh Giá Hệ Thống RAG', count: 52, dur: '35 phút', desc: 'Faithfulness, Answer Relevance, Context Recall và độ trễ.' },
];

export const INITIAL_STUDENTS = [
  { id: 'SV210048', name: 'Nguyễn Văn An', email: 'an.nv210048@edu.vn', cls: 'ĐTVT-K65', score: 8.4 },
  { id: 'SV210052', name: 'Lê Thị Bình', email: 'binh.lt@edu.vn', cls: 'ĐTVT-K65', score: 7.8 },
  { id: 'SV210065', name: 'Trần Minh Khoa', email: 'khoa.tm@edu.vn', cls: 'ĐTVT-K65', score: 9.2 },
];

export const INITIAL_TEACHERS = [
  { id: 'GV88102', name: 'ThS. Trần Nguyên Bảo', email: 'bao.tn@edu.vn', dept: 'Khoa CNTT' },
  { id: 'GV88115', name: 'TS. Nguyễn Hùng Minh', email: 'minh.nh@edu.vn', dept: 'Bộ môn ĐT' },
];

export const INITIAL_PENDING_AI = [
  { id: 1, text: 'Thành phần nào chịu trách nhiệm tìm kiếm đoạn văn bản tương đồng nhất?', ans: 'B — Vector Search Engine', note: 'Slide Chương 3' },
  { id: 2, text: 'Phương pháp tìm kiếm nào được dùng phổ biến nhất trong Vector Database?', ans: 'A — ANN / HNSW Index', note: 'Slide Chương 2' },
];

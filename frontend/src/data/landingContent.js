// Nội dung tĩnh của landing page. Class Tailwind viết nguyên chuỗi
// để Tailwind quét được (không ghép chuỗi động kiểu `bg-${color}-100`).

export const NAV_LINKS = [
  { href: '#features', label: 'Tính năng' },
  { href: '#how-it-works', label: 'Cách hoạt động' },
  { href: '#roles', label: 'Dành cho ai' },
  { href: '#contact', label: 'Liên hệ' },
];

export const HERO_STATS = [
  { dot: 'bg-emerald-500', value: '120+', label: 'Sinh viên đang dùng' },
  { dot: 'bg-indigo-500', value: '450+', label: 'Câu hỏi ngân hàng' },
  { dot: 'bg-purple-500', value: '92.6%', label: 'Hài lòng câu trả lời AI' },
];

export const FEATURES = [
  { icon: 'bot', box: 'bg-indigo-100 text-indigo-600', title: 'Hỏi đáp RAG từ bài giảng', desc: 'Trợ lý AI truy xuất chính xác đoạn văn bản từ slide bài giảng, trả lời kèm trích dẫn trang cụ thể — không bịa đặt.' },
  { icon: 'sparkles', box: 'bg-purple-100 text-purple-600', title: 'Sinh câu hỏi tự động bằng AI', desc: 'Giảng viên tải lên tài liệu — AI tự động trích xuất và sinh bộ câu hỏi trắc nghiệm đa cấp độ để đưa vào ngân hàng đề thi.' },
  { icon: 'compass', box: 'bg-emerald-100 text-emerald-600', title: 'Gợi ý lộ trình cá nhân hóa', desc: 'Phân tích điểm số và lịch sử làm bài để phát hiện điểm yếu, đề xuất chủ đề ôn tập ưu tiên cho từng sinh viên.' },
  { icon: 'clock', box: 'bg-amber-100 text-amber-600', title: 'Làm bài thi trực tuyến', desc: 'Bài thi có đồng hồ đếm ngược, bảng palette câu hỏi và nút giải thích đáp án bằng AI ngay trong quá trình làm bài.' },
  { icon: 'shield-check', box: 'bg-rose-100 text-rose-600', title: 'Bảo mật dữ liệu nội bộ', desc: 'Toàn bộ mô hình AI và dữ liệu chạy 100% trên máy chủ nhà trường — không có dữ liệu nào gửi ra bên ngoài.' },
  { icon: 'bar-chart-3', box: 'bg-teal-100 text-teal-600', title: 'Thống kê & Báo cáo học tập', desc: 'Giảng viên theo dõi tiến độ từng sinh viên, phân tích chủ đề hay gặp khó khăn để điều chỉnh kế hoạch giảng dạy.' },
];

export const STEPS = [
  { n: 1, box: 'bg-indigo-100 text-indigo-600 border-indigo-200', title: 'Tải lên tài liệu', desc: 'Giảng viên tải lên slide PDF, DOCX, PPTX vào hệ thống một cách dễ dàng.' },
  { n: 2, box: 'bg-purple-100 text-purple-600 border-purple-200', title: 'Lập chỉ mục AI', desc: 'Hệ thống tự động trích xuất, chia nhỏ nội dung và lưu vào kho vector để tìm kiếm nhanh.' },
  { n: 3, box: 'bg-emerald-100 text-emerald-600 border-emerald-200', title: 'Sinh viên hỏi đáp', desc: 'Sinh viên đặt câu hỏi, hệ thống tìm đoạn văn liên quan và gửi tới mô hình AI để trả lời.' },
  { n: 4, box: 'bg-amber-100 text-amber-600 border-amber-200', title: 'Nhận câu trả lời', desc: 'Kết quả trả về kèm trích dẫn trang slide cụ thể, sinh viên có thể đánh giá phản hồi.' },
];

export const ROLE_CARDS = [
  {
    key: 'student',
    title: 'Sinh Viên',
    icon: 'graduation-cap',
    count: '17 chức năng',
    tone: 'indigo',
    card: 'bg-gradient-to-br from-white to-indigo-50/40 border-indigo-100',
    iconBox: 'bg-indigo-100 text-indigo-600',
    check: 'text-indigo-500',
    features: [
      'Ôn tập theo chuyên đề bám sát giáo trình',
      'Hỏi đáp AI với trích dẫn từng trang slide',
      'Nhận gợi ý ôn tập cá nhân hóa',
      'Xem lịch sử & kết quả bài thi chi tiết',
    ],
    cta: { label: 'Đăng ký sinh viên →', variant: 'primary', tab: 'register', className: '' },
  },
  {
    key: 'teacher',
    title: 'Giảng Viên',
    icon: 'user-cog',
    count: '19 chức năng',
    tone: 'emerald',
    popular: true,
    card: 'bg-gradient-to-br from-white to-emerald-50/40 border-emerald-100 ring-2 ring-emerald-200/50',
    iconBox: 'bg-emerald-100 text-emerald-600',
    check: 'text-emerald-500',
    features: [
      'Tải lên và quản lý tài liệu học phần',
      'Sinh câu hỏi tự động từ slide bằng AI',
      'Duyệt, chỉnh sửa câu hỏi trước khi đưa vào đề',
      'Theo dõi tiến độ & kết quả sinh viên',
    ],
    cta: { label: 'Đăng ký giảng viên →', variant: 'success', tab: 'register', className: '' },
  },
  {
    key: 'admin',
    title: 'Quản Trị Viên',
    icon: 'shield-check',
    count: '19 chức năng',
    tone: 'purple',
    card: 'bg-gradient-to-br from-white to-purple-50/40 border-purple-100',
    iconBox: 'bg-purple-100 text-purple-600',
    check: 'text-purple-500',
    features: [
      'Quản lý toàn bộ tài khoản hệ thống',
      'Phân quyền truy cập theo từng vai trò',
      'Cấu hình và giám sát dịch vụ AI',
      'Quản lý kho tri thức Vector DB',
    ],
    cta: { label: 'Đăng nhập quản trị →', variant: 'secondary', tab: 'login', className: 'border-purple-200 text-purple-700' },
  },
];

export const FOOTER_FEATURES = [
  'Hỏi đáp AI từ bài giảng',
  'Sinh câu hỏi tự động',
  'Ôn tập cá nhân hóa',
  'Quản lý kho tri thức',
];

export const FOOTER_CONTACTS = [
  { icon: 'mail', text: 'nhom02@edusmart.ai' },
  { icon: 'school', text: 'Đại học Bách khoa Hà Nội' },
  { icon: 'book-open', text: 'Bộ môn CNTT – Khoa ĐTVT' },
];

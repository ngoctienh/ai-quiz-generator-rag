# EduSmart - Hệ thống ôn tập trắc nghiệm tích hợp AI Agent & RAG (Phân hệ Giảng viên)

Hệ thống được thiết kế theo kiến trúc 3 tầng chuẩn mực dựa trên đặc tả đề tài **Nhóm 02**:
1. **Frontend (`apps/web`)**: React 18 + Vite, giao diện không gian Giảng viên.
2. **Backend API (`apps/api`)**: Node.js + Express, xác thực JWT, phân quyền vai trò Giảng viên (`GIANG_VIEN`) và truy vấn trực tiếp MySQL 8 (`on_tap_trac_nghiem_rag`).
3. **AI & Hybrid RAG Service (`services/ai`)**: Python FastAPI tích hợp **Ollama** (`qwen2.5:7b`, `bge-m3`) và **Qdrant Vector DB** (Vector Search + BM25 + RRF + Reranker).

## Cấu trúc thư mục chuẩn của dự án

```text
giaovientracnghiem/
├── apps/
│   ├── api/                                # Backend Node.js + Express API
│   │   ├── src/
│   │   │   ├── config/                     # Cấu hình biến môi trường (env.js) & kết nối MySQL Pool (database.js)
│   │   │   ├── middleware/                 # Xác thực JWT (authenticate.js), bắt lỗi (errorHandler.js, asyncHandler.js)
│   │   │   ├── modules/
│   │   │   │   ├── auth/                   # Module Xác thực & Hồ sơ (routes, service, repository)
│   │   │   │   ├── learning/               # Module Học tập & Ôn tập (routes, service, repository)
│   │   │   │   └── management/             # Module Quản lý Giảng viên (routes, repository)
│   │   │   ├── shared/                     # Lớp lỗi chuẩn HttpError
│   │   │   ├── app.js                      # Khởi tạo Express App & định tuyến
│   │   │   └── server.js                   # Điểm chạy HTTP Server
│   │   └── uploads/                        # Thư mục lưu trữ tệp học liệu (PDF/DOCX/PPTX)
│   └── web/                                # Frontend React + Vite
│       └── src/
│           ├── pages/                      # Các trang chức năng Giảng viên
│           │   ├── ManagementPage.jsx      # Quản lý ngân hàng câu hỏi & Duyệt câu hỏi AI
│           │   ├── TeacherContentPage.jsx  # Quản lý nội dung ôn tập theo môn học & chủ đề
│           │   ├── DocumentsPage.jsx       # Tải tài liệu học phần & Lập chỉ mục RAG
│           │   ├── TeacherResultsPage.jsx  # Xem kết quả & chi tiết bài làm của sinh viên
│           │   ├── TeacherAnalyticsPage.jsx# Thống kê học tập & Truy vấn AI của sinh viên
│           │   └── ProfilePage.jsx         # Xem/Cập nhật hồ sơ & Đổi mật khẩu
│           ├── services/
│           │   └── api.js                  # HTTP Client gọi REST API + đính kèm JWT
│           ├── styles/                     # Bộ CSS giao diện mô-đun hóa
│           ├── App.jsx                     # Khung điều hướng, Tổng quan & Đăng nhập/Quên mật khẩu
│           └── main.jsx                    # Điểm khởi chạy React DOM
├── services/
│   └── ai/                                 # Python FastAPI Service (Hybrid RAG & Sinh câu hỏi AI)
│       ├── app/
│       │   ├── main.py                     # API /ingest, /generate-questions, /chat, /documents
│       │   └── settings.py                 # Cấu hình Ollama (qwen2.5:7b, bge-m3) & Qdrant
│       └── requirements.txt
├── database/
│   └── schema_tieng_viet.sql               # Thiết kế CSDL MySQL 8 chuẩn (on_tap_trac_nghiem_rag)
└── docs/
    ├── architecture.md                     # Tài liệu kiến trúc hệ thống
    └── setup.md                            # Hướng dẫn cài đặt & vận hành
```

## Hướng dẫn chạy nhanh

1. Khởi tạo cơ sở dữ liệu MySQL 8 từ `database/schema_tieng_viet.sql` (schema `on_tap_trac_nghiem_rag`).
2. Cấu hình thông tin kết nối MySQL và `JWT_SECRET` trong `apps/api/.env`.
3. Cài đặt thư viện tại thư mục gốc:
   ```bash
   npm.cmd install
   ```
4. Khởi chạy đồng thời Backend API (`http://localhost:4000/api`) và Frontend (`http://localhost:5173`):
   ```bash
   npm.cmd run dev
   ```
5. (Tùy chọn) Khởi chạy Python AI Service (`http://127.0.0.1:8000`) cùng Ollama và Qdrant theo `docs/setup.md`.

# Kiến trúc hệ thống EduSmart - Phân hệ Giảng viên

## 1. Phân tách trách nhiệm

```text
React (apps/web)
       │ REST + JWT (Kèm Session ID)
       ▼
Express API (apps/api) ──── MySQL 8 (schema: on_tap_trac_nghiem_rag)
       │
       │ HTTP nội bộ (kèm X-Internal-API-Key)
       ▼
FastAPI AI service (services/ai) ──── Ollama (qwen2.5:7b, bge-m3) / Qdrant Vector DB
```

### 1.1 Frontend (`apps/web`)
- React 18, Vite và Lucide React.
- Quản lý phiên đăng nhập qua JWT lưu tại `sessionStorage`, tự động hủy phiên và điều hướng khi nhận mã lỗi `401 Unauthorized`.
- Hỗ trợ giao diện thích ứng đa màn hình (Responsive layout) với menu Drawer dạng trượt trên thiết bị di động (màn hình ≤ 820px).
- Tuyệt đối không kết nối trực tiếp đến cơ sở dữ liệu.

### 1.2 Backend API (`apps/api`)
- Node.js & Express là lớp duy nhất tương tác trực tiếp với cơ sở dữ liệu MySQL 8.
- **Xác thực & Bảo mật phiên**:
  - Mã hóa mật khẩu bằng `bcryptjs` (salt rounds = 12).
  - Cấp phát JWT mang `id`, `role`, và `sid` (Session ID). Middleware xác thực kiểm tra trạng thái hoạt động trong bảng `phien_dang_nhap`, đảm bảo vô hiệu hóa ngay tức thì khi giảng viên đăng xuất hoặc đổi mật khẩu.
  - Luồng quên mật khẩu bảo mật: Tạo mã xác nhận 16 ký tự hex ngẫu nhiên, không để lộ mã hoặc trạng thái tồn tại của tài khoản cho phía client (chống dò quét tài khoản).
- **Phân quyền chặt chẽ**:
  - Toàn bộ thao tác quản lý câu hỏi, bản nháp AI, nội dung ôn tập và tài liệu học phần đều được xác thực quyền phân công giảng dạy (`canManageSubject`) trên cả môn nguồn và môn đích.
- **Tính toàn vẹn dữ liệu**:
  - Không sinh câu hỏi giả tạo hoặc nội dung giả lập khi AI Service ngoại tuyến; hệ thống trả mã lỗi và thông điệp minh bạch để bảo đảm chất lượng ngân hàng câu hỏi.

### 1.3 AI Service (`services/ai`)
- FastAPI xử lý trích xuất văn bản từ học liệu đa định dạng (PDF, DOCX, PPTX), chia đoạn văn bản (chunking với overlap), nhúng vector bằng mô hình `bge-m3` và lưu trữ trên Qdrant.
- Cơ chế tìm kiếm lai (Hybrid Search): Kết hợp Vector Search và BM25 theo giải thuật Reciprocal Rank Fusion (RRF), sau đó tái xếp hạng (Reranker) bằng mô hình ngôn ngữ lớn local.
- Sinh câu hỏi trắc nghiệm tự động theo ngữ cảnh tài liệu học phần và xuất dữ liệu định dạng chuẩn để giảng viên duyệt vào ngân hàng đề.

## 2. Dữ liệu và Phân quyền
- Giảng viên chỉ quản lý các học phần và lớp học được nhà trường phân công (`lop_mon_hoc`).
- Toàn bộ truy vấn SQL sử dụng Prepared Statements (tham số hóa với placeholder `?`), ngăn chặn hoàn toàn nguy cơ SQL Injection.
- Ghi nhật ký hệ thống (`nhat_ky_he_thong`) cho các tác vụ quan trọng: Đăng nhập, đổi mật khẩu, cập nhật hồ sơ, duyệt bản nháp AI.

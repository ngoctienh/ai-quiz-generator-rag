# EduSmart - Hệ thống Ôn tập Trắc nghiệm tích hợp AI Agent & RAG

Hệ thống được thiết kế theo kiến trúc chuẩn mực 3 tầng: **Frontend Web** (React 18 + Vite), **Backend API** (Node.js + Express + MySQL) và **AI & Gemini RAG Service** (Python FastAPI + Gemini File Search). Dự án đã tích hợp đầy đủ cả 3 vai trò: **Sinh viên**, **Giảng viên** và **Quản trị viên (Admin)**.

---

## 📁 Cấu trúc thư mục chuẩn của dự án

```text
D:\Admin+sinhvien\
├── backend/            # Backend API (Express + MySQL + JWT + Multer)
│   ├── src/
│   │   ├── modules/    # Nghiệp vụ Giảng viên (/api/manage, /api/learning)
│   │   ├── routes/     # Định tuyến API (Auth, Student, Teacher, Admin)
│   │   ├── config/     # Cấu hình CSDL MySQL & Environment
│   │   └── server.js   # Điểm chạy máy chủ backend (Cổng 8080)
│   ├── uploads/        # Thư mục lưu trữ tài liệu tải lên (PDF/DOCX/PPTX)
│   └── .env            # Cấu hình kết nối MySQL và JWT
├── frontend/           # Ứng dụng Web React 18 duy nhất cho cả 3 vai trò
│   ├── src/
│   │   ├── pages/      # Giao diện Sinh viên (Ôn tập, Thi, Kết quả) & Auth (Home, Login)
│   │   ├── teacher/    # Giao diện Giảng viên (RAG, Ngân hàng đề, Thống kê)
│   │   ├── screens/    # Giao diện Quản trị viên (Admin Portal)
│   │   ├── components/ # Các component giao diện dùng chung
│   │   └── routes/     # Điều hướng tự động theo vai trò (RoleRouter)
│   └── vite.config.js  # Chạy cổng 5174, tự động proxy /api sang backend:8080
├── services/           # Dịch vụ Python Gemini File Search RAG (FastAPI)
│   └── ai/
│       ├── app/        # Mã nguồn FastAPI (/ingest, /generate-questions, /chat)
│       └── requirements.txt
├── database/           # Kịch bản CSDL MySQL (schema_tieng_viet.sql)
├── docs/               # Tài liệu kiến trúc và hướng dẫn cài đặt
├── package.json        # Điều khiển chạy toàn bộ hệ thống từ thư mục ngoài cùng
└── README.md           # Hướng dẫn chi tiết
```

---

## 🚀 Hướng dẫn khởi chạy nhanh

Mở PowerShell tại thư mục gốc **`D:\Admin+sinhvien`**:

### 1. Khởi động Backend API (Cổng 8080)
```powershell
npm run dev:backend
```

### 2. Khởi động Giao diện Web (Cổng 5174)
```powershell
npm run dev
```
Trang web sẽ chạy tại: **`http://localhost:5174/`**

---

## 🔑 Tài khoản đăng nhập hệ thống (CSDL MySQL `on_tap_trac_nghiem_rag`)

Thông tin tài khoản có sẵn trong bản dữ liệu chuẩn (`database/a.sql`):

| Vai trò | Email / Mã đăng nhập | Mật khẩu | Chức năng chính |
| :--- | :--- | :--- | :--- |
| **Quản trị viên** | `admin@edusmart.ai` *(hoặc `QT00001`)* | `Admin@12345` | Tổng quan số liệu hệ thống, QL Người dùng, Lớp học, Phân quyền, Cấu hình AI & Giám sát Agent |
| **Giảng viên** | `bao.tn@edu.vn` *(hoặc `minh.nh@edu.vn`)* | `Demo@12345` | Ngân hàng đề, Duyệt câu hỏi AI, Tài liệu RAG, Xem kết quả & Phân tích lỗi sai SV |
| **Sinh viên** | `an.nv210048@edu.vn` *(hoặc `dung.pq210001@edu.vn`)* | `Demo@12345` | Ôn tập chuyên đề, Tạo đề RAG cá nhân, Gợi ý ôn tập, Hỏi đáp Trợ lý AI Agent từ giáo trình |


## Gemini File Search RAG (mới)

Bản tích hợp mới đã thay Ollama/Qdrant bằng **Gemini File Search** cho tạo câu hỏi từ tài liệu (giảng viên và sinh viên) và chatbox sinh viên. Cần chạy thêm Python AI Service cổng **8000** và thiết lập khóa trong **backend/.env**, **services/ai/.env**.

**Đọc `docs/GEMINI_RAG_HUONG_DAN.md` để biết cách cấu hình, chạy và lập chỉ mục lại tài liệu cũ.**

## Bản sửa lỗi 401 khi sinh viên tạo câu hỏi Gemini

Nếu sinh viên bấm **Tạo câu hỏi từ tài liệu** rồi bị đăng xuất, xem `docs/KHAC_PHUC_GEMINI_TU_DANG_XUAT.md`. Bản này tách lỗi khóa AI Service khỏi lỗi JWT người dùng và tự refresh access token khi còn phiên hợp lệ.

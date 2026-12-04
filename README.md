# EduSmart - Hệ thống Ôn tập Trắc nghiệm tích hợp AI Agent & RAG

Hệ thống hỗ trợ ôn tập trắc nghiệm trực tuyến cá nhân hóa, được xây dựng theo kiến trúc 3 tầng: **Frontend Web** (React 18 + Vite + Tailwind CSS), **Backend API & AI Agent Orchestrator** (Node.js + Express + MySQL 8) và **AI & RAG Microservice** (Python FastAPI + Google Gemini File Search). Hệ thống phân quyền chặt chẽ cho 3 vai trò: **Sinh viên**, **Giảng viên** và **Quản trị viên**.

---

## 1. Cấu trúc thư mục dự án

```text
ai-quiz-generator-rag/
├── backend/                     # Backend API & Điều phối AI Agent (Node.js + Express, cổng 8080)
│   ├── src/
│   │   ├── config/              # Cấu hình biến môi trường và kết nối MySQL
│   │   ├── controllers/         # Xử lý nghiệp vụ Xác thực, Làm bài, Gợi ý ôn tập, Đề cá nhân
│   │   ├── middleware/          # Xác thực JWT, kiểm tra phiên đăng nhập, phân quyền vai trò
│   │   ├── models/              # Truy vấn CSDL cho phân hệ Sinh viên và Xác thực
│   │   ├── modules/             # Nghiệp vụ phân hệ Giảng viên (/api/manage, /api/learning)
│   │   ├── routes/              # Định tuyến API (Auth, Admin, Teacher, Student, Gemini RAG)
│   │   ├── scripts/             # Tiện ích khởi tạo dữ liệu mẫu và đặt lại mật khẩu
│   │   ├── services/            # Dịch vụ Quản trị viên, Kho tri thức, Giám sát AI, Đồng bộ Gemini
│   │   ├── shared/              # Định nghĩa lớp lỗi HTTP dùng chung
│   │   ├── utils/               # Phân tích gợi ý ôn tập (recommend.js), phân trang, nhật ký
│   │   ├── app.js               # Khởi tạo ứng dụng Express và middleware
│   │   ├── db.js                # Quản lý kết nối MySQL Pool và Transaction
│   │   └── server.js            # Điểm khởi chạy máy chủ Backend
│   ├── data/                    # Tài liệu mẫu nội bộ
│   ├── uploads/                 # Thư mục lưu trữ học liệu tải lên (PDF, DOCX, PPTX)
│   ├── .env.example             # Mẫu cấu hình môi trường cho Backend
│   └── package.json
├── frontend/                    # Giao diện Web hợp nhất cho cả 3 vai trò (React 18 + Vite, cổng 5174)
│   ├── src/
│   │   ├── admin/               # Giao diện Quản trị viên (Tổng quan, Lớp, Môn, Kho tri thức, Cấu hình & Giám sát AI)
│   │   ├── teacher/             # Giao diện Giảng viên (Tài liệu RAG, Duyệt câu hỏi AI, Ngân hàng đề, Thống kê)
│   │   ├── student/             # Giao diện Sinh viên (Ôn tập, Tạo đề RAG, Kết quả, Gợi ý, Trợ lý AI Drawer)
│   │   ├── pages/               # Trang giới thiệu (Home) và Đăng nhập / Đăng ký (Login)
│   │   ├── components/          # Các thành phần giao diện dùng chung
│   │   ├── context/             # Quản lý trạng thái Xác thực, Dữ liệu và Thông báo
│   │   ├── routes/              # Điều hướng tự động theo vai trò (AdminRoutes, TeacherRoutes, StudentRoutes)
│   │   ├── services/            # Lớp gọi API phía trình duyệt
│   │   ├── api/                 # Client HTTP cho phân hệ Quản trị viên
│   │   └── utils/               # Xử lý HTTP tự động làm mới token, định dạng điểm và câu hỏi
│   ├── vite.config.js           # Cấu hình Vite cổng 5174 và proxy /api sang cổng 8080
│   └── package.json
├── services/                    # Dịch vụ AI & RAG độc lập
│   └── ai/                      # Python FastAPI + Google GenAI SDK (cổng 8000)
│       ├── app/
│       │   ├── main.py          # API lập chỉ mục (/ingest), hỏi đáp (/chat), sinh câu hỏi (/generate-questions)
│       │   └── settings.py      # Cấu hình mô hình Gemini và khóa nội bộ
│       ├── data/                # CSDL SQLite ánh xạ tài liệu với Gemini File Search Store
│       ├── .env.example         # Mẫu cấu hình khóa Gemini API
│       └── requirements.txt     # Thư viện Python cần thiết
├── database/                    # Lược đồ và dữ liệu CSDL MySQL 8
│   ├── schema_tieng_viet.sql    # Kịch bản khởi tạo cấu trúc bảng và View phân quyền
│   └── a.sql                    # Bản sao lưu dữ liệu chuẩn để chạy thực nghiệm
├── tai_lieu_hoc_phan_pdf/       # Bộ giáo trình PDF mẫu dùng để kiểm thử RAG
├── docs/                        # Tài liệu kiến trúc hệ thống và hướng dẫn cấu hình chi tiết
├── tests/                       # Kịch bản kiểm thử tự động
├── package.json                 # Tập lệnh điều khiển chung từ thư mục gốc
└── README.md
```

---

## 2. Yêu cầu môi trường

- **Node.js**: Phiên bản 20 trở lên
- **Python**: Phiên bản 3.11 trở lên
- **MySQL**: Phiên bản 8.0 trở lên (cơ sở dữ liệu `on_tap_trac_nghiem_rag`, bảng mã `utf8mb4`)
- **Gemini API Key**: Khóa API lấy từ Google AI Studio để sử dụng mô hình ngôn ngữ và Gemini File Search

---

## 3. Hướng dẫn cài đặt và khởi chạy

### Bước 1. Khởi tạo Cơ sở dữ liệu MySQL

Tạo cơ sở dữ liệu `on_tap_trac_nghiem_rag` và nạp dữ liệu từ tệp `database/a.sql` (hoặc tạo cấu trúc rỗng từ `database/schema_tieng_viet.sql`).

### Bước 2. Cấu hình biến môi trường

Sao chép hai tệp cấu hình mẫu và điền thông tin kết nối thực tế:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item services/ai/.env.example services/ai/.env
```

- Trong `backend/.env`: Cập nhật thông tin `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=on_tap_trac_nghiem_rag`, `JWT_SECRET` (tối thiểu 32 ký tự) và đặt chuỗi bảo mật cho `AI_INTERNAL_API_KEY`.
- Trong `services/ai/.env`: Điền `GEMINI_API_KEY`, chọn `GEMINI_MODEL=gemini-3.5-flash-lite` và đặt `BACKEND_API_KEY` trùng khớp hoàn toàn với `AI_INTERNAL_API_KEY` của Backend.

### Bước 3. Khởi động 3 dịch vụ (mở 3 cửa sổ PowerShell tại thư mục gốc)

**Cửa sổ 1 - Dịch vụ Python AI & RAG (cổng 8000):**

```powershell
py -3 -m venv services/ai/.venv
services/ai/.venv/Scripts/python.exe -m pip install -r services/ai/requirements.txt
services/ai/.venv/Scripts/python.exe -m uvicorn app.main:app --app-dir services/ai --host 127.0.0.1 --port 8000
```

**Cửa sổ 2 - Máy chủ Backend API (cổng 8080):**

```powershell
npm --prefix backend install
npm run dev:backend
```

**Cửa sổ 3 - Giao diện Frontend Web (cổng 5174):**

```powershell
npm --prefix frontend install
npm run dev
```

Truy cập ứng dụng tại địa chỉ: `http://localhost:5174/`

---

## 4. Tài khoản đăng nhập mẫu (CSDL `on_tap_trac_nghiem_rag`)

Thông tin tài khoản có sẵn sau khi nạp tệp `database/a.sql`:

| Vai trò | Email / Mã đăng nhập | Mật khẩu | Chức năng chính |
| :--- | :--- | :--- | :--- |
| **Quản trị viên** | `admin@edusmart.ai` (hoặc `QT00001`) | `Admin@12345` | Thống kê hệ thống, quản lý Người dùng, Lớp học, Môn học, Phân quyền, Kho tri thức, Cấu hình AI và Giám sát AI Agent |
| **Giảng viên** | `bao.tn@edu.vn` (hoặc `minh.nh@edu.vn`) | `Demo@12345` | Tải học liệu RAG, sinh và duyệt câu hỏi nháp từ AI, quản lý Ngân hàng câu hỏi, Nội dung ôn tập và Thống kê kết quả lớp |
| **Sinh viên** | `an.nv210048@edu.vn` (hoặc `dung.pq210001@edu.vn`) | `Demo@12345` | Luyện tập theo chủ đề, tự tạo đề cá nhân bằng Gemini RAG, phân tích điểm yếu, giải thích câu sai và hỏi đáp Trợ lý AI |

---

## 5. Chức năng trọng tâm của AI Agent và Gemini File Search RAG

1. **Lập chỉ mục học liệu đa định dạng**: Giảng viên tải lên tệp PDF, DOCX hoặc PPTX; hệ thống trích xuất văn bản, tách đoạn lưu vào MySQL (`doan_tai_lieu`) và đồng bộ lên kho lưu trữ riêng trên Gemini File Search.
2. **Sinh câu hỏi trắc nghiệm có kiểm duyệt**: Hỗ trợ Giảng viên sinh câu hỏi nháp từ giáo trình để biên tập, duyệt trước khi đưa vào ngân hàng chung; hỗ trợ Sinh viên tự sinh câu hỏi để luyện tập trong bộ đề cá nhân.
3. **Trợ lý AI Agent điều phối đa công cụ**: Tự động phân loại ý định người học để phối hợp tra cứu giáo trình (`TRA_CUU_TAI_LIEU`), phân tích kết quả làm bài (`TRA_CUU_KET_QUA_HOC_TAP`), tạo lộ trình học tập (`LAP_KE_HOACH`) và giải thích chi tiết từng câu làm sai (`GIAI_THICH_DAP_AN`) kèm trích dẫn tên tài liệu và số trang.
4. **Quản trị cấu hình và giám sát tập trung**: Quản trị viên điều chỉnh trực tiếp tham số mô hình, nhiệt độ sinh, kích thước đoạn văn bản và theo dõi thời gian phản hồi, tỷ lệ thành công cùng tần suất gọi công cụ của Agent theo thời gian thực.

Xem thêm hướng dẫn chi tiết tại `docs/GEMINI_RAG_HUONG_DAN.md`.

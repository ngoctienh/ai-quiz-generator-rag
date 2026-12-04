# Sửa lỗi tự đăng xuất khi sinh viên bấm Gemini RAG

## Nguyên nhân trong bản cũ

- AI Service trả HTTP 401 nếu `AI_INTERNAL_API_KEY` ở Backend khác `BACKEND_API_KEY` ở Python.
- API Backend trước đây chuyển nguyên lỗi HTTP 401 từ **AI Service** về trình duyệt.
- `frontend/src/utils/http.js` hiểu mọi lỗi 401 là token tài khoản sinh viên hết hạn, phát sự kiện `auth:expired`, dẫn đến logout.
- Access token của hệ thống mặc định có thời hạn 15 phút; ở bản cũ frontend không tự làm mới trước khi đăng xuất.
- Middleware Gemini ở Backend trước đây cũng nhầm cả lỗi kết nối MySQL thành lỗi xác thực JWT.

## Đã thay đổi

1. `backend/src/routes/geminiRag.routes.js`: chuyển 401/403 **của AI Service** thành 502 với hướng dẫn cấu hình khóa nội bộ; không ảnh hưởng đến JWT sinh viên.
2. `frontend/src/utils/http.js`: khi access token thật sự hết hạn, tự gọi `POST /api/auth/refresh`, cập nhật token và gọi lại API một lần. Dùng một yêu cầu refresh cho các request đồng thời, tránh trùng xoay vòng token. Lỗi mất kết nối tạm thời không xóa phiên đăng nhập.
3. `frontend/src/context/AuthContext.jsx`: lưu refresh token vào `sessionStorage` khi bỏ chọn “Ghi nhớ đăng nhập”; dọn đúng bộ nhớ khi đăng xuất.
4. `backend/src/middleware/teacherAuth.js`: chỉ trả 401 nếu token/tài khoản thực sự không hợp lệ, lỗi MySQL phải chuyển đến xử lý lỗi máy chủ.

## Cần làm trên máy Windows

1. Sao lưu file `.env` của bạn và dữ liệu MySQL.
2. Thay các file mã nguồn sửa từ bản ZIP mới; giữ nguyên cấu hình `.env`, database, `backend/uploads` và `services/ai/data`.
3. Kiểm tra `AI_INTERNAL_API_KEY` trong `backend/.env` và `BACKEND_API_KEY` trong `services/ai/.env` **giống hệt nhau**. Đây là một khóa nội bộ do bạn tạo; `GEMINI_API_KEY` là khóa riêng lấy từ Google AI Studio. Không chia sẻ khóa thật qua chat hay GitHub.
4. Khởi động lại Backend, AI Service và Frontend; đăng xuất và đăng nhập **một lần** để nhận phiên đăng nhập theo cơ chế mới.
5. Giảng viên phải lập chỉ mục lại tài liệu Qdrant cũ bằng Gemini.

## Kiểm tra nếu vẫn lỗi

- Trên trình duyệt: nhấn `F12` → `Network` → lọc `generate-questions` → xem **Status** và nội dung tab **Response** (che token/khóa trước khi chia sẻ).
- `502` + báo khóa nội bộ: hai file `.env` không khớp, hoặc một trong hai server chưa khởi động lại.
- `502` + Gemini API key / quota / model: kiểm tra `services/ai/.env` và log Terminal Python.
- `404` + tài liệu chưa lập chỉ mục: giảng viên lập chỉ mục lại từ file nguồn.
- `401` do Backend xác thực JWT: kiểm tra `POST /api/auth/refresh`; nếu refresh token không còn hiệu lực thì đăng nhập lại.
- `503`: kiểm tra AI Service Python tại `http://127.0.0.1:8000/health`.

## Kiểm thử tự động không dùng API key

Từ thư mục gốc project, chạy:

```powershell
node tests/rag-logout.test.mjs
```

Bài kiểm thử mô phỏng phản hồi API, không thay thế kiểm thử Gemini thật với khóa API và tài liệu.

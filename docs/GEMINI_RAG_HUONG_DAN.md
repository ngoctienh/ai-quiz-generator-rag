# Tích hợp Gemini File Search RAG vào EduSmart

Phiên bản này thay **Ollama + Qdrant** bằng **Gemini File Search** cho hai luồng **tạo câu hỏi trắc nghiệm** và **chatbox theo giáo trình**. Đăng nhập, ngân hàng câu hỏi, bài ôn tập, MySQL và các vai trò vẫn dùng backend hiện có.

## 1. Điều kiện cần

- **Node.js 20+**, Python 3.11+ và MySQL 8.
- Có Gemini API key lấy tại https://aistudio.google.com/apikey; phải có hạn mức sử dụng Gemini API và File Search. Chi phí API có thể phát sinh; kiểm tra bảng giá trên Google AI Studio.
- Đã import dữ liệu MySQL vào database **on_tap_trac_nghiem_rag** (ví dụ file `a.sql` người dùng cung cấp). **Không import dump vào cơ sở dữ liệu đang dùng nếu chưa sao lưu**. Phiên bản này **không cần chạy migration SQL**.
- Máy chủ AI Service cần kết nối Internet. Khóa API chỉ được đặt ở **services/ai/.env**, KHÔNG đặt trong React hoặc commit Git.

## 2. Cấu hình (PowerShell/Windows)

Từ thư mục `Admin+sinhvien`:

```powershell
# Nếu đã có backend/.env thì CHỈ thêm 2 biến AI; không ghi đè thông tin MySQL.
Copy-Item backend/.env.example backend/.env  # Chỉ chạy nếu chưa có file này
Copy-Item services/ai/.env.example services/ai/.env
```

Mở `services/ai/.env`:

```env
GEMINI_API_KEY=KHÓA_LẤY_TỪ_GOOGLE_AI_STUDIO
GEMINI_MODEL=gemini-2.5-flash
BACKEND_API_KEY=TU_DAT_MOT_CHUOI_BAO_MAT_DU_DAI
```

Mở `backend/.env` và bổ sung:

```env
AI_SERVICE_URL=http://127.0.0.1:8000
AI_INTERNAL_API_KEY=TU_DAT_MOT_CHUOI_BAO_MAT_DU_DAI
```

**Hai khóa `BACKEND_API_KEY` và `AI_INTERNAL_API_KEY` phải hoàn toàn giống nhau.** Đây là khóa nội bộ giữa Express và FastAPI, không phải Gemini API key.

## 3. Cài đặt và chạy dịch vụ

Terminal 1, từ thư mục gốc:

```powershell
py -3 -m venv services/ai/.venv
services/ai/.venv/Scripts/python.exe -m pip install -r services/ai/requirements.txt
services/ai/.venv/Scripts/python.exe -m uvicorn app.main:app --app-dir services/ai --host 127.0.0.1 --port 8000
```

Terminal 2:

```powershell
cd backend
npm install
npm run dev
```

Terminal 3:

```powershell
cd frontend
npm install
npm run dev
```

Mở http://localhost:5174. Kiểm tra http://127.0.0.1:8000/health trả về `retrieval: gemini-file-search` và `status: ok`.

## 4. Sử dụng

1. **Giảng viên:** Mục **Quản lý tài liệu**, tải PDF/DOCX/PPTX chứa chữ (không phải PDF scan không có OCR). Hệ thống lưu tệp trong `backend/uploads`, gửi đến AI Service và tạo **Gemini File Search store riêng cho từng tài liệu**. Khi trạng thái là `hoan_tat`, có thể chọn **Sinh câu hỏi AI**.
2. **Giảng viên:** Gemini tạo nội dung/4 đáp án/đáp án đúng/giải thích, backend lưu các câu này trong bảng `cau_hoi` dưới trạng thái **NHAP** và nguồn **AI**, để giảng viên chỉnh sửa, duyệt trước khi công bố. Không tự động xuất bản đề.
3. **Sinh viên:** Vào **Tạo đề ôn tập** → bước **Câu hỏi** → thẻ **Gemini RAG**, chọn tài liệu thuộc môn học, số câu và độ khó. Kết quả được thêm vào danh sách câu tự soạn để xem lại trước khi lưu đề cá nhân.
4. **Sinh viên:** Bấm **Hỏi Trợ Lý AI**, chọn môn học, đặt câu hỏi; chatbot sẽ tìm kiếm tài liệu đã được lập chỉ mục của đúng môn học và trả lời có nguồn khi API trả metadata trích dẫn.

**Quan trọng:** Nếu database có các bản ghi `DA_LAP_CHI_MUC` từ hệ thống Qdrant cũ, chúng **chưa** có chỉ mục Gemini. Giảng viên phải bấm **Lập chỉ mục lại** (khi file nguồn còn tồn tại) hoặc tải tệp gốc lại. Mỗi tài liệu được quản lý độc lập trong `services/ai/data/gemini_stores.sqlite3`; sao lưu file này cùng với dữ liệu MySQL nếu chuyển máy/triển khai mới. SQLite chỉ lưu ánh xạ id tài liệu → Gemini store, không lưu embeddings.

## 5. API đã tích hợp

| API backend | Quyền | Tác dụng |
|---|---|---|
| `POST /api/manage/documents` | Giảng viên | Tải giáo trình và kích hoạt lập chỉ mục Gemini |
| `POST /api/manage/documents/:id/reindex` | Giảng viên | Lập chỉ mục lại tài liệu |
| `POST /api/manage/documents/:id/generate-questions` | Giảng viên | Tạo câu hỏi nháp từ tài liệu |
| `POST /api/manage/ai-drafts/generate` | Giảng viên | Tạo câu hỏi nháp (từ tài liệu đã chọn) |
| `GET /api/ai/subjects` | Sinh viên / Giảng viên | Môn được phân quyền |
| `GET /api/ai/documents?subjectId=...` | Sinh viên / Giảng viên | Tài liệu thuộc môn có quyền truy cập |
| `POST /api/ai/chat` | Sinh viên / Giảng viên | Trả lời bằng RAG File Search theo môn |
| `POST /api/ai/generate-questions` | Sinh viên | Tạo câu hỏi cho đề cá nhân, không xuất bản ngân hàng chung |

Tất cả API Express yêu cầu JWT. Backend gọi AI Service qua khóa nội bộ `X-Internal-API-Key`; không gửi Gemini API key xuống trình duyệt. Chatbot và tạo câu hỏi được giới hạn tần suất gọi để giảm lạm dụng/hết quota.

## 6. Lưu ý kỹ thuật

- AI Service dùng Python SDK `google-genai`, gọi **Gemini File Search**, không cần tải model, Qdrant hay Ollama.
- **Không thể kiểm thử thực tế với Gemini nếu chưa điền API key.** Kiểm thử với tài khoản thật cần tài liệu tải lên thành công và có quota.
- API Gemini không bảo đảm mọi câu AI đều đúng. Giảng viên/sinh viên nên duyệt câu hỏi trước khi sử dụng.
- Gemini có thể trả metadata trích dẫn; khi không có metadata, giao diện không tự bịa nguồn.
- Bản hiện tại có thể sinh **ít hơn** số lượng yêu cầu nếu dữ liệu không đủ hoặc câu trùng, thay vì bịa thêm câu.
- Khóa API và dữ liệu tài liệu sẽ được gửi lên Google để xử lý; chỉ tải lên tài liệu bạn có quyền chia sẻ.
- Để giữ chỉ mục sau khi khởi động lại AI Service, không xóa `services/ai/data/gemini_stores.sqlite3`.

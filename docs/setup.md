# Cai dat local

## MySQL

Dung MySQL 8 va import `database/Thi_Trac_Nghiem.sql`. Dump tu tao schema `thi_trac_nghiem`. Neu schema da co du lieu, hay sao luu truoc khi import lai; dump khong phai migration idempotent cho cac bang.

Trong schema dump, cac bang lop, phan cong mon va ghi danh ban dau chua co dong du lieu. Sau khi dang nhap tai khoan admin, tao lop trong muc **Lop hoc va mon hoc**, gan mon hoc va giang vien, roi ghi danh sinh vien. Sinh vien chi thay de thuoc cac mon da ghi danh.

Chay migration mot lan tren schema `thi_trac_nghiem` de bat cac chuc nang giang vien:

```sql
SOURCE database/migrations/20261015_teacher_learning_content.sql;
```

Migration them bang `noi_dung_on_tap` cho hoc lieu theo mon, chu de va giang vien tao. Cac bang hien co khong bi sua hoac xoa. Cac trang quan ly cua giang vien chi truy van cac mon duoc phan cong trong `lop_mon`.

Tao file `apps/api/.env` tu `.env.example` va nhap thong tin ket noi MySQL (`Copy-Item apps/api/.env.example apps/api/.env`). Dat `JWT_SECRET` bang chuoi ngau nhien dai it nhat 24 ky tu. Khong commit file `.env`.

## Ung dung web va API

Can Node.js 20 tro len. Tu thu muc goc:

```powershell
npm.cmd install
npm.cmd run dev
```

Vite chay cong 5173, API chay cong 4000. Neu dung domain khac, cap nhat `WEB_ORIGIN` va `VITE_API_URL`.

## AI service

Sao chép `services/ai/.env.example` thành `services/ai/.env` (PowerShell: `Copy-Item services/ai/.env.example services/ai/.env`). Tải các mô hình đã chọn về Ollama trên máy local và khởi động Ollama, Qdrant trước khi hỏi đáp. Giá trị `BACKEND_API_KEY` phải giống `AI_INTERNAL_API_KEY` ở file `.env` của API.

Ví dụ tải model lên Ollama: `ollama pull qwen2.5:7b` và `ollama pull bge-m3`. Tên model trong `.env` phải trùng tên đã tải. Với Ollama chạy trên máy Windows và AI Service chạy trong container, thay `127.0.0.1` bằng `host.docker.internal`.

```powershell
python -m venv services/ai/.venv
services/ai/.venv/Scripts/Activate.ps1
pip install -r services/ai/requirements.txt
uvicorn app.main:app --app-dir services/ai --reload --port 8000
```

API và web hoạt động khi MySQL đã được cấu hình. Trợ lý, tải tài liệu và sinh câu hỏi cần Ollama cùng Qdrant local. Mã ứng dụng không gửi câu hỏi hoặc tài liệu đến dịch vụ AI bên ngoài.

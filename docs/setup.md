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

## AI service (Gemini File Search RAG)

Xem **`docs/GEMINI_RAG_HUONG_DAN.md`** để cài đặt Gemini API Key, chạy Python FastAPI và sử dụng hai chức năng tạo câu hỏi trắc nghiệm + chatbox. Phiên bản này không yêu cầu Ollama hoặc Qdrant. Một số nội dung hướng dẫn cũ phía trên nói về đường dẫn ứng dụng và schema cũ; cấu trúc thực tế hiện tại là `backend/`, `frontend/`, `services/ai/` và database `on_tap_trac_nghiem_rag`.

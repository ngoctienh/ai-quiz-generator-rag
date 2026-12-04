# EduSmart — API quản trị (Node.js + Express + MySQL)

API cho các chức năng của **Quản trị viên**, viết bám sát schema `db/schema.sql`
(MySQL 8, tên bảng/cột tiếng Việt). Truy vấn SQL trực tiếp bằng `mysql2`, kiểm tra dữ liệu bằng `zod`,
xác thực bằng JWT (access token) + refresh token lưu hash trong `phien_dang_nhap`.

## Chạy

```bash
npm install
cp .env.example .env                      # chỉnh DB_*, JWT_SECRET (>= 32 ký tự)
mysql -u root -p < db/schema.sql          # tạo CSDL on_tap_trac_nghiem_rag
npm run seed                              # BẮT BUỘC: vai trò, quyền, admin đầu tiên, cấu hình AI v1
npm run seed:demo                         # (tùy chọn) thêm dữ liệu mẫu để thử giao diện
npm run dev                               # http://localhost:8080
```

Schema không có sẵn dữ liệu nào, nên chưa seed thì server sẽ từ chối khởi động. Admin đầu tiên lấy từ `ADMIN_*`
trong `.env` (mặc định `admin@edusmart.ai` / `Admin@12345`, **đổi ngay**). Tài khoản demo: mật khẩu `Demo@12345`.

### Kiểm thử

```bash
# Dùng một CSDL RIÊNG cho test (test sẽ ghi dữ liệu vào đó)
sed 's/on_tap_trac_nghiem_rag/on_tap_trac_nghiem_rag_test/g' db/schema.sql | mysql -u root -p
DB_NAME=on_tap_trac_nghiem_rag_test NODE_ENV=test npm test
```
27 test tích hợp chạy trên MySQL 8 thật (đăng nhập/refresh, CRUD, ràng buộc, khóa/xóa mềm, phiên bản cấu hình AI...).

## Quy ước chung

- Mọi `/api/admin/**` yêu cầu `Authorization: Bearer <accessToken>` của vai trò `QUAN_TRI` (không token → 401, sai vai trò → 403).
- Khóa hoặc xóa tài khoản có hiệu lực ngay (mỗi request nạp lại người dùng từ DB) và thu hồi mọi refresh token.
- Lỗi: `{ status, error, message, fieldErrors?, timestamp }`. Trùng khóa UNIQUE → 409 với thông báo cụ thể
  ("Email đã được sử dụng"...), vi phạm ràng buộc khóa ngoại → 409/400.
- Danh sách trả `{ items, page, size, totalElements, totalPages }`, `page` bắt đầu từ 0.
- Thao tác ghi đều được ghi vào `nhat_ky_he_thong` (cùng transaction), không chứa mật khẩu.
- Cập nhật (PUT) theo kiểu từng phần: trường không gửi thì giữ nguyên; gửi `null` để xóa giá trị.

## Endpoint

| Nhóm | Endpoint |
|---|---|
| Xác thực | `POST /api/auth/login` `{identifier, password}` (email hoặc mã) · `POST /refresh` · `POST /logout` · `GET /me` · `POST /change-password` |
| Tổng quan | `GET /api/admin/dashboard` |
| Sinh viên / Giảng viên | `GET/POST /api/admin/students` (`/teachers`) · `GET/PUT/DELETE /{id}` · `POST /{id}/restore` · `POST /{id}/reset-password` |
| Lớp học | `GET/POST /api/admin/classes` · `GET/PUT/DELETE /{id}` · `GET/POST /{id}/students` · `DELETE /{id}/students/{svId}` |
| Môn học của lớp | `GET/POST /api/admin/classes/{id}/subjects` · `PUT/DELETE /api/admin/class-subjects/{id}` (bảng `lop_mon_hoc`: môn + giảng viên + học kỳ) |
| Môn học | `GET/POST /api/admin/subjects` · `GET/PUT/DELETE /{id}` |
| Phân quyền | `GET /api/admin/permissions` (ma trận) · `PUT /api/admin/permissions/roles/{SINH_VIEN\|GIANG_VIEN}` `{quyen:[...]}` |
| Cấu hình AI | `GET/PUT /api/admin/ai-config` · `GET /history` · `POST /{id}/activate` |
| Giám sát AI | `GET /api/admin/monitor/summary?gio=24` · `GET /runs` · `GET /runs/{id}` |
| Kho tri thức | `GET /api/admin/knowledge-base` · `GET /documents` · `GET /jobs` · `POST /reindex` · `POST /documents/{id}/reindex` · `POST /documents/{id}/remove-index` |
| Nhật ký | `GET /api/admin/audit-logs?hanhDong=&loaiDoiTuong=&nguoiDungId=` |

Tìm kiếm danh sách người dùng: `?q=` (tên, email, mã), `?trangThai=`, `?daXoa=true`, `?sort=`, `?dir=`.

## Quyết định thiết kế (theo schema của bạn)

- **Xóa người dùng là xóa mềm** (`ngay_xoa`). `email` và `ma_nguoi_dung` có UNIQUE trên cả bản ghi đã xóa, nên tạo lại
  tài khoản trùng email/mã sẽ báo 409 — dùng `POST /{id}/restore` để khôi phục. Giảng viên đang phụ trách lớp-môn không xóa được.
- **Sinh viên – lớp là nhiều-nhiều** (`lop_sinh_vien`): gán qua `lopIds` khi tạo/sửa, hoặc qua endpoint thành viên của lớp.
- **Xóa lớp/môn chỉ khi chưa có dữ liệu liên quan**; nếu không, chuyển `trangThai` sang `LUU_TRU` / `AN`.
- **Cấu hình AI có phiên bản**: mỗi lần sửa tạo một dòng mới (số phiên bản = lớn nhất + 1), chỉ một dòng `dang_ap_dung = 1`;
  gửi giá trị không đổi thì không tạo phiên bản; có thể quay lại phiên bản cũ bằng `activate`.
- **Kho tri thức**: vector nằm ở Qdrant còn MySQL giữ tài liệu/đoạn/hàng đợi. API này chỉ **xếp hàng tác vụ** vào
  `tac_vu_tai_lieu` (kèm tham số embedding/chunk từ cấu hình AI đang áp dụng); việc cắt đoạn, embedding, ghi Qdrant do **worker
  riêng** thực hiện (chưa có trong dự án này). Đặt `QDRANT_URL` để màn tổng quan hiển thị số điểm thật của collection.
- **Giám sát AI** đọc từ `luot_chay_agent` / `luot_goi_cong_cu`. Chỉ trả metadata (loại yêu cầu, người dùng, thời gian,
  trạng thái), **không** trả nội dung hội thoại hay `du_lieu_vao` của công cụ, để bảo vệ riêng tư của người học.
- **Quyền của `QUAN_TRI` không sửa được** qua API. Việc chặn endpoint `/api/admin/**` dựa trên **vai trò**, còn bảng
  `quyen` / `vai_tro_quyen` là dữ liệu để các module khác và giao diện kiểm tra (`login`/`me` trả danh sách `quyen`).
  Danh sách mã quyền trong `scripts/seed.js` là **bản mẫu do mình đặt**, hãy chỉnh theo nghiệp vụ thật.

## Chưa làm

- Quên mật khẩu qua email (schema có `token_dat_lai_mat_khau`, nhưng cần dịch vụ gửi mail). Admin có thể đặt lại mật khẩu bằng `reset-password`.
- Worker lập chỉ mục (xem trên), tạo/xóa tài khoản `QUAN_TRI` khác, tải tệp lên.
- Bốn công tắc "RAG / sinh câu hỏi / gợi ý / giải thích" trên giao diện React cũ: schema không có chỗ lưu.
  Nếu cần, thêm 4 cột `TINYINT(1)` vào `cau_hinh_ai` rồi bổ sung vào `aiConfigService.js` và `aiConfig.routes.js`.

## Nối với React

```js
const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8080';
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
    body: body && JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message ?? 'Lỗi hệ thống'), { status: res.status, data });
  return data;
}
```
Access token mặc định sống 15 phút: khi nhận 401, gọi `POST /api/auth/refresh` với `refreshToken`, lưu cặp token mới
(refresh token xoay vòng, **mỗi token chỉ dùng một lần**), rồi gửi lại request.

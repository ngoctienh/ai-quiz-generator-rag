-- Thêm địa chỉ cho hồ sơ người dùng (server cũng tự chạy lệnh này khi khởi động — models/migrations.js)
ALTER TABLE nguoi_dung ADD COLUMN dia_chi VARCHAR(255) NULL AFTER so_dien_thoai;

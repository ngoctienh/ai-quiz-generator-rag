-- =====================================================================
-- CƠ SỞ DỮ LIỆU: Web ôn tập trắc nghiệm tích hợp AI Agent và RAG (Nhóm 02)
-- Tên bảng / cột / giá trị ENUM đặt bằng tiếng Việt không dấu (snake_case)
-- MySQL 8.0+ | utf8mb4 | InnoDB
-- Vector embedding lưu ở Qdrant; MySQL chỉ giữ id đoạn (UUID) để ánh xạ 1-1.
-- =====================================================================
CREATE DATABASE IF NOT EXISTS on_tap_trac_nghiem_rag
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE on_tap_trac_nghiem_rag;

SET FOREIGN_KEY_CHECKS = 0;

-- =====================================================================
-- NHÓM 1. TÀI KHOẢN, PHÂN QUYỀN, TỔ CHỨC
-- =====================================================================
CREATE TABLE vai_tro (                                -- Vai trò
  id   TINYINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  ma   VARCHAR(20) NOT NULL UNIQUE,                   -- SINH_VIEN | GIANG_VIEN | QUAN_TRI
  ten  VARCHAR(50) NOT NULL
);

CREATE TABLE quyen (                                  -- Quyền
  id     SMALLINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  ma     VARCHAR(60) NOT NULL UNIQUE,                 -- vd: THEM_CAU_HOI, SUA_CAU_HINH_AI
  mo_ta  VARCHAR(255)
);

CREATE TABLE vai_tro_quyen (                          -- Vai trò - Quyền
  vai_tro_id TINYINT UNSIGNED  NOT NULL,
  quyen_id   SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (vai_tro_id, quyen_id),
  FOREIGN KEY (vai_tro_id) REFERENCES vai_tro(id),
  FOREIGN KEY (quyen_id)   REFERENCES quyen(id)
);

CREATE TABLE nguoi_dung (                             -- Người dùng (SV, GV, Admin)
  id               BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  vai_tro_id       TINYINT UNSIGNED NOT NULL,
  ma_nguoi_dung    VARCHAR(20) UNIQUE,                -- MSSV / mã giảng viên
  email            VARCHAR(150) NOT NULL UNIQUE,
  mat_khau_ma_hoa  VARCHAR(255) NOT NULL,             -- bcrypt/argon2, không lưu mật khẩu thô
  ho_ten           VARCHAR(100) NOT NULL,
  so_dien_thoai    VARCHAR(20),
  anh_dai_dien     VARCHAR(255),
  trang_thai       ENUM('HOAT_DONG','BI_KHOA') NOT NULL DEFAULT 'HOAT_DONG',
  dang_nhap_cuoi   DATETIME NULL,
  ngay_tao         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_cap_nhat    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ngay_xoa         DATETIME NULL,                     -- xóa mềm để giữ lịch sử làm bài
  FOREIGN KEY (vai_tro_id) REFERENCES vai_tro(id),
  INDEX idx_nd_vai_tro (vai_tro_id)
);

CREATE TABLE phien_dang_nhap (                        -- Phiên đăng nhập (đăng xuất = điền thu_hoi_luc)
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nguoi_dung_id     BIGINT UNSIGNED NOT NULL,
  ma_lam_moi_hash   CHAR(64) NOT NULL UNIQUE,         -- hash của refresh token
  trinh_duyet       VARCHAR(255),
  dia_chi_ip        VARCHAR(45),
  het_han_luc       DATETIME NOT NULL,
  thu_hoi_luc       DATETIME NULL,
  ngay_tao          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung(id),
  INDEX idx_pdn_nguoi_dung (nguoi_dung_id)
);

CREATE TABLE token_dat_lai_mat_khau (                 -- Quên mật khẩu
  id             BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nguoi_dung_id  BIGINT UNSIGNED NOT NULL,
  token_hash     CHAR(64) NOT NULL UNIQUE,
  het_han_luc    DATETIME NOT NULL,
  su_dung_luc    DATETIME NULL,
  ngay_tao       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung(id)
);

CREATE TABLE lop_hoc (                                -- Lớp học
  id        BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  ma        VARCHAR(30)  NOT NULL UNIQUE,
  ten       VARCHAR(100) NOT NULL,
  nam_hoc   VARCHAR(20),
  trang_thai ENUM('HOAT_DONG','LUU_TRU') NOT NULL DEFAULT 'HOAT_DONG',
  ngay_tao  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE lop_sinh_vien (                          -- Sinh viên thuộc lớp nào
  lop_id         BIGINT UNSIGNED NOT NULL,
  sinh_vien_id   BIGINT UNSIGNED NOT NULL,
  ngay_tham_gia  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (lop_id, sinh_vien_id),
  FOREIGN KEY (lop_id)       REFERENCES lop_hoc(id),
  FOREIGN KEY (sinh_vien_id) REFERENCES nguoi_dung(id)
);

CREATE TABLE mon_hoc (                                -- Môn học
  id         BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  ma         VARCHAR(30)  NOT NULL UNIQUE,
  ten        VARCHAR(150) NOT NULL,
  mo_ta      TEXT,
  trang_thai ENUM('HOAT_DONG','AN') NOT NULL DEFAULT 'HOAT_DONG',
  ngay_tao   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Lớp nào học môn nào, do giảng viên nào dạy
-- => nền tảng PHÂN QUYỀN: SV chỉ thấy câu hỏi / tài liệu / RAG của môn mình được học
CREATE TABLE lop_mon_hoc (
  id             BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  lop_id         BIGINT UNSIGNED NOT NULL,
  mon_hoc_id     BIGINT UNSIGNED NOT NULL,
  giang_vien_id  BIGINT UNSIGNED NOT NULL,
  hoc_ky         VARCHAR(20),
  UNIQUE KEY uq_lop_mon (lop_id, mon_hoc_id),
  FOREIGN KEY (lop_id)        REFERENCES lop_hoc(id),
  FOREIGN KEY (mon_hoc_id)    REFERENCES mon_hoc(id),
  FOREIGN KEY (giang_vien_id) REFERENCES nguoi_dung(id),
  INDEX idx_lmh_giang_vien (giang_vien_id)
);

CREATE TABLE nhat_ky_he_thong (                       -- Nhật ký thao tác quản trị
  id             BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nguoi_dung_id  BIGINT UNSIGNED NULL,
  hanh_dong      VARCHAR(50) NOT NULL,                -- TAO_NGUOI_DUNG, DOI_QUYEN, SUA_CAU_HINH_AI...
  loai_doi_tuong VARCHAR(50) NOT NULL,
  doi_tuong_id   VARCHAR(50),
  gia_tri_cu     JSON NULL,
  gia_tri_moi    JSON NULL,
  dia_chi_ip     VARCHAR(45),
  ngay_tao       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung(id),
  INDEX idx_nk_doi_tuong (loai_doi_tuong, doi_tuong_id),
  INDEX idx_nk_ngay (ngay_tao)
);

-- =====================================================================
-- NHÓM 2. CHỦ ĐỀ & NỘI DUNG ÔN TẬP (Giảng viên quản lý)
-- =====================================================================
CREATE TABLE chu_de (                                 -- Chủ đề
  id          BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  mon_hoc_id  BIGINT UNSIGNED NOT NULL,
  ten         VARCHAR(150) NOT NULL,
  mo_ta       TEXT,
  thu_tu      INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_chu_de (mon_hoc_id, ten),
  FOREIGN KEY (mon_hoc_id) REFERENCES mon_hoc(id)
);

CREATE TABLE noi_dung_on_tap (                        -- Nội dung ôn tập
  id             BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  mon_hoc_id     BIGINT UNSIGNED NOT NULL,
  chu_de_id      BIGINT UNSIGNED NULL,
  tieu_de        VARCHAR(200) NOT NULL,
  noi_dung       MEDIUMTEXT,
  trang_thai     ENUM('NHAP','DA_DANG') NOT NULL DEFAULT 'NHAP',
  nguoi_tao_id   BIGINT UNSIGNED NOT NULL,
  ngay_tao       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_cap_nhat  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ngay_xoa       DATETIME NULL,
  FOREIGN KEY (mon_hoc_id)   REFERENCES mon_hoc(id),
  FOREIGN KEY (chu_de_id)    REFERENCES chu_de(id),
  FOREIGN KEY (nguoi_tao_id) REFERENCES nguoi_dung(id),
  INDEX idx_ndot_mon_chu_de (mon_hoc_id, chu_de_id)
);

-- =====================================================================
-- NHÓM 3. TÀI LIỆU HỌC PHẦN & PIPELINE RAG
-- =====================================================================
CREATE TABLE tai_lieu (                               -- Tài liệu học phần
  id                 BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  mon_hoc_id         BIGINT UNSIGNED NOT NULL,
  chu_de_id          BIGINT UNSIGNED NULL,
  tieu_de            VARCHAR(200) NOT NULL,
  ten_tep            VARCHAR(255) NOT NULL,
  duong_dan_tep      VARCHAR(500) NOT NULL,           -- tệp gốc lưu trên đĩa / volume Docker
  loai_tep           ENUM('PDF','DOCX','PPTX') NOT NULL,
  kich_thuoc         BIGINT UNSIGNED NOT NULL,
  ma_bam             CHAR(64),                        -- SHA-256, tránh tải trùng
  trang_thai         ENUM('DA_TAI_LEN','CHO_XU_LY','DANG_XU_LY','DA_LAP_CHI_MUC','LOI') NOT NULL DEFAULT 'DA_TAI_LEN',
  thong_bao_loi      TEXT,
  tong_so_trang      INT,                             -- số trang / số slide
  so_doan            INT NOT NULL DEFAULT 0,
  nguoi_tai_len_id   BIGINT UNSIGNED NOT NULL,
  ngay_tai_len       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_lap_chi_muc   DATETIME NULL,
  ngay_xoa           DATETIME NULL,
  FOREIGN KEY (mon_hoc_id)       REFERENCES mon_hoc(id),
  FOREIGN KEY (chu_de_id)        REFERENCES chu_de(id),
  FOREIGN KEY (nguoi_tai_len_id) REFERENCES nguoi_dung(id),
  INDEX idx_tl_mon (mon_hoc_id, trang_thai)
);

CREATE TABLE tac_vu_tai_lieu (                        -- Tác vụ nền: lập / lập lại / xóa chỉ mục
  id                  BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  tai_lieu_id         BIGINT UNSIGNED NOT NULL,
  loai_tac_vu         ENUM('LAP_CHI_MUC','LAP_LAI','XOA_CHI_MUC') NOT NULL,
  trang_thai          ENUM('CHO','DANG_CHAY','HOAN_TAT','LOI') NOT NULL DEFAULT 'CHO',
  mo_hinh_embedding   VARCHAR(100),
  kich_thuoc_doan     INT,
  do_chong_lap        INT,
  thong_bao_loi       TEXT,
  nguoi_kich_hoat_id  BIGINT UNSIGNED NULL,
  ngay_tao            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  bat_dau_luc         DATETIME NULL,
  ket_thuc_luc        DATETIME NULL,
  FOREIGN KEY (tai_lieu_id)        REFERENCES tai_lieu(id),
  FOREIGN KEY (nguoi_kich_hoat_id) REFERENCES nguoi_dung(id),
  INDEX idx_tvtl_trang_thai (trang_thai)
);

-- Đoạn văn bản (chunk). id = UUID = id của point trong Qdrant.
-- Giữ text ở MySQL để hiển thị trích dẫn, tìm từ khóa và kiểm tra đồng bộ với Qdrant.
CREATE TABLE doan_tai_lieu (
  id             CHAR(36) PRIMARY KEY,
  tai_lieu_id    BIGINT UNSIGNED NOT NULL,
  thu_tu_doan    INT NOT NULL,
  so_trang       INT NULL,                            -- trang (PDF/DOCX) hoặc slide (PPTX)
  tieu_de_muc    VARCHAR(255),
  noi_dung       MEDIUMTEXT NOT NULL,
  so_token       INT,
  ngay_tao       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_doan (tai_lieu_id, thu_tu_doan),
  FOREIGN KEY (tai_lieu_id) REFERENCES tai_lieu(id) ON DELETE CASCADE,
  FULLTEXT KEY ft_doan_noi_dung (noi_dung) WITH PARSER ngram   -- tìm từ khóa tiếng Việt (tùy chọn, có thể thay bằng rank_bm25 trong Python)
);

-- =====================================================================
-- NHÓM 4. NGÂN HÀNG CÂU HỎI
-- =====================================================================
CREATE TABLE yeu_cau_sinh_cau_hoi (                   -- Mỗi lần nhờ AI sinh câu hỏi
  id                 BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nguoi_yeu_cau_id   BIGINT UNSIGNED NOT NULL,
  mon_hoc_id         BIGINT UNSIGNED NOT NULL,
  chu_de_id          BIGINT UNSIGNED NULL,
  tai_lieu_id        BIGINT UNSIGNED NULL,
  so_luong           SMALLINT NOT NULL,
  do_kho             ENUM('DE','TRUNG_BINH','KHO') NULL,
  muc_dich           ENUM('GV_SINH_NHAP','SV_LUYEN_TAP') NOT NULL,
  trang_thai         ENUM('DANG_CHAY','HOAN_TAT','LOI') NOT NULL DEFAULT 'DANG_CHAY',
  mo_hinh_llm        VARCHAR(100),
  ngay_tao           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (nguoi_yeu_cau_id) REFERENCES nguoi_dung(id),
  FOREIGN KEY (mon_hoc_id)       REFERENCES mon_hoc(id),
  FOREIGN KEY (chu_de_id)        REFERENCES chu_de(id),
  FOREIGN KEY (tai_lieu_id)      REFERENCES tai_lieu(id)
);

CREATE TABLE cau_hoi (                                -- Câu hỏi trắc nghiệm
  id                  BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  mon_hoc_id          BIGINT UNSIGNED NOT NULL,
  chu_de_id           BIGINT UNSIGNED NULL,
  noi_dung            TEXT NOT NULL,
  giai_thich          TEXT,                           -- giải thích đáp án (GV viết hoặc AI sinh)
  do_kho              ENUM('DE','TRUNG_BINH','KHO') NOT NULL DEFAULT 'TRUNG_BINH',
  nguon_goc           ENUM('THU_CONG','AI') NOT NULL DEFAULT 'THU_CONG',
  trang_thai          ENUM('NHAP','DA_DANG','TU_CHOI','LUU_TRU') NOT NULL DEFAULT 'NHAP',
  pham_vi             ENUM('CONG_KHAI','RIENG_TU') NOT NULL DEFAULT 'CONG_KHAI',  -- RIENG_TU: câu AI sinh riêng cho 1 SV luyện tập
  yeu_cau_sinh_id     BIGINT UNSIGNED NULL,
  doan_nguon_id       CHAR(36) NULL,                  -- nguồn trong tài liệu (để dẫn chiếu)
  tai_lieu_nguon_id   BIGINT UNSIGNED NULL,
  trang_nguon         INT NULL,
  nguoi_tao_id        BIGINT UNSIGNED NOT NULL,
  ngay_tao            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_cap_nhat       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ngay_xoa            DATETIME NULL,
  FOREIGN KEY (mon_hoc_id)        REFERENCES mon_hoc(id),
  FOREIGN KEY (chu_de_id)         REFERENCES chu_de(id),
  FOREIGN KEY (yeu_cau_sinh_id)   REFERENCES yeu_cau_sinh_cau_hoi(id),
  FOREIGN KEY (doan_nguon_id)     REFERENCES doan_tai_lieu(id) ON DELETE SET NULL,
  FOREIGN KEY (tai_lieu_nguon_id) REFERENCES tai_lieu(id),
  FOREIGN KEY (nguoi_tao_id)      REFERENCES nguoi_dung(id),
  INDEX idx_ch_mon_chu_de (mon_hoc_id, chu_de_id, trang_thai, pham_vi)
);

CREATE TABLE dap_an (                                 -- Đáp án (lựa chọn) của câu hỏi
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  cau_hoi_id      BIGINT UNSIGNED NOT NULL,
  nhan            CHAR(1) NOT NULL,                   -- A, B, C, D
  noi_dung        TEXT NOT NULL,
  la_dap_an_dung  TINYINT(1) NOT NULL DEFAULT 0,
  thu_tu          TINYINT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_dap_an (cau_hoi_id, nhan),
  FOREIGN KEY (cau_hoi_id) REFERENCES cau_hoi(id) ON DELETE CASCADE
);

CREATE TABLE noi_dung_on_tap_cau_hoi (                -- Nội dung ôn tập gồm những câu hỏi nào
  noi_dung_on_tap_id  BIGINT UNSIGNED NOT NULL,
  cau_hoi_id          BIGINT UNSIGNED NOT NULL,
  thu_tu              INT NOT NULL DEFAULT 0,
  PRIMARY KEY (noi_dung_on_tap_id, cau_hoi_id),
  FOREIGN KEY (noi_dung_on_tap_id) REFERENCES noi_dung_on_tap(id) ON DELETE CASCADE,
  FOREIGN KEY (cau_hoi_id)         REFERENCES cau_hoi(id)
);

CREATE TABLE duyet_cau_hoi (                          -- Lịch sử duyệt câu hỏi AI sinh
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  cau_hoi_id      BIGINT UNSIGNED NOT NULL,
  nguoi_duyet_id  BIGINT UNSIGNED NOT NULL,
  hanh_dong       ENUM('DUYET','SUA','TU_CHOI') NOT NULL,
  ghi_chu         VARCHAR(500),
  duyet_luc       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (cau_hoi_id)     REFERENCES cau_hoi(id),
  FOREIGN KEY (nguoi_duyet_id) REFERENCES nguoi_dung(id)
);

-- =====================================================================
-- NHÓM 5. LÀM BÀI & LỊCH SỬ ÔN TẬP (Sinh viên)
-- =====================================================================
CREATE TABLE bai_on_tap (                             -- Bài ôn tập (một lượt làm bài)
  id                  BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  sinh_vien_id        BIGINT UNSIGNED NOT NULL,
  mon_hoc_id          BIGINT UNSIGNED NOT NULL,
  chu_de_id           BIGINT UNSIGNED NULL,
  noi_dung_on_tap_id  BIGINT UNSIGNED NULL,
  yeu_cau_sinh_id     BIGINT UNSIGNED NULL,           -- có giá trị nếu là bài luyện tập do AI sinh
  trang_thai          ENUM('DANG_LAM','DA_NOP') NOT NULL DEFAULT 'DANG_LAM',
  tong_so_cau         SMALLINT NOT NULL DEFAULT 0,
  so_cau_dung         SMALLINT NOT NULL DEFAULT 0,
  so_cau_sai          SMALLINT NOT NULL DEFAULT 0,
  diem                DECIMAL(5,2) NULL,              -- thang 10
  bat_dau_luc         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  nop_luc             DATETIME NULL,
  thoi_gian_lam_giay  INT NULL,
  FOREIGN KEY (sinh_vien_id)       REFERENCES nguoi_dung(id),
  FOREIGN KEY (mon_hoc_id)         REFERENCES mon_hoc(id),
  FOREIGN KEY (chu_de_id)          REFERENCES chu_de(id),
  FOREIGN KEY (noi_dung_on_tap_id) REFERENCES noi_dung_on_tap(id),
  FOREIGN KEY (yeu_cau_sinh_id)    REFERENCES yeu_cau_sinh_cau_hoi(id),
  INDEX idx_bot_sinh_vien (sinh_vien_id, nop_luc),
  INDEX idx_bot_mon (mon_hoc_id)
);

-- Tạo sẵn khi bắt đầu làm bài (cố định bộ câu hỏi + thứ tự); điền đáp án khi SV chọn
CREATE TABLE bai_on_tap_tra_loi (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  bai_on_tap_id   BIGINT UNSIGNED NOT NULL,
  cau_hoi_id      BIGINT UNSIGNED NOT NULL,
  thu_tu          SMALLINT NOT NULL,
  dap_an_chon_id  BIGINT UNSIGNED NULL,
  dung            TINYINT(1) NULL,                    -- chấm khi nộp bài
  tra_loi_luc     DATETIME NULL,
  UNIQUE KEY uq_bai_cau_hoi (bai_on_tap_id, cau_hoi_id),
  FOREIGN KEY (bai_on_tap_id)  REFERENCES bai_on_tap(id) ON DELETE CASCADE,
  FOREIGN KEY (cau_hoi_id)     REFERENCES cau_hoi(id),
  FOREIGN KEY (dap_an_chon_id) REFERENCES dap_an(id),
  INDEX idx_botl_cau_hoi (cau_hoi_id)
);

-- Thống kê tích lũy theo (sinh viên, chủ đề), cập nhật sau mỗi lần nộp bài.
-- Phục vụ nhanh: "chủ đề còn yếu" (SV) và "chủ đề hay làm sai" (GV)
CREATE TABLE thong_ke_chu_de_sinh_vien (
  sinh_vien_id      BIGINT UNSIGNED NOT NULL,
  chu_de_id         BIGINT UNSIGNED NOT NULL,
  tong_so_da_lam    INT NOT NULL DEFAULT 0,
  so_cau_dung       INT NOT NULL DEFAULT 0,
  luyen_tap_cuoi    DATETIME NULL,
  PRIMARY KEY (sinh_vien_id, chu_de_id),
  FOREIGN KEY (sinh_vien_id) REFERENCES nguoi_dung(id),
  FOREIGN KEY (chu_de_id)    REFERENCES chu_de(id)
);

CREATE TABLE ke_hoach_on_tap (                        -- Kế hoạch ôn tập cá nhân hóa do AI lập
  id            BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  sinh_vien_id  BIGINT UNSIGNED NOT NULL,
  mon_hoc_id    BIGINT UNSIGNED NOT NULL,
  tieu_de       VARCHAR(200) NOT NULL,
  trang_thai    ENUM('DANG_THUC_HIEN','HOAN_THANH','HUY') NOT NULL DEFAULT 'DANG_THUC_HIEN',
  ngay_tao      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sinh_vien_id) REFERENCES nguoi_dung(id),
  FOREIGN KEY (mon_hoc_id)   REFERENCES mon_hoc(id)
);

CREATE TABLE ke_hoach_on_tap_muc (                    -- Từng mục trong kế hoạch ôn tập
  id             BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  ke_hoach_id    BIGINT UNSIGNED NOT NULL,
  chu_de_id      BIGINT UNSIGNED NOT NULL,
  mo_ta          VARCHAR(500),
  ngay_muc_tieu  DATE NULL,
  da_hoan_thanh  TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (ke_hoach_id) REFERENCES ke_hoach_on_tap(id) ON DELETE CASCADE,
  FOREIGN KEY (chu_de_id)   REFERENCES chu_de(id)
);

-- =====================================================================
-- NHÓM 6. TRỢ LÝ AI: HỘI THOẠI, TRÍCH DẪN, PHẢN HỒI, NHẬT KÝ AGENT
-- =====================================================================
CREATE TABLE cuoc_hoi_thoai (                         -- Cuộc hội thoại với Trợ lý AI
  id                      BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  nguoi_dung_id           BIGINT UNSIGNED NOT NULL,
  mon_hoc_id              BIGINT UNSIGNED NULL,
  muc_dich                ENUM('HOI_DAP','GIAI_THICH_DAP_AN','LUYEN_TAP','KE_HOACH_ON_TAP') NOT NULL DEFAULT 'HOI_DAP',
  cau_hoi_ngu_canh_id     BIGINT UNSIGNED NULL,       -- khi "Giải thích đáp án bằng AI"
  bai_on_tap_ngu_canh_id  BIGINT UNSIGNED NULL,
  tieu_de                 VARCHAR(200),
  ngay_tao                DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_cap_nhat           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ngay_xoa                DATETIME NULL,
  FOREIGN KEY (nguoi_dung_id)          REFERENCES nguoi_dung(id),
  FOREIGN KEY (mon_hoc_id)             REFERENCES mon_hoc(id),
  FOREIGN KEY (cau_hoi_ngu_canh_id)    REFERENCES cau_hoi(id),
  FOREIGN KEY (bai_on_tap_ngu_canh_id) REFERENCES bai_on_tap(id),
  INDEX idx_cht_nguoi_dung (nguoi_dung_id, ngay_cap_nhat)
);

CREATE TABLE tin_nhan (                               -- Tin nhắn trong hội thoại
  id                 BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  cuoc_hoi_thoai_id  BIGINT UNSIGNED NOT NULL,
  vai_tro            ENUM('NGUOI_DUNG','TRO_LY') NOT NULL,
  noi_dung           MEDIUMTEXT NOT NULL,
  trang_thai         ENUM('DANG_PHAT','HOAN_TAT','LOI') NOT NULL DEFAULT 'HOAN_TAT',
  co_can_cu          TINYINT(1) NULL,                 -- 0 = AI báo "không có căn cứ trong tài liệu"
  mo_hinh_llm        VARCHAR(100),
  so_token_prompt    INT,
  so_token_tra_loi   INT,
  ngay_tao           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (cuoc_hoi_thoai_id) REFERENCES cuoc_hoi_thoai(id) ON DELETE CASCADE,
  INDEX idx_tn_cuoc_hoi_thoai (cuoc_hoi_thoai_id, ngay_tao)
);

CREATE TABLE trich_dan (                              -- Trích dẫn nguồn (tên tài liệu, trang/slide)
  id                 BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  tin_nhan_id        BIGINT UNSIGNED NOT NULL,
  doan_id            CHAR(36) NULL,
  tai_lieu_id        BIGINT UNSIGNED NOT NULL,
  so_trang           INT NULL,
  thu_hang           TINYINT NOT NULL,
  diem_xep_hang_lai  FLOAT NULL,
  FOREIGN KEY (tin_nhan_id) REFERENCES tin_nhan(id) ON DELETE CASCADE,
  FOREIGN KEY (doan_id)     REFERENCES doan_tai_lieu(id) ON DELETE SET NULL,
  FOREIGN KEY (tai_lieu_id) REFERENCES tai_lieu(id)
);

CREATE TABLE danh_gia_tin_nhan (                      -- Đánh giá hữu ích / không hữu ích
  id             BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  tin_nhan_id    BIGINT UNSIGNED NOT NULL,
  nguoi_dung_id  BIGINT UNSIGNED NOT NULL,
  muc_danh_gia   ENUM('HUU_ICH','KHONG_HUU_ICH') NOT NULL,
  nhan_xet       VARCHAR(1000),
  ngay_tao       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_danh_gia (tin_nhan_id, nguoi_dung_id),
  FOREIGN KEY (tin_nhan_id)   REFERENCES tin_nhan(id) ON DELETE CASCADE,
  FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung(id)
);

-- Cấu hình AI được tạo ở nhóm 7; luot_chay_agent tham chiếu bằng ALTER ở cuối nhóm 7.
CREATE TABLE luot_chay_agent (                        -- Mỗi lượt Agent xử lý 1 câu hỏi
  id                  BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  tin_nhan_hoi_id     BIGINT UNSIGNED NOT NULL,
  tin_nhan_tra_loi_id BIGINT UNSIGNED NULL,
  nguoi_dung_id       BIGINT UNSIGNED NOT NULL,
  mon_hoc_id          BIGINT UNSIGNED NULL,
  chu_de_id           BIGINT UNSIGNED NULL,           -- chủ đề AI phân loại => thống kê "chủ đề hay hỏi"
  y_dinh              ENUM('KIEN_THUC','KET_QUA_HOC_TAP','SINH_CAU_HOI','GIAI_THICH_DAP_AN','KE_HOACH_ON_TAP','KHAC') NULL,
  cau_hinh_id         BIGINT UNSIGNED NULL,           -- cấu hình AI đang dùng lúc đó
  trang_thai          ENUM('DANG_CHAY','THANH_CONG','LOI') NOT NULL DEFAULT 'DANG_CHAY',
  tong_so_buoc        TINYINT,
  ms_token_dau        INT,                            -- thời gian tới token đầu tiên (ms)
  ms_tong             INT,                            -- tổng thời gian phản hồi (ms)
  thong_bao_loi       TEXT,
  ngay_tao            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tin_nhan_hoi_id)     REFERENCES tin_nhan(id) ON DELETE CASCADE,
  FOREIGN KEY (tin_nhan_tra_loi_id) REFERENCES tin_nhan(id) ON DELETE SET NULL,
  FOREIGN KEY (nguoi_dung_id)       REFERENCES nguoi_dung(id),
  FOREIGN KEY (mon_hoc_id)          REFERENCES mon_hoc(id),
  FOREIGN KEY (chu_de_id)           REFERENCES chu_de(id),
  INDEX idx_lca_ngay (ngay_tao),
  INDEX idx_lca_chu_de (mon_hoc_id, chu_de_id)
);

CREATE TABLE luot_goi_cong_cu (                       -- Từng bước gọi công cụ của Agent (vòng lặp ReAct)
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  luot_chay_id    BIGINT UNSIGNED NOT NULL,
  buoc            TINYINT NOT NULL,
  ten_cong_cu     ENUM('TRA_CUU_TAI_LIEU','TRA_CUU_KET_QUA_HOC_TAP','SINH_CAU_HOI','GIAI_THICH_DAP_AN','LAP_KE_HOACH') NOT NULL,
  du_lieu_vao     JSON,
  tom_tat_ket_qua TEXT,
  trang_thai      ENUM('THANH_CONG','LOI') NOT NULL,
  ms_xu_ly        INT,
  thong_bao_loi   TEXT,
  ngay_tao        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (luot_chay_id) REFERENCES luot_chay_agent(id) ON DELETE CASCADE,
  INDEX idx_lgcc_luot (luot_chay_id, buoc)
);

-- =====================================================================
-- NHÓM 7. CẤU HÌNH AI & ĐÁNH GIÁ CHẤT LƯỢNG (Quản trị viên)
-- =====================================================================
-- Mỗi lần sửa cấu hình = 1 dòng mới (giữ lịch sử); chỉ 1 dòng dang_ap_dung = 1
CREATE TABLE cau_hinh_ai (
  id                 BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  so_phien_ban       INT NOT NULL,
  mo_hinh_llm        VARCHAR(100) NOT NULL,           -- vd: qwen2.5:7b
  mo_hinh_embedding  VARCHAR(100) NOT NULL,           -- vd: bge-m3
  mo_hinh_reranker   VARCHAR(100) NOT NULL,           -- vd: bge-reranker-v2-m3
  kich_thuoc_doan    INT NOT NULL DEFAULT 800,
  do_chong_lap       INT NOT NULL DEFAULT 100,
  top_k              TINYINT NOT NULL DEFAULT 20,     -- số đoạn lấy từ vector / BM25
  top_n_rerank       TINYINT NOT NULL DEFAULT 5,      -- số đoạn giữ lại sau rerank
  nhiet_do           DECIMAL(3,2) NOT NULL DEFAULT 0.20,
  prompt_he_thong    TEXT NOT NULL,
  dang_ap_dung       TINYINT(1) NOT NULL DEFAULT 0,
  nguoi_cap_nhat_id  BIGINT UNSIGNED NOT NULL,
  ngay_tao           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (nguoi_cap_nhat_id) REFERENCES nguoi_dung(id)
);
ALTER TABLE luot_chay_agent
  ADD CONSTRAINT fk_lca_cau_hinh FOREIGN KEY (cau_hinh_id) REFERENCES cau_hinh_ai(id);

-- Bộ câu hỏi kiểm thử (Golden Dataset) + kết quả chạy đánh giá (Ragas)
CREATE TABLE ca_kiem_thu (
  id                 BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  mon_hoc_id         BIGINT UNSIGNED NOT NULL,
  cau_hoi            TEXT NOT NULL,
  dap_an_chuan       TEXT,
  doan_chuan_id      CHAR(36) NULL,
  tai_lieu_chuan_id  BIGINT UNSIGNED NULL,
  trang_chuan        INT NULL,
  ngoai_pham_vi      TINYINT(1) NOT NULL DEFAULT 0,   -- câu ngoài tài liệu: AI phải báo "không có căn cứ"
  FOREIGN KEY (mon_hoc_id)        REFERENCES mon_hoc(id),
  FOREIGN KEY (tai_lieu_chuan_id) REFERENCES tai_lieu(id)
);

CREATE TABLE luot_danh_gia (
  id                      BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  cau_hinh_id             BIGINT UNSIGNED NOT NULL,
  hit_rate_5              DECIMAL(5,4),
  mrr                     DECIMAL(5,4),
  do_trung_thuc           DECIMAL(5,4),               -- faithfulness
  do_lien_quan            DECIMAL(5,4),               -- answer relevancy
  do_chinh_xac_trich_dan  DECIMAL(5,4),
  ty_le_ngoai_pham_vi     DECIMAL(5,4),
  ms_token_dau_tb         INT,
  nguoi_chay_id           BIGINT UNSIGNED NOT NULL,
  ngay_tao                DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (cau_hinh_id)   REFERENCES cau_hinh_ai(id),
  FOREIGN KEY (nguoi_chay_id) REFERENCES nguoi_dung(id)
);

CREATE TABLE ket_qua_danh_gia (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  luot_danh_gia_id  BIGINT UNSIGNED NOT NULL,
  ca_kiem_thu_id    BIGINT UNSIGNED NOT NULL,
  cau_tra_loi       MEDIUMTEXT,
  doan_truy_xuat    JSON,
  hit_5             TINYINT(1),
  nghich_dao_hang   DECIMAL(5,4),                     -- reciprocal rank
  do_trung_thuc     DECIMAL(5,4),
  ms_xu_ly          INT,
  FOREIGN KEY (luot_danh_gia_id) REFERENCES luot_danh_gia(id) ON DELETE CASCADE,
  FOREIGN KEY (ca_kiem_thu_id)   REFERENCES ca_kiem_thu(id)
);

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- VIEW PHỤC VỤ PHÂN QUYỀN & THỐNG KÊ
-- =====================================================================
-- Môn học mà mỗi sinh viên được phép truy cập (lọc câu hỏi, tài liệu, và filter khi tìm trong Qdrant)
CREATE OR REPLACE VIEW v_mon_hoc_cua_sinh_vien AS
SELECT ls.sinh_vien_id, lm.mon_hoc_id
FROM lop_sinh_vien ls
JOIN lop_mon_hoc lm ON lm.lop_id = ls.lop_id;

-- GV: tỷ lệ sai theo chủ đề và lớp (chủ đề sinh viên hay làm sai)
CREATE OR REPLACE VIEW v_ty_le_sai_theo_chu_de_lop AS
SELECT ls.lop_id, ch.mon_hoc_id, ch.chu_de_id,
       COUNT(*) AS tong_so_tra_loi,
       SUM(tl.dung = 0) AS so_tra_loi_sai,
       ROUND(SUM(tl.dung = 0) / COUNT(*) * 100, 2) AS ty_le_sai_phan_tram
FROM bai_on_tap_tra_loi tl
JOIN bai_on_tap b        ON b.id = tl.bai_on_tap_id AND b.trang_thai = 'DA_NOP'
JOIN lop_sinh_vien ls    ON ls.sinh_vien_id = b.sinh_vien_id
JOIN cau_hoi ch          ON ch.id = tl.cau_hoi_id
GROUP BY ls.lop_id, ch.mon_hoc_id, ch.chu_de_id;

-- GV: chủ đề sinh viên hay hỏi AI
CREATE OR REPLACE VIEW v_so_luot_hoi_ai_theo_chu_de AS
SELECT mon_hoc_id, chu_de_id, DATE(ngay_tao) AS ngay, COUNT(*) AS so_luot_hoi
FROM luot_chay_agent
WHERE chu_de_id IS NOT NULL
GROUP BY mon_hoc_id, chu_de_id, DATE(ngay_tao);

-- =====================================================================
-- QDRANT (không phải SQL) - collection "doan_tai_lieu"
--   vector   : dense 1024 chiều (bge-m3), khoảng cách Cosine, chỉ mục HNSW
--   point id : = doan_tai_lieu.id (UUID)
--   payload  : { doan_id, tai_lieu_id, mon_hoc_id, chu_de_id,
--                tieu_de_tai_lieu, so_trang, thu_tu_doan }
--   payload index (để lọc nhanh): mon_hoc_id, tai_lieu_id
--   Khi truy vấn: filter mon_hoc_id IN (v_mon_hoc_cua_sinh_vien của người hỏi)
-- =====================================================================

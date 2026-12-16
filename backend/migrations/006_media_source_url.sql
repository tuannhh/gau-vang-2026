-- 006: ảnh tải về từ link ngoài (ảnh dán từ trang khác được lưu về máy chủ và nén khi lưu bài).
ALTER TABLE media MODIFY source ENUM('upload','gdrive','seed','url') NOT NULL DEFAULT 'upload';

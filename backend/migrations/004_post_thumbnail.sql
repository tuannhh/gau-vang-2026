-- 004: ảnh thumbnail riêng cho bài viết (hiện ở danh sách tin + ảnh khi chia sẻ Facebook, tỉ lệ 1.91:1),
-- tách khỏi ảnh đầu bài (cover_media_id, không bắt buộc, hiện vừa chiều ngang bài).
ALTER TABLE posts
  ADD COLUMN thumbnail_media_id INT UNSIGNED NULL AFTER cover_media_id,
  ADD CONSTRAINT fk_posts_thumbnail FOREIGN KEY (thumbnail_media_id) REFERENCES media(id) ON DELETE SET NULL;

-- Bài cũ: dùng ảnh đại diện hiện có làm thumbnail để danh sách tin không bị mất ảnh.
UPDATE posts SET thumbnail_media_id = cover_media_id WHERE thumbnail_media_id IS NULL AND cover_media_id IS NOT NULL;

-- Nội dung dán từ trang khác mang theo nền trắng (background-color) → hiện thành dải "highlight" trên nền trang.
UPDATE posts SET content_html = REGEXP_REPLACE(content_html, 'background-color:[^;"]*;?', '') WHERE content_html LIKE '%background-color%';
UPDATE posts SET content_html = REPLACE(content_html, ' style=""', '') WHERE content_html LIKE '% style=""%';

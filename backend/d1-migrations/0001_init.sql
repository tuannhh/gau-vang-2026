-- 0001: lược đồ D1 (SQLite) của CMS Gấu Vàng — gộp từ các migration MySQL 001–008 (backend/migrations, giữ nguyên để đối chiếu).
-- Quy ước:
--  * Thời gian lưu dạng chữ ISO 8601 UTC "2026-12-23T03:00:00.000Z" (so sánh chuỗi = so sánh thời gian, trả thẳng ra JSON).
--  * Cột search_text: nội dung tìm kiếm đã bỏ dấu + chữ thường (SQLite không có collation bỏ dấu như MySQL). App tự điền.
--  * updated_at do câu UPDATE của app đặt (SQLite không có ON UPDATE CURRENT_TIMESTAMP).

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('admin','editor')),
  is_active INTEGER NOT NULL DEFAULT 1,
  token_version INTEGER NOT NULL DEFAULT 0,
  last_login_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now'))
);

CREATE TABLE media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  storage_key TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  width INTEGER NULL,
  height INTEGER NULL,
  alt_text TEXT NULL,
  source TEXT NOT NULL DEFAULT 'upload' CHECK (source IN ('upload','gdrive','seed','url')),
  source_ref TEXT NULL,
  uploaded_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  search_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now'))
);
CREATE INDEX ix_media_created ON media (created_at);
CREATE INDEX ix_media_source ON media (source, source_ref);
CREATE INDEX ix_media_uploaded_by ON media (uploaded_by);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id INTEGER NULL REFERENCES categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NULL,
  layout TEXT NOT NULL DEFAULT 'news' CHECK (layout IN ('news','video','story')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  show_on_home INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now'))
);
CREATE INDEX ix_categories_parent ON categories (parent_id);

CREATE TABLE posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NULL REFERENCES categories(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  excerpt TEXT NULL,
  content_html TEXT NULL,
  cover_media_id INTEGER NULL REFERENCES media(id) ON DELETE SET NULL,
  thumbnail_media_id INTEGER NULL REFERENCES media(id) ON DELETE SET NULL,
  video_url TEXT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  is_featured INTEGER NOT NULL DEFAULT 0,
  published_at TEXT NULL,
  author_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  view_count INTEGER NOT NULL DEFAULT 0,
  search_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now'))
);
CREATE INDEX ix_posts_public ON posts (status, published_at);
CREATE INDEX ix_posts_category ON posts (category_id, status, published_at);
CREATE INDEX ix_posts_cover ON posts (cover_media_id);
CREATE INDEX ix_posts_thumbnail ON posts (thumbnail_media_id);
CREATE INDEX ix_posts_author ON posts (author_id);

CREATE TABLE post_attachments (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  media_id INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (post_id, media_id)
);
CREATE INDEX ix_post_attachments_media ON post_attachments (media_id);

CREATE TABLE post_related (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  related_post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (post_id, related_post_id)
);
CREATE INDEX ix_post_related_target ON post_related (related_post_id);

CREATE TABLE awards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NULL,
  icon_media_id INTEGER NULL REFERENCES media(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now'))
);
CREATE INDEX ix_awards_icon ON awards (icon_media_id);

CREATE TABLE laureates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL,
  award_id INTEGER NOT NULL REFERENCES awards(id),
  full_name TEXT NOT NULL,
  position TEXT NULL,
  unit TEXT NULL,
  photo_media_id INTEGER NULL REFERENCES media(id) ON DELETE SET NULL,
  quote TEXT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  search_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now'))
);
CREATE INDEX ix_laureates_year ON laureates (year, award_id, sort_order);
CREATE INDEX ix_laureates_award ON laureates (award_id);
CREATE INDEX ix_laureates_photo ON laureates (photo_media_id);

CREATE TABLE gallery_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NULL,
  media_id INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  caption TEXT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now'))
);
CREATE INDEX ix_gallery_year ON gallery_items (year, sort_order);
CREATE INDEX ix_gallery_media ON gallery_items (media_id);

CREATE TABLE site_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now'))
);

CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NULL,
  ip TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now'))
);
CREATE INDEX ix_audit_created ON audit_logs (created_at);

CREATE TABLE event_locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  venue TEXT NULL,
  address TEXT NULL,
  event_at TEXT NOT NULL,
  banner_media_id INTEGER NULL REFERENCES media(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now'))
);
CREATE INDEX ix_locations_order ON event_locations (is_visible, sort_order, event_at);
CREATE INDEX ix_locations_banner ON event_locations (banner_media_id);

CREATE TABLE performances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  video_url TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('youtube','vimeo')),
  video_id TEXT NOT NULL,
  thumbnail_media_id INTEGER NULL REFERENCES media(id) ON DELETE SET NULL,
  provider_thumb_url TEXT NULL,
  year INTEGER NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S.000Z','now'))
);
CREATE INDEX ix_perf_order ON performances (is_visible, sort_order, id);
CREATE INDEX ix_perf_thumb ON performances (thumbnail_media_id);

-- Bộ đếm đăng nhập sai dùng chung (reset_at: mili-giây Unix)
CREATE TABLE rate_limits (
  k TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
CREATE INDEX ix_rate_limits_reset ON rate_limits (reset_at);

-- "Chốt điều kiện" của lô ghi (xem src/repositories/db.js, hàm guard).
-- D1 không có khoá dòng / transaction tương tác. Điều kiện nghiệp vụ được kiểm tra NGAY TRONG lô ghi: điều kiện sai
-- thì câu chốt chèn 1 dòng vi phạm CHECK → D1 huỷ cả lô. Tên ràng buộc trong thông báo lỗi cho biết điều kiện nào sai.
-- Bảng này luôn rỗng.
CREATE TABLE tx_guards (
  code TEXT NOT NULL,
  CONSTRAINT media_missing CHECK (code <> 'media_missing'),
  CONSTRAINT media_key_missing CHECK (code <> 'media_key_missing'),
  CONSTRAINT media_in_use CHECK (code <> 'media_in_use'),
  CONSTRAINT post_missing CHECK (code <> 'post_missing'),
  CONSTRAINT category_missing CHECK (code <> 'category_missing'),
  CONSTRAINT category_slug_taken CHECK (code <> 'category_slug_taken'),
  CONSTRAINT category_parent_missing CHECK (code <> 'category_parent_missing'),
  CONSTRAINT category_parent_nested CHECK (code <> 'category_parent_nested'),
  CONSTRAINT category_has_children CHECK (code <> 'category_has_children'),
  CONSTRAINT user_missing CHECK (code <> 'user_missing'),
  CONSTRAINT last_admin CHECK (code <> 'last_admin'),
  CONSTRAINT self_lock CHECK (code <> 'self_lock'),
  CONSTRAINT unknown_guard CHECK (code IN ('media_missing', 'media_key_missing', 'media_in_use', 'post_missing', 'category_missing', 'category_slug_taken', 'category_parent_missing', 'category_parent_nested', 'category_has_children', 'user_missing', 'last_admin', 'self_lock'))
);

-- Địa điểm đầu tiên theo key visual: Hà Nội, 14/01/2027 18:00 giờ VN (sửa được trong CMS)
INSERT INTO event_locations (name, venue, address, event_at, sort_order)
VALUES ('Hà Nội', 'Nhà hát Quân đội', '130 đường Hồ Tùng Mậu, Phú Diễn, Hà Nội', '2027-01-14T11:00:00.000Z', 1);

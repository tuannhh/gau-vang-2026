-- 002: địa điểm tổ chức lễ trao giải (mỗi địa điểm 1 slide banner + đồng hồ đếm ngược riêng)
--      và tiết mục văn nghệ (video YouTube/Vimeo).
CREATE TABLE IF NOT EXISTS event_locations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,              -- hiển thị trên banner, vd "Hà Nội"
  venue VARCHAR(255) NULL,                 -- địa điểm chi tiết (không bắt buộc)
  event_at DATETIME NOT NULL,              -- giờ bắt đầu, lưu UTC
  banner_media_id INT UNSIGNED NULL,       -- ảnh nền riêng (để trống = dùng nền key visual chung)
  sort_order INT NOT NULL DEFAULT 0,
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_locations_order (is_visible, sort_order, event_at),
  CONSTRAINT fk_locations_banner FOREIGN KEY (banner_media_id) REFERENCES media(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Địa điểm đầu tiên theo key visual: Hà Nội, 14/01/2027 (giờ mặc định 18:00 giờ VN = 11:00 UTC, sửa được trong CMS)
INSERT INTO event_locations (name, event_at, sort_order)
SELECT 'Hà Nội', '2027-01-14 11:00:00', 1 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM event_locations);

CREATE TABLE IF NOT EXISTS performances (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  video_url VARCHAR(500) NOT NULL,
  provider ENUM('youtube','vimeo') NOT NULL,
  video_id VARCHAR(64) NOT NULL,
  thumbnail_media_id INT UNSIGNED NULL,    -- ảnh tự tải lên; để trống thì dùng ảnh của YouTube/Vimeo
  provider_thumb_url VARCHAR(500) NULL,
  year SMALLINT UNSIGNED NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_perf_order (is_visible, sort_order, id),
  CONSTRAINT fk_perf_thumb FOREIGN KEY (thumbnail_media_id) REFERENCES media(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

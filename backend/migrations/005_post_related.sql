-- 005: tin liên quan ("Đọc tiếp") do người đăng chọn cho từng bài, có thứ tự.
CREATE TABLE IF NOT EXISTS post_related (
  post_id INT UNSIGNED NOT NULL,
  related_post_id INT UNSIGNED NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (post_id, related_post_id),
  KEY ix_post_related_target (related_post_id),
  CONSTRAINT fk_pr_post FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
  CONSTRAINT fk_pr_related FOREIGN KEY (related_post_id) REFERENCES posts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

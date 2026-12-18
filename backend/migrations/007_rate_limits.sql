-- 007: bộ đếm giới hạn tần suất dùng chung giữa các instance Cloud Run (đăng nhập sai).
-- Idempotent: chạy lại không lỗi.
CREATE TABLE IF NOT EXISTS rate_limits (
  k VARCHAR(190) NOT NULL PRIMARY KEY,
  hits INT NOT NULL,
  reset_at DATETIME(3) NOT NULL,
  KEY ix_rate_limits_reset (reset_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

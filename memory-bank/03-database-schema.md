# 03. Cơ sở dữ liệu

Migration: `backend/migrations/*.sql`, chạy bởi `scripts/migrate.js` (khoá `GET_LOCK` để nhiều instance khởi động cùng lúc không đụng nhau; bảng `schema_migrations` ghi file đã chạy). Container BE chạy migrate trước khi start.

| Bảng | Vai trò | Ghi chú |
|---|---|---|
| users | Tài khoản CMS | `role` admin/editor, `token_version` để thu hồi JWT |
| media | File đã lưu | `source` upload/gdrive/seed, `source_ref` = Drive file ID (chống nhập trùng) |
| categories | Chuyên mục | `layout` news/video/story, `parent_id`, `show_on_home`, `is_visible` |
| posts | Bài viết | `status` draft/published, `published_at` (hẹn giờ), `is_featured`, `video_url`, `view_count`; `thumbnail_media_id` = ảnh danh sách tin + ảnh chia sẻ Facebook (1200×630), `cover_media_id` = ảnh đầu bài (không bắt buộc). Migration 004 thêm `thumbnail_media_id` (bài cũ lấy từ cover) và xoá `background-color` khỏi nội dung cũ |
| post_attachments | File đính kèm bài | PK (post_id, media_id), cascade |
| awards | 11 hạng mục giải | `icon_media_id`, `sort_order` theo tài liệu |
| laureates | Người đạt giải | `year`, `award_id`, `full_name`, `position`, `unit`, `photo_media_id`, `quote` |
| gallery_items | Thư viện ảnh | `year`, `caption`, `is_visible` |
| site_settings | Cấu hình dạng key-value | Chỉ nhận key trong `SETTING_DEFAULTS` (catalog.service.js) |
| audit_logs | Nhật ký thao tác ghi | user, action, entity, ip |

Mọi thời gian lưu UTC (`timezone: 'Z'` trong pool). FE hiển thị theo Asia/Ho_Chi_Minh.

## Bảng thêm ở migration 002
- `event_locations`: lễ trao giải theo từng địa điểm (name, venue = nơi tổ chức, `address` = địa chỉ (migration 003), `event_at` DATETIME **UTC**, `banner_media_id` → media, sort_order, is_visible). Bảng rỗng thì seed 1 dòng Hà Nội 2027-01-14 11:00 UTC (18:00 giờ VN; giờ là giả định). Migration 003 điền Hà Nội: Nhà hát Quân đội – 130 đường Hồ Tùng Mậu, Phú Diễn, Hà Nội (chỉ khi còn trống).
- `performances`: video văn nghệ (title, video_url, provider youtube/vimeo, video_id, `thumbnail_media_id` → media, provider_thumb_url, year, sort_order, is_visible).
- `media.usage()` tính cả 2 khoá ngoại trên để chặn xoá file đang dùng.

## Seed (`npm run seed`, idempotent)
`docker compose --profile tools run --rm seed`: tạo admin từ `ADMIN_EMAIL/ADMIN_PASSWORD`, 11 giải kèm icon, 720 người đạt giải, 4 chuyên mục, 7 bài mẫu, 7 ảnh thư viện (chú thích "ảnh minh hoạ"). Bài và ảnh mẫu là ảnh AI — cần thay bằng ảnh thật.

Không nhập mã nhân viên và cờ "đã nghỉ việc" từ file Excel (dữ liệu nhân sự, không cần cho trang công khai).

## Bảng thêm ở migration 005
| Bảng | Mục đích | Ghi chú |
|---|---|---|
| post_related | Tin liên quan ("Đọc tiếp") người đăng chọn cho từng bài | khoá chính (`post_id`, `related_post_id`), `sort_order` giữ thứ tự; xoá bài nào thì dòng liên quan tự xoá (CASCADE cả 2 phía) |

## Migration 006
- `media.source` thêm giá trị `url`: ảnh tải về từ link ngoài khi lưu bài; `source_ref` = `sha256:<hash link>` để không tải trùng.

## Migration 007
| Bảng | Mục đích | Ghi chú |
|---|---|---|
| rate_limits | Bộ đếm giới hạn tần suất dùng chung giữa các instance (đăng nhập sai) | `k` = `login:<ip>`, `hits`, `reset_at` (DATETIME(3), giờ DB); dòng hết hạn hơn 1 ngày tự dọn dần. `CREATE TABLE IF NOT EXISTS` nên chạy lại an toàn |

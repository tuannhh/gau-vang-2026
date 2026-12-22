# 07. Triển khai

## Docker (máy local)
```
docker compose up -d --build
docker compose --profile tools run --rm seed     # lần đầu
```
Service: `db` (mysql 8.4, volume db-data), `backend` (cổng `BACKEND_PORT`), `frontend` (cổng `FRONTEND_PORT`), `seed` (profile tools). File upload ở volume `media-data`.
Máy hiện tại: BE http://localhost:8140 (CMS `/admin`), FE http://localhost:3140 (cổng 8080 đã bị chiếm).

## Biến môi trường (xem `.env.example`)
| Biến | Ý nghĩa |
|---|---|
| PUBLIC_BASE_URL | URL công khai của BE (dùng để dựng link ảnh) |
| CORS_ORIGINS | Origin của FE, cách nhau dấu phẩy |
| DB_HOST/PORT/USER/PASSWORD/NAME, DB_SOCKET_PATH | MySQL; Cloud SQL dùng socket `/cloudsql/<instance>` |
| JWT_SECRET | ≥32 ký tự khi production |
| STORAGE_DRIVER | `local` hoặc `gcs`; `gcs` cần GCS_BUCKET (tuỳ chọn GCS_PUBLIC_BASE_URL) |
| MAX_UPLOAD_MB | Mặc định 25 |
| GOOGLE_API_KEY | Chỉ cần khi nhập cả thư mục Drive. Máy dev: lấy dòng "Google Drive API" trong `D:\API\API.txt`, đã ghi vào `.env`. Cloud Run: đưa vào Secret Manager |
| ADMIN_EMAIL / ADMIN_PASSWORD | Tài khoản admin đầu tiên do seed tạo |
| API_INTERNAL_URL (FE) | URL BE mà server Next gọi tới |
| SITE_URL (FE) | URL công khai của FE (link chia sẻ, ảnh OG). Đọc lúc chạy; không dùng `NEXT_PUBLIC_*` vì Next.js gắn cứng lúc build |
| INTERNAL_API_TOKEN (FE + BE) | Mã dùng chung ≥32 ký tự. FE render trang gọi API từ máy chủ nên mọi khách chung 1 IP: có mã thì BE không tính giới hạn 300 request/phút cho lượt render; lượt trình duyệt gọi qua proxy `/api/public/*` vẫn bị giới hạn theo IP thật (FE gửi `X-Client-IP` lấy từ phần cuối `X-Forwarded-For`) |

## Cloud Run (đang chạy bản thử)
- Project `prapplication-479309`, vùng `asia-southeast1`.
- Website: https://gau-vang-web-ksesady2lq-as.a.run.app — CMS: https://gau-vang-api-ksesady2lq-as.a.run.app/admin
- Triển khai lại: `.\scripts\deploy-cloudrun.ps1 -Tag vN` (build bằng Cloud Build rồi deploy BE và FE; thêm `-Seed` để chạy job seed).
- Bản đang chạy: `v18` (2026-12-23, commit ff51b90, revision `gau-vang-api-00019-s5l`, `gau-vang-web-00017-pk6`; migration 008 đã chạy). Quay lại v17: `gcloud run services update-traffic gau-vang-api --to-revisions gau-vang-api-00018-pn6=100` và `gau-vang-web --to-revisions gau-vang-web-00016-htt=100` (migration 008 chỉ đổi 1 câu mô tả, v17 vẫn chạy được). Backup on-demand trước deploy: id `1797983397295`.
- `/healthz` trên Cloud Run trả 404 của Google (đường dẫn dành riêng của Cloud Run), không phải lỗi app; kiểm tra sống bằng `/readyz`.
- Bản trước: `v17` (2026-12-18, backup `1797561014343`), `v16` (2026-12-16). Migration chạy tự động khi container BE khởi động (khoá `GET_LOCK`), nên bản v3 không cần `-Seed`.

| Thành phần | Tên | Ghi chú |
|---|---|---|
| Cloud SQL | `gau-vang-mysql` (MySQL 8.4, db-f1-micro, 10 GB SSD tự tăng, backup 19:00 UTC) | DB và user `gauvang`. Mật khẩu root chỉ lưu ở `.env.cloudrun` trên máy dev (không commit) |
| Bucket ảnh | `gs://gau-vang-media-prapplication-479309` | Công khai đọc (allUsers objectViewer), uniform access. Ảnh upload hoặc nhập từ Drive đều được chép vào đây vì Cloud Run không có ổ đĩa lưu lâu dài |
| Artifact Registry | `gau-vang` (image `api`, `web`) | |
| Service account | `gau-vang-api` (Cloud SQL client, ghi bucket, đọc secret), `gau-vang-web` (chỉ đọc secret mã nội bộ) | |
| Secret Manager | `gau-vang-db-password`, `-jwt-secret`, `-admin-email`, `-admin-password`, `-google-api-key`, `-internal-token` | Tài khoản admin trên Cloud giống tài khoản trong `.env` máy dev |
| Cloud Run | `gau-vang-api` (tối đa 3 instance, giữ số kết nối DB trong giới hạn của f1-micro), `gau-vang-web` (tối đa 10), job `gau-vang-seed` | min-instances 0: không có khách thì không tốn tiền, lượt đầu tiên chờ khởi động vài giây |

User DB `gauvang` tạo bằng gcloud nên có quyền `cloudsqlsuperuser` trên instance; instance chỉ dùng riêng cho Gấu Vàng nên chấp nhận. Muốn chặt hơn thì GRANT riêng trên database `gauvang`.

Chi phí chính là Cloud SQL f1-micro, khoảng 9–10 USD/tháng; Cloud Run và bucket gần như không đáng kể ở lượng truy cập nội bộ.
Trước ngày lễ nên đặt `--min-instances 1` cho cả 2 service để không ai phải chờ khởi động.

## Phục hồi migration chạy dở (003/004)
Triệu chứng: BE không khởi động, log migrate báo trùng cột/khoá ngoại. Không sửa file migration.
1. Xem bản ghi: `SELECT name FROM schema_migrations ORDER BY name;` — file lỗi chưa có tên ở đây.
2. Kiểm trạng thái thật: `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='event_locations' AND COLUMN_NAME='address';` (003) hoặc cột `posts.thumbnail_media_id` + `information_schema.TABLE_CONSTRAINTS` có `fk_posts_thumbnail` (004).
3. Chạy tay phần còn thiếu (DDL nào chưa có thì chạy; các câu `UPDATE` trong 003/004 có điều kiện nên chạy lại an toàn).
4. Ghi nhận: `INSERT INTO schema_migrations (name) VALUES ('003_location_address.sql');` (hoặc 004), rồi khởi động lại BE.
Nên sao lưu (Cloud SQL backup on-demand) trước bước 3.

## Kế hoạch tách quyền tài khoản DB (đã duyệt 17/12/2026, làm sau đợt deploy v17)
Hiện app và migrate dùng chung user `gauvang` (quyền rộng). Mục tiêu: app chỉ có quyền dữ liệu.
1. Tách migrate khỏi lúc app khởi động: Cloud Run Job `gau-vang-migrate` chạy `node scripts/migrate.js` trước mỗi lần deploy; app bỏ bước migrate khi start (cờ cấu hình, mặc định giữ hành vi cũ cho local).
2. Tạo user `gauvang_app`: `GRANT SELECT, INSERT, UPDATE, DELETE ON gauvang.* TO 'gauvang_app'@'%';` (cần thêm `EXECUTE` nếu sau này dùng procedure). `GET_LOCK` không cần quyền riêng.
3. Mật khẩu mới vào Secret Manager (người có quyền GCP tạo, Claude không xử lý secret); service `gau-vang-api` đổi `DB_USER`/`DB_PASSWORD` sang user mới; job migrate giữ user cũ.
4. Smoke: đăng nhập CMS, đăng bài, upload, xoá file; log không có `command denied`.
5. Rollback: trả `DB_USER` của service về user cũ (revision trước).


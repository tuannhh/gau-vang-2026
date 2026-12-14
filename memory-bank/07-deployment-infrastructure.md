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

## Cloud Run (bước tiếp theo)
1. Cloud SQL MySQL 8.4; gắn vào service BE, đặt `DB_SOCKET_PATH=/cloudsql/<project>:<region>:<instance>`.
2. Bucket GCS công khai đọc cho ảnh; `STORAGE_DRIVER=gcs`, `GCS_BUCKET=...`; service account BE có quyền ghi bucket.
3. Secret Manager cho `JWT_SECRET`, `DB_PASSWORD`, `ADMIN_PASSWORD`, `GOOGLE_API_KEY`.
4. Build 2 image (`backend/Dockerfile`, `frontend/Dockerfile`) lên Artifact Registry, deploy 2 service riêng. FE đặt `API_INTERNAL_URL` = URL service BE; BE đặt `CORS_ORIGINS` = URL FE, `PUBLIC_BASE_URL` = URL BE.
5. Seed 1 lần bằng Cloud Run Job dùng image BE, lệnh `node scripts/seed.js`.
Cả hai image đọc `PORT` do Cloud Run cấp; BE không giữ trạng thái trong bộ nhớ.

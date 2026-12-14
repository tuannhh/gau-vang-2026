# Website Gấu Vàng MISA 2026

Trang tin tức cho Lễ trao giải Gấu Vàng 2026: **CMS** (backend + trang quản trị) và **website công khai** (frontend) chạy ở 2 link riêng.

```
backend/    API Express + MySQL, CMS tại /admin
frontend/   Next.js — trang tin tức công khai
memory-bank/ tài liệu dự án (đọc trước khi sửa code)
scripts/    chuẩn hoá danh sách người đạt giải từ Excel
design/gen/ brief và ảnh do Codex / Antigravity tạo
```

## Chạy bằng Docker

1. Tạo file cấu hình: `cp .env.example .env` rồi điền mật khẩu và `JWT_SECRET` (máy hiện tại đã có `.env`).
2. Khởi động:
   ```
   docker compose up -d --build
   ```
3. Lần đầu, nạp dữ liệu (tài khoản admin, 11 giải, 720 người đạt giải, bài mẫu):
   ```
   docker compose --profile tools run --rm seed
   ```

| | Địa chỉ (theo `.env` hiện tại) |
|---|---|
| Website | http://localhost:3140 |
| CMS | http://localhost:8140/admin |
| API | http://localhost:8140/api/v1 |

Tài khoản admin đầu tiên: `ADMIN_EMAIL` / `ADMIN_PASSWORD` trong `.env`. Đổi mật khẩu sau lần đăng nhập đầu.

## Dùng CMS
- **Bài viết**: chọn chuyên mục, ảnh bìa, đính kèm file, gắn video YouTube/Drive, đặt giờ đăng.
- **Thư viện file**: kéo thả để upload, hoặc dán link Google Drive. File hoặc thư mục chia sẻ "Bất kỳ ai có đường liên kết" đều nhập được (nhập thư mục dùng `GOOGLE_API_KEY` trong `.env`). Thư mục con và file Google Docs/Sheets/Slides gốc không nhập được; CMS liệt kê chúng kèm lý do.
- **Cấu hình trang**: điền ngày giờ, địa điểm lễ trao giải (có ngày thì trang chủ hiện đếm ngược), thông tin liên hệ.
- **Người đạt giải**: thêm ảnh chân dung (năm nào cũng được); ảnh hiện trong thẻ chi tiết khi rê chuột vào tên.

## Triển khai Cloud Run
Xem `memory-bank/07-deployment-infrastructure.md`: Cloud SQL (socket), `STORAGE_DRIVER=gcs` + bucket, Secret Manager, 2 service riêng cho backend và frontend, seed bằng Cloud Run Job.

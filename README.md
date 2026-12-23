# Website Gấu Vàng MISA 2026 — bản Cloudflare

Trang tin tức cho Lễ trao giải Gấu Vàng 2026, chạy serverless trên Cloudflare: **CMS + API** và **website công khai** là 2 Worker riêng.
(Bản Cloud Run + MySQL đang chạy thật nằm ở nhánh `main`.)

```
backend/     Worker "gau-vang-api": API Express, CMS tại /admin, database D1, kho file R2
frontend/    Worker "gau-vang-web": website Next.js (OpenNext)
memory-bank/ tài liệu dự án (đọc trước khi sửa code)
scripts/     chuẩn hoá danh sách người đạt giải từ Excel
design/gen/  brief và ảnh do Codex / Antigravity tạo
```

## Chạy thử trên máy (không cần tài khoản Cloudflare)

1. Cài thư viện: `npm ci` trong `backend/` và `frontend/`.
2. Chép `backend/.dev.vars.example` → `backend/.dev.vars`, `frontend/.dev.vars.example` → `frontend/.dev.vars` rồi điền (hai bên cùng `INTERNAL_API_TOKEN`).
3. Dữ liệu mẫu: chép `backend/.env.tools.example` → `backend/.env.tools`, điền `ADMIN_EMAIL`, `ADMIN_PASSWORD` rồi trong `backend/`:
   ```
   npm run migrate
   npm run seed
   ```
4. Bật API trong `backend/`: `npm run dev` → CMS ở http://localhost:8787/admin/
5. Bật website: tạo `frontend/.env.production.local` gồm `SITE_URL=http://localhost:8788` và `NEXT_PUBLIC_MEDIA_BASE_URL=http://localhost:8787/media`,
   rồi trong `frontend/`: `npm run cf:build` và `npm run cf:preview` → http://localhost:8788
   (xoá file này trước khi build để đưa lên Cloudflare).

## Đưa lên Cloudflare, nạp dữ liệu thật
Dữ liệu web Cloud Run đã xuất sẵn ở `backend/data/cloudrun/` (tài khoản CMS được gửi riêng). Các bước triển khai và lệnh nạp: [memory-bank/07-deployment-infrastructure.md](memory-bank/07-deployment-infrastructure.md).

## Dùng CMS
- **Bài viết**: chọn chuyên mục, ảnh bìa, đính kèm file, gắn video YouTube/Drive, đặt giờ đăng.
- **Thư viện file**: kéo thả để upload, hoặc dán link Google Drive. File hoặc thư mục chia sẻ "Bất kỳ ai có đường liên kết" đều nhập được (nhập thư mục cần `GOOGLE_API_KEY`). Thư mục con và file Google Docs/Sheets/Slides gốc không nhập được; CMS liệt kê chúng kèm lý do.
- **Cấu hình trang**: điền ngày giờ, địa điểm lễ trao giải (có ngày thì trang chủ hiện đếm ngược), thông tin liên hệ.
- **Người đạt giải**: thêm ảnh chân dung (năm nào cũng được); ảnh hiện trong thẻ chi tiết khi rê chuột vào tên.

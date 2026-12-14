# 02. Công nghệ

| Phần | Công nghệ | Lý do |
|---|---|---|
| BE | Node.js 24, Express 5 | Mặc định của quy chuẩn MISA khi dự án chưa chọn stack |
| CSDL | MySQL 8.4 (mysql2/promise) | Quy chuẩn MISA; Cloud SQL hỗ trợ sẵn |
| Kiểm tra dữ liệu | zod 4 | Validate tập trung ở route |
| Xác thực | JWT HS256 trong cookie httpOnly, bcryptjs (cost 12) | Không cần session store → chạy stateless trên Cloud Run |
| Bảo mật HTTP | helmet (CSP), express-rate-limit, sanitize-html | |
| Upload | multer (bộ nhớ) + kiểm tra magic bytes, image-size | Không tin `Content-Type` client gửi |
| Lưu file | Lớp `storage` trừu tượng: `local` (volume) hoặc `gcs` (@google-cloud/storage, optional) | Cloud Run không có ổ đĩa bền |
| CMS UI | HTML/JS thuần + Quill 2 (tự host từ node_modules) | Không cần build, CSP chặt |
| FE | Next.js 16 App Router (JS), React 19 | SSR cho SEO, `output: standalone` gọn cho Docker |
| Hiệu ứng | GSAP 3 + ScrollTrigger | Timeline hero, reveal khi cuộn |
| Font | Be Vietnam Pro (@fontsource, tự host) | Hỗ trợ tiếng Việt đầy đủ, 1 họ font |
| Ảnh minh hoạ | Codex CLI (gpt-image) + Antigravity CLI (nano banana) | Theo yêu cầu người dùng; brief ở `design/gen/` |

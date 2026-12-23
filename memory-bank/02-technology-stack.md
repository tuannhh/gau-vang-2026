# 02. Công nghệ

| Phần | Công nghệ | Lý do |
|---|---|---|
| Nền tảng | Cloudflare Workers (`nodejs_compat`), triển khai bằng wrangler | Yêu cầu của chủ dự án (12/2026) |
| BE | Express 5 chạy trong Worker qua `cloudflare:node` | Giữ nguyên code nghiệp vụ, chỉ thay tầng hạ tầng |
| CSDL | D1 (SQLite của Cloudflare) — **ngoại lệ so với quy chuẩn MISA (MySQL)** | Yêu cầu của chủ dự án |
| Kiểm tra dữ liệu | zod 4 | Validate tập trung ở route |
| Xác thực | JWT HS256 trong cookie httpOnly, bcryptjs (cost 12) | Không cần session store → chạy stateless |
| Bảo mật HTTP | helmet (CSP), express-rate-limit, sanitize-html | |
| Upload | multer (xử lý lần lượt từng file, `middleware/upload.js`) + kiểm tra magic bytes, image-size | Không tin `Content-Type` client gửi |
| Lưu file | R2, tầng `storage` | Yêu cầu của chủ dự án |
| Nén ảnh | Cloudflare Images (binding `IMAGES`) + bộ lọc metadata riêng | sharp không chạy được trên Workers |
| CMS UI | HTML/JS thuần + Quill 2 (tự host từ node_modules) | Không cần build, CSP chặt |
| FE | Next.js 16 App Router (JS), React 19 | SSR cho SEO; đóng gói cho Workers bằng `@opennextjs/cloudflare` |
| Hiệu ứng | GSAP 3 + ScrollTrigger | Timeline hero, reveal khi cuộn |
| Font | Be Vietnam Pro (@fontsource, tự host) | Hỗ trợ tiếng Việt đầy đủ, 1 họ font |
| Ảnh minh hoạ | Codex CLI (gpt-image) + Antigravity CLI (nano banana) | Theo yêu cầu người dùng; brief ở `design/gen/` |

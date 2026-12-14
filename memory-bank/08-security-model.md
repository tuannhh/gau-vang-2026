# 08. Bảo mật

- **Đăng nhập**: bcrypt cost 12; so với hash giả khi email không tồn tại (không lộ qua thời gian phản hồi); giới hạn 10 lần/15 phút/IP.
- **Phiên**: JWT HS256 trong cookie `gv_admin` (httpOnly, SameSite=Strict, Secure khi production). Đổi mật khẩu hoặc khoá tài khoản → tăng `token_version`, token cũ hết hiệu lực.
- **CSRF**: mọi request ghi vào `/api/v1/admin` phải có header `X-Requested-With: gauvang-admin` (trình duyệt không gửi header tuỳ ý xuyên site mà không qua CORS preflight).
- **Phân quyền**: `requireRole('admin')` cho cấu hình và tài khoản; không xoá/hạ quyền admin cuối cùng.
- **Đầu vào**: zod ở mọi route; HTML bài viết lọc allowlist; upload nhận diện loại file bằng magic bytes (file giả đuôi bị từ chối).
- **SSRF**: Drive import chỉ dùng ID đã kiểm tra định dạng, URL do server dựng.
- **HTTP**: helmet + CSP (CMS tự host Quill, không CDN); FE có nosniff, X-Frame-Options, Referrer-Policy.
- **Proxy FE** `/api/public/*`: chỉ GET, chỉ các path trong allowlist.
- **Audit**: thao tác ghi trong CMS ghi vào `audit_logs`.
- **Bí mật**: chỉ ở `.env` (gitignore) hoặc Secret Manager; không log mật khẩu/token.

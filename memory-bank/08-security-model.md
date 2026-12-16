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

## Tải ảnh từ link ngoài (v12) — chống SSRF
- `common/safe-fetch.js`: chỉ http/https cổng mặc định, không user:pass; chặn IP nội bộ/loopback/link-local/metadata/CGNAT/IPv6 ULA, IPv4-mapped (cả dạng hex) và NAT64 ngay trong `lookup` của socket (không có khe kiểm tra-rồi-dùng); IP viết thẳng trong link kiểm tra riêng vì socket không gọi lookup. Tối đa 3 lần chuyển hướng (mỗi lần kiểm tra lại), giới hạn `MAX_UPLOAD_MB`, 15 giây.
- Chỉ gọi khi người dùng CMS đã đăng nhập lưu bài; file nhận theo magic bytes, chỉ ảnh; nén qua sharp như ảnh tải lên.
- Bộ tối ưu ảnh Next chỉ nhận ảnh từ bucket của web (không thành proxy ảnh tuỳ ý).

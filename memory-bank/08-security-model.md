# 08. Bảo mật

- **Đăng nhập**: bcrypt cost 12 (`auth.service.BCRYPT_COST`, dùng chung cho import); hash giả cùng cost khi email không tồn tại (trước 16/12/2026 hash giả cost 10 → dò được email qua thời gian). Giới hạn 10 lần/15 phút/IP **dùng chung mọi instance**: bộ đếm trong bảng `rate_limits` (`MysqlRateLimitStore`, giờ theo đồng hồ DB). Giới hạn API công khai vẫn đếm theo từng instance (chỉ để chống tải).
- **Phiên**: JWT HS256 trong cookie `gv_admin` (httpOnly, SameSite=Strict, Secure khi production). Đổi mật khẩu hoặc khoá tài khoản → tăng `token_version`, token cũ hết hiệu lực.
- **CSRF**: mọi request ghi vào `/api/v1/admin` phải có header `X-Requested-With: gauvang-admin` (trình duyệt không gửi header tuỳ ý xuyên site mà không qua CORS preflight).
- **Phân quyền**: `requireRole('admin')` cho cấu hình và tài khoản; không xoá/hạ quyền admin cuối cùng.
- **Đầu vào**: zod ở mọi route; HTML bài viết lọc allowlist; upload nhận diện loại file bằng magic bytes (file giả đuôi bị từ chối).
- **SSRF**: Drive import chỉ dùng ID đã kiểm tra định dạng, URL do server dựng.
- **HTTP**: helmet + CSP (CMS tự host Quill, không CDN); FE có nosniff, X-Frame-Options, Referrer-Policy.
- **Proxy FE** `/api/public/*`: chỉ GET, chỉ các path trong allowlist.
- **Audit**: thao tác ghi trong `/api/v1/admin` ghi vào `audit_logs`. Đăng nhập/đổi mật khẩu ghi `entity='auth'`: `login`, `login_failed` (`entity_id` = email đã che `ng***@domain`, không có user_id), `password_change`, `password_change_failed`, kèm IP. Không bao giờ ghi mật khẩu; lỗi ghi nhật ký không chặn đăng nhập. Trang tổng quan "Hoạt động gần đây" bỏ qua `auth`; xem lịch sử đăng nhập bằng truy vấn `SELECT … FROM audit_logs WHERE entity='auth'`.
- **Ảnh tải lên** (JPEG/PNG/WebP): chỉ giữ file gốc khi đọc được ảnh, không có EXIF/XMP/IPTC và bản nén không nhỏ hơn; ảnh lỗi nhẹ (cắt cụt) đọc lại chế độ dễ dãi rồi lưu bản đã bỏ metadata; không đọc được → 400. GIF giữ nguyên (sharp không nén GIF; metadata GIF chưa xử lý). Ảnh HEIF/AVIF không bị nhận nhầm là MP4.
- **Excel**: `common/xlsx.js` quét XML tuyến tính (không regex lồng) — file 2–3 KB độc hại trước làm treo CPU 5–16 giây.
- **Bí mật**: chỉ ở `.env` (gitignore) hoặc Secret Manager; không log mật khẩu/token.

## Tải ảnh từ link ngoài (v12) — chống SSRF
- `common/safe-fetch.js`: chỉ http/https cổng mặc định, không user:pass; chặn IP nội bộ/loopback/link-local/metadata/CGNAT/IPv6 ULA, IPv4-mapped (cả dạng hex) và NAT64 ngay trong `lookup` của socket (không có khe kiểm tra-rồi-dùng); IP viết thẳng trong link kiểm tra riêng vì socket không gọi lookup. Tối đa 3 lần chuyển hướng (mỗi lần kiểm tra lại), giới hạn `MAX_UPLOAD_MB`, 15 giây.
- Chỉ gọi khi người dùng CMS đã đăng nhập lưu bài; file nhận theo magic bytes, chỉ ảnh; nén qua sharp như ảnh tải lên.
- Bộ tối ưu ảnh Next chỉ nhận ảnh từ đúng bucket của web (`MEDIA_BUCKET`, mặc định tên bucket thật; không dùng ký tự đại diện vì ai cũng tạo được bucket trùng tiền tố).

## Đọc file Excel tải lên (v15)
- `common/xlsx.js` tự đọc/ghi .xlsx bằng `fflate` (không phụ thuộc gói khác). Không dùng exceljs (kéo theo unzipper có lỗi Zip Slip, archiver/uuid có lỗ hổng) hay SheetJS bản npm (prototype pollution).
- Chỉ giải nén các phần cần (workbook, rels, sharedStrings, worksheets), giới hạn 20 MB/phần và 40 MB tổng sau giải nén (chặn zip bomb), không ghi ra đĩa; file gửi lên tối đa 2 MB (multer).
- Import tài khoản chỉ admin; file chứa mật khẩu nên CMS nhắc xoá file sau khi import.
- v16: backend lên sharp 0.35.6 (libvips 8.18.8) — hết lỗ hổng libvips. Còn tồn: quill 2.0.3 (mức thấp, XSS khi export HTML — nội dung vẫn qua sanitize-html phía máy chủ).

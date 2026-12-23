# 08. Bảo mật

- **Đăng nhập**: bcrypt cost 12 (`auth.service.BCRYPT_COST`, dùng chung cho import); hash giả cùng cost khi email không tồn tại (trước 16/12/2026 hash giả cost 10 → dò được email qua thời gian). Giới hạn 10 lần/15 phút/IP **dùng chung mọi instance**: bộ đếm trong bảng `rate_limits` (`D1RateLimitStore`, giờ theo đồng hồ DB). IP khách lấy từ `CF-Connecting-IP`; `X-Forwarded-For` khách tự gửi bị bỏ. Giới hạn API công khai đếm theo từng cụm máy chủ Cloudflare; bộ đếm lỗi thì cho qua (chỉ để chống tải).
- **Phiên**: JWT HS256 trong cookie `gv_admin` (httpOnly, SameSite=Strict, Secure khi production). Đổi mật khẩu hoặc khoá tài khoản → tăng `token_version`, token cũ hết hiệu lực.
- **CSRF**: mọi request ghi vào `/api/v1/admin` phải có header `X-Requested-With: gauvang-admin` (trình duyệt không gửi header tuỳ ý xuyên site mà không qua CORS preflight).
- **Phân quyền**: `requireRole('admin')` cho cấu hình và tài khoản; không xoá/hạ quyền admin cuối cùng.
- **Đầu vào**: zod ở mọi route; HTML bài viết lọc allowlist; upload nhận diện loại file bằng magic bytes (file giả đuôi bị từ chối).
- **SSRF**: Drive import chỉ dùng ID đã kiểm tra định dạng, URL do server dựng.
- **HTTP**: helmet + CSP (CMS tự host Quill, không CDN); FE có nosniff, X-Frame-Options, Referrer-Policy.
- **Proxy FE** `/api/public/*`: chỉ GET, chỉ các path trong allowlist.
- **Audit**: thao tác ghi trong `/api/v1/admin` ghi vào `audit_logs`. Đăng nhập/đổi mật khẩu ghi `entity='auth'`: `login`, `login_failed` (`entity_id` = email đã che `ng***@domain`, không có user_id), `password_change`, `password_change_failed`, kèm IP. Không bao giờ ghi mật khẩu; lỗi ghi nhật ký không chặn đăng nhập. Trang tổng quan "Hoạt động gần đây" bỏ qua `auth`; xem lịch sử đăng nhập bằng truy vấn `SELECT … FROM audit_logs WHERE entity='auth'`.
- **Ảnh tải lên** (JPEG/PNG/WebP): nén bằng Cloudflare Images rồi luôn lọc lại metadata bằng `common/image-metadata.js` (chỉ giữ phần cần để hiển thị). Chỉ giữ file gốc khi gốc không có metadata và bản nén không nhỏ hơn. Dịch vụ nén lỗi/hết hạn mức → lưu ảnh gốc đã bỏ metadata (giữ hướng xoay). Ảnh sai cấu trúc, hoặc cắt cụt mà dịch vụ không đọc được → 400. GIF giữ nguyên (metadata GIF chưa xử lý). Ảnh HEIF/AVIF không bị nhận nhầm là MP4.
- **File công khai `/media`**: chỉ trả key bắt đầu bằng `uploads/`, kèm `nosniff`.
- **Excel**: `common/xlsx.js` quét XML tuyến tính (không regex lồng) — file 2–3 KB độc hại trước làm treo CPU 5–16 giây.
- **Gói dữ liệu trong git** (`backend/data/cloudrun`): chỉ có nội dung website. Tài khoản CMS và nhật ký nằm ở `private/`, bị `.gitignore` chặn: mật khẩu băm và IP đã vào lịch sử git thì không rút lại được.
- **Bí mật**: chỉ ở `.dev.vars` / `.env.tools` (gitignore) hoặc secret của Worker; không log mật khẩu/token.

## Tải ảnh từ link ngoài (v12) — chống SSRF
- `common/safe-fetch.js`: chỉ http/https cổng mặc định, không user:pass; chặn IP nội bộ/loopback/link-local/metadata/CGNAT/IPv6 ULA/NAT64 viết thẳng trong link, tên máy nội bộ, và tên miền có bất kỳ địa chỉ nào trỏ về các dải đó. Tối đa 3 lần chuyển hướng (mỗi lần kiểm tra lại), giới hạn `MAX_UPLOAD_MB`, 15 giây tổng.
- **Rủi ro còn lại, chấp nhận:** Workers không cho kiểm tra IP ngay trong bước kết nối, nên giữa lúc kiểm tra và lúc tải có khe hở nếu kẻ xấu đổi DNS đúng lúc đó. Worker không nằm trong mạng nội bộ MISA và không có máy chủ metadata nên không có gì để dò.
- Chỉ gọi khi người dùng CMS đã đăng nhập lưu bài; file nhận theo magic bytes, chỉ ảnh; nén như ảnh tải lên.
- Bộ tối ưu ảnh của website chỉ nhận ảnh từ đúng kho của web (`NEXT_PUBLIC_MEDIA_BASE_URL`), link khác trả 400.

## Đọc file Excel tải lên (v15)
- `common/xlsx.js` tự đọc/ghi .xlsx bằng `fflate` (không phụ thuộc gói khác). Không dùng exceljs (kéo theo unzipper có lỗi Zip Slip, archiver/uuid có lỗ hổng) hay SheetJS bản npm (prototype pollution).
- Chỉ giải nén các phần cần (workbook, rels, sharedStrings, worksheets), giới hạn 20 MB/phần và 40 MB tổng sau giải nén (chặn zip bomb), không ghi ra đĩa; file gửi lên tối đa 2 MB (multer).
- Import tài khoản chỉ admin; file chứa mật khẩu nên CMS nhắc xoá file sau khi import.
- Còn tồn: quill 2.0.3 (mức thấp, XSS khi export HTML — nội dung vẫn qua sanitize-html phía máy chủ).

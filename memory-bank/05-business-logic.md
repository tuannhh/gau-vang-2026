# 05. Nghiệp vụ

## Bài viết
- Slug tự sinh từ tiêu đề (bỏ dấu tiếng Việt), thêm hậu tố nếu trùng.
- `published` mà không có `publishedAt` → lấy thời điểm hiện tại, **cắt mili-giây** (xem 09). `publishedAt` ở tương lai = hẹn giờ: chưa hiện ra công khai đến lúc đó.
- Nội dung HTML đi qua `cleanHtml` (allowlist thẻ/thuộc tính; iframe chỉ YouTube/Google Drive).
- `videoUrl` chỉ nhận YouTube hoặc Google Drive, đổi sang link nhúng ở `toEmbedUrl`.
- Bài công khai = published, `published_at <= UTC_TIMESTAMP()`, chuyên mục (nếu có) đang hiện.

## Nhập từ Google Drive (`media.service.importFromDrive`)
- Chỉ lấy **ID** từ link người dùng dán; URL tải do server tự dựng (chống SSRF).
- Link file công khai: tải qua `drive.usercontent.google.com/download?...&confirm=t`, không cần khoá.
- Link thư mục: cần `GOOGLE_API_KEY` (Drive API v3) để liệt kê; chỉ lấy file ngay trong thư mục (không đệ quy thư mục con). Nhận cùng nhóm định dạng với upload thường (ảnh, PDF, MP4, DOCX/XLSX/PPTX). Thư mục con, file Google Docs/Sheets/Slides gốc và file lỗi được trả về trong `skipped` kèm lý do; CMS hiện danh sách này dưới ô dán link. Một file lỗi không làm hỏng cả lô.
- Đã nhập file Drive đó rồi (trùng `source_ref`) → trả lại bản cũ (`reused: true`).
- Mọi file (upload hay Drive) đi chung `store()`: kiểm tra magic bytes, giới hạn `MAX_UPLOAD_MB`, đọc kích thước ảnh.
- Nén ảnh (`common/image.js`, Cloudflare Images): JPEG/PNG/WebP được xoay đúng chiều EXIF, thu về tối đa 2560px cạnh dài (không phóng to), lưu WebP (chất lượng 80, PNG 90, giữ kênh trong suốt), xoá metadata. GIF giữ nguyên. Nén không nhỏ hơn và ảnh gốc sạch metadata thì giữ file gốc; dịch vụ nén lỗi thì lưu ảnh gốc đã bỏ metadata.

## Xoá file
Không xoá được nếu file đang dùng làm ảnh bìa/icon/ảnh người đạt giải/thư viện, hoặc đang nằm trong nội dung bài (`content_html` chứa `storage_key`).
- Xoá: transaction, câu đầu `SELECT … FOR UPDATE` dòng file → kiểm tra nơi dùng → xoá bản ghi → commit → xoá object (lỗi chỉ `log.warn`, object mồ côi).
- Lưu bài: câu đầu transaction khoá chia sẻ (`FOR SHARE`, theo **khoá chính**, id tăng dần) mọi file bài dùng (ảnh bìa, thumbnail, đính kèm, key ảnh trong nội dung) và kiểm tra lại còn tồn tại → xoá cùng lúc phải chờ: lưu thắng → xoá 409; xoá thắng → lưu 400. Key đã có sẵn trong nội dung cũ mà mất bản ghi (ảnh vỡ từ trước) vẫn cho lưu.

## Tải file lên
- 1 request = nguyên tử: kiểm tra mọi file → ghi kho từng file (chưa có bản ghi, chưa ai thấy) → tạo bản ghi cả lô trong 1 transaction. Lỗi: chỉ xoá object mà DB xác nhận không có bản ghi; không kiểm tra được thì giữ (mồ côi vô hại).
- CMS nhiều lô (≤10 file, ≤24MB/lô; 1 file >24MB đi riêng): lô sau lỗi vẫn dùng được các lô trước, báo X/Y.
- Tối đa `UPLOAD_CONCURRENCY` (mặc định 2) request upload/nhập Drive xử lý cùng lúc mỗi instance, hàng đợi `UPLOAD_QUEUE_MAX` (20), chờ tối đa 60s → 503. Đo: ~125MB RSS/request 23MB; không giới hạn thì 6 request ~600MB > 512Mi.

## Album
Thêm lô: tối đa 100 ảnh/request, nguyên tử; thứ tự = `MAX(sort_order)+1` cấp trong khoá tên `GET_LOCK` theo năm, cùng kết nối với transaction (nhả sau commit). CMS lưu theo nhóm ≤100, nhóm lỗi thì giữ lại ảnh chưa lưu để "Lưu tiếp".

## Tài khoản
Sửa tài khoản (PUT) bắt buộc gửi `isActive`; thiếu → 400 (trước đây thiếu = khoá tài khoản).
Không được hạ quyền/khoá admin đang hoạt động cuối cùng. Kiểm tra này chạy trong transaction, khoá tập admin đang hoạt động (`SELECT … ORDER BY id FOR UPDATE`) rồi mới khoá dòng đích — 2 admin hạ quyền nhau cùng lúc thì 1 người bị từ chối.

## Chuyên mục, giải thưởng
- Tối đa 2 cấp: không chọn cha là chuyên mục con, và chuyên mục đang có con không được đưa vào dưới chuyên mục khác (website chỉ hiển thị 2 cấp). Kiểm tra và ghi chạy tuần tự trong khoá tên `gv-category-tree` để 2 thao tác đồng thời không tạo ra 3 cấp. PUT tài khoản: `isActive` thiếu hoặc `null` → 400.
- Slug giải tự sinh từ tên; tên không có chữ/số (chỉ ký hiệu) → 400.

## Đường dẫn bài viết
- `/<slug chuyên mục>/<slug bài>` (`post.service.postPath`; bài không chuyên mục dùng `tin-tuc`). Link cũ `/tin-tuc/<slug>` và link sai chuyên mục chuyển hướng 308 về đường dẫn chuẩn.
- Slug chuyên mục không được trùng route có sẵn: `RESERVED_SLUGS` trong `catalog.service` (gau-vang, api, admin, media, kv, brand, van-nghe, hinh-anh, lien-he, ve-giai-thuong, tim-kiem, _next) → 409.
- DTO bài có `authorName` (tên hiển thị tài khoản tạo bài).

## Địa điểm lễ trao giải
- Mỗi địa điểm là 1 slide ở banner chính; các slide chỉ khác địa điểm, thời gian và (tuỳ chọn) ảnh banner riêng. Đếm ngược tính theo `event_at` của slide đang hiện, dạng "Còn N ngày H giờ"; qua mốc thì hiện "Lễ trao giải đã diễn ra".
- Không có địa điểm nào → FE dùng `event_date`/`event_venue` cũ trong cấu hình.

## Văn nghệ
- Nhận link YouTube (watch, youtu.be, shorts, embed, live) và Vimeo. oEmbed chỉ gọi tới youtube.com/vimeo.com cố định, timeout 6 giây, không theo redirect.
- Ảnh đại diện: file upload nếu có, không thì ảnh của nền tảng (YouTube luôn dùng `i.ytimg.com/vi/<id>/hqdefault.jpg`).

## Người đạt giải
- FE: mọi năm hiển thị dạng danh sách gọn theo hạng mục; ảnh chân dung (nếu có) hiện ở avatar nhỏ và thẻ nổi, không có ảnh thì hiện chữ cái đầu. Key `photo_years` đã bỏ ở v14.
- 2012, giải Bàn tay vàng: cột chức danh trong file gốc là tên người nhà → seed ghi "Người thân của X".

## Cấu hình trang
`site_settings` chỉ nhận các key trong `SETTING_DEFAULTS`. Key mới: `honor_total` (trống = tự đếm số Gấu vàng xuất sắc), `honor_since` (2011), `perf_title`, `perf_intro` (đoạn cách nhau bằng dòng trống; đoạn cuối hiện như lời mời xem). Ngày giờ, địa điểm lễ trao giải và email/điện thoại liên hệ để trống — admin điền trong CMS; có `event_date` thì hero hiện đồng hồ đếm ngược.

## Lưu bài viết (v12)
- Ảnh trong nội dung trỏ sang trang khác (dán từ web, AMIS…) được tải về máy chủ và nén khi lưu bài; ảnh không tải được thì giữ link cũ, CMS báo số ảnh đã tải/không tải được và nạp lại nội dung với link mới.
- Tin liên quan: dán link bài (đầy đủ hoặc `/chuyen-muc/bai`) → `GET /admin/posts/lookup?link=` lấy slug ở đoạn cuối đường dẫn; hoặc tìm theo tiêu đề.

## Import tài khoản từ Excel (v15)
- File mẫu: sheet "Danh sách" (Email, Tên hiển thị, Vai trò, Mật khẩu; ô Vai trò chọn từ danh sách) + sheet "Hướng dẫn". Đọc sheet đầu tiên, nhận cột theo tên (bỏ dấu, không phân biệt hoa thường), không phụ thuộc thứ tự cột; vai trò nhận "Biên tập viên/Quản trị viên" hoặc editor/admin, trống = editor.
- Tối đa 200 dòng/file, file ≤ 2 MB, chỉ .xlsx. Kiểm tra cùng quy tắc với form thêm tài khoản (`validators/user.js`); email trùng trong file → lỗi; email đã có → bỏ qua, không sửa tài khoản cũ.
- Luồng: xem trước (không ghi) → xác nhận → máy chủ kiểm tra lại từ đầu rồi tạo từng dòng (bcrypt 12). Kết quả trả về không chứa mật khẩu.

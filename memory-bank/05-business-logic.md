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

## Xoá file
Không xoá được nếu file đang dùng làm ảnh bìa/icon/ảnh người đạt giải/thư viện.

## Người đạt giải
- FE: mọi năm hiển thị dạng danh sách gọn theo hạng mục; ảnh chân dung (nếu có) hiện ở avatar nhỏ và thẻ nổi, không có ảnh thì hiện chữ cái đầu. Key `photo_years` không còn được FE dùng (giữ lại để không phá dữ liệu cũ).
- 2012, giải Bàn tay vàng: cột chức danh trong file gốc là tên người nhà → seed ghi "Người thân của X".

## Cấu hình trang
`site_settings` chỉ nhận các key trong `SETTING_DEFAULTS`. Ngày giờ, địa điểm lễ trao giải và email/điện thoại liên hệ để trống — admin điền trong CMS; có `event_date` thì hero hiện đồng hồ đếm ngược.

# 04. API

Gốc: `/api/v1`. Danh sách có phân trang (bài viết, file, người đạt giải, nhật ký) trả `{ data, meta: { total, page, limit, totalPages, hasMore } }`; danh sách nhỏ (chuyên mục, giải, thư viện, địa điểm, văn nghệ, tài khoản) chỉ trả `{ data: [...] }`. Lỗi: `{ error: { message, code?, details? } }`.

## Công khai `/api/v1/public` (CORS theo `CORS_ORIGINS`, rate limit 300/phút/IP, có Cache-Control)
| Method | Path | Mô tả |
|---|---|---|
| GET | /site | Cấu hình trang, chuyên mục kèm bài mới, giải, thống kê, danh sách năm, `locations` (địa điểm đang hiện: name, venue, address, eventAt ISO, bannerUrl) |
| GET | /posts | Lọc `category`, `featured`, phân trang |
| GET | /posts/:slug | Chi tiết + file đính kèm + bài liên quan; tăng lượt xem |
| GET | /laureates | `year`, `award` |
| GET | /laureates/names?limit= | Tên ngẫu nhiên cho bức tường vinh danh (mặc định 60, tối đa 1000; fullName, year, awardName, awardSlug) |
| GET | /gallery | `year` |
| GET | /performances | Video văn nghệ đang hiện (cache 60 giây) |

## Xác thực `/api/v1/auth`
POST /login (giới hạn 10 lần/15 phút/IP), POST /logout, GET /me, POST /change-password.

## Quản trị `/api/v1/admin` — cần đăng nhập + header `X-Requested-With: gauvang-admin` cho mọi request ghi
| Nhóm | Endpoint | Quyền |
|---|---|---|
| Tổng quan | GET /dashboard | editor+ |
| Chuyên mục | GET, POST /categories; PUT, DELETE /categories/:id | editor+ |
| Bài viết | GET, POST /posts; GET /posts/lookup (tìm nhanh để chọn bài liên quan); GET, PUT, DELETE /posts/:id. Lưu bài + file đính kèm + bài liên quan trong 1 transaction; file đính kèm sai → 400 và không ghi gì | editor+ |
| File | GET, POST /media (multipart `files`, tối đa 10; ảnh JPEG/PNG/WebP tự nén sang WebP); POST /media/import-drive `{url}`; DELETE /media/:id (409 nếu đang dùng, kể cả bài đang lưu cùng lúc). Upload nhiều file: nguyên tử theo request (kiểm tra hết, ghi kho, tạo bản ghi cả lô trong 1 transaction). Quá tải → 503 (giới hạn đồng thời). Quá 10 file → 400 (CMS tự chia lô ≤10 file, ≤24 MB) | editor+ |
| Giải | GET, POST /awards; PUT, DELETE /awards/:id | editor+ |
| Người đạt giải | GET /laureates, GET /laureates/years, POST, PUT, DELETE /laureates/:id | editor+ |
| Thư viện ảnh | GET, POST /gallery; POST /gallery/batch `{year, items:[{mediaId, caption}]}` (1–100); PUT, DELETE /gallery/:id | editor+ |
| Địa điểm lễ | GET, POST /locations; PUT, DELETE /locations/:id (`eventAt` ISO có múi giờ) | editor+ |
| Văn nghệ | GET, POST /performances; PUT, DELETE /performances/:id (link YouTube/Vimeo; tên trống thì lấy qua oEmbed) | editor+ |
| File gốc cho công cụ cắt | GET /media/:id/file (trả bytes ảnh cùng origin) | editor+ |
| Cấu hình | GET /settings; PUT /settings | PUT chỉ admin |
| Tài khoản | GET, POST /users; PUT /users/:id (bắt buộc `isActive`); GET /users/import-template (file .xlsx mẫu); POST /users/import/preview (multipart `file`, chỉ kiểm tra, không ghi nhật ký); POST /users/import (tạo các dòng hợp lệ) | chỉ admin |

Vận hành: `/healthz` (sống), `/readyz` (kết nối DB được). File công khai: `/media/...` (driver local).

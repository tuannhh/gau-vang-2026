# 04. API

Gốc: `/api/v1`. Response danh sách: `{ data, meta: { total, page, limit, totalPages, hasMore } }`. Lỗi: `{ error: { message, code?, details? } }`.

## Công khai `/api/v1/public` (CORS theo `CORS_ORIGINS`, rate limit 300/phút/IP, có Cache-Control)
| Method | Path | Mô tả |
|---|---|---|
| GET | /site | Cấu hình trang, chuyên mục kèm bài mới, giải, thống kê, danh sách năm |
| GET | /posts | Lọc `category`, `featured`, phân trang |
| GET | /posts/:slug | Chi tiết + file đính kèm + bài liên quan; tăng lượt xem |
| GET | /laureates | `year`, `award` |
| GET | /laureates/names | Tên cho "bức tường tên" |
| GET | /gallery | `year` |

## Xác thực `/api/v1/auth`
POST /login (giới hạn 10 lần/15 phút/IP), POST /logout, GET /me, POST /change-password.

## Quản trị `/api/v1/admin` — cần đăng nhập + header `X-Requested-With: gauvang-admin` cho mọi request ghi
| Nhóm | Endpoint | Quyền |
|---|---|---|
| Tổng quan | GET /dashboard | editor+ |
| Chuyên mục | GET, POST /categories; PUT, DELETE /categories/:id | editor+ |
| Bài viết | GET, POST /posts; GET, PUT, DELETE /posts/:id | editor+ |
| File | GET, POST /media (multipart `files`, tối đa 10); POST /media/import-drive `{url}`; PATCH, DELETE /media/:id | editor+ |
| Giải | GET, POST /awards; PUT, DELETE /awards/:id | editor+ |
| Người đạt giải | GET /laureates, GET /laureates/years, POST, PUT, DELETE /laureates/:id | editor+ |
| Thư viện ảnh | GET, POST /gallery; PUT, DELETE /gallery/:id | editor+ |
| Cấu hình | GET /settings; PUT /settings | PUT chỉ admin |
| Tài khoản | GET, POST /users; PUT /users/:id | chỉ admin |

Vận hành: `/healthz` (sống), `/readyz` (kết nối DB được). File công khai: `/media/...` (driver local).

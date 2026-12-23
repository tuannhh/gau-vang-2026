# 07. Triển khai

> **Trạng thái 23/12/2026:** nhánh `Cloudflare` đã chuyển xong code và thử trên bản mô phỏng (`wrangler dev`). **Chưa deploy lên Cloudflare**, chưa tạo tài nguyên nào.
> Website thật vẫn là bản Cloud Run (v18) ở nhánh `main`; script và tài liệu vận hành Cloud Run nằm ở nhánh đó.

## Các thành phần
| Thành phần | Tên | Ghi chú |
|---|---|---|
| Worker API + CMS | `gau-vang-api` (`backend/wrangler.jsonc`) | Vào từ `src/worker.mjs`: `/media/*` đọc R2, còn lại là Express. `/admin/*` là file tĩnh do `scripts/build-assets.js` gom (wrangler tự chạy) |
| Worker website | `gau-vang-web` (`frontend/wrangler.jsonc`) | Next.js qua OpenNext; `worker.js` bọc thêm cache và dự phòng cho ảnh nén. Gọi API bằng service binding `API` (không ra Internet) |
| Database | D1 `gau-vang` (binding `DB`) | |
| Kho file | R2 `gau-vang-media` (binding `MEDIA`) | Không cần bật công khai: Worker API phục vụ ở `/media` |
| Nén ảnh | Cloudflare Images (binding `IMAGES`) | Có hạn mức lượt nén miễn phí mỗi tháng. Hết hạn mức: ảnh tải lên vẫn lưu (bỏ GPS, không nén), website dùng ảnh gốc |
| Giới hạn API công khai | Rate limit `PUBLIC_LIMITER` | 300 lượt/phút/IP, đếm theo từng cụm máy chủ Cloudflare |

**Cần gói Workers Paid.** Gói Free chỉ cho 10 ms CPU mỗi lượt, trong khi kiểm tra mật khẩu (bcrypt cost 12) tốn khoảng 0,3 giây → không đăng nhập CMS được. Không hạ cost để vừa gói Free.

## Biến cấu hình
| Biến | Đặt ở đâu | Ý nghĩa |
|---|---|---|
| PUBLIC_BASE_URL | `backend/wrangler.jsonc` | Địa chỉ công khai của API (dựng link ảnh) |
| CORS_ORIGINS | `backend/wrangler.jsonc` | Địa chỉ website, cách nhau dấu phẩy |
| MEDIA_PUBLIC_BASE_URL | `backend/wrangler.jsonc` | Để trống = `<PUBLIC_BASE_URL>/media`. Chỉ điền khi gắn tên miền riêng cho bucket R2 |
| JWT_SECRET | secret của backend | ≥ 32 ký tự |
| INTERNAL_API_TOKEN | secret của CẢ HAI Worker, cùng giá trị | ≥ 32 ký tự. Để API nhận ra lượt gọi từ website: lượt render không tính giới hạn, lượt từ trình duyệt tính theo IP thật |
| GOOGLE_API_KEY | secret của backend | Chỉ cần khi nhập cả thư mục Drive |
| SITE_URL, NEXT_PUBLIC_MEDIA_BASE_URL | `frontend/.env.production` | Chốt lúc build. Phần đầu link ảnh phải trùng với link API trả về, nếu lệch thì ảnh không được nén |

Chạy trên máy: `backend/.dev.vars`, `frontend/.dev.vars`, `backend/.env.tools` (đều không commit). Các bước ở `README.md` gốc.

## Đưa lên Cloudflare lần đầu
1. `npx wrangler login`.
2. Trong `backend/`: `npx wrangler d1 create gau-vang --location apac` → chép `database_id` vào `wrangler.jsonc`; `npx wrangler r2 bucket create gau-vang-media`.
3. Thay `TEN-TAI-KHOAN` trong `backend/wrangler.jsonc` và `frontend/.env.production` (hoặc dùng tên miền riêng).
4. Trong `backend/`: `npm run migrate:remote`; `npx wrangler secret put JWT_SECRET`, `INTERNAL_API_TOKEN`, `GOOGLE_API_KEY`; `npm run deploy`. Đặt secret TRƯỚC khi deploy: thiếu JWT_SECRET thì Worker từ chối khởi động.
5. Chuyển dữ liệu (mục dưới), hoặc `npm run seed -- --remote` nếu muốn bắt đầu bằng dữ liệu mẫu.
6. Trong `frontend/`: `npx wrangler secret put INTERNAL_API_TOKEN`; `npm run cf:deploy`.
7. Kiểm tra: `/readyz` của API, đăng nhập CMS, tải 1 ảnh, đăng 1 bài, mở website.

Các lần sau: `npm run deploy` (backend), `npm run cf:deploy` (frontend); có migration mới thì chạy `npm run migrate:remote` trước. Quay lại bản trước: `npx wrangler rollback` trong thư mục tương ứng. Khôi phục dữ liệu: D1 Time Travel (`npx wrangler d1 time-travel`).

Nên gắn tên miền riêng cho website: cache ảnh nén của `frontend/worker.js` không có tác dụng trên `*.workers.dev`.

## Chuyển dữ liệu từ Cloud Run
Công cụ `backend/scripts/migrate-from-cloudrun.js`. Chuyển hết bài viết, chuyên mục, người đạt giải, album, văn nghệ, địa điểm, cài đặt, tài khoản CMS (mật khẩu cũ dùng tiếp), nhật ký và mọi file; giữ nguyên id và đường dẫn bài; link ảnh trong bài đổi sang kho mới.
Phía Cloud Run chỉ đọc (giao dịch READ ONLY), web đang chạy không bị ảnh hưởng.

1. Bật Cloud SQL Auth Proxy tới `prapplication-479309:asia-southeast1:gau-vang-mysql` trên máy.
2. Chép `.env.tools.example` → `.env.tools`, điền tài khoản đọc database.
3. `npm run transfer -- --dry-run --remote` → xem số lượng, không ghi gì.
4. `npm run transfer -- --remote`. Cuối cùng công cụ đọc lại từng dòng để so với nguồn và in HOÀN TẤT hoặc danh sách chỗ lệch.

- Đích đã có dữ liệu thì công cụ dừng. `--reset` xoá dữ liệu ở ĐÍCH rồi chuyển lại (file đã chép được bỏ qua).
- Bài đăng ở bản cũ SAU khi chuyển không tự sang. Lúc chuyển chính thức: ngừng nhập liệu ở CMS cũ → chuyển lại với `--reset` → đổi địa chỉ.
- Không chuyển phiên đăng nhập và bộ đếm đăng nhập sai: mọi người đăng nhập lại 1 lần.

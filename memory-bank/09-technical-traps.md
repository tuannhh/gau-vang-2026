# 09. Bẫy kỹ thuật đã gặp

## Cloudflare (nhánh này)
| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| Lỗi "Cannot perform I/O on behalf of a different request" hoặc request treo | Trên Workers, request này không được đánh thức request khác (Promise dùng chung, hàng đợi gọi nhau) | Request đang chờ tự hỏi lại theo giờ của mình (`common/concurrency.js`) |
| Worker không khởi động | Tính toán nặng, tạo số ngẫu nhiên hoặc gọi mạng ở ngoài hàm xử lý request | Không làm ở cấp module; hash giả của đăng nhập là hằng số viết sẵn |
| Nhật ký ghi sau khi trả lời bị mất | Worker dừng ngay khi trả lời xong | Bọc bằng `platform.background(promise)` |
| Tên file tiếng Việt bị vỡ dấu (`áº¢nh`) | multer mặc định đọc tên file theo latin1. **Bản Cloud Run (`main`) cũng đang bị** | `defParamCharset: 'utf8'` trong `middleware/upload.js` |
| Ảnh trên web vỡ khi dịch vụ nén lỗi/hết hạn mức | OpenNext trả 500, không có dự phòng | `frontend/worker.js` chuyển sang ảnh gốc |
| Website local không gọi được API (502) | 2 `wrangler dev` cùng tên `gau-vang-api` giành chỗ nhau trong danh sách dịch vụ trên máy | Test runtime chạy với `--name gau-vang-api-test` |
| Script Node trên `wrangler` đọc nhầm cấu hình máy | `getPlatformProxy`/`wrangler dev` tự nạp `.dev.vars` | `envFiles: []` hoặc `--env-file` riêng |
| Test chạy trong Node xanh nhưng Worker lỗi | Runtime khác Node | Luôn chạy thêm `npm run test:worker` |

## Chung (một số dòng về MySQL, sharp, Docker, Cloud Run chỉ còn đúng với nhánh `main`)

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| Logo/khiên bị méo | Ảnh có thuộc tính `height` cố định, CSS chỉ đổi `width` | Global `img { height: auto }`; luôn ghi đúng width/height gốc (lib/kv.js); ảnh bị khống chế cả 2 chiều thì dùng `object-fit: contain` |
| Chữ vàng nhiều dòng: dòng 2 sẫm hơn dòng 1 | Gradient `background-clip: text` trải theo cả khối | `background-size: 100% 1.2em; repeat-y` + `line-height: 1.2` |
| Kiểm tra animation trong tab trình duyệt ẩn: phần tử đứng ở trạng thái đầu | Trang ẩn không chạy requestAnimationFrame nên GSAP dừng | Khi QA bằng công cụ tự động, chèn CSS `!important` ép trạng thái cuối; không sửa code vì lý do này |
| Trên Cloud Run, trang hiện trống khi đông khách | FE gọi API từ máy chủ nên mọi khách chung 1 IP, chạm giới hạn 300 request/phút của BE | `INTERNAL_API_TOKEN` (xem 07): lượt render trang không tính giới hạn, lượt qua proxy tính theo IP thật |
| Link chia sẻ/ảnh OG trỏ về localhost trên Cloud | `NEXT_PUBLIC_*` bị Next.js gắn cứng lúc build | Dùng biến không có tiền tố (`SITE_URL`), đọc lúc chạy |
| `gcloud builds submit` lỗi `lost gzip_file` hoặc tải lên rất lâu | Chạy 2 lệnh song song giẫm file nén tạm; thiếu `.gcloudignore` nên tải cả `node_modules`, `.next` | Build lần lượt; `.gcloudignore` giống `.dockerignore` nhưng KHÔNG loại `Dockerfile` |
| `/healthz` trả 404 trên Cloud Run | Cloud Run giữ riêng đường dẫn `/healthz` (không tới container) | Bình thường; Docker local vẫn dùng. Cloud Run kiểm tra cổng TCP |
| Script deploy PowerShell dừng ngay khi gcloud in tiến trình | PowerShell 5.1 + `ErrorActionPreference=Stop` coi stderr của lệnh ngoài là lỗi | Hàm `Invoke-Gcloud` trong `deploy-cloudrun.ps1` tạm đặt `Continue` và chỉ xét `$LASTEXITCODE` |
| `--set-env-vars` lỗi `Bad syntax for dict arg` | Giá trị chứa dấu phẩy (CORS_ORIGINS) | Đổi dấu phân cách: tiền tố `^@^` rồi nối bằng `@` |
| Bài vừa đăng trả 404 trong <1 giây | Cột DATETIME làm tròn mili-giây **lên** giây kế tiếp → `published_at` lớn hơn `UTC_TIMESTAMP()` | `publishedAt.setMilliseconds(0)` trong `post.service.normalizeInput` |
| Tiêu đề bài tràn ngang trên mobile | Quy tắc nối số với từ sau đã nối cả năm "2026 chính" thành khối dài | Chỉ nối số ≤3 chữ số (`lib/text.js`) |
| Chữ "2026" ở hero bị cắt | `overflow: hidden` của dòng reveal | Dùng `clip-path: inset(...)` có biên âm |
| Ngắt "phía / sau", "thăng tiến / nghề nghiệp" | Trình duyệt ngắt theo khoảng trắng | Thêm từ ghép vào `PHRASES` |
| Ô ghép giải năm 2012/2013 bị trống | Excel gộp ô (merged cell) | Parser mang giá trị giải từ dòng trên xuống |
| `express-rate-limit` cảnh báo | Bản 8 bỏ default export | `const { rateLimit } = require(...)` |
| Giới hạn tần suất lỏng hơn cấu hình trên Cloud Run | Store mặc định nằm trong bộ nhớ từng instance → N instance = N lần | Giới hạn có ý nghĩa bảo mật dùng `MysqlRateLimitStore` |
| Test giả lập "instance thứ 2" vẫn dùng chung bộ nhớ | `createApp` nạp route bên trong hàm: gọi sau khi đã trả lại `require.cache` cũ thì lấy module cũ | Gọi `createApp()` trong lúc cache đang là bộ module mới (`test/login-limit-shared.test.js`) |
| Cờ bật/tắt thiếu bị hiểu là `false` | `validate.bool` có `.default(false)` | Trường mà `false` gây hậu quả (khoá tài khoản) dùng `requiredBool` |
| Cổng 8080 bận trên máy dev | Dịch vụ khác | `BACKEND_PORT=8140`, `FRONTEND_PORT=3140` trong `.env` |
| Nhập thư mục Drive báo 0 file dù thư mục có file Excel | Bộ lọc thư mục chỉ nhận ảnh/PDF/MP4, lệch với upload thường; file bị loại không được báo | Dùng chung danh sách định dạng với upload, trả file không hỗ trợ vào `skipped` kèm lý do |
| Dừng `next dev` nhưng cổng vẫn bận | Tiến trình con `start-server.js` còn sống | Tìm PID theo cổng rồi dừng |
| Chọn ảnh trong popup form làm mất form đang nhập | CMS chỉ có 1 popup, mở thư viện ảnh thay nội dung popup | Popup xếp chồng (`modalStack`); thư viện đóng trước khi gọi `onPick` |
| Công cụ cắt ảnh không tải được ảnh trên Cloud | Ảnh trên GCS khác origin → canvas bị "tainted" | Đọc ảnh qua `GET /admin/media/:id/file` (cùng origin) |
| Popup video bị khung khác che, nền trình chiếu lộ nội dung phía sau | Popup nằm trong section có `transform`/stacking context | Render popup bằng `createPortal(…, document.body)`; nền trình chiếu đặc |
| `next dev` báo ENOENT đường dẫn bị lặp 2 lần | Truyền thư mục dự án làm tham số trong khi cwd khác | Chạy `next dev` với cwd là `frontend/` |
| sharp trên Alpine | Cần bản prebuilt linuxmusl | Giữ `package-lock.json` có các gói `@img/sharp-linuxmusl-*` |
| Clone repo về thiếu `backend/src/storage/index.js` | `.gitignore` ghi `storage/` (không neo) nên bỏ cả `src/storage` | Ghi `/backend/storage/` và `/storage/` (neo gốc) |
| Mở 1 bài tăng 2 lượt xem; BE lỗi tạm thời thành trang 404 | `generateMetadata` và trang gọi API riêng; `apiGet` trả null cho mọi lỗi | `loadPost`/`getSite` bọc `React.cache`; trang bài dùng `throwOnError` → `app/error.js` (Next 16: prop `retry`, không phải `reset`) |
| Thanh tab mobile: neo `#van-nghe` bị header che, tab không sáng | Header cố định; tab chỉ so pathname | `section[id] { scroll-margin-top }`; AppShell theo dõi khối đang xem |
| QA tự động: bấm neo không cuộn, scroll-spy đứng yên | Tab trình duyệt tự động không chạy `requestAnimationFrame` nên `scroll-behavior: smooth` không cuộn | Khi QA đặt `scroll-behavior: auto` và giả lập rAF; không sửa code vì lý do này |
| Migration chạy dở không chạy lại được | 003/004 có `ADD COLUMN`/FK không kiểm tra tồn tại; chết sau DDL, trước khi ghi `schema_migrations` → lần sau lỗi trùng cột (006 chỉ `MODIFY` về cùng định nghĩa nên chạy lại được). `GET_LOCK` chỉ chặn 2 tiến trình chạy cùng lúc | Không sửa file cũ; phục hồi theo 07. Migration mới: idempotent, mỗi file 1 thay đổi |
| Khoá `FOR SHARE` không chặn được `FOR UPDATE` của luồng khác | `SELECT id … WHERE storage_key IN (…) FOR SHARE` dùng index phụ "phủ" cột cần đọc → InnoDB chỉ khoá bản ghi index phụ, không khoá dòng chính | Đổi key ra id trước, rồi khoá `WHERE id IN (…) FOR SHARE` (`media.repo.lockForUse`) |
| Cấp số thứ tự song song bị trùng / deadlock | `COUNT+1` không khoá; `FOR UPDATE` trên khoảng năm chưa có dòng → gap lock 2 bên → deadlock | `db.withLockedTransaction` (GET_LOCK + transaction trên CÙNG 1 kết nối, nhả sau commit) + `MAX+1` |
| Cạn pool kết nối khi giữ khoá tên | Giữ GET_LOCK trên kết nối 1 rồi xin kết nối 2 cho transaction: N request khác khoá giữ đủ N kết nối của pool → chờ nhau mãi, mọi API treo (Codex R3 P1-B, test `pool-lock.test.js` với pool 2) | Không bao giờ giữ 1 kết nối rồi xin thêm kết nối khác; dùng `withLockedTransaction` |
| Ngoại lệ dựa trên dữ liệu đọc trước transaction | "Ảnh vỡ từ trước thì cho lưu" so với nội dung bài đọc trước transaction → người khác vừa gỡ + xoá ảnh, bản cũ ghi lại URL ảnh đã mất (Codex R3 P1-A) | Đọc lại nội dung hiện hành `FOR UPDATE` trong chính transaction lưu, sau khi khoá file (thứ tự media → bài) |
| Kiểm tra cây chuyên mục rồi mới ghi | 2 thao tác đồng thời (chuyển A xuống C + tạo B dưới A) cùng qua kiểm tra → 3 cấp | Kiểm tra + ghi trong `withLockedTransaction('gv-category-tree')` |
| Đo RAM trong container | Bộ nhớ cgroup gồm cả page cache của file ghi vào kho local (thu hồi được) → số `memory.current` chạm giới hạn mà không OOM | Xem phần `anon` trong `memory.stat`; Git Bash đổi `/app/...` trong `docker run -e` thành đường dẫn Windows → đặt `MSYS_NO_PATHCONV=1` |
| Test tìm file theo tên gốc không thấy | Ảnh JPEG/PNG đổi đuôi thành `.webp` sau khi nén | Tìm `LIKE 'tên%'` |
| Cloud Run: BE không khởi động, `Cannot find module './storage'` | `.gcloudignore` ghi `storage` (không có `/`) nên gcloud bỏ cả `src/storage`; `.dockerignore` thì chỉ bỏ ở gốc | Ghi `/storage`, `/node_modules`, `/test` (neo ở gốc) |

## CMS: thanh công cụ Quill (v15)
- Kiểu nút của thanh công cụ phải viết `.ql-formats > button`: menu Bảng (`.tbl-pop`) nằm trong thanh công cụ (để bám theo khi cuộn) nên selector `.ql-toolbar button` áp nhầm vào các nút của menu; Quill snow cũng có `.ql-snow.ql-toolbar button {float; width; border:none}` → menu phải tự ghi đè.
- `table.insertTable()` biến dòng đang đứng thành ô đầu bảng → CMS chèn dòng trống bên dưới trước khi chèn bảng; không cho chèn bảng lồng.
- Font CMS tự host qua `/admin/vendor/fonts/<tên>` (gói @fontsource trong backend) — trình duyệt chặn font khác origin nếu không có CORS, nên không nhúng từ domain khác.

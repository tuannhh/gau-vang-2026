# 10. Lịch sử phát triển

## 2026-12-14 — Bản đầu tiên
- Dựng BE CMS (Express + MySQL), CMS admin, FE Next.js theo key visual; chạy Docker compose 3 service.
- Chuẩn hoá danh sách Excel → 720 lượt vinh danh, 11 hạng mục, 13 năm.
- Ảnh minh hoạ: Codex (sân khấu hero, icon giải) và Antigravity (ảnh tin, icon nền trong, hoa văn vàng); brief ở `design/gen/`.
- Logo dùng nguyên file trong `D:\Logo` (yêu cầu người dùng: không chế sang bản khác).

## 2026-12-14 — Bật nhập thư mục Google Drive
- Gắn `GOOGLE_API_KEY` (khoá Drive API của người dùng trong `D:\API\API.txt`) vào `.env`.
- Nhập thư mục nhận thêm DOCX/XLSX/PPTX; CMS hiện danh sách file bị bỏ qua và lý do.
- Đã thử với 2 thư mục Drive của dự án: 4 ảnh key visual và 1 file Excel nhập được; thư mục con ELEMENTS và Google Doc được báo bỏ qua.

## 2026-12-14 — Thiết kế lại theo key visual (phản hồi người dùng)
- Người dùng: thiết kế cũ (nền navy + ảnh AI) chưa đúng KV → dùng đúng elements và key visual, font Inter, danh sách người đạt giải kiểu hover gọn, banner đúng KV, không bóp méo logo Gấu Vàng, thêm hiệu ứng và elements.
- Đã làm: banner dựng từ asset KV gốc theo tọa độ đo trên artboard; header có tab MISA treo giữa; dải chữ vàng 11 giải; thẻ giải dùng chữ vàng 3D; danh sách gọn + thẻ nổi; chân trang dùng dải thành phố của KV; hiệu ứng: nền zoom, tia sáng quét, bụi vàng và đèn thành phố, chữ vàng lướt sáng, khiên nổi lên bệ và bồng bềnh, slogan bật sáng kiểu bảng LED, parallax chuột và cuộn.
- Ngày và địa điểm lễ lấy từ KV: Hà Nội, 14/01/2027 (event_date, event_venue).
- Nguyên nhân logo bị méo trước đây: ảnh có `height` cố định trong HTML (xem 09).

## 2026-12-14 — Lên Cloud Run, GitHub
- Code đưa lên repo riêng tư github.com/tuannhh/gau-vang-2026 (nhánh main).
- Người dùng chọn lưu ảnh trên Cloud Storage (không lấy thẳng từ Drive). Triển khai bản thử lên Cloud Run, xem 07.
- Thêm `INTERNAL_API_TOKEN` để giới hạn tốc độ không chặn nhầm cả website khi đông khách.
- Theo phản hồi: spotlight quét qua lại, vệt sáng chữ chậm hơn, khiên tiêu đề xoay chậm, bức tường sáng ngay khi rê chuột.

## 2026-12-15 — Bản v3 (phản hồi lần 2 của người dùng)
- Banner: pháo hoa thay spotlight; slider theo địa điểm (MISA tổ chức ở 5 nơi, khác ngày); đếm ngược theo ngày + giờ, sống; dock và dải giải nằm chung màn hình đầu; bỏ nút "Danh sách Gấu vàng"; vệt sáng mạnh, quét hết chữ; ảnh "Tận tâm" mới.
- "Về giải thưởng": dùng cụm "Gấu Vàng xuất sắc"; "720 Gấu vàng xuất sắc MISA được vinh danh từ năm 2011" (số sửa ở `honor_total`); hàng cuối Huy chương sáng tạo | Bàn tay vàng.
- Đám mây tên quanh "Gấu Vàng"; dải giải: Huy chương sáng tạo dùng ảnh logo; Văn nghệ bố cục như "Về giải thưởng" (chữ gốc của người dùng); album ảnh + trình chiếu; footer gọn với logo MISA chữ nhật; tiêu đề/sa-pô bỏ nối chữ cứng.
- BE/CMS: đường dẫn `/<chuyên mục>/<bài>`, địa điểm + banner + giờ lễ, cắt/xoay ảnh theo tỉ lệ FE, video YouTube/Vimeo, album có chú thích, người viết bài, dán từ Word, "Ảnh đại diện".
- Nén ảnh khi upload/nhập Drive (sharp → WebP), PWA + thanh tab mobile.
- Mới chỉ có địa điểm Hà Nội 14/01/2027 18:00 (giờ là giả định); 4 địa điểm còn lại chờ ban tổ chức nhập ở CMS.

## 2026-12-15 — Bản v4 (phản hồi lần 3)
- Tường vinh danh làm lại: chữ "GẤU VÀNG" ở tâm, tên trên quỹ đạo elip + luồng sáng quay (thay đám mây chữ).
- Banner: bỏ blur 2 bên, lấp bằng ảnh lật gương. Dock: bỏ nút "Tin Lễ trao giải", thêm địa chỉ, đồng hồ ô số lăn có phút/giây và màn số chạy lùi.
- Địa điểm có thêm trường địa chỉ (migration 003); Hà Nội = Nhà hát Quân đội – 130 đường Hồ Tùng Mậu, Phú Diễn, Hà Nội.
- Đoạn "Về giải thưởng" căn đều 2 bên; dải giải: Huy chương sáng tạo có cả logo và chữ.

## 2026-12-15 — Bản v5
- Người dùng thấy tường vinh danh ít tên, cố định và "chưa wow": làm lại thành màn LED toàn bộ 720 lượt (565 người) xáo ngẫu nhiên, tên được xướng bay ra sân khấu giữa kèm giải + năm. Bỏ loại trừ Bàn tay vàng khỏi tường.
- 4 địa điểm còn lại: ban tổ chức chưa chốt, chưa nhập.

## 2026-12-15 — Bản v6 (góp ý PR)
- Bỏ pháo hoa, nền banner chỉ có bokeh/bụi/tia sáng nhẹ. Logo Gấu Vàng góc trái header cả khi ở banner; thu nhỏ tab MISA trên banner.
- Tường vinh danh: khiên trước tên, hiện đủ các giải và năm của người đó. Album ảnh ghi "Năm 2025".

## 2026-12-16 — Bản v7
- Banner tải nhanh hơn (WebP nén, srcset, preload, ảnh mờ chờ, cache 7 ngày); nền chuyển động nhanh hơn, thêm sao lấp lánh; màn mở đầu bớt tối.
- Header: ẩn menu khi còn ở banner; cuộn xuống menu căn theo mép chữ "GẤU VÀNG 2026". Dải giải: bỏ khiên thừa trước Huy chương sáng tạo.
- Danh sách theo năm: nhãn "Năm", thêm 2011/2015 "Dữ liệu đang cập nhật", mô tả 1 dòng, sửa chữ trên CMS.
- Văn nghệ: video hàng ngang trượt được, popup to + nền mờ, sửa lỗi đóng popup thì mất video.

## 2026-12-16 — Bản v8
- Văn nghệ: chữ trắng trải ngang, chữ vàng xuống dưới, sát khối Bức tường hơn. Dòng mô tả phụ các khối 1 dòng, sửa được trên CMS.
- Sao lấp lánh nhiều hơn, rải khắp banner. Footer bỏ menu, đổi "Tập đoàn MISA".
- Tối ưu điện thoại: cỡ tiêu đề, căn trái đoạn giới thiệu, ô giải và album 2 cột. Trang /gau-vang lấy năm bắt đầu từ CMS.

## 2026-12-16 — Bản v9
- Tách ảnh bài viết: "Ảnh thumbnail" 1200×630 (danh sách tin + chia sẻ Facebook) và "Ảnh đầu bài" không bắt buộc, vừa chiều ngang bài. Tin chính trang chủ hiện trọn ảnh 1.91:1.
- Bỏ "highlight" khi dán nội dung từ trang khác (lọc màu nền chữ ở CMS, BE và nội dung cũ).
- Thêm nút "Chia sẻ lên Facebook" ở đầu và cuối bài.

## 2026-12-16 — Bản v10
- Thêm nút cuộn lên đầu trang, có vòng tiến trình chạy theo vị trí cuộn.

## 2026-12-16 — Bản v11
- "Đọc tiếp": thẻ ảnh trên, tiêu đề dưới cho cân đối. Người đăng chọn và sắp xếp tin liên quan trong CMS (tối đa 6); chưa chọn thì web lấy 4 tin mới nhất cùng chuyên mục.

## 2026-12-16 — Bản v12
- Tin liên quan: dán link bài để thêm. Bấm ảnh trong bài để phóng to (popup, chuyển ảnh). Banner đầu trang con có khiên mờ + quầng sáng.
- Nén ảnh: ảnh ngoài trong bài tự tải về + nén khi lưu; web phát ảnh qua bộ tối ưu Next đúng cỡ (thumbnail tin ~15KB thay vì ~160KB).
- Sửa tiêu đề vàng nhiều dòng bị đổi tông trên điện thoại (line-height lệch chu kỳ gradient).

## 2026-12-16 — Bản v13
- CMS: sửa chữ "nullnull" ở ô chọn ảnh (hàm `fill` bỏ null khi vẽ lại), gộp dòng gợi ý trùng của ô thumbnail/ảnh đầu bài, bỏ preset cắt ảnh 16:9 không còn dùng.

## 2026-12-16 — Bản v14
- CMS: thanh định dạng bài viết bám mép trên khi cuộn (sticky trong `.editor-wrap`, dừng ở cuối vùng soạn). File CMS (`/admin/*`) trả `Cache-Control: no-cache` để sau deploy trình duyệt dùng ngay bản mới (lý do người dùng vẫn thấy "nullnull" sau v13: app.js bị giữ cache 1 giờ).
- Dọn phần thừa: bỏ ô "Mô tả dưới đồng hồ đếm ngược", "Số mùa giải/Nhãn" (web không dùng); bỏ 8 khoá cài đặt cũ (site_title, event_kicker, event_title, event_intro, stat_*, photo_years) — `getSettings` chỉ trả khoá trong allowlist; bỏ API sửa alt ảnh (PATCH /admin/media/:id) không có giao diện; bỏ `users.count`, class `hl` khỏi sanitizer, CSS `.nowrap/.gold-text/.btn-glass`, hàm `awardLabel`; xoá 8 ảnh cũ trong `frontend/public` (kv/stage, kv/shield, kv/city-band, kv/title-*, brand/hero-stage, brand/logo-misa, brand/pattern-gold).

## 2026-12-16 — Bản v15
- CMS: thanh soạn thảo làm lại theo mẫu người dùng gửi (nhóm nút có vạch ngăn, menu thả xuống có mũi tên, icon mới): Kiểu đoạn, Font chữ (Inter mặc định, Montserrat, Barlow, Google Sans, Be Vietnam Pro), Cỡ chữ, Màu chữ, B/I/U/S, danh sách, trích dẫn, căn lề, thụt lề, link, ảnh, video, Bảng (lưới chọn số dòng × cột + thêm/xoá dòng, cột, bảng), chèn link file từ thư viện, hoàn tác/làm lại, xoá định dạng. Tooltip/nhãn tiếng Việt.
- Web: hiển thị font và bảng trong bài.
- Tài khoản: import danh sách từ Excel kèm file mẫu (xem trước → tạo), `common/xlsx.js` thay cho exceljs.

## 2026-12-16 — Bản v16
- Backend nâng sharp 0.34.5 → 0.35.6 (vá lỗ hổng libvips CVE-2026-33327/33328/35590/35591). Đã thử nén JPEG có EXIF xoay, PNG trong suốt, ảnh nhỏ, GIF, file hỏng: hành vi như cũ.

## 2026-12-17 — Các mục chủ dự án duyệt (mục 9 báo cáo Round 1)
- 9.2: giới hạn đăng nhập sai dùng chung giữa instance (bảng `rate_limits`, migration 007).
- 9.3: nhật ký đăng nhập/đổi mật khẩu (`audit_logs`, entity `auth`, email đã che).
- 9.12: PUT tài khoản bắt buộc `isActive`. B07: chặn chuyên mục 3 cấp khi chuyển cha. B08: tên giải phải tạo được slug.
- 9.4 (tách user DB): kế hoạch trong 07, làm sau deploy v17. 91 test.

## 2026-12-18 — Bản v17
- PR tuannhh/gau-vang-2026#1 (nhánh `audit/round1`) gộp vào main. CI GitHub: lần đầu đỏ 1 test quá chặt (P1-1 chỉ nhận 400, máy CI ra 403 hợp lệ) → sửa test, CI xanh.
- Backup Cloud SQL on-demand trước deploy. Deploy `-Tag v17`; migration 007 chạy khi container khởi động.
- Smoke chỉ đọc: `/readyz`, API public, trang chủ, tin tức, bài viết, ảnh GCS đều 200; log không có lỗi.
- Còn lại: đổi mật khẩu admin Cloud (chủ dự án), tách user DB (9.4), cân nhắc min-instances 1 trước ngày lễ, xem RAM trên Cloud Run khi có upload thật.

## 2026-12-17 — Codex chốt Round 3 (NO-GO → sửa, chưa push)
- P1-B: `db.withLockedTransaction` thay `withNamedLock` (hết cạn pool khi nhiều lô album khác năm).
- P1-A: lưu bài so ngoại lệ "ảnh vỡ từ trước" với nội dung hiện hành khoá trong transaction.
- B07 đồng thời: khoá tên `gv-category-tree`. 9.12: `isActive: null` → 400.
- R3-04: test tiêm lỗi bước dọn object (kiểm đột biến). R3-05: ngưỡng thời gian đăng nhập trở lại 0,5–2 (trung vị 5 mẫu).
- R3-11: đo bằng image production trong container 512 MiB: anon đỉnh ~297 MB, không OOM, hàng đợi đầy trả 503, dịch vụ phục hồi.
- 98 test xanh trên Windows/Node 26 (2 lần) và Linux/Node 24 (container, giống CI).

## 2026-12-16 — Vòng audit chéo 3 (sau re-audit Codex Round 2, cùng nhánh, chưa deploy)
Codex: GO có điều kiện, 3 P1 chặn merge — đã đóng, kèm test đỏ → xanh (log đỏ trong thư mục audit `evidence/round3`).
- R2-01: upload công bố cả lô trong 1 transaction; chỉ dọn object không có bản ghi.
- R2-02: lưu bài khoá chia sẻ các file dùng; xoá file khoá độc quyền → không còn bài có ảnh vỡ do chạy đồng thời.
- R2-03: ảnh sharp đọc lỗi không bao giờ được lưu nguyên bản (đọc lại chế độ dễ dãi rồi bỏ metadata, hoặc 400).
- R2-06: thứ tự album MAX+1 trong khoá tên theo năm. CMS: album dùng tiếp phần đã tải, lưu theo nhóm ≤100.
- R3-11/P1-6: giới hạn 2 upload đồng thời/instance (đo: 6 request ~600MB → ~360MB).
- Breadcrumb cấp tổng hợp đổi thành "Tất cả tin" (đề xuất Codex). Siết test lỏng. 78 test.

## 2026-12-16 — Vòng audit chéo 1 (nhánh `audit/round1`, chưa deploy)
Codex audit, Claude sửa. Có bộ test tự động đầu tiên (node:test + MySQL tmpfs, 66 test) và CI.
- Repo: `src/storage` vào git (trước bị `.gitignore` bỏ).
- Đăng nhập: hash giả cùng cost 12 (hết dò email qua thời gian).
- Tài khoản: chặn race hạ quyền/khoá 2 admin cuối cùng (transaction + `FOR UPDATE`).
- Bài viết: lưu bài + đính kèm + bài liên quan trong 1 transaction.
- File/Album: upload nhiều file và thêm ảnh album không để lại dữ liệu dở; CMS tự chia lô; không xoá được ảnh đang nằm trong nội dung bài.
- API: bật/tắt nhận đúng `"false"`; lỗi multer trả 400 tiếng Việt.
- Excel: parser tuyến tính (hết treo CPU với file độc hại).
- Ảnh: bỏ EXIF/GPS khi bản nén không nhỏ hơn; HEIC/AVIF không thành MP4. (Round 3 đóng nốt nhánh sharp lỗi.)
- Web: 1 lượt mở = 1 lượt xem; BE lỗi → trang "tạm thời chưa tải được" (500) thay vì 404; proxy không cache lỗi; bộ tối ưu ảnh chỉ nhận đúng bucket; neo không bị header che; tab mobile sáng theo khối; chip chuyên mục 44px; breadcrumb không lặp.
- Chờ chủ dự án duyệt: rate limit dùng chung giữa instance, audit đăng nhập, quyền DB tối thiểu, đổi mật khẩu admin Cloud, unique index Drive, đo RAM upload.

## 23/12/2026 — Bản v18: góp ý của PR nội bộ
- Danh sách Gấu vàng chỉ còn tên, tạm ẩn thẻ ảnh + vị trí (`SHOW_DETAILS`). Migration 008 đổi câu mô tả mặc định, giữ nguyên câu đã tự sửa.
- Banner: lịch mọi văn phòng hiện sẵn, đếm ngược nhỏ theo ngày + giờ.
- Bức tường vinh danh: bỏ khiên trước tên, đặt logo Gấu Vàng trên chữ "GẤU VÀNG".

## 23/12/2026 — Test P1-7 hết báo đỏ nhầm (không đổi code chạy trên web)
- CI trên `main` lúc gộp v17 (18/12, run 50209877217) đỏ 97/98: test so thời gian từ chối đăng nhập ra tỉ lệ 2,01 (ngưỡng 2). v17 đã deploy mà chưa xem lượt này.
- Nguyên nhân: test đo giờ đồng hồ trong khi các file test khác tranh CPU. Code đăng nhập đúng, không sửa.
- Sửa: đo thời gian CPU của tiến trình, giữ ngưỡng 0,5–2. Gài lại 2 kiểu lỗi cũ thì test vẫn đỏ.
- Thư mục `test` không nằm trong image nên không cần deploy lại. Trước mỗi lần deploy phải xem CI của đúng commit trên `main`.

## 23/12/2026 — Nhánh `Cloudflare`: chuyển sang Workers + D1 + R2
- Yêu cầu của chủ dự án. Tách nhánh từ `main` (429366e); bản Cloud Run không đổi. Giao diện, API, CMS giữ nguyên.
- MySQL → D1: khoá dòng/transaction thay bằng `guard` + `batch`. Các test chen ngang (Codex R2/R3) viết lại, dừng đúng khe giữa kiểm tra và ghi.
- Cloud Storage → R2, sharp → Cloudflare Images + bộ lọc metadata riêng, Docker → wrangler. Next 16.5.1 → 16.5.3 (OpenNext yêu cầu).
- Bỏ khỏi nhánh: Dockerfile, docker-compose.yml, script Cloud Run, `server.js`, `migrate.js`, test cạn pool MySQL (không còn pool).
- Công cụ chuyển dữ liệu: thử với bản chép database trên máy (720 người, 7 bài, 19 file): khớp từng dòng; API công khai trả kết quả giống bản cũ.
- Khác biệt đã biết: tên gõ bằng dấu tổ hợp rời nay tìm được (bản cũ bỏ sót); gõ "d" cũng ra "đ"; bài tối đa ~1,9 MB; ảnh JPEG cắt cụt bị từ chối (bản cũ cố cứu); `withPhoto` trong danh sách năm là số thay vì chữ.
- Chưa làm: chưa chạy trên tài khoản Cloudflare thật (Images thật, giới hạn CPU, tốc độ từ Việt Nam cần đo khi có tài khoản).
- Tồn từ bản cũ, chưa sửa: mỗi lượt xem làm `updated_at` của bài đổi theo.

## 23/12/2026 — Gói dữ liệu Cloud Run trong nhánh `Cloudflare`
- Chủ dự án yêu cầu đưa dữ liệu lên GitHub để devops MISA tự triển khai. Thêm `npm run data:export` / `data:import`, `seed --admin-only`.
- Chụp 23/12/2026 11:18 (giờ VN): 720 người đạt giải, 2 bài, 31 file. Nạp thử trên máy khớp từng dòng; 20 danh sách API công khai giống web thật.
- Tài khoản CMS và nhật ký không đưa vào git (xem 08), giao riêng.
- Tên file bị vỡ dấu từ bản cũ được sửa lại khi nạp.

## Quyết định mặc định (người dùng chưa chỉ định)
- Xác thực JWT cookie, 2 vai trò admin/editor.
- Lưu file qua lớp storage `local`/`gcs` để chuyển Cloud Run không phải sửa code.
- Nhập thư mục Drive cần `GOOGLE_API_KEY`; nhập từng file công khai không cần.
- Không đưa mã nhân viên, cờ "đã nghỉ việc" lên web.
- Ngày giờ/địa điểm lễ, email/điện thoại liên hệ để trống chờ ban tổ chức.
- Bài và ảnh mẫu là ảnh AI minh hoạ, cần thay.

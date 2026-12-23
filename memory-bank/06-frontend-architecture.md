# 06. Frontend

## Next.js (`frontend/`)
| Route | Nội dung |
|---|---|
| `/` | Màn hình đầu: banner slider theo địa điểm + dock đếm ngược + dải giải thưởng (vừa 1 màn hình, không cuộn). Sau đó: tin theo chuyên mục, về giải thưởng, danh sách Gấu vàng (xem trước), bức tường vinh danh (màn LED toàn bộ tên), văn nghệ, album ảnh, liên hệ |
| `/tin-tuc` | Tất cả tin; `?chuyen-muc=<slug khác>` chuyển hướng sang `/<slug>` |
| `/[category]` | Danh sách bài một chuyên mục (chuyên mục không tồn tại → 404) |
| `/[category]/[slug]` | Chi tiết bài; sai chuyên mục → 308 về đường dẫn chuẩn |
| `/tin-tuc/[slug]` | Bài thuộc chuyên mục tin-tuc; bài khác chuyển hướng 308 |
| `/gau-vang` | Toàn bộ danh sách, `?nam=` và `?giai=<slug>` (giải không tồn tại → bỏ qua) |
| `/api/public/[...path]` | Proxy GET chỉ-đọc (allowlist) cho component phía client |

- Trang `force-dynamic`, phía server gọi API qua service binding `env.API` (`lib/api.js`); `next dev` thì gọi `API_INTERNAL_URL` (mặc định http://localhost:8787).
- Ảnh do BE trả về URL tuyệt đối từ `PUBLIC_BASE_URL` → trình duyệt tải từ `/media` của BE (R2).
- Hiệu ứng: `components/Hero.jsx` (timeline GSAP, pháo hoa + bụi vàng trên 1 canvas, parallax chuột), `Motion.jsx` (reveal `[data-reveal]` bằng ScrollTrigger.batch), NameWall, marquee giải, lightbox. Tôn trọng `prefers-reduced-motion`.

## Chữ tiếng Việt không ngắt bừa (`lib/text.js`)
- `keep()` nối cụm từ/từ ghép trong danh sách `PHRASES` bằng NBSP, nối "năm 2026", số ≤3 chữ số với từ sau, tránh chữ mồ côi cuối dòng.
- CSS: `text-wrap: balance` cho tiêu đề, `pretty` cho đoạn văn, `hyphens: manual`.
- Gặp chỗ ngắt xấu mới: thêm cụm vào `PHRASES`, không chèn `<br>` cứng.

## Key visual — nguồn hình ảnh chính
- Asset gốc: Drive "key visual" (4 artboard + thư mục ELEMENTS) tải về `_source/kv`, `_source/elements`.
- `scripts/prepare_kv_assets.py` xuất sang `frontend/public/kv/`: chỉ cắt viền trong suốt và thu nhỏ theo tỉ lệ (không vẽ lại). `lib/kv.js` giữ kích thước thật của từng ảnh.
- Banner chính (`components/Hero.jsx`) dựng lại đúng bố cục artboard "KV": trên desktop khối `.stage` có tỉ lệ 3479:2159, mọi phần tử đặt theo % đo từ artboard (tab MISA 40–60% ngang; "LỄ TRAO GIẢI" top 17%, rộng 32%; "GẤU VÀNG 2026" top 25%, rộng 76%; ngày top 42%; khiên left 42.6%, top 47.3%, rộng 17.6%; 3 slogan đặt tương đối theo khiên). Mobile (<900px) xếp dọc, nền canh đáy.
- Tên 11 giải dùng chữ vàng 3D của bộ ELEMENTS (`/kv/awards/<slug>.webp`); giải mới chưa có ảnh thì hiện chữ thường.
- Font: Inter (@fontsource/inter, có bộ ký tự tiếng Việt).

## Màu
Xanh hoàng gia royal-950 #01085E, 900 #000C8A, 800 #0016A8, 700 #0A2FC4; vàng #FFE7A3 / #E2B45A / #A8752A; chữ trên nền xanh #B9CBFF; nền sáng #F2F5FF, chữ #0A1A78.

## Banner chính (`Hero.jsx`)
- Bố cục: `.hero` cao `100svh` (giới hạn theo tỉ lệ artboard), `.stage` dùng container query; `.artboard` = `min(100cqw, 100cqh × 3479/2159)` nên KV luôn đủ, không cắt; phần thừa (2 bên hoặc phía trên) lấp bằng chính ảnh nền lật gương (`.bg-wing` l/r/t trong `StageBg`), giữ nét — người dùng không muốn blur.
- Slider địa điểm: tự chuyển 7 giây, dừng khi rê chuột; mũi tên trên desktop, vuốt ngang trên điện thoại, hoặc bấm tên văn phòng trong lịch.
- Dock = lịch các văn phòng (`Schedule`, PR yêu cầu 23/12/2026, thay tab địa điểm + đồng hồ lớn): mỗi địa điểm 1 cột hiện sẵn tên, giờ + thứ + ngày (`eventTimeLine`, giờ Việt Nam), nơi tổ chức, địa chỉ, đếm ngược ngày + giờ. Cột hẹp (container ≤ 252px, màn hình dưới ~1500px) chỉ đếm theo ngày; dưới 1 ngày thì đếm giờ + phút; đã tới giờ thì ghi "Diễn ra hôm nay" / "Đã diễn ra". Văn phòng đang lên banner được tô nổi, có vạch tiến trình. ≤899px: 2 cột; ≤600px: mỗi văn phòng 1 hàng. Mở trang số chạy lùi từ +12 ngày trong 1,9 giây (`useCountdownNow`, dùng chung cho mọi cột).
- Nền banner chuyển động nhẹ (PR yêu cầu bỏ pháo hoa): đốm bokeh vàng/xanh trôi, bụi vàng bay lên, sao 4 cánh lấp lánh ngẫu nhiên khắp màn hình (tối đa 16, điện thoại 9; chỉ né ô chữ "GẤU VÀNG 2026"); canvas `.sky` phủ cả khung `.stage` (100vw × 100cqh), không chỉ vùng ảnh, tia sáng mảnh 5–9 giây/lần — 1 canvas `.sky`.
- Tải nhanh: ảnh nền dùng `stage-1280.webp`/`stage-1920.webp` (srcset, preload trong `<head>` bằng `preload()` của react-dom), khiên/chữ dùng bản `-v2.webp`, biểu tượng khiên nhỏ `shield-icon.webp`. `.stage-bgs` có ảnh mờ 32px nhúng sẵn trong CSS để không hiện nền đen khi ảnh thật đang tải. `/kv/*`, `/brand/*` cache 7 ngày (next.config) — thay ảnh thì đổi tên file.
- Header: logo Gấu Vàng (`/brand/logo-gau-vang.png`, từ D:\Logo) luôn hiện góc trái; trên banner (chưa cuộn) ẩn menu, chỉ có logo + tab MISA (`clamp(168px, 13vw, 260px)`). Đã cuộn: menu hiện, hai nhóm thu vào thẳng mép chữ "GẤU VÀNG 2026" (Header.jsx đo `.artboard`/`.kv-main`, đặt `--bar-x`; chỉ khi đủ chỗ cho menu), trang khác căn theo khung nội dung.
- Vệt sáng trắng (rộng 20%, nghiêng) quét hết chữ "GẤU VÀNG 2026" trong 7,5 giây.
- Dải giải thưởng nằm trong hero; giải Huy chương sáng tạo dùng ảnh logo (`KV.hcstLogo`) kèm chữ vàng tên giải.

## Hiệu ứng chuyển động chính
- Tiêu đề mỗi khối (`SecTitle`): khiên Gấu Vàng xoay quanh trục đứng 14 giây/vòng; có ảnh mặt sau lật lại để logo không bị ngược chữ.
- Bức tường vinh danh (`NameWall.jsx`), kiểu màn LED sân khấu: trang chủ lấy TOÀN BỘ tên (`/laureates/names?limit=1000`, gồm cả Bàn tay vàng), gộp theo họ tên, xáo ngẫu nhiên ở trình duyệt mỗi lượt xem, chia 15 hàng (mobile 13) chạy ngang ngược chiều (~22 px/giây), tên lấp lánh ngẫu nhiên, vệt sáng vàng quét chéo. Tâm: logo Gấu Vàng (`/brand/logo-gau-vang.png`) đặt ngay trên, căn giữa với chữ "GẤU VÀNG" (`KV.titleGauVang`, bỏ "2026") dưới đèn rọi. Mỗi 4,8 giây một tên trên tường bừng sáng, bản sao bay (WAAPI) ra giữa, phóng to thành tên lớn (không có khiên trước tên), bên dưới đủ mọi giải: gom theo năm ("Chiến binh vàng, Huy chương sáng tạo — Năm 2025"), các năm cùng giải gộp lại ("Thanh kiếm vàng — Năm 2016, 2017, 2020"); tia lấp lánh bung ra. Bấm tên trên tường để đưa lên sân khấu; rê chuột dừng hàng đó. Tạm dừng khi khối ra khỏi màn hình. Dòng mô tả dùng `honorSummary()` (lib/kv.js) giống khối "Về giải thưởng".
- Mọi chuyển động tắt khi người dùng bật giảm chuyển động (prefers-reduced-motion).

## Văn nghệ, album ảnh, footer
- `Performances.jsx`: chữ giới thiệu ở trên, trải hết chiều ngang khung; đoạn cuối (câu kêu gọi chữ vàng) nằm ngay dưới; khoảng cách với Bức tường vinh danh thu hẹp, video xếp 1 hàng ngang trượt được (3 thẻ/khung desktop, 2 tablet, 82% điện thoại; nút ‹ › khi có nhiều hơn). Popup trình phát to tới 1480px, nền là trang phía sau làm mờ. `VideoCard` phải khai báo ngoài component cha — khai báo bên trong làm thẻ bị dựng lại và ẩn (lỗi "đóng popup mất video").
- `Gallery.jsx`: mỗi năm 1 album; bấm mở trình chiếu (phóng to 1–3x bằng nút/lăn chuột/nhấp đúp, kéo để xem, trước/sau, tự chạy 4 giây, dải ảnh nhỏ, phím Esc ← → + - space). Chú thích ảnh: chữ trắng nghiêng trên lớp phủ xanh navy.
- Popup video và trình chiếu render qua `createPortal` vào `body` để không bị khung cha cắt hoặc bị tab bar mobile che.
- Footer gọn 1 hàng: khiên, logo MISA (`/brand/misa-logo.webp`, nguyên bản `D:\Logo\Logo MISA.png`) bên trái, "© năm Tập đoàn MISA" bên phải; không có menu.
- Dòng mô tả dưới tiêu đề các khối luôn 1 dòng khi đủ chỗ (`.sec-head p` không giới hạn bề rộng) và sửa trên CMS > Cài đặt: `news_intro`, `wall_intro` (có `{total}`, `{since}`), `gallery_intro`, `laureates_intro` (`sectionIntro`, `fillHonor` trong lib/kv.js).
- Điện thoại (≤640/520px): tiêu đề khối 1.7rem, đoạn Về giải thưởng căn trái, ô giải thưởng và album ảnh 2 cột.

## Mobile và PWA
- `AppShell.jsx`: thanh tab dưới cùng (Trang chủ, Tin tức, Gấu vàng, Văn nghệ, Liên hệ) dưới 900px; `body` chừa chỗ = 64px + safe-area.
- `app/manifest.js` (standalone, màu #01085e, icon 192/512/maskable), `public/sw.js`: cache-first cho `/_next/static`, `/kv`, `/brand`, font; network-first cho trang (có bản dự phòng khi mất mạng); không cache `/api/`. Chỉ đăng ký trên https. Đổi `VERSION` khi cần xoá cache cũ.

## Danh sách Gấu vàng (`LaureateExplorer.jsx`)
Dải năm có nhãn "Năm", đủ từ `honor_since` (2011) tới năm mới nhất (`fullYears` trong lib/kv.js); năm chưa có danh sách (2011, 2015) chữ mờ, bấm vào hiện `laureates_empty`. Tiêu đề, dòng mô tả, thông báo trống sửa ở CMS > Cài đặt (`laureates_title`, `laureates_intro`, `laureates_empty`).
Dạng gọn: nhóm theo giải (xếp masonry), mỗi người một dòng tên. **Đang tạm ẩn ảnh + vị trí công tác** (PR yêu cầu 23/12/2026): hằng `SHOW_DETAILS = false`; đổi thành `true` để bật lại (nhớ sửa lại câu `laureates_intro`). Khi bật: rê chuột, focus bàn phím hoặc chạm để hiện thẻ nổi (mẫu thẻ "Đề cử": khung kính chân dung, chữ vàng tên giải, tên in hoa, chức danh, đơn vị). Esc hoặc chạm ra ngoài để đóng.

## CMS (`backend/admin/`)
SPA HTML/JS thuần ở `/admin`: đăng nhập, tổng quan, bài viết, chuyên mục, thư viện file (kéo thả + dán link Drive), địa điểm & banner, văn nghệ, người đạt giải, giải, album ảnh theo năm, cấu hình, tài khoản.
- Popup xếp chồng (`modalStack`): chọn ảnh trong form không làm mất form.
- Công cụ cắt ảnh (cropperjs v1, phục vụ cùng origin tại `/admin/vendor/cropper` vì CSP): tỉ lệ cố định theo FE — chân dung 3:4 (600×800), ảnh thumbnail bài 1.91:1 (1200×630, chuẩn ảnh chia sẻ Facebook), ảnh đầu bài tỉ lệ tuỳ ý (rộng tối đa 1600 px), ảnh video 16:9 (1280×720); xoay ±90/±5, lật, zoom. Ảnh đọc qua `GET /admin/media/:id/file`.
- Soạn bài (Quill 2): dán từ Word giữ định dạng (căn đều, thụt lề, màu, gạch ngang, sub/sup); ảnh dán (`data:`, ảnh `file:///` lấy từ RTF, ảnh chụp màn hình) tự upload. `cleanHtml` chỉ giữ màu dạng hex/rgb.
- Album: upload nhiều ảnh rồi nhập chú thích từng ảnh trước khi lưu.

## Tin tức và bài viết (v9)
- Mọi danh sách tin (tin chính, tin nhỏ, lưới /tin-tuc, "Đọc tiếp") dùng `post.thumbnail`, khung tỉ lệ 1200/630; tin chính hiện trọn ảnh, chữ nằm dưới ảnh.
- API trả `thumbnail` = ảnh thumbnail, chưa có thì lấy ảnh đầu bài. `cover` chỉ dùng trong trang bài: `<figure class="article-cover">` vừa bề rộng `.prose` (46.75rem), giữ tỉ lệ gốc; bỏ trống thì không hiện.
- `og:image` = thumbnail (kèm width/height), `og:type=article`, `og:url` theo `metadataBase` (`SITE_URL`).
- Nút "Chia sẻ lên Facebook" (`components/ShareFacebook.jsx`): link `facebook.com/sharer/sharer.php?u=<SITE_URL + path>` mở cửa sổ nhỏ, không nhúng SDK Facebook. Có ở đầu bài và cuối bài.
- Bỏ màu nền chữ: CMS bỏ nút tô nền và lọc nền khi dán; BE `cleanHtml` không giữ `background-color`; CSS `.prose [style*="background"]` vô hiệu nền còn sót.

## Nút cuộn lên đầu (v10)
- `components/ToTop.jsx`, gắn trong `app/layout.js`: nút tròn 44px góc dưới phải (điện thoại 40px, nằm trên thanh điều hướng dưới), hiện khi cuộn quá 80% chiều cao màn hình.
- Vòng vàng quanh nút chạy theo tiến trình cuộn trang (`stroke-dashoffset`, cập nhật bằng requestAnimationFrame). Nền xanh đậm + viền vàng để nổi trên cả khối nền sáng và nền tối. Tôn trọng `prefers-reduced-motion`.

## Tin liên quan "Đọc tiếp" (v11)
- CMS: thẻ "Tin liên quan – mục Đọc tiếp" dưới khung soạn nội dung. Tìm bài theo tiêu đề (gõ ≥ 2 ký tự, `GET /admin/posts?q=`), bấm "+ Thêm", sắp xếp ↑ ↓, gỡ. Tối đa 6 tin; gửi `relatedIds` khi lưu bài.
- BE: `checkRelated` bỏ trùng, bỏ chính bài, kiểm tra bài tồn tại TRƯỚC khi ghi bài; `replaceRelated` ghi trong transaction. Trang công khai chỉ hiện bài đã xuất bản, đúng thứ tự đã chọn; bài chưa chọn tin nào thì lấy 4 tin mới nhất cùng chuyên mục.
- FE: thẻ trong cột "Đọc tiếp" xếp ảnh trên (trọn 1.91:1), tiêu đề dưới (tối đa 3 dòng); cột không còn sticky. ≤960px: lưới nhiều cột; ≤520px: thẻ ngang ảnh 118px như trang chủ.

## Ảnh: nén, phóng to, banner (v12)
- Bộ tối ưu ảnh Next bật lại (`next.config.mjs` → `images.remotePatterns` chỉ cho kho ảnh `lib/media-base.mjs`, WebP; trên Cloudflare do Images xử lý, `worker.js` giữ cache và dự phòng). `lib/img.js`: `imgSrc`/`imgSrcSet`/`imgProps` dùng cho thumbnail tin, ảnh đầu bài, album, video, chân dung; ảnh ở host khác (YouTube, máy local) giữ nguyên link.
- Ảnh trong nội dung bài: `optimizeProseHtml` đổi `src` sang `/_next/image` + `srcset` (640–1920, không vượt bề rộng gốc), tải lười, giữ ảnh gốc ở `data-full`. BE `publicDetail` gắn `width/height` thật từ bảng media cho ảnh của nhà (`storage.publicBase()`).
- `components/ArticleLightbox.jsx`: ảnh có bề rộng gốc > 1.15 × khung hiển thị được gắn class `zoomable` (con trỏ kính lúp, Enter/Space mở). Popup nền mờ, ← → chuyển ảnh, Esc/bấm nền đóng, trả focus về ảnh.
- Banner `.page-hero` (trang bài, tin tức, Gấu vàng): quầng sáng vàng + khiên `shield-v2.webp` mờ (opacity .16, xoay 10°, trôi nhẹ) bên phải. Tiêu đề vàng gradient: `line-height` phải bằng chu kỳ nền 1.2em, lệch là dòng dưới đổi tông.
- `devIndicators: false`: ẩn nút "N" của Next khi chạy dev.

## Font và bảng trong bài viết (v15)
- CMS cho chọn font cho đoạn chữ: Montserrat, Barlow, Google Sans, Be Vietnam Pro (mặc định Inter) → class `ql-font-<tên>`; bảng Quill 2 (`<table><tbody><tr><td data-row>`).
- `components/Article.jsx` import CSS @fontsource của 4 font (chỉ trang bài viết; file font tải khi có chữ dùng). CSS `.prose .ql-font-*` và `.prose table` (cuộn ngang khi rộng) trong `globals.css`.
- Danh sách font phải khớp 3 nơi: `EDITOR_FONTS` (admin/app.js), `FONT_CLASSES` (backend common/text.js), CSS `.prose .ql-font-*`.

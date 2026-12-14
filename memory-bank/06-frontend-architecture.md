# 06. Frontend

## Next.js (`frontend/`)
| Route | Nội dung |
|---|---|
| `/` | Hero lễ trao giải, dải giải thưởng, tin theo chuyên mục, giới thiệu, danh sách Gấu vàng (xem trước), bức tường tên, văn nghệ, thư viện ảnh, liên hệ |
| `/tin-tuc` | Danh sách bài, lọc chuyên mục |
| `/tin-tuc/[slug]` | Chi tiết bài |
| `/gau-vang` | Toàn bộ danh sách, `?nam=` và `?giai=<slug>` (giải không tồn tại → bỏ qua) |
| `/api/public/[...path]` | Proxy GET chỉ-đọc (allowlist) cho component phía client |

- Trang `force-dynamic`, fetch phía server tới `API_INTERNAL_URL` (Docker: `http://backend:8080`).
- Ảnh do BE trả về URL tuyệt đối từ `PUBLIC_BASE_URL` → trình duyệt tải thẳng từ BE/GCS.
- Hiệu ứng: `components/Hero.jsx` (timeline GSAP, chùm sáng, bụi vàng canvas, parallax chuột, đếm số), `Motion.jsx` (reveal `[data-reveal]` bằng ScrollTrigger.batch), NameWall, marquee giải, lightbox. Tôn trọng `prefers-reduced-motion`.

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

## Hiệu ứng chuyển động chính
- Banner: 2 đèn spotlight (`.beam`) chiếu từ mép trên, quét ngược chiều nhau ±16–22°, mỗi chiều 5,2 giây; vệt sáng lướt chữ "GẤU VÀNG 2026" chu kỳ 11 giây (lướt ~6,5 giây rồi nghỉ).
- Tiêu đề mỗi khối (`SecTitle`): khiên Gấu Vàng xoay quanh trục đứng 14 giây/vòng; có ảnh mặt sau lật lại để logo không bị ngược chữ.
- Bức tường vinh danh: tên tự luân phiên sáng/tắt; rê chuột vào tên nào thì tên đó sáng ngay và không bị thay tên khác khi đang rê.
- Mọi chuyển động tắt khi người dùng bật giảm chuyển động (prefers-reduced-motion).

## Danh sách Gấu vàng (`LaureateExplorer.jsx`)
Dạng gọn: nhóm theo giải (xếp masonry), mỗi người một dòng tên. Rê chuột, focus bàn phím hoặc chạm để hiện thẻ nổi (mẫu thẻ "Đề cử": khung kính chân dung, chữ vàng tên giải, tên in hoa, chức danh, đơn vị). Esc hoặc chạm ra ngoài để đóng.

## CMS (`backend/admin/`)
SPA HTML/JS thuần ở `/admin`: đăng nhập, tổng quan, bài viết (Quill, ảnh bìa, đính kèm, video, hẹn giờ), chuyên mục, thư viện file (kéo thả + dán link Drive), người đạt giải, giải, thư viện ảnh, cấu hình, tài khoản.

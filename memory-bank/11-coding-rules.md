# 11. Quy tắc code

Áp dụng bộ quy chuẩn backend (skill `misa-backend-standard`; vòng audit 12/2026 đối chiếu bản `xoan-backend-standard` gần như trùng — chủ dự án chưa chốt tên chuẩn chính) và các quy tắc riêng sau:

1. Thứ tự ưu tiên: bảo mật > chịu lỗi > hiệu năng > tiện.
2. BE theo tầng: `routes` (validate zod, phân quyền) → `services` (nghiệp vụ) → `repositories` (SQL có tham số). Không viết SQL trong route. (Hiện còn vài route gọi thẳng repository — sẽ tách cơ học ở vòng sau.)
3. Đọc biến môi trường chỉ ở `src/config/index.js`; thiếu cấu hình bắt buộc thì dừng khi khởi động.
4. Mọi file vào hệ thống đi qua `media.service.store()`; không ghi file trực tiếp.
5. HTML từ người dùng luôn qua `cleanHtml`; không thêm thẻ vào allowlist nếu chưa cân nhắc XSS.
6. Thay đổi CSDL = thêm file migration mới, không sửa file đã chạy. Migration mới phải idempotent (kiểm tra trước khi ALTER) và mỗi file 1 thay đổi.
12. Ghi nhiều bảng trong 1 thao tác → `db.withTransaction`; kiểm tra đầu vào trước khi ghi. Đọc-rồi-ghi có điều kiện (ví dụ admin cuối cùng, file còn dùng không) → khoá dòng theo **khoá chính**, thứ tự id tăng dần; khoá là câu đầu tiên của transaction. Không có dòng để khoá → `db.withLockedTransaction(tên, fn)` (khoá tên và transaction trên cùng kết nối; không giữ 1 kết nối rồi xin thêm kết nối khác). Không xoá object trong kho trước khi chắc bản ghi đã mất.
13. Test tự động: `docker compose -f docker-compose.test.yml up -d --wait` rồi `cd backend && npm test` (MySQL tmpfs cổng 3407, mỗi file test 1 DB riêng, harness từ chối host khác localhost). Sửa lỗi: viết test đỏ trước (`[BUG …]`), lưu log đỏ, sửa cho xanh, chạy lại cả bộ. Test không được chấp nhận nhiều kết quả ("200 hoặc 400") — phải khẳng định đúng 1 hành vi. CI (`.github/workflows/ci.yml`) chạy test backend + build frontend.
7. Key cấu hình mới phải thêm vào `SETTING_DEFAULTS`.
8. FE: chữ hiển thị đi qua `keep()`/`nameKeep()`; sửa ngắt dòng bằng `PHRASES`/CSS, không dùng `<br>`.
9. Logo MISA và Gấu Vàng: dùng nguyên file gốc, chỉ thu nhỏ theo tỉ lệ.
10. Hiệu ứng mới phải tắt được với `prefers-reduced-motion`.
11. Sau thay đổi: chạy `npm test`, chạy thử thật (API + trình duyệt, cả mobile 375px), cập nhật memory-bank.

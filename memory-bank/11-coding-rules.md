# 11. Quy tắc code

Áp dụng bộ quy chuẩn backend (skill `misa-backend-standard`; vòng audit 12/2026 đối chiếu bản `xoan-backend-standard` gần như trùng — chủ dự án chưa chốt tên chuẩn chính) và các quy tắc riêng sau:

1. Thứ tự ưu tiên: bảo mật > chịu lỗi > hiệu năng > tiện.
2. BE theo tầng: `routes` (validate zod, phân quyền) → `services` (nghiệp vụ) → `repositories` (SQL có tham số). Không viết SQL trong route. (Hiện còn vài route gọi thẳng repository — sẽ tách cơ học ở vòng sau.)
3. Đọc biến môi trường chỉ ở `src/config/index.js`; thiếu cấu hình bắt buộc thì dừng khi khởi động.
4. Mọi file vào hệ thống đi qua `media.service.store()`; không ghi file trực tiếp.
5. HTML từ người dùng luôn qua `cleanHtml`; không thêm thẻ vào allowlist nếu chưa cân nhắc XSS.
6. Thay đổi CSDL = thêm file mới trong `backend/d1-migrations`, không sửa file đã chạy, mỗi file 1 thay đổi. Không động tới `backend/migrations` (MySQL, chỉ để đối chiếu).
12. **Ghi có điều kiện (D1):** nhiều câu ghi phải cùng thành công → `db.batch([...])`. Điều kiện phải còn đúng lúc ghi (admin cuối cùng, file còn dùng không, cây chuyên mục) → `db.guard(mã, điều kiện SQL)` đặt ĐẦU lô, service đổi `err.guard` thành thông báo. Không đọc-rồi-ghi bằng 2 lệnh rời: giữa 2 lệnh người khác chen vào được. Mã guard mới phải thêm ở cả `db.js` và ràng buộc bảng `tx_guards`. Không xoá object trong kho trước khi chắc bản ghi đã mất.
13. Test (trong `backend/`): `npm test` (D1/R2 mô phỏng, không cần Docker), `npm run test:worker` (runtime Workers thật trên máy), `npm run test:transfer` (cần `docker compose -f docker-compose.test.yml up -d --wait`); trong `frontend/`: `npm test`. Sửa lỗi: viết test đỏ trước (`[BUG …]`), sửa cho xanh, chạy lại cả bộ. Tình huống chen ngang: `h.holdBatch` giữ lô ghi lại để thao tác khác chạy trước. Test không được chấp nhận nhiều kết quả ("200 hoặc 400"). CI (`.github/workflows/ci.yml`) chạy tất cả.
14. Dịch vụ Cloudflare chỉ gọi qua `src/platform.js`; test và script cũng nạp qua đó.
7. Key cấu hình mới phải thêm vào `SETTING_DEFAULTS`.
8. FE: chữ hiển thị đi qua `keep()`/`nameKeep()`; sửa ngắt dòng bằng `PHRASES`/CSS, không dùng `<br>`.
9. Logo MISA và Gấu Vàng: dùng nguyên file gốc, chỉ thu nhỏ theo tỉ lệ.
10. Hiệu ứng mới phải tắt được với `prefers-reduced-motion`.
11. Sau thay đổi: chạy đủ các bộ test ở mục 13, chạy thử thật (API + trình duyệt, cả mobile 375px), cập nhật memory-bank.

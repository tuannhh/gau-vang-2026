# 11. Quy tắc code

Áp dụng bộ quy chuẩn backend MISA (skill `misa-backend-standard`) và các quy tắc riêng sau:

1. Thứ tự ưu tiên: bảo mật > chịu lỗi > hiệu năng > tiện.
2. BE theo tầng: `routes` (validate zod, phân quyền) → `services` (nghiệp vụ) → `repositories` (SQL có tham số). Không viết SQL trong route.
3. Đọc biến môi trường chỉ ở `src/config/index.js`; thiếu cấu hình bắt buộc thì dừng khi khởi động.
4. Mọi file vào hệ thống đi qua `media.service.store()`; không ghi file trực tiếp.
5. HTML từ người dùng luôn qua `cleanHtml`; không thêm thẻ vào allowlist nếu chưa cân nhắc XSS.
6. Thay đổi CSDL = thêm file migration mới, không sửa file đã chạy.
7. Key cấu hình mới phải thêm vào `SETTING_DEFAULTS`.
8. FE: chữ hiển thị đi qua `keep()`/`nameKeep()`; sửa ngắt dòng bằng `PHRASES`/CSS, không dùng `<br>`.
9. Logo MISA và Gấu Vàng: dùng nguyên file gốc, chỉ thu nhỏ theo tỉ lệ.
10. Hiệu ứng mới phải tắt được với `prefers-reduced-motion`.
11. Sau thay đổi: chạy thử thật (API + trình duyệt, cả mobile 375px), cập nhật memory-bank.

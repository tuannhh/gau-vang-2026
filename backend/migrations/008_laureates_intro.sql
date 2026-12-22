-- 008: website tạm ẩn thẻ ảnh + vị trí công tác khi rê chuột vào tên Gấu vàng, nên câu hướng dẫn cũ không còn đúng.
-- Chỉ đổi khi vẫn là câu mặc định cũ; câu do ban tổ chức tự sửa trong CMS được giữ nguyên.
UPDATE site_settings SET setting_value = 'Chọn năm hoặc hạng mục để xem danh sách Gấu vàng.'
WHERE setting_key = 'laureates_intro'
  AND setting_value = 'Chọn năm, rê chuột hoặc chạm vào từng cá nhân để xem chức danh và đơn vị.';

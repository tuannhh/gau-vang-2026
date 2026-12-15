-- 003: địa chỉ tổ chức của từng địa điểm (hiện dưới tên địa điểm ở thanh đếm ngược trang chủ).
ALTER TABLE event_locations ADD COLUMN address VARCHAR(255) NULL AFTER venue;

-- Hà Nội: Nhà hát Quân đội (theo yêu cầu BTC 15/12/2026). Chỉ điền khi CMS chưa nhập gì, không ghi đè.
UPDATE event_locations
SET venue = 'Nhà hát Quân đội', address = '130 đường Hồ Tùng Mậu, Phú Diễn, Hà Nội'
WHERE name = 'Hà Nội' AND venue IS NULL AND address IS NULL;

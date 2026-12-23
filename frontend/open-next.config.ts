import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Mọi trang lấy dữ liệu mới từ API ở mỗi lượt xem (no-store) nên không cần kho cache ISR.
export default defineCloudflareConfig();

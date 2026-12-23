import { MEDIA_BASE_URL } from './lib/media-base.mjs';

const media = new URL(MEDIA_BASE_URL);

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  devIndicators: false, // ẩn nút "N" của Next khi chạy thử trên máy (bản Cloud không có nút này)
  // Bộ tối ưu ảnh: chỉ nhận ảnh từ ĐÚNG kho ảnh của web (chống dùng làm proxy ảnh tuỳ ý).
  // Trên Cloudflare do worker.js + dịch vụ Images xử lý, thời gian cache theo header của ảnh gốc (1 năm).
  images: {
    remotePatterns: [{ protocol: media.protocol.replace(':', ''), hostname: media.hostname, port: media.port, pathname: `${media.pathname}/**` }],
    formats: ['image/webp'],
  },
  // Header cho trang (Worker trả). File tĩnh trong public/ do Cloudflare trả thẳng → header nằm ở public/_headers.
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    ] }];
  },
};
export default nextConfig;

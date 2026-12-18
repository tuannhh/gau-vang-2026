/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  devIndicators: false, // ẩn nút "N" của Next khi chạy thử trên máy (bản Cloud không có nút này)
  // Bộ tối ưu ảnh của Next (sharp): chỉ nhận ảnh từ ĐÚNG bucket Cloud Storage của web (chống dùng làm proxy ảnh tuỳ ý).
  // Không dùng ký tự đại diện: ai cũng tạo được bucket mới trùng tiền tố. Tên bucket khớp scripts/deploy-cloudrun.ps1.
  // File tải lên không bao giờ đổi nội dung (tên ngẫu nhiên) → cache bản nén 31 ngày.
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'storage.googleapis.com', pathname: `/${process.env.MEDIA_BUCKET || 'gau-vang-media-prapplication-479309'}/**` }],
    formats: ['image/webp'],
    minimumCacheTTL: 2678400,
  },
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    ] },
    // Ảnh key visual / logo đổi tên file khi thay ảnh, nên cho trình duyệt giữ 7 ngày (lần sau mở trang không tải lại)
    ...['/kv/:path*', '/brand/:path*'].map((source) => ({ source, headers: [
      { key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' },
    ] }))];
  },
};
export default nextConfig;

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  images: { unoptimized: true },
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

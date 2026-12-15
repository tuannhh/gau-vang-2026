// Web App Manifest — cho phép "Thêm vào màn hình chính" và mở toàn màn hình như ứng dụng.
export default function manifest() {
  return {
    name: 'Gấu Vàng MISA 2026',
    short_name: 'Gấu Vàng',
    description: 'Lễ trao giải Gấu Vàng MISA 2026 — tin tức, danh sách Gấu vàng, văn nghệ, hình ảnh.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#01085e',
    theme_color: '#01085e',
    lang: 'vi',
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

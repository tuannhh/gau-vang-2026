import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/inter/900.css';
import './globals.css';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Motion from '@/components/Motion';

// Đọc lúc chạy (không dùng NEXT_PUBLIC_ vì Next.js gắn cứng giá trị đó lúc build)
const siteUrl = process.env.SITE_URL || 'http://localhost:3140';

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'Gấu Vàng MISA 2026 — Lễ trao giải', template: '%s | Gấu Vàng MISA' },
  description: 'Gấu vàng MISA — giải thưởng thường niên tôn vinh những cá nhân xuất sắc nhất của Tập đoàn MISA. Tin tức Lễ trao giải Gấu Vàng 2026, danh sách Gấu vàng qua các năm.',
  icons: { icon: '/brand/logo-gau-vang.png' },
  openGraph: { title: 'Lễ trao giải Gấu Vàng 2026', images: ['/kv/kv-full.jpg'], locale: 'vi_VN', type: 'website' },
};

export const viewport = { themeColor: '#0016A8' };

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <body>
        <a className="skip" href="#noi-dung">Bỏ qua tới nội dung</a>
        <Header />
        <main id="noi-dung">{children}</main>
        <Footer />
        <Motion />
      </body>
    </html>
  );
}

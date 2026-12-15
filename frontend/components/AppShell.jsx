'use client';
// Trải nghiệm kiểu ứng dụng trên điện thoại: thanh điều hướng dưới cùng (vùng chạm lớn, tránh tai thỏ / thanh home)
// + đăng ký service worker (PWA: thêm vào màn hình chính, mở nhanh, xem lại khi mất mạng).
import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/', label: 'Trang chủ', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z', match: (p) => p === '/' },
  { href: '/tin-tuc', label: 'Tin tức', icon: 'M4 5h13v14H5a1 1 0 0 1-1-1zM17 9h3v9a1 1 0 0 1-1 1h-2M7 9h7M7 12h7M7 15h4', match: (p) => p !== '/' && !p.startsWith('/gau-vang') },
  { href: '/gau-vang', label: 'Gấu vàng', icon: 'M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z', match: (p) => p.startsWith('/gau-vang') },
  { href: '/#van-nghe', label: 'Văn nghệ', icon: 'M9 18V6l11-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm11-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3z' },
  { href: '/#lien-he', label: 'Liên hệ', icon: 'M4 6h16v12H4zM4 7l8 6 8-6' },
];

export default function AppShell() {
  const pathname = usePathname();
  useEffect(() => {
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);
  return (
    <nav className="tabbar" aria-label="Điều hướng nhanh">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className="tab" aria-current={t.match && t.match(pathname) ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.icon} /></svg>
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}

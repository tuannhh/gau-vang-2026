'use client';
// Trải nghiệm kiểu ứng dụng trên điện thoại: thanh điều hướng dưới cùng (vùng chạm lớn, tránh tai thỏ / thanh home)
// + đăng ký service worker (PWA: thêm vào màn hình chính, mở nhanh, xem lại khi mất mạng).
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/', label: 'Trang chủ', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z', match: (p) => p === '/' },
  { href: '/tin-tuc', label: 'Tin tức', icon: 'M4 5h13v14H5a1 1 0 0 1-1-1zM17 9h3v9a1 1 0 0 1-1 1h-2M7 9h7M7 12h7M7 15h4', match: (p) => p !== '/' && !p.startsWith('/gau-vang') },
  { href: '/gau-vang', label: 'Gấu vàng', icon: 'M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z', match: (p) => p.startsWith('/gau-vang') },
  { href: '/#van-nghe', label: 'Văn nghệ', icon: 'M9 18V6l11-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm11-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3z', section: 'van-nghe' },
  { href: '/#lien-he', label: 'Liên hệ', icon: 'M4 6h16v12H4zM4 7l8 6 8-6', section: 'lien-he' },
];
const SECTIONS = TABS.filter((t) => t.section).map((t) => t.section);

/** Trên trang chủ: khối (Văn nghệ / Liên hệ) đang nằm giữa màn hình, null nếu đang ở khối khác. */
function useActiveSection(pathname) {
  const [active, setActive] = useState(null);
  useEffect(() => {
    if (pathname !== '/') { setActive(null); return undefined; }
    let raf = 0;
    const update = () => {
      raf = 0;
      const line = window.innerHeight * 0.4;
      let cur = null;
      for (const id of SECTIONS) {
        const r = document.getElementById(id)?.getBoundingClientRect();
        if (r && r.top <= line && r.bottom > line) cur = id;
      }
      // Cuộn hết trang mà khối cuối (Liên hệ) ngắn, không chạm vạch giữa → vẫn coi là đang xem khối cuối
      const last = document.getElementById(SECTIONS[SECTIONS.length - 1]);
      if (last && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = last.id;
      setActive(cur);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [pathname]);
  return active;
}

export default function AppShell() {
  const pathname = usePathname();
  const section = useActiveSection(pathname);
  // Chỉ 1 tab sáng: trên trang chủ, tab Văn nghệ/Liên hệ thắng khi đang xem khối đó
  const isCurrent = (t) => (t.section ? pathname === '/' && section === t.section : t.match(pathname) && !(pathname === '/' && section));
  useEffect(() => {
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);
  return (
    <nav className="tabbar" aria-label="Điều hướng nhanh">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className="tab" aria-current={isCurrent(t) ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.icon} /></svg>
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}

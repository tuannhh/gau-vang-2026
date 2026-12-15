'use client';
// Header theo key visual: tab MISA trắng treo ở chính giữa, điều hướng chia hai bên.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { KV } from '@/lib/kv';

const LEFT = [
  { href: '/', label: 'Trang chủ', match: (p) => p === '/' },
  { href: '/#ve-giai-thuong', label: 'Về giải thưởng' },
];
const RIGHT = [
  // Tin bài nằm ở /<chuyên mục>/<bài>: mọi trang không phải trang chủ / Gấu vàng đều thuộc mục Tin tức
  { href: '/tin-tuc', label: 'Tin tức', match: (p) => p !== '/' && !p.startsWith('/gau-vang') },
  { href: '/gau-vang', label: 'Gấu vàng MISA', match: (p) => p.startsWith('/gau-vang') },
  { href: '/#lien-he', label: 'Liên hệ' },
];

function NavLinks({ items, pathname, onPick }) {
  return items.map((n) => (
    <Link key={n.href} href={n.href} aria-current={n.match && n.match(pathname) ? 'page' : undefined} onClick={onPick}>
      {n.label}
    </Link>
  ));
}

export default function Header() {
  const pathname = usePathname();
  const isHome = pathname === '/';
  const [solid, setSolid] = useState(!isHome);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setSolid(!isHome || window.scrollY > 60);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isHome]);

  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className={`site-header${solid || open ? ' solid' : ''}${isHome ? ' on-home' : ''}`}>
      <div className="bar">
        <div className="bar-side left">
          <Link href="/" className="gv-mark" aria-label="Gấu Vàng MISA — Trang chủ">
            <img src="/brand/logo-gau-vang.png" alt="" width="900" height="529" />
          </Link>
          <nav className="nav" aria-label="Điều hướng chính">
            <NavLinks items={LEFT} pathname={pathname} />
          </nav>
        </div>

        <Link href="/" className="misa-tab" aria-label="MISA — Trang chủ Gấu Vàng">
          <img src={KV.misaTab.src} alt="MISA — Tin cậy, Tiện ích, Tận tình" width={KV.misaTab.w} height={KV.misaTab.h} />
        </Link>

        <div className="bar-side right">
          <nav className="nav" aria-label="Điều hướng phụ">
            <NavLinks items={RIGHT} pathname={pathname} />
          </nav>
          <button className="menu-btn" type="button" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((v) => !v)}>
            <span className="bars" aria-hidden="true"><i /><i /><i /></span>
            <span className="sr-only">{open ? 'Đóng menu' : 'Mở menu'}</span>
          </button>
        </div>
      </div>
      <nav id="mobile-nav" className={`mobile-nav${open ? ' open' : ''}`} aria-label="Menu" hidden={!open}>
        <NavLinks items={[...LEFT, ...RIGHT]} pathname={pathname} onPick={() => setOpen(false)} />
      </nav>
    </header>
  );
}

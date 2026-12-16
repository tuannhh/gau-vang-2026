'use client';
// Header theo key visual: tab MISA trắng treo ở chính giữa, điều hướng chia hai bên.
import { useEffect, useRef, useState } from 'react';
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
  const ref = useRef(null);

  useEffect(() => {
    const onScroll = () => setSolid(!isHome || window.scrollY > 60);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isHome]);

  useEffect(() => setOpen(false), [pathname]);

  // Trang chủ: khi đã cuộn, hai nhóm menu thu vào thẳng mép trái/phải của chữ "GẤU VÀNG 2026" trên banner.
  // Đo bề rộng bố cục (offsetWidth, không tính hiệu ứng) nên không bị lệch khi chữ đang chuyển động.
  useEffect(() => {
    if (!isHome) return undefined;
    const align = () => {
      const hdr = ref.current;
      const board = document.querySelector('.artboard');
      const title = document.querySelector('.kv-main');
      if (!hdr) return;
      if (!board || !title || window.innerWidth <= 1080) { hdr.style.removeProperty('--bar-x'); return; }
      const r = board.getBoundingClientRect();
      const x = Math.round(r.left + (r.width - title.offsetWidth) / 2);
      // Chỉ căn theo chữ khi còn đủ chỗ cho logo + menu hai bên tab MISA (đo bề rộng thật của các nhóm menu)
      const side = (sel) => [...hdr.querySelectorAll(`${sel} > *`)].reduce((sum, el) => sum + el.offsetWidth, 0);
      const need = 2 * Math.max(side('.bar-side.left'), side('.bar-side.right')) + 168 + 48;
      if (window.innerWidth - 2 * x >= need) hdr.style.setProperty('--bar-x', `${x}px`);
      else hdr.style.removeProperty('--bar-x');
    };
    align();
    window.addEventListener('resize', align);
    return () => window.removeEventListener('resize', align);
  }, [isHome]);

  return (
    <header ref={ref} className={`site-header${solid || open ? ' solid' : ''}${isHome ? ' on-home' : ''}`}>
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

import Link from 'next/link';
import { KV } from '@/lib/kv';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container foot">
        <Link href="/" className="foot-brand" aria-label="Trang chủ Gấu Vàng MISA">
          <img className="foot-shield" src={KV.shieldIcon.src} alt="" width={KV.shieldIcon.w} height={KV.shieldIcon.h} loading="lazy" />
          <img className="foot-misa" src={KV.misaLogo.src} alt="MISA — Tin cậy, Tiện ích, Tận tình" width={KV.misaLogo.w} height={KV.misaLogo.h} loading="lazy" />
        </Link>
        <p className="foot-copy">© {new Date().getFullYear()} Tập đoàn MISA</p>
      </div>
    </footer>
  );
}

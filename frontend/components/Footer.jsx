import Link from 'next/link';
import { KV } from '@/lib/kv';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container foot">
        <Link href="/" className="foot-brand" aria-label="Trang chủ Gấu Vàng MISA">
          <img className="foot-shield" src={KV.shield.src} alt="" width={KV.shield.w} height={KV.shield.h} loading="lazy" />
          <img className="foot-misa" src={KV.misaLogo.src} alt="MISA — Tin cậy, Tiện ích, Tận tình" width={KV.misaLogo.w} height={KV.misaLogo.h} loading="lazy" />
        </Link>
        <nav className="foot-nav" aria-label="Liên kết cuối trang">
          <Link href="/tin-tuc">Tin tức</Link>
          <Link href="/gau-vang">Danh sách Gấu&nbsp;vàng</Link>
          <Link href="/#van-nghe">Văn nghệ</Link>
          <Link href="/#lien-he">Liên hệ</Link>
        </nav>
        <p className="foot-copy">© {new Date().getFullYear()} Công ty Cổ phần MISA</p>
      </div>
    </footer>
  );
}

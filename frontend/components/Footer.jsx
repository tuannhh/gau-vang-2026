import Link from 'next/link';
import { KV } from '@/lib/kv';

export default function Footer() {
  return (
    <footer className="site-footer">
      <img className="city-band" src="/kv/city-band.webp" alt="" width="2400" height="403" loading="lazy" aria-hidden="true" />
      <div className="container foot">
        <Link href="/" className="foot-brand" aria-label="Trang chủ Gấu Vàng MISA">
          <img className="foot-shield" src={KV.shield.src} alt="" width={KV.shield.w} height={KV.shield.h} loading="lazy" />
          <img className="foot-misa" src={KV.misaTab.src} alt="MISA" width={KV.misaTab.w} height={KV.misaTab.h} loading="lazy" />
        </Link>
        <div className="foot-slogans" aria-label="Tận tâm phụng sự, Làm chủ AI, Phát triển bền vững">
          <img src={KV.sloganTanTam.src} alt="" width={KV.sloganTanTam.w} height={KV.sloganTanTam.h} loading="lazy" />
          <img src={KV.sloganAi.src} alt="" width={KV.sloganAi.w} height={KV.sloganAi.h} loading="lazy" />
          <img src={KV.sloganBenVung.src} alt="" width={KV.sloganBenVung.w} height={KV.sloganBenVung.h} loading="lazy" />
        </div>
        <nav className="foot-nav" aria-label="Liên kết cuối trang">
          <Link href="/tin-tuc">Tin tức</Link>
          <Link href="/gau-vang">Danh sách Gấu&nbsp;vàng</Link>
          <Link href="/#lien-he">Liên hệ</Link>
        </nav>
      </div>
      <p className="container foot-copy">© {new Date().getFullYear()} Công ty Cổ phần MISA. Website giải thưởng Gấu&nbsp;vàng&nbsp;MISA.</p>
    </footer>
  );
}

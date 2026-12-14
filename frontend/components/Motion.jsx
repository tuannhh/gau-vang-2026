'use client';
// Hiệu ứng xuất hiện khi cuộn dùng chung cho mọi trang (GSAP ScrollTrigger.batch).
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export default function Motion() {
  const pathname = usePathname();
  useEffect(() => {
    document.documentElement.classList.add('js');
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      ScrollTrigger.batch('[data-reveal]:not(.revealed)', {
        start: 'top 88%',
        once: true,
        onEnter: (els) => {
          els.forEach((el) => el.classList.add('revealed'));
          gsap.to(els, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08, overwrite: true });
        },
      });
      ScrollTrigger.refresh();
    });
    mm.add('(prefers-reduced-motion: reduce)', () => {
      gsap.set('[data-reveal]', { opacity: 1, y: 0 });
    });
    // Nội dung tải động (tab năm, thư viện ảnh) có thể thêm phần tử mới
    const t = setTimeout(() => ScrollTrigger.refresh(), 600);
    return () => { clearTimeout(t); mm.revert(); };
  }, [pathname]);
  return null;
}

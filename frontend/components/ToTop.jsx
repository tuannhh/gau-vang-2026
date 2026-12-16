'use client';
// Nút cuộn lên đầu trang: hiện khi đã cuộn qua màn đầu; vòng vàng quanh nút chạy theo tiến trình cuộn trang.
import { useEffect, useRef, useState } from 'react';

const R = 19;
const C = 2 * Math.PI * R;

export default function ToTop() {
  const ring = useRef(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (ring.current) ring.current.style.strokeDashoffset = String(C * (1 - p));
      setShow(window.scrollY > window.innerHeight * 0.8);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
  }, []);

  const toTop = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <button type="button" className={`to-top${show ? ' on' : ''}`} onClick={toTop} aria-label="Cuộn lên đầu trang" title="Lên đầu trang" tabIndex={show ? 0 : -1} aria-hidden={!show}>
      <svg className="tt-ring" viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r={R} className="tt-track" />
        <circle cx="22" cy="22" r={R} className="tt-fill" ref={ring} style={{ strokeDasharray: C, strokeDashoffset: C }} />
      </svg>
      <svg className="tt-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V6M6 11.5 12 5.5l6 6" /></svg>
    </button>
  );
}

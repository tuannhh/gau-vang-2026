'use client';
// Head banner dựng lại đúng bố cục key visual "Lễ trao giải Gấu Vàng 2026":
// nền sân khấu thành phố + chữ vàng 3D + khiên Gấu Vàng trên bệ sáng + 3 slogan chấm LED.
// Mọi asset là ảnh gốc của bộ KV, chỉ thu nhỏ theo tỉ lệ (lib/kv.js giữ kích thước thật).
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { keep } from '@/lib/text';
import { KV, eventDateLine, daysUntil } from '@/lib/kv';

gsap.registerPlugin(ScrollTrigger);

const Img = ({ a, alt = '', ...rest }) => <img src={a.src} width={a.w} height={a.h} alt={alt} {...rest} />;

/** Bụi vàng + ánh đèn thành phố lấp lánh — canvas nhẹ, dừng khi tab ẩn hoặc người dùng giảm chuyển động. */
function useSparkles(canvasRef) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const ctx = canvas.getContext('2d');
    let w = 0; let h = 0; let raf = 0; let ps = [];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const make = () => {
      const count = Math.round(Math.min(110, (w * h) / 12000));
      ps = Array.from({ length: count }, (_, i) => {
        const city = i % 3 === 0; // 1/3 là đèn thành phố đứng yên nhấp nháy ở nửa dưới
        return {
          city, x: Math.random() * w, y: city ? h * (0.6 + Math.random() * 0.3) : Math.random() * h,
          r: city ? Math.random() * 1.4 + 0.5 : Math.random() * 1.8 + 0.4,
          vy: city ? 0 : -(Math.random() * 0.4 + 0.1), vx: city ? 0 : (Math.random() - 0.5) * 0.2,
          tw: Math.random() * Math.PI * 2, sp: city ? 0.02 + Math.random() * 0.05 : 0.03,
        };
      });
    };
    const resize = () => {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      make();
    };
    resize();
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of ps) {
        p.x += p.vx; p.y += p.vy; p.tw += p.sp;
        if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
        const a = Math.max(0, 0.45 + Math.sin(p.tw) * 0.45);
        ctx.beginPath();
        ctx.fillStyle = p.city ? `rgba(255, 226, 160, ${a})` : `rgba(255, 215, 120, ${a * 0.85})`;
        ctx.shadowColor = 'rgba(255, 210, 120, .95)';
        ctx.shadowBlur = p.city ? 6 : 10;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden) draw(); };
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis); };
  }, [canvasRef]);
}

export default function Hero({ settings }) {
  const root = useRef(null);
  const dust = useRef(null);
  useSparkles(dust);
  const [days, setDays] = useState(null);
  useEffect(() => setDays(daysUntil(settings.event_date)), [settings.event_date]);
  const dateLine = eventDateLine(settings.event_date, settings.event_venue);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
        tl.from('.stage-bg', { scale: 1.14, filter: 'brightness(.35)', duration: 2.6, ease: 'power2.out' }, 0)
          .from('.beam', { scaleY: 0, opacity: 0, duration: 1.8, stagger: 0.12 }, 0.2)
          .from('.kv-top', { clipPath: 'inset(0 50% 0 50%)', y: 18, opacity: 0, duration: 1.1, ease: 'expo.out' }, 0.45)
          .from('.kv-main', { scale: 0.82, y: 30, opacity: 0, filter: 'blur(14px)', duration: 1.4, ease: 'expo.out' }, 0.7)
          .from('.kv-date', { y: 16, opacity: 0, duration: 0.8 }, 1.15)
          .from('.floor-ring', { scale: 0.2, opacity: 0, duration: 1.4 }, 1.0)
          .from('.kv-shield .shield', { y: 90, scale: 0.9, opacity: 0, duration: 1.5, ease: 'expo.out' }, 1.05)
          .from('.kv-shield .glow', { opacity: 0, scale: 0.4, duration: 1.4 }, 1.2)
          // Slogan chấm LED bật sáng kiểu bảng đèn: nhấp nháy theo bậc rồi sáng hẳn
          .from('.slogan', { opacity: 0, duration: 0.9, ease: 'steps(7)', stagger: 0.25 }, 1.7)
          .from('.hero-dock > *', { y: 26, opacity: 0, duration: 0.9, stagger: 0.12 }, 1.6);

        // Chuyển động liên tục
        // Spotlight quét qua lại chậm, 2 đèn ngược chiều nhau để chùm sáng giao nhau giữa sân khấu
        gsap.fromTo('.beam', { rotate: (i) => (i % 2 ? 16 : -16) }, { rotate: (i) => (i % 2 ? -22 : 22), duration: 5.2, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 1.6 });
        gsap.to('.kv-shield .shield', { y: -12, duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2.6 });
        gsap.to('.kv-shield .glow', { opacity: 0.55, scale: 1.08, duration: 2.4, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2.6 });
        gsap.to('.floor-ring', { scale: 1.12, opacity: 0.55, duration: 2.2, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2.4 });
        gsap.to('.slogan', { filter: 'brightness(1.35)', duration: 1.6, ease: 'sine.inOut', yoyo: true, repeat: -1, stagger: { each: 0.5, from: 'random' }, delay: 3 });

        // Parallax theo chuột: mỗi lớp lệch một độ sâu khác nhau
        const layers = [
          ['.stage-bg', 10], ['.kv-title', 16], ['.kv-shield', 26],
        ].map(([sel, depth]) => {
          const el = root.current.querySelector(sel);
          return el ? { depth, x: gsap.quickTo(el, 'x', { duration: 1, ease: 'power3' }), y: gsap.quickTo(el, 'y', { duration: 1, ease: 'power3' }) } : null;
        }).filter(Boolean);
        const onMove = (e) => {
          const r = root.current.getBoundingClientRect();
          const dx = (e.clientX - r.left) / r.width - 0.5;
          const dy = (e.clientY - r.top) / r.height - 0.5;
          layers.forEach((l) => { l.x(dx * l.depth); l.y(dy * l.depth * 0.6); });
        };
        root.current.addEventListener('pointermove', onMove);

        // Cuộn: chữ lùi chậm, khiên nâng lên — cảm giác chiều sâu
        gsap.to('.kv-title', { yPercent: -30, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } });
        gsap.to('.stage-bg', { yPercent: 8, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } });
        return () => root.current?.removeEventListener('pointermove', onMove);
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section className="hero" ref={root} aria-labelledby="hero-title">
      <div className="stage">
        <Img a={KV.stage} className="stage-bg" fetchPriority="high" aria-hidden="true" />
        <div className="beams" aria-hidden="true"><span className="beam" style={{ left: '26%' }} /><span className="beam" style={{ left: '74%' }} /></div>
        <canvas className="sparkles" ref={dust} aria-hidden="true" />
        <span className="floor-ring" aria-hidden="true" />

        <h1 id="hero-title" className="kv-title">
          <Img a={KV.titleTop} className="kv-top" alt="Lễ trao giải" />
          <span className="kv-main">
            <Img a={KV.titleMain} alt="Gấu Vàng 2026" />
            <span className="shine" aria-hidden="true" />
          </span>
        </h1>
        {dateLine ? <p className="kv-date">{dateLine}</p> : null}

        <div className="kv-shield">
          <span className="glow" aria-hidden="true" />
          <Img a={KV.shield} className="shield" alt="Khiên Gấu Vàng MISA" />
          <Img a={KV.sloganTanTam} className="slogan s-tantam" alt="Tận tâm phụng sự" />
          <Img a={KV.sloganAi} className="slogan s-ai" alt="Làm chủ AI" />
          <Img a={KV.sloganBenVung} className="slogan s-benvung" alt="Phát triển bền vững" />
        </div>
      </div>

      <div className="container hero-dock">
        <div className="dock-count">
          {days ? (
            <>
              <span className="k">Còn</span>
              <b className="n" aria-label={`Còn ${days} ngày tới lễ trao giải`}>{days}</b>
              <span className="k">ngày</span>
            </>
          ) : <span className="k">{keep(settings.event_kicker)}</span>}
        </div>
        <p className="dock-intro">{keep(settings.event_intro)}</p>
        <div className="dock-actions">
          <Link className="btn btn-gold" href="/tin-tuc?chuyen-muc=su-kien-2026">Tin Lễ trao giải</Link>
          <Link className="btn btn-glass" href="/gau-vang">Danh sách Gấu&nbsp;vàng</Link>
        </div>
      </div>
    </section>
  );
}

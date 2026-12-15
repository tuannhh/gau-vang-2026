'use client';
// Head banner dựng đúng bố cục key visual "Lễ trao giải Gấu Vàng 2026".
// Mỗi địa điểm tổ chức là 1 slide: hình giữ nguyên, chỉ khác dòng địa điểm – ngày và đồng hồ đếm ngược.
// Banner + đồng hồ + dải giải thưởng vừa trọn màn hình đầu tiên.
import { useCallback, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { KV, locationLine, countdownParts } from '@/lib/kv';
import { AwardStrip } from '@/components/Sections';

gsap.registerPlugin(ScrollTrigger);

const Img = ({ a, alt = '', ...rest }) => <img src={a.src} width={a.w} height={a.h} alt={alt} {...rest} />;
const AUTOPLAY_MS = 7000;

/** Bụi vàng lơ lửng + pháo hoa bung trên bầu trời sân khấu — 1 canvas, dừng khi tab ẩn hoặc người dùng giảm chuyển động. */
function useSkyEffects(canvasRef) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0; let h = 0; let raf = 0; let dust = []; let last = 0; let nextLaunch = 900;
    const rockets = []; const sparks = []; const flashes = [];
    const PALETTE = [[255, 226, 150], [255, 244, 214], [255, 200, 110], [170, 205, 255], [255, 236, 186]];

    const resize = () => {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(80, (w * h) / 16000));
      dust = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.6 + 0.4,
        vy: -(Math.random() * 0.35 + 0.08), vx: (Math.random() - 0.5) * 0.18, tw: Math.random() * 6.28,
      }));
    };

    // Pháo bắn từ 2 cánh sân khấu, nổ ở nửa trên — tránh vùng chữ chính giữa để không che tiêu đề
    const launch = () => {
      const side = Math.random() < 0.5 ? -1 : 1;
      const tx = w / 2 + side * w * (0.25 + Math.random() * 0.19);
      const ty = h * (0.1 + Math.random() * 0.26);
      const sx = tx + (Math.random() - 0.5) * w * 0.06;
      const frames = 48 + Math.random() * 18;
      rockets.push({ x: sx, y: h * 0.98, vx: (tx - sx) / frames, vy: (ty - h * 0.98) / frames, life: frames, color: PALETTE[Math.floor(Math.random() * PALETTE.length)] });
    };
    const burst = (x, y, color) => {
      const n = 100 + Math.floor(Math.random() * 50);
      const speed = Math.min(w, 1500) / 190;
      flashes.push({ x, y, life: 1, r: speed * 9 });
      const ring = Math.random() < 0.35; // vài quả nổ hình vòng tròn đều
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.08;
        const s = ring ? speed * (0.92 + Math.random() * 0.1) : speed * (0.25 + Math.random() * 0.85);
        sparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, decay: 0.007 + Math.random() * 0.008, color, glitter: Math.random() < 0.3 });
      }
    };

    const draw = (t) => {
      const dt = Math.min(48, t - (last || t)); last = t;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      for (const p of dust) {
        p.x += p.vx; p.y += p.vy; p.tw += 0.03;
        if (p.y < -8) { p.y = h + 8; p.x = Math.random() * w; }
        const a = Math.max(0, 0.4 + Math.sin(p.tw) * 0.4);
        ctx.fillStyle = `rgba(255, 215, 130, ${a * 0.7})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      }

      nextLaunch -= dt;
      if (nextLaunch <= 0) { launch(); if (Math.random() < 0.35) launch(); nextLaunch = 1100 + Math.random() * 1300; }

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.x += r.vx; r.y += r.vy; r.life -= 1;
        ctx.fillStyle = 'rgba(255, 236, 190, .9)';
        ctx.beginPath(); ctx.arc(r.x, r.y, 1.6, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(255, 210, 140, .35)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - r.vx * 6, r.y - r.vy * 6); ctx.stroke();
        if (r.life <= 0) { burst(r.x, r.y, r.color); rockets.splice(i, 1); }
      }

      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.life -= 0.06;
        if (f.life <= 0) { flashes.splice(i, 1); continue; }
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
        g.addColorStop(0, `rgba(255, 240, 200, ${0.55 * f.life})`);
        g.addColorStop(1, 'rgba(255, 220, 150, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
      }

      ctx.lineCap = 'round';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.px = s.x; s.py = s.y;
        s.vx *= 0.975; s.vy = s.vy * 0.975 + 0.045; // cản gió + trọng lực nhẹ
        s.x += s.vx; s.y += s.vy; s.life -= s.decay;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        const flick = s.glitter ? (Math.random() < 0.5 ? 1 : 0.25) : 1;
        const [cr, cg, cb] = s.color;
        const a = Math.min(1, s.life * 1.3) * flick;
        // Vệt mờ rộng phía dưới tạo quầng sáng, nét sáng mảnh phía trên
        ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${a * 0.35})`;
        ctx.lineWidth = 5 * s.life + 1;
        ctx.beginPath(); ctx.moveTo(s.px - s.vx * 3, s.py - s.vy * 3); ctx.lineTo(s.x, s.y); ctx.stroke();
        ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${a})`;
        ctx.lineWidth = 2.2 * s.life + 0.6;
        ctx.beginPath(); ctx.moveTo(s.px - s.vx * 3, s.py - s.vy * 3); ctx.lineTo(s.x, s.y); ctx.stroke();
      }
      raf = requestAnimationFrame(draw);
    };

    resize();
    raf = requestAnimationFrame(draw);
    const onVis = () => { cancelAnimationFrame(raf); last = 0; if (!document.hidden) raf = requestAnimationFrame(draw); };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', onVis); };
  }, [canvasRef]);
}

/** 1 chữ số lăn kiểu đồng hồ cơ: số mới trượt từ trên xuống, số cũ trượt ra phía dưới (đang đếm ngược). */
function Digit({ v }) {
  const prev = useRef(v);
  const [old, setOld] = useState(null);
  useEffect(() => {
    if (prev.current !== v) { setOld(prev.current); prev.current = v; }
  }, [v]);
  return (
    <span className="dg">
      <span className="dg-in" key={`n${v}`}>{v}</span>
      {old != null && old !== v ? <span className="dg-out" key={`o${old}${v}`}>{old}</span> : null}
    </span>
  );
}

function Unit({ value, label, size }) {
  const digits = value == null ? ['-', '-'] : String(value).padStart(2, '0').split('');
  return (
    <span className={`cd-unit ${size}`}>
      <span className="cd-digits">{digits.map((d, i) => <Digit key={digits.length - i} v={d} />)}</span>
      <span className="cd-label">{label}</span>
    </span>
  );
}

/** "Nhà hát Quân đội – 130 đường Hồ Tùng Mậu, Phú Diễn, Hà Nội": chỉ xuống dòng ở dấu phẩy / gạch nối, không cắt giữa tên riêng. */
const addrLine = (loc) => [loc.venue, ...String(loc.address || '').split(/\s*,\s*/)]
  .filter(Boolean)
  .map((seg) => seg.trim().replace(/\s+/g, '\u00a0'))
  .reduce((acc, seg, i) => (i === 0 ? seg : `${acc}${i === 1 && loc.venue ? ' – ' : ', '}${seg}`), '');

const ROLL_MS = 1900;            // thời gian màn "số chạy" lúc mở trang
const ROLL_EXTRA = 12 * 86400e3; // số chạy từ (thời gian còn lại + 12 ngày) về đúng giá trị

/** Đồng hồ đếm ngược tới giờ tổ chức của địa điểm đang chọn: số chạy lùi khi xuất hiện, sau đó nhảy từng giây. */
function Countdown({ loc, delay }) {
  const [p, setP] = useState(null); // null khi render phía server → tránh lệch giờ khi hydrate
  const [rolling, setRolling] = useState(true);
  const delayMs = useRef(delay); // giữ độ trễ lúc gắn (mỗi địa điểm gắn lại 1 lần nhờ key), re-render không chạy lại màn số chạy
  useEffect(() => {
    let raf = 0; let tick = 0; let wait = 0;
    const live = () => setP(countdownParts(loc.eventAt, Date.now()));
    const settle = () => { setRolling(false); live(); tick = setInterval(live, 1000); };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { settle(); return () => clearInterval(tick); }
    setP(countdownParts(loc.eventAt, Date.now() - ROLL_EXTRA));
    wait = setTimeout(() => {
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / ROLL_MS);
        const ease = 1 - (1 - k) ** 4; // chạy nhanh rồi chậm dần khi về đích
        setP(countdownParts(loc.eventAt, Date.now() - ROLL_EXTRA * (1 - ease)));
        if (k < 1) raf = requestAnimationFrame(step); else settle();
      };
      raf = requestAnimationFrame(step);
    }, delayMs.current);
    return () => { clearTimeout(wait); cancelAnimationFrame(raf); clearInterval(tick); };
  }, [loc.eventAt]);

  if (p && p.done) return <p className="cd-done">Lễ trao giải đã diễn ra</p>;
  return (
    <div
      className={`countdown${rolling ? ' rolling' : ''}`}
      role="timer"
      aria-label={p && !rolling ? `Còn ${p.d} ngày ${p.h} giờ tới Lễ trao giải tại ${loc.name}` : 'Đồng hồ đếm ngược tới Lễ trao giải'}
    >
      <Unit value={p?.d} label="ngày" size="lg" />
      <i className="cd-sep" aria-hidden="true" />
      <Unit value={p?.h} label="giờ" size="lg" />
      <i className="cd-sep" aria-hidden="true" />
      <Unit value={p?.m} label="phút" size="sm" />
      <i className="cd-sep sm" aria-hidden="true" />
      <Unit value={p?.s} label="giây" size="sm" />
    </div>
  );
}

/** Ảnh nền sân khấu + 3 "cánh" là chính ảnh đó lật gương, nối liền mép trái/phải/trên khi màn hình khác tỉ lệ KV (không làm mờ). */
function StageBg({ src, on, priority = false }) {
  return (
    <div className={`stage-bg${on ? ' on' : ''}`}>
      <img className="bg-main" src={src} alt="" {...(priority ? { width: KV.stage.w, height: KV.stage.h, fetchPriority: 'high' } : {})} />
      <img className="bg-wing l" src={src} alt="" />
      <img className="bg-wing r" src={src} alt="" />
      <img className="bg-wing t" src={src} alt="" />
    </div>
  );
}

export default function Hero({ settings, locations = [], awards = [] }) {
  const root = useRef(null);
  const sky = useRef(null);
  const touch = useRef(null);
  const first = useRef(true); // màn "số chạy" lần đầu đợi banner hiện xong
  useSkyEffects(sky);
  const slides = locations.length ? locations : [{ id: 0, name: settings.event_venue || 'Hà Nội', eventAt: settings.event_date, bannerUrl: null }];
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const many = slides.length > 1;
  const go = useCallback((i) => setActive((i + slides.length) % slides.length), [slides.length]);

  useEffect(() => {
    if (!many || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = setTimeout(() => go(active + 1), AUTOPLAY_MS);
    return () => clearTimeout(id);
  }, [active, many, paused, go]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
        tl.from('.stage-bgs', { scale: 1.12, filter: 'brightness(.35)', duration: 2.6, ease: 'power2.out' }, 0)
          .from('.kv-top', { clipPath: 'inset(0 50% 0 50%)', y: 18, opacity: 0, duration: 1.1, ease: 'expo.out' }, 0.45)
          .from('.kv-main', { scale: 0.82, y: 30, opacity: 0, filter: 'blur(14px)', duration: 1.4, ease: 'expo.out' }, 0.7)
          .from('.kv-dates', { y: 16, opacity: 0, duration: 0.8 }, 1.15)
          .from('.floor-ring', { scale: 0.2, opacity: 0, duration: 1.4 }, 1.0)
          .from('.kv-shield .shield', { y: 90, scale: 0.9, opacity: 0, duration: 1.5, ease: 'expo.out' }, 1.05)
          .from('.kv-shield .glow', { opacity: 0, scale: 0.4, duration: 1.4 }, 1.2)
          // Slogan chấm LED bật sáng kiểu bảng đèn: nhấp nháy theo bậc rồi sáng hẳn
          .from('.slogan', { opacity: 0, duration: 0.9, ease: 'steps(7)', stagger: 0.25 }, 1.7)
          .from('.dock-in > *', { y: 22, opacity: 0, duration: 0.9, stagger: 0.1 }, 1.3);

        gsap.to('.kv-shield .shield', { y: -12, duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2.6 });
        gsap.to('.kv-shield .glow', { opacity: 0.55, scale: 1.08, duration: 2.4, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2.6 });
        gsap.to('.floor-ring', { scale: 1.12, opacity: 0.55, duration: 2.2, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2.4 });
        gsap.to('.slogan', { filter: 'brightness(1.35)', duration: 1.6, ease: 'sine.inOut', yoyo: true, repeat: -1, stagger: { each: 0.5, from: 'random' }, delay: 3 });

        // Parallax theo chuột: mỗi lớp lệch một độ sâu khác nhau
        const layers = [['.stage-bgs', 10], ['.kv-title', 16], ['.kv-shield', 26]].map(([sel, depth]) => {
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
        return () => root.current?.removeEventListener('pointermove', onMove);
      });
    }, root);
    return () => ctx.revert();
  }, []);

  useEffect(() => { first.current = false; }, [active]);
  const loc = slides[active];
  return (
    <section
      className="hero"
      ref={root}
      aria-labelledby="hero-title"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
    >
      <div
        className="stage"
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          // Vuốt ngang trên điện thoại để chuyển địa điểm
          if (touch.current == null || !many) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 50) go(active + (dx < 0 ? 1 : -1));
        }}
      >
        <div className="artboard">
          <div className="stage-bgs" aria-hidden="true">
            <StageBg src={KV.stage.src} on={!loc.bannerUrl} priority />
            {slides.map((s, i) => (s.bannerUrl ? <StageBg key={s.id} src={s.bannerUrl} on={i === active} /> : null))}
          </div>
          <canvas className="sky" ref={sky} aria-hidden="true" />
          <span className="floor-ring" aria-hidden="true" />

          <h1 id="hero-title" className="kv-title">
            <Img a={KV.titleTop} className="kv-top" alt="Lễ trao giải" />
            <span className="kv-main">
              <Img a={KV.titleMain} alt="Gấu Vàng 2026" />
              <span className="shine" aria-hidden="true" />
            </span>
          </h1>
          <div className="kv-dates" aria-live="polite">
            {slides.map((s, i) => (
              <p key={s.id} className={`kv-date${i === active ? ' on' : ''}`} aria-hidden={i !== active}>{locationLine(s)}</p>
            ))}
          </div>

          <div className="kv-shield">
            <span className="glow" aria-hidden="true" />
            <Img a={KV.shield} className="shield" alt="Khiên Gấu Vàng MISA" />
            <Img a={KV.sloganTanTam} className="slogan s-tantam" alt="Tận tâm phụng sự" />
            <Img a={KV.sloganAi} className="slogan s-ai" alt="Làm chủ AI" />
            <Img a={KV.sloganBenVung} className="slogan s-benvung" alt="Phát triển bền vững" />
          </div>
        </div>
        {many ? (
          <>
            <button type="button" className="slide-nav prev" aria-label="Địa điểm trước" onClick={() => go(active - 1)}>‹</button>
            <button type="button" className="slide-nav next" aria-label="Địa điểm sau" onClick={() => go(active + 1)}>›</button>
            <div className="loc-tabs" role="tablist" aria-label="Chọn địa điểm tổ chức">
              {slides.map((s, i) => (
                <button key={s.id} type="button" role="tab" aria-selected={i === active} className="loc-tab" onClick={() => go(i)}>
                  {s.name}
                  {i === active && !paused ? <i className="loc-bar" style={{ animationDuration: `${AUTOPLAY_MS}ms` }} /> : null}
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>

      <div className="hero-dock">
        <div className="container dock-in">
          <div className="dock-where" aria-live="polite">
            <p className="dock-k">Lễ trao giải tại <b>{loc.name}</b></p>
            {loc.venue || loc.address ? (
              <p className="dock-addr">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" /></svg>
                <span>{addrLine(loc)}</span>
              </p>
            ) : null}
          </div>
          <span className="dock-rule" aria-hidden="true" />
          <Countdown key={loc.id} loc={loc} delay={first.current ? 1500 : 150} />
        </div>
      </div>
      <AwardStrip awards={awards} />
    </section>
  );
}

'use client';
// Head banner dựng đúng bố cục key visual "Lễ trao giải Gấu Vàng 2026".
// Mỗi địa điểm tổ chức là 1 slide: hình giữ nguyên, chỉ khác dòng địa điểm – ngày và đồng hồ đếm ngược.
// Banner + đồng hồ + dải giải thưởng vừa trọn màn hình đầu tiên.
import { useCallback, useEffect, useRef, useState } from 'react';
import { preload } from 'react-dom';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { KV, locationLine, countdownParts } from '@/lib/kv';
import { AwardStrip } from '@/components/Sections';

gsap.registerPlugin(ScrollTrigger);

const Img = ({ a, alt = '', ...rest }) => <img src={a.src} width={a.w} height={a.h} alt={alt} {...rest} />;
const AUTOPLAY_MS = 7000;

/** Nền sân khấu chuyển động thật nhẹ: đốm sáng bokeh trôi chậm + bụi vàng bay lên + vài tia sáng mảnh lướt qua.
 *  1 canvas, dừng khi tab ẩn hoặc người dùng chọn giảm chuyển động. */
function useSkyEffects(canvasRef) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0; let h = 0; let raf = 0; let last = 0;
    let dust = []; let orbs = []; const glints = []; let nextGlint = 2500;
    const stars = []; let nextStar = 600;

    // Vẽ sẵn 3 mẫu đốm sáng (vàng, xanh) rồi chỉ drawImage mỗi khung hình
    const sprite = (rgb) => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d').createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, `rgba(${rgb}, 1)`); g.addColorStop(0.45, `rgba(${rgb}, .45)`); g.addColorStop(1, `rgba(${rgb}, 0)`);
      const x = c.getContext('2d'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      return c;
    };
    const SPR = [sprite('255, 214, 140'), sprite('140, 185, 255'), sprite('255, 240, 210')];

    const resize = () => {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(70, (w * h) / 18000));
      dust = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.5 + 0.4,
        vy: -(Math.random() * 0.4 + 0.1), vx: (Math.random() - 0.5) * 0.22, tw: Math.random() * 6.28,
      }));
      const n = w < 700 ? 9 : 16;
      orbs = Array.from({ length: n }, (_, i) => ({
        x: Math.random() * w, y: Math.random() * h * 0.8,
        r: (w < 700 ? 18 : 26) + Math.random() * (w < 700 ? 40 : 70),
        vx: (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.3), vy: (Math.random() - 0.5) * 0.24,
        a: 0.06 + Math.random() * 0.11, ph: Math.random() * 6.28, sp: 0.01 + Math.random() * 0.014, s: SPR[i % 3],
      }));
    };

    const draw = (t) => {
      const dt = Math.min(48, t - (last || t)); last = t;
      const k = dt / 16.7; // giữ tốc độ như nhau trên màn 60/120Hz
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      for (const o of orbs) {
        o.x += o.vx * k; o.y += o.vy * k; o.ph += o.sp * k;
        if (o.x < -o.r) o.x = w + o.r; if (o.x > w + o.r) o.x = -o.r;
        if (o.y < -o.r) o.y = h * 0.8; if (o.y > h * 0.85) o.y = -o.r;
        ctx.globalAlpha = o.a * (0.55 + 0.45 * Math.sin(o.ph));
        ctx.drawImage(o.s, o.x - o.r, o.y - o.r, o.r * 2, o.r * 2);
      }
      ctx.globalAlpha = 1;

      for (const p of dust) {
        p.x += p.vx * k; p.y += p.vy * k; p.tw += 0.04 * k;
        if (p.y < -8) { p.y = h + 8; p.x = Math.random() * w; }
        const a = Math.max(0, 0.35 + Math.sin(p.tw) * 0.35);
        ctx.fillStyle = `rgba(255, 215, 130, ${a * 0.65})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      }

      // Sao lấp lánh: tối đa 16 cùng lúc (điện thoại 9), hiện ngẫu nhiên rồi tắt
      nextStar -= dt;
      if (nextStar <= 0 && stars.length < (w < 700 ? 9 : 16)) {
        // rải khắp màn hình; chỉ né ô chữ "GẤU VÀNG 2026" để sao không đè lên chữ
        let x; let y; let tries = 0;
        do { x = Math.random() * w; y = Math.random() * h * 0.92; tries += 1; }
        while (tries < 6 && x > w * 0.32 && x < w * 0.68 && y > h * 0.2 && y < h * 0.4);
        stars.push({ x, y, r: 4 + Math.random() * 9, life: 0, dur: 1000 + Math.random() * 1400, rot: Math.random() * 0.6 });
        nextStar = 140 + Math.random() * 420;
      }
      for (let i = stars.length - 1; i >= 0; i--) {
        const s = stars[i];
        s.life += dt / s.dur;
        if (s.life >= 1) { stars.splice(i, 1); continue; }
        const a = Math.sin(s.life * Math.PI);
        const r = s.r * (0.6 + 0.4 * a);
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot + s.life * 0.5);
        ctx.globalAlpha = a * 0.9;
        ctx.drawImage(SPR[2], -r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
        ctx.fillStyle = 'rgba(255, 246, 220, 1)';
        ctx.beginPath(); // ngôi sao 4 cánh mảnh
        ctx.moveTo(0, -r); ctx.quadraticCurveTo(0, 0, r, 0); ctx.quadraticCurveTo(0, 0, 0, r);
        ctx.quadraticCurveTo(0, 0, -r, 0); ctx.quadraticCurveTo(0, 0, 0, -r); ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      // Tia sáng mảnh lướt chéo qua nền, thưa (5–9 giây một lần), tránh vùng chữ chính giữa
      nextGlint -= dt;
      if (nextGlint <= 0) {
        const side = Math.random() < 0.5 ? 0.06 : 0.62;
        glints.push({ x: w * (side + Math.random() * 0.3), y: h * (0.05 + Math.random() * 0.3), len: 90 + Math.random() * 120, life: 0 });
        nextGlint = 5000 + Math.random() * 4000;
      }
      for (let i = glints.length - 1; i >= 0; i--) {
        const g = glints[i];
        g.life += dt / 1600;
        if (g.life >= 1) { glints.splice(i, 1); continue; }
        const a = Math.sin(g.life * Math.PI) * 0.5;
        const dx = g.len * 0.8; const dy = g.len * 0.35;
        const x0 = g.x + g.life * 60; const y0 = g.y + g.life * 26;
        const grad = ctx.createLinearGradient(x0, y0, x0 + dx, y0 + dy);
        grad.addColorStop(0, 'rgba(255, 236, 190, 0)'); grad.addColorStop(0.5, `rgba(255, 240, 205, ${a})`); grad.addColorStop(1, 'rgba(255, 236, 190, 0)');
        ctx.strokeStyle = grad; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx, y0 + dy); ctx.stroke();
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
function StageBg({ src, srcSet, on, priority = false }) {
  const pick = srcSet ? { srcSet, sizes: '100vw' } : {};
  return (
    <div className={`stage-bg${on ? ' on' : ''}`}>
      <img className="bg-main" src={src} {...pick} alt="" {...(priority ? { width: KV.stage.w, height: KV.stage.h, fetchPriority: 'high' } : {})} />
      <img className="bg-wing l" src={src} {...pick} alt="" />
      <img className="bg-wing r" src={src} {...pick} alt="" />
      <img className="bg-wing t" src={src} {...pick} alt="" />
    </div>
  );
}

export default function Hero({ settings, locations = [], awards = [] }) {
  // Tải ảnh nền ngay từ <head>, trước cả CSS/JS, để banner không bị đen lúc đầu
  preload(KV.stage.src, { as: 'image', fetchPriority: 'high', imageSrcSet: KV.stage.srcSet, imageSizes: '100vw' });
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
        tl.from('.stage-bgs', { scale: 1.08, filter: 'brightness(.6)', duration: 2.2, ease: 'power2.out' }, 0)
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
            <StageBg src={KV.stage.src} srcSet={KV.stage.srcSet} on={!loc.bannerUrl} priority />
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

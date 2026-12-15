'use client';
// Bức tường vinh danh: chữ vàng 3D "GẤU VÀNG" ở tâm, tên các Gấu vàng các năm trước xếp trên những quỹ đạo elip quanh.
// Một luồng sáng sân khấu quay quanh tâm: tên nào được quét qua thì bừng vàng rồi dịu lại,
// thỉnh thoảng ô vừa dịu đổi sang tên người khác. Rê chuột / chạm vào tên: dừng quét + hiện giải thưởng, năm.
import { useEffect, useRef, useState } from 'react';
import { SecTitle } from '@/components/Sections';
import { KV } from '@/lib/kv';

const FONT = (px) => `700 ${px}px Inter, system-ui, sans-serif`;
const SWEEP_MS = 9000; // 1 vòng quét
const LIT_SPAN = 0.55; // rad: tên còn sáng trong khoảng này phía sau luồng sáng

/** Đặt tên lên các quỹ đạo elip quanh chữ ở tâm, không chồng lên nhau và không ra ngoài khung. */
function layoutOrbit(names, w, h, measure) {
  const seen = new Set();
  names = names.filter((x) => !seen.has(x.fullName) && seen.add(x.fullName)); // 1 người đạt nhiều năm chỉ hiện 1 lần
  const small = w < 640;
  const titleW = Math.min(w * (small ? 0.66 : 0.42), 560);
  const titleH = titleW * (KV.titleGauVang.h / KV.titleGauVang.w);
  const cx = w / 2; const cy = h / 2;
  const center = { x: cx - titleW / 2, y: cy - titleH / 2, w: titleW, h: titleH };
  const sizes = small ? [15, 13.5, 12.5] : [20, 17.5, 15.5];
  const n = sizes.length;
  const rxIn = Math.min(titleW / 2 + (small ? 10 : 70), w / 2 - 60);
  const ryIn = titleH / 2 + (small ? 34 : 44);
  const rxOut = w / 2 - (small ? 50 : 90);
  const ryOut = h / 2 - 20;
  const rings = sizes.map((size, k) => ({
    size,
    rx: rxIn + ((rxOut - rxIn) * k) / (n - 1),
    ry: ryIn + ((ryOut - ryIn) * k) / (n - 1),
  }));

  const padX = small ? 16 : 44; // khoảng cách giữa 2 tên cùng hàng — thưa để thấy rõ từng quỹ đạo
  const padY = small ? 6 : 10;
  const rects = [{ x: center.x - 6, y: center.y - 8, w: center.w + 12, h: center.h + 16 }];
  const hit = (r) => rects.some((o) => r.x < o.x + o.w + padX && r.x + r.w + padX > o.x && r.y < o.y + o.h + padY && r.y + r.h + padY > o.y);
  const items = [];
  let next = 0;
  rings.forEach((ring, k) => {
    const start = k * 0.9 + 0.3;
    for (let a = 0; a < Math.PI * 2 && next < names.length; a += 0.012) {
      const th = start + a;
      const x = cx + ring.rx * Math.cos(th);
      const y = cy + ring.ry * Math.sin(th);
      const tw = measure(names[next].fullName, ring.size) + 2;
      const th2 = ring.size * 1.25;
      const rect = { x: x - tw / 2, y: y - th2 / 2, w: tw, h: th2 };
      if (rect.x < 4 || rect.y < 2 || rect.x + rect.w > w - 4 || rect.y + rect.h > h - 2 || hit(rect)) continue;
      rects.push(rect);
      items.push({ ...names[next], x, y, size: ring.size, ring: k, maxW: tw, angle: Math.atan2(y - cy, x - cx) });
      next += 1;
      a += small ? 0.3 : 0.24; // giãn góc tối thiểu: 2 bên elip không bị xếp thành cột dọc
    }
  });
  return { items, center, rings, cx, cy, used: next };
}

export default function NameWall({ names }) {
  const box = useRef(null);
  const beam = useRef(null);
  const spans = useRef([]);
  const [orbit, setOrbit] = useState(null);
  const [hover, setHover] = useState(-1);
  const hoverRef = useRef(-1);
  hoverRef.current = hover;
  const orbitRef = useRef(null);
  orbitRef.current = orbit;

  // Dựng bố cục khi font Inter đã tải và khi khung đổi kích thước
  useEffect(() => {
    if (!names.length || !box.current) return undefined;
    const ctx = document.createElement('canvas').getContext('2d');
    const measure = (text, px) => { ctx.font = FONT(px); return ctx.measureText(text).width; };
    let lastW = 0; let alive = true; let t;
    const run = () => {
      const el = box.current;
      if (!el || !alive) return;
      const w = el.clientWidth; const h = el.clientHeight;
      if (Math.abs(w - lastW) < 24) return;
      lastW = w;
      setOrbit({ w, h, ...layoutOrbit(names, w, h, measure) });
    };
    (document.fonts?.ready || Promise.resolve()).then(run);
    const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(run, 200); });
    ro.observe(box.current);
    return () => { alive = false; ro.disconnect(); clearTimeout(t); };
  }, [names]);

  // Luồng sáng quay quanh tâm; chỉ chạy khi khối đang trong màn hình, dừng khi rê chuột vào tên
  const orbitW = orbit?.w;
  useEffect(() => {
    if (!orbitW || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const measureCtx = document.createElement('canvas').getContext('2d');
    let raf = 0; let last = 0; let phase = -Math.PI / 2; let visible = false;
    let pool = orbitRef.current.used;
    const wasLit = [];

    const swapName = (i) => {
      setOrbit((o) => {
        if (!o || !o.items[i] || i === hoverRef.current) return o;
        const slot = o.items[i];
        const shown = new Set(o.items.map((x) => x.fullName));
        measureCtx.font = FONT(slot.size);
        for (let k = 0; k < names.length; k++) {
          const cand = names[(pool + k) % names.length];
          if (shown.has(cand.fullName) || measureCtx.measureText(cand.fullName).width + 2 > slot.maxW) continue;
          pool = (pool + k + 1) % names.length;
          const items = o.items.slice();
          items[i] = { ...slot, fullName: cand.fullName, awardName: cand.awardName, year: cand.year, swap: (slot.swap || 0) + 1 };
          return { ...o, items };
        }
        return o;
      });
    };

    const frame = (t) => {
      const dt = Math.min(50, t - (last || t)); last = t;
      if (hoverRef.current < 0) phase += (dt / SWEEP_MS) * Math.PI * 2;
      if (beam.current) beam.current.style.transform = `translate(-50%, -50%) rotate(${phase + Math.PI / 2}rad)`;
      const items = orbitRef.current?.items || [];
      for (let i = 0; i < items.length; i++) {
        const el = spans.current[i];
        if (!el) continue;
        // khoảng góc từ tên tới luồng sáng, tính ngược chiều quay (tên vừa được quét qua thì còn sáng)
        let d = (phase - items[i].angle) % (Math.PI * 2);
        if (d < 0) d += Math.PI * 2;
        const lit = d < LIT_SPAN || i === hoverRef.current;
        if (el.classList.contains('lit') !== lit) el.classList.toggle('lit', lit);
        if (wasLit[i] && !lit && names.length > items.length && Math.random() < 0.3) swapName(i);
        wasLit[i] = lit;
      }
      raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf); last = 0;
      if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    });
    io.observe(box.current);
    const onVis = () => { cancelAnimationFrame(raf); last = 0; if (visible && !document.hidden) raf = requestAnimationFrame(frame); };
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener('visibilitychange', onVis); };
  }, [orbitW, names]);

  if (!names.length) return null;
  const hv = orbit && hover >= 0 ? orbit.items[hover] : null;
  const diag = orbit ? Math.hypot(orbit.w, orbit.h) : 0;
  return (
    <section className="section dark wall" aria-labelledby="wall-title">
      <img className="wall-bg" src="/kv/stage.jpg" alt="" width="2560" height="1589" loading="lazy" aria-hidden="true" />
      <div className="container">
        <div className="sec-head" data-reveal>
          <div>
            <SecTitle id="wall-title">Bức tường vinh danh</SecTitle>
            <p style={{ marginTop: 10 }}>Những cái tên đã làm nên lịch sử Gấu&nbsp;vàng&nbsp;MISA.</p>
          </div>
        </div>
        <div className="orbit" ref={box} aria-hidden="true" onPointerLeave={() => setHover(-1)}>
          {orbit ? (
            <>
              <svg className="orbit-rings" width={orbit.w} height={orbit.h} aria-hidden="true">
                {orbit.rings.map((r, k) => <ellipse key={k} cx={orbit.cx} cy={orbit.cy} rx={r.rx} ry={r.ry} />)}
              </svg>
              <span ref={beam} className="orbit-beam" style={{ left: orbit.cx, top: orbit.cy, width: diag, height: diag }} />
              <span className="orbit-glow" style={{ left: orbit.cx, top: orbit.cy, width: orbit.center.w * 1.5, height: orbit.center.h * 3.2 }} />
              <span className="orbit-title" style={{ left: orbit.center.x, top: orbit.center.y, width: orbit.center.w }}>
                <img src={KV.titleGauVang.src} width={KV.titleGauVang.w} height={KV.titleGauVang.h} alt="" />
                <span className="shine" />
              </span>
              {orbit.items.map((c, i) => (
                <span
                  key={`${i}-${c.swap || 0}`}
                  ref={(el) => { spans.current[i] = el; }}
                  className={`orbit-name r${c.ring}${hover === i ? ' lit' : ''}`}
                  style={{ left: c.x, top: c.y, fontSize: c.size, '--d': `${(i % 24) * 45}ms` }}
                  onPointerEnter={() => setHover(i)}
                  onClick={() => setHover(i)}
                >
                  {c.fullName}
                </span>
              ))}
              {hv ? (
                <div className="cloud-tip" style={{ left: Math.min(Math.max(hv.x, 110), orbit.w - 110), top: hv.y + hv.size * 0.75 + 6 }}>
                  <b>{hv.fullName}</b>
                  <span>{hv.awardName} · {hv.year}</span>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
        <p className="sr-only">Bức tường hiển thị tên các cá nhân đạt giải Gấu vàng qua các năm. Xem danh sách đầy đủ ở trang Gấu vàng MISA.</p>
      </div>
    </section>
  );
}

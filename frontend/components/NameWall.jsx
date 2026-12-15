'use client';
// Bức tường vinh danh dạng "đám mây chữ": chữ vàng 3D GẤU VÀNG 2026 ở tâm, tên các Gấu vàng xếp xoắn ốc quanh,
// nhiều cỡ chữ, một số tên xoay dọc. Tên lần lượt bừng sáng và thỉnh thoảng đổi sang người khác.
// Rê chuột vào tên: sáng ngay + hiện giải thưởng, năm.
import { useEffect, useRef, useState } from 'react';
import { SecTitle } from '@/components/Sections';
import { KV } from '@/lib/kv';

const COLORS = ['#ffe7a3', '#f4c768', '#ffffff', '#b9cbff', '#e2b45a', '#d8e2ff', '#ffd98a'];
const FONT = (px) => `800 ${px}px Inter, system-ui, sans-serif`;

/** Tính bố cục đám mây chữ trong khung w×h; trả danh sách ô đã đặt và vị trí chữ ở tâm. */
function layoutCloud(names, w, h, measure) {
  const small = w < 640;
  const base = small ? Math.max(11, w / 30) : Math.min(21, w / 58);
  const cum = small ? [3, 11, 25] : [4, 14, 36]; // số tên cỡ lớn → nhỏ
  const mult = small ? [1.8, 1.35, 1.08, 0.92] : [2.2, 1.65, 1.25, 0.95];
  const titleW = w * (small ? 0.84 : 0.5);
  const titleH = titleW * (KV.titleMain.h / KV.titleMain.w);
  const center = { x: w / 2 - titleW / 2, y: h / 2 - titleH / 2, w: titleW, h: titleH };
  const rects = [{ x: center.x - 8, y: center.y - 12, w: center.w + 16, h: center.h + 24 }];
  const hit = (r) => rects.some((o) => r.x < o.x + o.w && r.x + r.w > o.x && r.y < o.y + o.h && r.y + r.h > o.y);
  const pad = 5;
  const out = [];
  const maxItems = small ? 34 : 90;
  for (let i = 0; i < names.length && out.length < maxItems; i++) {
    const tier = cum.findIndex((c) => i < c);
    const t0 = tier === -1 ? 3 : tier;
    const size = Math.round(base * mult[t0]);
    const vertical = !small && t0 >= 1 && i % 5 === 2;
    const tw = measure(names[i].fullName, size) + 2;
    const th = size * 1.15;
    const bw = (vertical ? th : tw) + pad;
    const bh = (vertical ? tw : th) + pad;
    // Xoắn ốc Archimedes dẹt theo tỉ lệ khung, góc bắt đầu khác nhau để đám mây tự nhiên
    let placed = null;
    const start = (i * 2.399) % 6.283;
    for (let t = 0; t < 1200; t += 0.3) {
      const r = 5 * t;
      if (r > Math.max(w, h)) break;
      const cx = w / 2 + r * Math.cos(t + start) * (w / h) * 0.6;
      const cy = h / 2 + r * Math.sin(t + start) * 0.6;
      const rect = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
      if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > w || rect.y + rect.h > h) continue;
      if (!hit(rect)) { placed = rect; break; }
    }
    if (!placed) continue;
    rects.push(placed);
    out.push({ ...names[i], size, vertical, box: placed, maxW: tw, color: COLORS[(i * 3) % COLORS.length] });
  }
  return { items: out, center };
}

export default function NameWall({ names }) {
  const box = useRef(null);
  const [cloud, setCloud] = useState(null);
  const [lit, setLit] = useState(() => new Set());
  const [hover, setHover] = useState(-1);
  const hoverRef = useRef(-1);
  hoverRef.current = hover;
  const cloudRef = useRef(null);
  cloudRef.current = cloud;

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
      setCloud({ w, h, ...layoutCloud(names, w, h, measure) });
    };
    (document.fonts?.ready || Promise.resolve()).then(run);
    const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(run, 200); });
    ro.observe(box.current);
    return () => { alive = false; ro.disconnect(); clearTimeout(t); };
  }, [names]);

  // Lần lượt bừng sáng vài tên; thỉnh thoảng đổi tên trong ô sang người khác (chỉ khi tên mới vừa ô)
  const cloudW = cloud?.w;
  useEffect(() => {
    if (!cloudW || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const ctx = document.createElement('canvas').getContext('2d');
    let poolIdx = 0;
    const timers = new Set();
    const id = setInterval(() => {
      const count = cloudRef.current?.items.length || 0;
      if (!count) return;
      {
        const i = Math.floor(Math.random() * count);
        if (i === hoverRef.current) return;
        setLit((s) => new Set(s).add(i));
        const off = setTimeout(() => {
          timers.delete(off);
          setLit((s) => { const c = new Set(s); c.delete(i); return c; });
          if (Math.random() > 0.45 || i === hoverRef.current) return;
          setCloud((c2) => {
            if (!c2) return c2;
            const slot = c2.items[i];
            const shown = new Set(c2.items.map((x) => x.fullName));
            ctx.font = FONT(slot.size);
            for (let k = 0; k < names.length; k++) {
              const cand = names[(poolIdx + k) % names.length];
              if (shown.has(cand.fullName) || ctx.measureText(cand.fullName).width + 2 > slot.maxW) continue;
              poolIdx = (poolIdx + k + 1) % names.length;
              const items = c2.items.slice();
              items[i] = { ...slot, ...cand, swap: (slot.swap || 0) + 1 };
              return { ...c2, items };
            }
            return c2;
          });
        }, 2600 + Math.random() * 1400);
        timers.add(off);
      }
    }, 650);
    return () => { clearInterval(id); timers.forEach(clearTimeout); };
  }, [cloudW, names]);

  if (!names.length) return null;
  const hv = cloud && hover >= 0 ? cloud.items[hover] : null;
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
        <div className="cloud" ref={box} aria-hidden="true">
          {cloud ? (
            <>
              <img className="cloud-center" src={KV.titleMain.src} alt="" style={{ left: cloud.center.x, top: cloud.center.y, width: cloud.center.w }} />
              {cloud.items.map((c, i) => (
                <span
                  key={`${i}-${c.swap || 0}`}
                  className={`cloud-name${c.vertical ? ' v' : ''}${lit.has(i) || hover === i ? ' lit' : ''}`}
                  style={{ left: c.box.x + c.box.w / 2, top: c.box.y + c.box.h / 2, fontSize: c.size, color: c.color, '--d': `${(i % 30) * 40}ms` }}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover((h) => (h === i ? -1 : h))}
                >
                  {c.fullName}
                </span>
              ))}
              {hv ? (
                <div className="cloud-tip" style={{ left: Math.min(Math.max(hv.box.x + hv.box.w / 2, 110), cloud.w - 110), top: hv.box.y + hv.box.h + 4 }}>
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

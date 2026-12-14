'use client';
// Bức tường vinh danh: tên các Gấu vàng lần lượt bừng sáng rồi lặng xuống, tên mới thay vào vị trí vừa tắt.
// Rê chuột vào tên nào thì tên đó sáng ngay (CSS :hover) và được giữ nguyên, không bị thay tên khác.
import { useEffect, useRef, useState } from 'react';
import { nameKeep } from '@/lib/text';
import { SecTitle } from '@/components/Sections';

const CELLS = 36;

export default function NameWall({ names }) {
  const pool = useRef(names);
  const [cells, setCells] = useState(() => names.slice(0, CELLS).map((n, i) => ({ ...n, key: i, lit: false })));
  const next = useRef(CELLS);
  const hovered = useRef(-1);

  useEffect(() => {
    if (!names.length) return undefined;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setCells((cs) => cs.map((c, i) => ({ ...c, lit: i % 5 === 0 })));
      return undefined;
    }
    const timers = new Set();
    const light = () => {
      setCells((cs) => {
        const off = cs.map((c, i) => (c.lit || i === hovered.current ? -1 : i)).filter((i) => i >= 0);
        if (!off.length) return cs;
        const idx = off[Math.floor(Math.random() * off.length)];
        const copy = cs.slice();
        copy[idx] = { ...copy[idx], lit: true };
        const t = setTimeout(() => {
          setCells((cur) => {
            const c2 = cur.slice();
            c2[idx] = { ...c2[idx], lit: false };
            return c2;
          });
          // Đổi tên mới vào ô vừa tắt sau khi mờ hẳn
          const t2 = setTimeout(() => {
            timers.delete(t2);
            if (hovered.current === idx) return; // đang được rê chuột: giữ nguyên tên
            setCells((cur) => {
              const c3 = cur.slice();
              const n = pool.current[next.current % pool.current.length];
              next.current += 1;
              c3[idx] = { ...n, key: next.current, lit: false };
              return c3;
            });
          }, 1300);
          timers.add(t2);
          timers.delete(t);
        }, 2400 + Math.random() * 1600);
        timers.add(t);
        return copy;
      });
    };
    const id = setInterval(light, 420);
    return () => { clearInterval(id); timers.forEach(clearTimeout); };
  }, [names]);

  if (!names.length) return null;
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
        <div className="wall-grid" aria-hidden="true">
          {cells.map((c, i) => (
            <div
              key={c.key}
              className={`wall-name${c.lit ? ' lit' : ''}`}
              onPointerEnter={() => { hovered.current = i; }}
              onPointerLeave={() => { if (hovered.current === i) hovered.current = -1; }}
            >
              {nameKeep(c.fullName)}
              <small>{c.awardName} {c.year}</small>
            </div>
          ))}
        </div>
        <p className="sr-only">Bức tường hiển thị luân phiên tên các cá nhân đạt giải Gấu vàng qua các năm. Xem danh sách đầy đủ ở trang Gấu vàng MISA.</p>
      </div>
    </section>
  );
}

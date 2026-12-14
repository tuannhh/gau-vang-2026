'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { SecTitle } from '@/components/Sections';

export default function Gallery({ items }) {
  const years = useMemo(() => [...new Set(items.map((i) => i.year).filter(Boolean))].sort((a, b) => b - a), [items]);
  const [year, setYear] = useState(0);
  const [open, setOpen] = useState(-1);
  const shown = year ? items.filter((i) => i.year === year) : items;

  const close = useCallback(() => setOpen(-1), []);
  const step = useCallback((d) => setOpen((o) => (o + d + shown.length) % shown.length), [shown.length]);
  useEffect(() => {
    if (open < 0) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, close, step]);

  if (!items.length) return null;
  const cur = shown[open];
  return (
    <section className="section" id="hinh-anh" aria-labelledby="gallery-title">
      <div className="container">
        <div className="sec-head" data-reveal>
          <div>
            <SecTitle id="gallery-title">Hình ảnh Gấu&nbsp;vàng qua các năm</SecTitle>
            <p style={{ marginTop: 10 }}>Những khoảnh khắc đáng nhớ trên sân khấu và phía sau ánh đèn.</p>
          </div>
        </div>
        <div className="gallery-filter" role="group" aria-label="Lọc ảnh theo năm">
          <button className="chip" type="button" aria-pressed={!year} onClick={() => setYear(0)}>Tất cả</button>
          {years.map((y) => <button key={y} className="chip" type="button" aria-pressed={year === y} onClick={() => setYear(y)}>{y}</button>)}
        </div>
        <div className="masonry">
          {shown.map((g, i) => (
            <figure key={g.id} data-reveal onClick={() => setOpen(i)}>
              <img src={g.url} alt={g.alt || g.caption || 'Ảnh Gấu vàng'} loading="lazy" width={g.width || undefined} height={g.height || undefined} />
              <figcaption>{g.year ? <b>{g.year}</b> : null}{g.caption}</figcaption>
              <button className="sr-only" type="button" onClick={() => setOpen(i)}>Xem ảnh lớn: {g.caption}</button>
            </figure>
          ))}
        </div>
      </div>
      {cur ? (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={cur.caption || 'Ảnh'} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div>
            <img src={cur.url} alt={cur.alt || cur.caption || ''} />
            <p>{cur.year ? `${cur.year} — ` : ''}{cur.caption}</p>
          </div>
          <button className="close" type="button" onClick={close} aria-label="Đóng">×</button>
          {shown.length > 1 ? <>
            <button className="prev" type="button" onClick={() => step(-1)} aria-label="Ảnh trước">‹</button>
            <button className="next" type="button" onClick={() => step(1)} aria-label="Ảnh sau">›</button>
          </> : null}
        </div>
      ) : null}
    </section>
  );
}

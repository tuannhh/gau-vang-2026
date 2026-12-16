'use client';
// Hình ảnh Gấu vàng qua các năm: mỗi năm là 1 album. Bấm album mở trình chiếu toàn màn hình:
// phóng to / thu nhỏ (kéo để xem chi tiết khi đã phóng), ảnh trước / sau, tự chạy, dải ảnh nhỏ bên dưới.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SecTitle } from '@/components/Sections';
import { imgProps, imgSrc } from '@/lib/img';

const AUTOPLAY_MS = 4000;
const ZOOMS = [1, 1.5, 2, 3];

function Slideshow({ album, onClose }) {
  const { year, photos } = album;
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef(null);
  const thumbs = useRef(null);
  const n = photos.length;
  const resetView = () => { setZoom(0); setPan({ x: 0, y: 0 }); };
  const go = useCallback((d) => { setI((v) => (v + d + n) % n); setZoom(0); setPan({ x: 0, y: 0 }); }, [n]);
  const zoomIn = () => setZoom((z) => Math.min(z + 1, ZOOMS.length - 1));
  const zoomOut = () => { setZoom((z) => Math.max(z - 1, 0)); setPan({ x: 0, y: 0 }); };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === '+' || e.key === '=') zoomIn();
      else if (e.key === '-') zoomOut();
      else if (e.key === ' ') { e.preventDefault(); setPlaying((p) => !p); }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [go, onClose]);

  useEffect(() => {
    if (!playing || zoom > 0) return undefined;
    const id = setTimeout(() => go(1), AUTOPLAY_MS);
    return () => clearTimeout(id);
  }, [playing, zoom, i, go]);

  useEffect(() => {
    const el = thumbs.current?.children[i];
    if (el) thumbs.current.scrollTo({ left: el.offsetLeft - thumbs.current.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [i]);

  const scale = ZOOMS[zoom];
  const cur = photos[i];
  const onDown = (e) => { if (scale === 1) return; drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }; e.currentTarget.setPointerCapture(e.pointerId); };
  const onMove = (e) => { if (drag.current) setPan({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y }); };
  const onUp = () => { drag.current = null; };

  return (
    <div className="slideshow" role="dialog" aria-modal="true" aria-label={`Album ảnh Gấu vàng ${year}`}>
      <div className="ss-top">
        <span className="ss-title">Album năm {year} <span>{i + 1} / {n}</span></span>
        <div className="ss-tools">
          <button type="button" onClick={zoomOut} disabled={zoom === 0} aria-label="Thu nhỏ">−</button>
          <span className="ss-zoom">{Math.round(scale * 100)}%</span>
          <button type="button" onClick={zoomIn} disabled={zoom === ZOOMS.length - 1} aria-label="Phóng to">+</button>
          {n > 1 ? <button type="button" className="ss-play" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>{playing ? 'Tạm dừng' : 'Tự chạy'}</button> : null}
          <button type="button" onClick={onClose} aria-label="Đóng album">×</button>
        </div>
      </div>
      <div className="ss-stage" onWheel={(e) => (e.deltaY < 0 ? zoomIn() : zoomOut())}>
        <figure className="ss-figure">
          <div
            className={`ss-img${scale > 1 ? ' zoomed' : ''}`}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
            onDoubleClick={() => (zoom ? resetView() : setZoom(2))}
          >
            <img key={cur.id} {...imgProps(cur.url, { widths: [828, 1200, 1920], sizes: '92vw', fallbackW: 1200 })} alt={cur.caption || `Ảnh Gấu vàng ${year}`} draggable="false" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})` }} />
            {cur.caption && scale === 1 ? <figcaption className="ss-cap">{cur.caption}</figcaption> : null}
          </div>
        </figure>
        {n > 1 ? (
          <>
            <button type="button" className="ss-nav prev" onClick={() => go(-1)} aria-label="Ảnh trước">‹</button>
            <button type="button" className="ss-nav next" onClick={() => go(1)} aria-label="Ảnh sau">›</button>
          </>
        ) : null}
        {playing && zoom === 0 ? <i key={`p${i}`} className="ss-progress" style={{ animationDuration: `${AUTOPLAY_MS}ms` }} /> : null}
      </div>
      {n > 1 ? (
        <div className="ss-thumbs" ref={thumbs}>
          {photos.map((p, k) => (
            <button key={p.id} type="button" aria-label={`Ảnh ${k + 1}`} aria-current={k === i} onClick={() => { setI(k); resetView(); }}>
              <img src={imgSrc(p.url, 256)} alt="" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function Gallery({ items, intro }) {
  const albums = useMemo(() => {
    const by = new Map();
    for (const g of items) { if (!g.year) continue; if (!by.has(g.year)) by.set(g.year, []); by.get(g.year).push(g); }
    return [...by.entries()].sort((a, b) => b[0] - a[0]).map(([year, photos]) => ({ year, photos }));
  }, [items]);
  const [open, setOpen] = useState(null);
  const close = useCallback(() => setOpen(null), []);
  if (!albums.length) return null;

  return (
    <section className="section" id="hinh-anh" aria-labelledby="gallery-title">
      <div className="container">
        <div className="sec-head" data-reveal>
          <div>
            <SecTitle id="gallery-title">Hình ảnh Gấu&nbsp;vàng qua các năm</SecTitle>
            {intro ? <p style={{ marginTop: 10 }}>{intro}</p> : null}
          </div>
        </div>
        <div className="albums">
          {albums.map((a) => (
            <button key={a.year} type="button" className="album-card" onClick={() => setOpen(a)} data-reveal>
              <span className="stack" aria-hidden="true">
                {a.photos.slice(0, 3).map((p, k) => <img key={p.id} {...imgProps(p.url, { widths: [384, 640], sizes: '(max-width: 520px) 45vw, 300px', fallbackW: 640 })} alt="" loading="lazy" decoding="async" className={`l${k}`} />).reverse()}
              </span>
              <span className="album-meta">
                <b>Năm {a.year}</b>
                <span>{a.photos.length} ảnh</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      {open ? createPortal(<Slideshow album={open} onClose={close} />, document.body) : null}
    </section>
  );
}

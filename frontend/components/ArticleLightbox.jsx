'use client';
// Bấm ảnh trong bài để xem lớn: chỉ ảnh có kích thước gốc lớn hơn khung đang hiển thị mới cho phóng to.
// Ảnh gốc lấy từ data-full (BE gắn width/height thật, FE hiển thị bản nén đúng cỡ).
import { useCallback, useEffect, useRef, useState } from 'react';

const SELECTOR = '.article .prose img, .article-cover img';
const ZOOM_RATIO = 1.15; // ảnh gốc lớn hơn khung hiển thị ít nhất 15% mới đáng phóng to

function originalWidth(img) {
  return Number(img.getAttribute('width')) || (img.dataset.full && img.currentSrc !== img.dataset.full ? 0 : img.naturalWidth);
}

export default function ArticleLightbox() {
  const [items, setItems] = useState([]);
  const [i, setI] = useState(-1);
  const closeBtn = useRef(null);
  const opener = useRef(null);

  // Đánh dấu ảnh phóng to được; tính lại khi đổi cỡ màn hình hoặc ảnh tải xong
  useEffect(() => {
    const imgs = [...document.querySelectorAll(SELECTOR)];
    const mark = () => {
      const list = [];
      for (const img of imgs) {
        const ok = img.clientWidth > 0 && originalWidth(img) > img.clientWidth * ZOOM_RATIO;
        img.classList.toggle('zoomable', ok);
        if (ok) {
          img.dataset.zoomIndex = String(list.length);
          img.setAttribute('tabindex', '0');
          img.setAttribute('role', 'button');
          img.setAttribute('aria-label', `Phóng to ảnh${img.alt ? `: ${img.alt}` : ''}`);
          list.push({ src: img.dataset.full || img.currentSrc || img.src, alt: img.alt || '', w: originalWidth(img), h: Number(img.getAttribute('height')) || 0 });
        } else {
          delete img.dataset.zoomIndex;
          img.removeAttribute('tabindex');
          img.removeAttribute('role');
          img.removeAttribute('aria-label');
        }
      }
      setItems(list);
    };
    mark();
    imgs.forEach((img) => { if (!img.complete) img.addEventListener('load', mark, { once: true }); });
    let t = 0;
    const onResize = () => { clearTimeout(t); t = setTimeout(mark, 150); };
    window.addEventListener('resize', onResize);
    const open = (e) => {
      const img = e.target.closest?.('img.zoomable');
      if (!img || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      opener.current = img;
      setI(Number(img.dataset.zoomIndex));
    };
    document.addEventListener('click', open);
    document.addEventListener('keydown', open);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('click', open);
      document.removeEventListener('keydown', open);
    };
  }, []);

  const close = useCallback(() => { setI(-1); opener.current?.focus?.(); }, []);
  const go = useCallback((d) => setI((x) => (x + d + items.length) % items.length), [items.length]);

  useEffect(() => {
    if (i < 0) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtn.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight' && items.length > 1) go(1);
      else if (e.key === 'ArrowLeft' && items.length > 1) go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [i, items.length, close, go]);

  if (i < 0 || !items[i]) return null;
  const cur = items[i];
  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label="Xem ảnh lớn" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <figure className="lb-fig">
        <img key={cur.src} src={cur.src} alt={cur.alt} width={cur.w || undefined} height={cur.h || undefined} onClick={close} />
        {cur.alt || items.length > 1 ? (
          <figcaption>{items.length > 1 ? <b>{i + 1}/{items.length}</b> : null}{cur.alt ? <span>{cur.alt}</span> : null}</figcaption>
        ) : null}
      </figure>
      <button ref={closeBtn} type="button" className="lb-close" onClick={close} aria-label="Đóng">×</button>
      {items.length > 1 ? (
        <>
          <button type="button" className="lb-nav prev" onClick={() => go(-1)} aria-label="Ảnh trước">‹</button>
          <button type="button" className="lb-nav next" onClick={() => go(1)} aria-label="Ảnh sau">›</button>
        </>
      ) : null}
    </div>
  );
}

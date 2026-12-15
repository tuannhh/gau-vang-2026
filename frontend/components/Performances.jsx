'use client';
// Văn nghệ Gấu vàng: giới thiệu bên trái (như khối "Về giải thưởng"), video tiết mục bên phải.
// Bấm vào video mở trình phát YouTube/Vimeo ngay trên trang.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { SecTitle } from '@/components/Sections';

export default function Performances({ title, intro, items }) {
  const [open, setOpen] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(null); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open]);

  if (!items.length && !intro) return null;
  const paras = String(intro || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const [lead, ...rest] = items;
  const Card = ({ v, big }) => (
    <button type="button" className={`pv${big ? ' big' : ''}`} onClick={() => setOpen(v)} data-reveal>
      <span className="frame">
        {v.thumbnailUrl ? <img src={v.thumbnailUrl} alt="" loading="lazy" /> : null}
        <span className="play" aria-hidden="true"><i /></span>
      </span>
      <span className="pv-t">{v.title}</span>
      {v.year ? <span className="pv-y">{v.year}</span> : null}
    </button>
  );

  return (
    <section className="section dark" id="van-nghe" aria-labelledby="van-nghe-title">
      <div className="container perf-layout">
        <div className="perf-text">
          <div data-reveal><SecTitle id="van-nghe-title">{title || 'Văn nghệ Gấu vàng'}</SecTitle></div>
          {paras.map((p, i) => (
            <p key={i} className={i === paras.length - 1 && paras.length > 1 ? 'perf-call' : 'perf-p'} data-reveal>
              {p}
              {i === paras.length - 1 && paras.length > 1 ? <span className="perf-arrow" aria-hidden="true"> →</span> : null}
            </p>
          ))}
        </div>
        <div className="perf-videos">
          {lead ? <Card v={lead} big /> : <p className="empty">Video tiết mục đang được cập nhật.</p>}
          {rest.length ? <div className="perf-rest">{rest.slice(0, 6).map((v) => <Card key={v.id} v={v} />)}</div> : null}
        </div>
      </div>

      {open ? createPortal(
        <div className="video-modal" role="dialog" aria-modal="true" aria-label={open.title} onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
          <div className="vm-box">
            <div className="vm-frame">
              <iframe src={open.embedUrl} title={open.title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
            </div>
            <p className="vm-title">{open.title}</p>
          </div>
          <button type="button" className="vm-close" onClick={() => setOpen(null)} aria-label="Đóng video">×</button>
        </div>,
        document.body,
      ) : null}
    </section>
  );
}

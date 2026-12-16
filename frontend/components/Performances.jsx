'use client';
// Văn nghệ Gấu vàng: giới thiệu ở trên, các video tiết mục xếp một hàng ngang trượt được (như khối Hình ảnh).
// Bấm vào video mở trình phát YouTube/Vimeo ngay trên trang, nền phía sau làm mờ.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SecTitle } from '@/components/Sections';
import { imgProps } from '@/lib/img';

// Khai báo ngoài component cha: nếu khai báo bên trong, mỗi lần mở/đóng video React dựng lại thẻ
// và thẻ mới bị ẩn (hiệu ứng hiện dần chỉ chạy 1 lần) — chính là lỗi "đóng popup thì mất video".
function VideoCard({ v, onOpen }) {
  return (
    <li className="pv-slide">
      <button type="button" className="pv" onClick={() => onOpen(v)}>
        <span className="frame">
          {v.thumbnailUrl ? <img {...imgProps(v.thumbnailUrl, { widths: [384, 640, 828], sizes: '(max-width: 640px) 80vw, 400px', fallbackW: 640 })} alt="" loading="lazy" decoding="async" /> : null}
          <span className="play" aria-hidden="true"><i /></span>
        </span>
        <span className="pv-t">{v.title}</span>
        {v.year ? <span className="pv-y">Năm {v.year}</span> : null}
      </button>
    </li>
  );
}

function VideoModal({ video, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);
  return createPortal(
    <div className="video-modal" role="dialog" aria-modal="true" aria-label={video.title} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="vm-box">
        <div className="vm-frame">
          <iframe src={video.embedUrl} title={video.title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
        </div>
        <p className="vm-title">{video.title}</p>
      </div>
      <button type="button" className="vm-close" onClick={onClose} aria-label="Đóng video">×</button>
    </div>,
    document.body,
  );
}

export default function Performances({ title, intro, items }) {
  const [open, setOpen] = useState(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  const track = useRef(null);
  const close = useCallback(() => setOpen(null), []);

  // Bật/tắt nút trượt theo vị trí cuộn của hàng video
  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
  }, []);
  useEffect(() => {
    measure();
    const el = track.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => { ro.disconnect(); el.removeEventListener('scroll', measure); };
  }, [measure, items.length]);
  const slide = (dir) => {
    const el = track.current;
    if (!el) return;
    const card = el.querySelector('.pv-slide');
    const step = card ? card.getBoundingClientRect().width + 24 : el.clientWidth * 0.8;
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  if (!items.length && !intro) return null;
  const paras = String(intro || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const call = paras.length > 1 ? paras[paras.length - 1] : '';
  const body = call ? paras.slice(0, -1) : paras;
  const scrollable = !(edge.start && edge.end);

  return (
    <section className="section dark" id="van-nghe" aria-labelledby="van-nghe-title">
      <div className="container">
        <div className="perf-head" data-reveal>
          <SecTitle id="van-nghe-title">{title || 'Văn nghệ Gấu vàng'}</SecTitle>
          <div className="perf-cols">
            <div className="perf-body">{body.map((p, i) => <p key={i} className="perf-p">{p}</p>)}</div>
            {call ? <p className="perf-call">{call}</p> : null}
          </div>
        </div>

        {items.length ? (
          <div className="perf-rail" data-reveal>
            <ul className="perf-track" ref={track} aria-label="Video tiết mục văn nghệ">
              {items.map((v) => <VideoCard key={v.id} v={v} onOpen={setOpen} />)}
            </ul>
            {scrollable ? (
              <div className="perf-nav">
                <button type="button" className="rail-btn" onClick={() => slide(-1)} disabled={edge.start} aria-label="Video trước">‹</button>
                <button type="button" className="rail-btn" onClick={() => slide(1)} disabled={edge.end} aria-label="Video sau">›</button>
              </div>
            ) : null}
          </div>
        ) : <p className="empty">Video tiết mục đang được cập nhật.</p>}
      </div>

      {open ? <VideoModal video={open} onClose={close} /> : null}
    </section>
  );
}

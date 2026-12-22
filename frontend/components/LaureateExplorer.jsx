'use client';
// Danh sách Gấu vàng theo năm — dạng gọn: mỗi người một dòng tên.
// Thẻ chi tiết khi rê chuột / chạm / focus (mẫu "Đề cử" của key visual) đang tạm ẩn, xem SHOW_DETAILS.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { keep, nameKeep, initials } from '@/lib/text';
import { awardArt } from '@/lib/kv';
import { imgSrc } from '@/lib/img';

/** PR yêu cầu tạm ẩn ảnh + vị trí công tác (23/12/2026): chỉ hiện tên. Đổi thành true để bật lại thẻ chi tiết. */
const SHOW_DETAILS = false;

function AwardTitle({ award, className = '' }) {
  const art = awardArt(award.slug);
  return art
    ? <img className={`award-art ${className}`} src={art.src} width={art.w} height={art.h} alt={award.name} loading="lazy" />
    : <span className={`award-text ${className}`}>{award.name}</span>;
}

function Avatar({ l }) {
  return SHOW_DETAILS && l.photoUrl
    ? <img className="av" src={imgSrc(l.photoUrl, 64)} alt="" loading="lazy" decoding="async" width="64" height="64" />
    : <span className="av mono" aria-hidden="true">{initials(l.fullName)}</span>;
}

/** Thẻ nổi hiển thị chi tiết người đang được trỏ tới; tự canh để không tràn khỏi màn hình. */
function Pop({ active, year }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);

  const place = useCallback(() => {
    if (!active || !ref.current) return;
    const r = active.el.getBoundingClientRect();
    const pw = ref.current.offsetWidth;
    const ph = ref.current.offsetHeight;
    const vw = document.documentElement.clientWidth;
    let top = r.top - ph - 14;
    let below = false;
    if (top < 84) { top = r.bottom + 14; below = true; }
    const left = Math.min(Math.max(12, r.left + r.width / 2 - pw / 2), vw - pw - 12);
    const arrow = Math.min(Math.max(24, r.left + r.width / 2 - left), pw - 24);
    setPos({ top, left, below, arrow });
  }, [active]);

  useLayoutEffect(() => { place(); }, [place]);
  useEffect(() => {
    if (!active) return undefined;
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place); window.removeEventListener('resize', place); };
  }, [active, place]);

  useEffect(() => {
    if (!active || !ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(ref.current, { opacity: 0, scale: 0.94, y: pos?.below ? -8 : 8 }, { opacity: 1, scale: 1, y: 0, duration: 0.32, ease: 'power3.out', overwrite: true });
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!active) return null;
  const l = active.l;
  return (
    <div
      ref={ref}
      id="laureate-pop"
      role="tooltip"
      className={`l-pop${pos?.below ? ' below' : ''}`}
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, '--arrow': `${pos?.arrow ?? 40}px` }}
    >
      <div className="frame">
        {l.photoUrl ? <img src={imgSrc(l.photoUrl, 384)} alt="" /> : <span className="mono">{initials(l.fullName)}</span>}
      </div>
      <div className="tx">
        <AwardTitle award={l.award} />
        <b className="nm">{nameKeep(l.fullName)}</b>
        {l.position ? <span className="ps">{keep(l.position)}</span> : null}
        {l.unit ? <span className="un">{keep(l.unit)}</span> : null}
        <span className="yr">Gấu vàng {year}</span>
      </div>
    </div>
  );
}

export default function LaureateExplorer({ years, awards, initialYear, initialAward = '', initialItems, emptyText = 'Dữ liệu đang cập nhật.' }) {
  const [year, setYear] = useState(initialYear);
  const [award, setAward] = useState(initialAward);
  const [items, setItems] = useState(initialItems || []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [active, setActive] = useState(null);
  const cache = useRef(new Map([[initialYear, initialItems || []]]));
  const listRef = useRef(null);
  const hideTimer = useRef(0);
  const lastPointer = useRef('mouse');
  const pressing = useRef(false); // focus do bấm chuột/chạm thì không mở thẻ (để click quyết định)

  // Năm chưa nhập danh sách (VD 2011, 2015): không gọi API, hiện thông báo "Dữ liệu đang cập nhật"
  const noData = years.some((y) => y.year === year && !y.total);

  useEffect(() => {
    setActive(null);
    setError('');
    if (noData) { setItems([]); setLoading(false); return undefined; }
    if (cache.current.has(year)) { setItems(cache.current.get(year)); return undefined; }
    let alive = true;
    setLoading(true);
    setError('');
    fetch(`/api/public/laureates?year=${year}&limit=200`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Không tải được danh sách'))))
      .then((j) => { if (!alive) return; cache.current.set(year, j.data); setItems(j.data); })
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [year, noData]);

  // Đổi năm/giải: khối giải trượt lên, tên trong khối hiện lần lượt
  useEffect(() => {
    if (!listRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const q = gsap.utils.selector(listRef.current);
    gsap.fromTo(q('.a-group'), { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.06, overwrite: true });
    gsap.fromTo(q('.ln'), { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.45, ease: 'power2.out', stagger: { each: 0.012, from: 'start' }, delay: 0.15, overwrite: true });
    gsap.fromTo('.yr-big .digits', { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.7, ease: 'expo.out' });
  }, [items, award]);

  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setActive(null); };
    const onDown = (e) => { if (!e.target.closest('.ln')) setActive(null); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown); };
  }, [active]);

  const show = (l, el) => { clearTimeout(hideTimer.current); setActive({ l, el }); };
  const hide = () => { clearTimeout(hideTimer.current); hideTimer.current = setTimeout(() => setActive(null), 90); };

  const counts = useMemo(() => {
    const m = new Map();
    for (const l of items) m.set(l.award.slug, (m.get(l.award.slug) || 0) + 1);
    return m;
  }, [items]);
  const filtered = award ? items.filter((l) => l.award.slug === award) : items;
  const groups = useMemo(() => {
    const order = new Map(awards.map((a, i) => [a.slug, i]));
    const m = new Map();
    for (const l of filtered) {
      if (!m.has(l.award.slug)) m.set(l.award.slug, { award: l.award, items: [] });
      m.get(l.award.slug).items.push(l);
    }
    return [...m.values()].sort((a, b) => (order.get(a.award.slug) ?? 99) - (order.get(b.award.slug) ?? 99));
  }, [filtered, awards]);

  return (
    <div className="explorer">
      <div className="year-rail" role="tablist" aria-label="Chọn năm">
        <span className="yr-lbl" aria-hidden="true">Năm</span>
        {years.map((y) => (
          <button key={y.year} className={`yr-btn${y.total ? '' : ' no-data'}`} role="tab" aria-selected={y.year === year} type="button" onClick={() => setYear(y.year)}>
            {y.year}
          </button>
        ))}
      </div>

      <div className="explorer-head">
        <h3 className="yr-big" aria-live="polite">
          <span className="lbl">Gấu vàng</span>
          <span className="digits">{year}</span>
        </h3>
        {noData ? null : (
          <p className="yr-sum">
            <b>{filtered.length}</b> cá nhân được vinh danh{award ? '' : ` ở ${groups.length} hạng mục`}
          </p>
        )}
        {noData ? null : (
          <div className="award-pills" role="group" aria-label="Lọc theo giải thưởng">
            <button className="pill" type="button" aria-pressed={!award} onClick={() => setAward('')}>Tất cả</button>
            {awards.filter((a) => counts.get(a.slug)).map((a) => (
              <button key={a.slug} className="pill" type="button" aria-pressed={award === a.slug} onClick={() => setAward(award === a.slug ? '' : a.slug)}>
                {a.name}<span className="c">{counts.get(a.slug)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div ref={listRef} className={`a-groups${loading ? ' loading-dim' : ''}`}>
        {noData ? <p className="empty yr-empty">{emptyText}</p>
          : error ? <p className="empty">{error}. Vui lòng thử lại.</p>
          : !filtered.length && !loading ? <p className="empty">Chưa có dữ liệu cho lựa chọn này.</p>
            : groups.map(({ award: a, items: list }) => (
              <section className="a-group" key={a.slug} aria-label={`${a.name} — ${list.length} người`}>
                <header>
                  <AwardTitle award={a} />
                  <span className="c">{list.length}</span>
                </header>
                <ul>
                  {list.map((l) => (
                    <li key={l.id}>
                      {SHOW_DETAILS ? <button
                        type="button"
                        className={`ln${active?.l.id === l.id ? ' on' : ''}`}
                        aria-describedby={active?.l.id === l.id ? 'laureate-pop' : undefined}
                        onPointerDown={(e) => { lastPointer.current = e.pointerType; pressing.current = true; }}
                        onPointerEnter={(e) => { if (e.pointerType === 'mouse') show(l, e.currentTarget); }}
                        onPointerLeave={(e) => { if (e.pointerType === 'mouse') hide(); }}
                        onFocus={(e) => { if (!pressing.current) show(l, e.currentTarget); }}
                        onBlur={hide}
                        onClick={(e) => {
                          pressing.current = false;
                          if (lastPointer.current === 'mouse') return;
                          if (active?.l.id === l.id) setActive(null); else show(l, e.currentTarget);
                        }}
                      >
                        <Avatar l={l} />
                        <span className="nm">{nameKeep(l.fullName)}</span>
                        <span className="sr-only">{[l.position, l.unit].filter(Boolean).join(', ')}</span>
                      </button> : <span className="ln plain"><Avatar l={l} /><span className="nm">{nameKeep(l.fullName)}</span></span>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
      </div>
      {SHOW_DETAILS ? <Pop active={active} year={year} /> : null}
    </div>
  );
}

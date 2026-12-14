// Các khối trang chủ render phía server (không cần JS phía trình duyệt).
import Link from 'next/link';
import { keep, formatDate } from '@/lib/text';
import { KV, awardArt } from '@/lib/kv';

/** Tên giải: chữ vàng 3D từ bộ key visual, giải mới chưa có ảnh thì dùng chữ thường. */
export function AwardName({ award, className = '' }) {
  const art = awardArt(award.slug);
  return art
    ? <img className={`award-art ${className}`} src={art.src} width={art.w} height={art.h} alt={award.name} loading="lazy" />
    : <span className={`award-text ${className}`}>{award.name}</span>;
}

/** Dải chữ vàng các hạng mục chạy ngang — lấy nguyên chữ 3D của key visual. */
export function AwardStrip({ awards }) {
  if (!awards.length) return null;
  const items = [...awards, ...awards]; // nhân đôi để chạy vòng liền mạch
  return (
    <div className="award-strip" aria-label="Các hạng mục giải thưởng">
      <div className="track">
        {items.map((a, i) => (
          <div className="it" key={`${a.id}-${i}`} aria-hidden={i >= awards.length}>
            <AwardName award={a} />
            <img className="sep" src={KV.shield.src} alt="" width="24" height="30" loading="lazy" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Tiêu đề khối: khiên Gấu Vàng thu nhỏ làm dấu mở đầu. */
export function SecTitle({ id, children }) {
  return (
    <div className="sec-title">
      {/* Khiên xoay chậm quanh trục đứng; ảnh thứ hai là mặt sau để logo không bị ngược chữ */}
      <span className="mark" aria-hidden="true">
        <span className="mark-spin">
          <img src={KV.shield.src} alt="" width={KV.shield.w} height={KV.shield.h} />
          <img src={KV.shield.src} alt="" width={KV.shield.w} height={KV.shield.h} />
        </span>
      </span>
      <h2 id={id}>{children}</h2>
    </div>
  );
}

function SectionHead({ id, title, desc, more }) {
  return (
    <div className="sec-head" data-reveal>
      <div>
        <SecTitle id={id}>{keep(title)}</SecTitle>
        {desc ? <p style={{ marginTop: 10 }}>{keep(desc)}</p> : null}
      </div>
      {more}
    </div>
  );
}

export function StoryItem({ p }) {
  return (
    <Link className="story" href={`/tin-tuc/${p.slug}`} data-reveal>
      <div className="ph">{p.cover ? <img src={p.cover.url} alt={p.cover.alt} loading="lazy" /> : null}</div>
      <div className="tx">
        {p.category ? <span className="tag">{p.category.name}</span> : null}
        <h3>{keep(p.title)}</h3>
        <span className="meta">{formatDate(p.publishedAt)}</span>
      </div>
    </Link>
  );
}

export function NewsSection({ posts, categories, byCategory }) {
  const [lead, ...rest] = posts;
  return (
    <section className="section" id="tin-tuc" aria-labelledby="tin-tuc-title">
      <div className="container">
        <SectionHead id="tin-tuc-title" title="Tin tức Gấu vàng" desc="Cập nhật mới nhất về mùa giải 2026 và những câu chuyện phía sau danh hiệu." more={<Link className="link-more" href="/tin-tuc">Xem tất cả tin</Link>} />
        {lead ? (
          <div className="news-layout">
            <Link className="lead-story" href={`/tin-tuc/${lead.slug}`} data-reveal>
              {lead.cover ? <img src={lead.cover.url} alt={lead.cover.alt} /> : null}
              <div className="body">
                {lead.category ? <span className="tag">{lead.category.name}</span> : null}
                <h3>{keep(lead.title)}</h3>
                {lead.excerpt ? <p>{keep(lead.excerpt)}</p> : null}
                <span className="meta">{formatDate(lead.publishedAt)}</span>
              </div>
            </Link>
            <div className="story-list">{rest.slice(0, 4).map((p) => <StoryItem key={p.id} p={p} />)}</div>
          </div>
        ) : (
          <p className="empty">Tin bài đang được cập nhật.</p>
        )}

        {byCategory.length ? (
          <div className="cat-blocks">
            {byCategory.map(({ category, items }) => (
              <div className="cat-block" key={category.id} data-reveal>
                <h3>{keep(category.name)} <Link className="more" href={`/tin-tuc?chuyen-muc=${category.slug}`}>Xem thêm</Link></h3>
                <ul>
                  {items.map((p) => (
                    <li key={p.id}><Link href={`/tin-tuc/${p.slug}`}><h4>{keep(p.title)}</h4><span className="meta">{formatDate(p.publishedAt)}</span></Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function AboutSection({ settings, awards, stats }) {
  // Nhấn mạnh tên giải thưởng trong đoạn giới thiệu
  const text = settings.about_text || '';
  const parts = text.split(/(Gấu vàng MISA)/);
  return (
    <section className="section deep" id="ve-giai-thuong" aria-labelledby="about-title">
      <img className="about-shield" src={KV.shield.src} alt="" width={KV.shield.w} height={KV.shield.h} aria-hidden="true" loading="lazy" />
      <div className="container about-grid">
        <div className="about-text">
          <div data-reveal><SecTitle id="about-title">Về giải thưởng</SecTitle></div>
          <p className="big" style={{ marginTop: 24 }} data-reveal>
            {parts.map((s, i) => (s === 'Gấu vàng MISA' ? <strong key={i}>{keep(s)}</strong> : <span key={i}>{keep(s)}</span>))}
          </p>
          <div className="facts" data-reveal>
            <div className="fact"><b>{awards.length}</b><span>hạng mục giải thưởng</span></div>
            <div className="fact"><b>{stats.total ? stats.total.toLocaleString('vi-VN') : '—'}</b><span>lượt vinh danh từ {stats.firstYear || '—'} đến nay</span></div>
          </div>
        </div>
        <div className="awards-grid">
          {awards.map((a) => (
            <Link className="award-card" key={a.id} href={`/gau-vang?giai=${a.slug}`} data-reveal>
              <AwardName award={a} />
              <span className="ct"><b>{a.laureateCount}</b> lượt trao</span>
              {a.description ? <span className="ds">{keep(a.description)}</span> : null}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function PerformanceSection({ category, posts }) {
  if (!category || !posts.length) return null;
  return (
    <section className="section dark" id="van-nghe" aria-labelledby="van-nghe-title">
      <div className="container">
        <SectionHead id="van-nghe-title" title={category.name} desc={category.description} more={<Link className="link-more" href={`/tin-tuc?chuyen-muc=${category.slug}`}>Xem tất cả</Link>} />
        <div className="perf-grid">
          {posts.map((p) => (
            <Link className="perf" key={p.id} href={`/tin-tuc/${p.slug}`} data-reveal>
              <div className="frame">
                {p.cover ? <img src={p.cover.url} alt={p.cover.alt} loading="lazy" /> : null}
                <span className="play" aria-hidden="true"><i /></span>
              </div>
              <h3>{keep(p.title)}</h3>
              {p.excerpt ? <p>{keep(p.excerpt)}</p> : null}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ContactSection({ settings }) {
  return (
    <section className="section" id="lien-he" aria-labelledby="lien-he-title">
      <div className="container contact">
        <div data-reveal>
          <SecTitle id="lien-he-title">Liên hệ</SecTitle>
          <p style={{ marginTop: 16, maxWidth: '32em', color: 'var(--ink-soft)', fontSize: 'var(--fs-lg)' }}>{keep(settings.contact_note)}</p>
        </div>
        <div className="contact-card" data-reveal>
          <span className="tag">Đầu mối giải thưởng</span>
          <span className="who">{settings.contact_name}</span>
          <span className="role">{keep(settings.contact_title)}</span>
          {settings.contact_phone ? <span>Điện thoại: <a href={`tel:${settings.contact_phone.replace(/\s/g, '')}`}>{settings.contact_phone}</a></span> : null}
          {settings.contact_email
            ? <a className="mail" href={`mailto:${settings.contact_email}`}>{settings.contact_email}</a>
            : <span className="meta">Hòm thư góp ý đang được cập nhật.</span>}
        </div>
      </div>
    </section>
  );
}

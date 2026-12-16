// Các khối trang chủ render phía server (không cần JS phía trình duyệt).
import Link from 'next/link';
import { keep, formatDate } from '@/lib/text';
import { KV, awardArt, honorSummary } from '@/lib/kv';
import { imgProps } from '@/lib/img';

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
            {a.slug === 'huy-chuong-sang-tao'
              ? (
                <span className="award-hcst">
                  <img className="award-logo" src={KV.hcstLogo.src} width={KV.hcstLogo.w} height={KV.hcstLogo.h} alt="" loading="lazy" />
                  <AwardName award={a} />
                </span>
              )
              : <AwardName award={a} />}
            {/* Huy chương sáng tạo đã có logo riêng đứng trước, không thêm khiên ngăn cách ngay trước nó */}
            {items[(i + 1) % items.length].slug === 'huy-chuong-sang-tao'
              ? null
              : <img className="sep" src={KV.shieldIcon.src} alt="" width="24" height="30" loading="lazy" />}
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
          <img src={KV.shieldIcon.src} alt="" width={KV.shieldIcon.w} height={KV.shieldIcon.h} />
          <img src={KV.shieldIcon.src} alt="" width={KV.shieldIcon.w} height={KV.shieldIcon.h} />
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
    <Link className="story" href={p.path} data-reveal>
      <div className="ph">{p.thumbnail ? <img {...imgProps(p.thumbnail.url, { widths: [384, 640], sizes: '(max-width: 520px) 118px, 170px', fallbackW: 384 })} alt={p.thumbnail.alt} loading="lazy" decoding="async" /> : null}</div>
      <div className="tx">
        {p.category ? <span className="tag">{p.category.name}</span> : null}
        <h3>{p.title}</h3>
        <span className="meta">{formatDate(p.publishedAt)}</span>
      </div>
    </Link>
  );
}

export function NewsSection({ posts, categories, byCategory, intro }) {
  const [lead, ...rest] = posts;
  return (
    <section className="section" id="tin-tuc" aria-labelledby="tin-tuc-title">
      <div className="container">
        <SectionHead id="tin-tuc-title" title="Tin tức Gấu vàng" desc={intro} more={<Link className="link-more" href="/tin-tuc">Xem tất cả tin</Link>} />
        {lead ? (
          <div className="news-layout">
            <Link className="lead-story" href={lead.path} data-reveal>
              <div className="ph">{lead.thumbnail ? <img {...imgProps(lead.thumbnail.url, { widths: [640, 828, 1200], sizes: '(max-width: 900px) 92vw, 700px', fallbackW: 828 })} alt={lead.thumbnail.alt} decoding="async" /> : null}</div>
              <div className="body">
                {lead.category ? <span className="tag">{lead.category.name}</span> : null}
                <h3>{lead.title}</h3>
                {lead.excerpt ? <p>{lead.excerpt}</p> : null}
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
                <h3>{keep(category.name)} <Link className="more" href={`/${category.slug}`}>Xem thêm</Link></h3>
                <ul>
                  {items.map((p) => (
                    <li key={p.id}><Link href={p.path}><h4>{p.title}</h4><span className="meta">{formatDate(p.publishedAt)}</span></Link></li>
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

/** Thứ tự ô giải ở khối Về giải thưởng: hàng cuối là Huy chương sáng tạo (trái) – Bàn tay vàng (phải). */
const LAST_ROW = ['huy-chuong-sang-tao', 'ban-tay-vang'];
function aboutOrder(awards) {
  const tail = LAST_ROW.map((slug) => awards.find((a) => a.slug === slug)).filter(Boolean);
  return [...awards.filter((a) => !LAST_ROW.includes(a.slug)), ...tail];
}

export function AboutSection({ settings, awards, stats }) {
  // Nhấn mạnh tên giải thưởng trong đoạn giới thiệu
  const text = settings.about_text || '';
  const parts = text.split(/(Gấu vàng MISA)/);
  const { total, since } = honorSummary(settings, stats);
  const ordered = aboutOrder(awards);
  // Lưới 2 cột: nếu số giải lẻ, ô đầu tiên trải rộng 2 cột để hàng cuối luôn đủ 2 ô
  const spanFirst = ordered.length % 2 === 1;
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
            <div className="fact"><b>{total ? total.toLocaleString('vi-VN') : '—'}</b><span>Gấu vàng xuất sắc MISA được vinh danh{since ? ` từ năm ${since}` : ''}</span></div>
          </div>
        </div>
        <div className="awards-grid">
          {ordered.map((a, i) => (
            <Link className={`award-card${spanFirst && i === 0 ? ' wide' : ''}`} key={a.id} href={`/gau-vang?giai=${a.slug}`} data-reveal>
              <AwardName award={a} />
              <span className="ct"><b>{a.laureateCount}</b> Gấu vàng xuất sắc</span>
              {a.description ? <span className="ds">{keep(a.description)}</span> : null}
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

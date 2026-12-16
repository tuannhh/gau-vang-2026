// Trang danh sách tin: dùng chung cho /tin-tuc (tất cả) và /<slug chuyên mục>.
import Link from 'next/link';
import { apiGet } from '@/lib/api';
import { formatDate } from '@/lib/text';
import { imgProps } from '@/lib/img';

/** Link tới trang chuyên mục: chuyên mục "tin-tuc" trùng trang tổng hợp nên dùng tham số lọc. */
export const categoryHref = (slug) => (slug === 'tin-tuc' ? '/tin-tuc?chuyen-muc=tin-tuc' : `/${slug}`);

export default async function NewsListing({ site, cat, page, basePath }) {
  const res = await apiGet(`/posts?limit=12&page=${page}${cat ? `&category=${cat.slug}` : ''}`);
  const posts = res?.data || [];
  const meta = res?.meta;
  const href = (pg) => {
    const qs = new URLSearchParams({ ...(cat && cat.slug === 'tin-tuc' ? { 'chuyen-muc': 'tin-tuc' } : {}), ...(pg > 1 ? { trang: String(pg) } : {}) }).toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <nav className="crumbs" aria-label="Đường dẫn">
            {/* Cấp tổng hợp gọi là "Tất cả tin" để không trùng tên chuyên mục "Tin tức" (/tin-tuc?chuyen-muc=tin-tuc) */}
            <Link href="/">Trang chủ</Link><span>/</span>
            {cat ? <><Link href="/tin-tuc">Tất cả tin</Link><span>/</span><span aria-current="page">{cat.name}</span></> : <span aria-current="page">Tất cả tin</span>}
          </nav>
          <h1>{cat ? cat.name : 'Tin tức Gấu vàng'}</h1>
          <p>{cat?.description || 'Tin bài về Lễ trao giải Gấu Vàng 2026 và hành trình của những người được vinh danh.'}</p>
        </div>
      </section>
      <section className="section" style={{ paddingTop: 40 }}>
        <div className="container">
          <div className="cat-tabs" role="navigation" aria-label="Chuyên mục">
            <Link className="chip" href="/tin-tuc" aria-current={!cat ? 'page' : undefined}>Tất cả</Link>
            {site.categories.filter((c) => !c.parentId).map((c) => (
              <Link key={c.id} className="chip" href={categoryHref(c.slug)} aria-current={cat?.id === c.id ? 'page' : undefined}>{c.name} <span className="c" aria-label={`${c.postCount} bài`}>{c.postCount}</span></Link>
            ))}
          </div>
          {posts.length ? (
            <div className="news-grid">
              {posts.map((p) => (
                <Link key={p.id} className="card-news" href={p.path} data-reveal>
                  <div className="ph">{p.thumbnail ? <img {...imgProps(p.thumbnail.url, { widths: [384, 640, 828], sizes: '(max-width: 700px) 92vw, 400px', fallbackW: 640 })} alt={p.thumbnail.alt} loading="lazy" decoding="async" /> : null}</div>
                  {p.category ? <span className="tag">{p.category.name}</span> : null}
                  <h3>{p.title}</h3>
                  {p.excerpt ? <p>{p.excerpt}</p> : null}
                  <span className="meta">{formatDate(p.publishedAt)}{p.authorName ? ` · ${p.authorName}` : ''}</span>
                </Link>
              ))}
            </div>
          ) : res ? <p className="empty">Chuyên mục chưa có bài viết.</p>
            : <p className="empty" role="alert">Chưa tải được danh sách tin. Vui lòng tải lại trang sau ít phút.</p>}
          {meta && meta.totalPages > 1 ? (
            <nav className="pager" aria-label="Phân trang">
              {page > 1 ? <Link href={href(page - 1)}>Trang trước</Link> : <span>Trang trước</span>}
              <span style={{ opacity: 1, border: 0, background: 'none' }}>{page}/{meta.totalPages}</span>
              {meta.hasMore ? <Link href={href(page + 1)}>Trang sau</Link> : <span>Trang sau</span>}
            </nav>
          ) : null}
        </div>
      </section>
    </>
  );
}

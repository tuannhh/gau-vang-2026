import Link from 'next/link';
import { apiGet, getSite } from '@/lib/api';
import { keep, formatDate } from '@/lib/text';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ searchParams }) {
  const sp = await searchParams;
  const site = await getSite();
  const cat = site.categories.find((c) => c.slug === sp['chuyen-muc']);
  return { title: cat ? cat.name : 'Tin tức' };
}

export default async function NewsPage({ searchParams }) {
  const sp = await searchParams;
  const slug = typeof sp['chuyen-muc'] === 'string' ? sp['chuyen-muc'] : '';
  const page = Math.max(1, parseInt(sp.trang, 10) || 1);
  const site = await getSite();
  const cat = site.categories.find((c) => c.slug === slug);
  const res = await apiGet(`/posts?limit=12&page=${page}${cat ? `&category=${cat.slug}` : ''}`);
  const posts = res?.data || [];
  const meta = res?.meta;
  const href = (p) => `/tin-tuc?${new URLSearchParams({ ...(cat ? { 'chuyen-muc': cat.slug } : {}), ...(p > 1 ? { trang: String(p) } : {}) })}`;

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <nav className="crumbs" aria-label="Đường dẫn"><Link href="/">Trang chủ</Link><span>/</span><span>Tin tức</span></nav>
          <h1>{keep(cat ? cat.name : 'Tin tức Gấu vàng')}</h1>
          <p>{keep(cat?.description || 'Tin bài về Lễ trao giải Gấu Vàng 2026 và hành trình của những người được vinh danh.')}</p>
        </div>
      </section>
      <section className="section" style={{ paddingTop: 40 }}>
        <div className="container">
          <div className="cat-tabs" role="navigation" aria-label="Chuyên mục">
            <Link className="chip" href="/tin-tuc" aria-pressed={!cat}>Tất cả</Link>
            {site.categories.filter((c) => !c.parentId).map((c) => (
              <Link key={c.id} className="chip" href={`/tin-tuc?chuyen-muc=${c.slug}`} aria-pressed={cat?.id === c.id}>{c.name} <span className="c">{c.postCount}</span></Link>
            ))}
          </div>
          {posts.length ? (
            <div className="news-grid">
              {posts.map((p) => (
                <Link key={p.id} className="card-news" href={`/tin-tuc/${p.slug}`} data-reveal>
                  <div className="ph">{p.cover ? <img src={p.cover.url} alt={p.cover.alt} loading="lazy" /> : null}</div>
                  {p.category ? <span className="tag">{p.category.name}</span> : null}
                  <h3>{keep(p.title)}</h3>
                  {p.excerpt ? <p>{keep(p.excerpt)}</p> : null}
                  <span className="meta">{formatDate(p.publishedAt)}</span>
                </Link>
              ))}
            </div>
          ) : <p className="empty">Chuyên mục chưa có bài viết.</p>}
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

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { keep, formatDate, fileSize } from '@/lib/text';
import { StoryItem } from '@/components/Sections';

export const dynamic = 'force-dynamic';

async function load(slug) {
  if (!/^[a-z0-9-]{1,190}$/.test(slug)) return null;
  const r = await apiGet(`/posts/${slug}`, { allow404: true });
  return r?.data || null;
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) return { title: 'Không tìm thấy bài viết' };
  return { title: p.title, description: p.excerpt, openGraph: { title: p.title, description: p.excerpt, images: p.cover ? [p.cover.url] : [] } };
}

export default async function ArticlePage({ params }) {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) notFound();

  return (
    <>
      <section className="page-hero" style={{ paddingBottom: p.cover ? 90 : 56 }}>
        <div className="container article-head">
          <nav className="crumbs" aria-label="Đường dẫn">
            <Link href="/">Trang chủ</Link><span>/</span><Link href="/tin-tuc">Tin tức</Link>
            {p.category ? <><span>/</span><Link href={`/tin-tuc?chuyen-muc=${p.category.slug}`}>{p.category.name}</Link></> : null}
          </nav>
          <h1>{keep(p.title)}</h1>
          {p.excerpt ? <p className="sapo">{keep(p.excerpt)}</p> : null}
          <p className="meta" style={{ marginTop: 16, color: '#b6c3e6' }}>{formatDate(p.publishedAt, true)} · {p.viewCount.toLocaleString('vi-VN')} lượt xem</p>
        </div>
      </section>
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          {p.cover && !p.videoEmbedUrl ? <div className="article-cover"><img src={p.cover.url} alt={p.cover.alt} /></div> : null}
          <div className="article" style={{ marginTop: 48 }}>
            <article>
              {p.videoEmbedUrl ? (
                <div className="video-embed">
                  <iframe src={p.videoEmbedUrl} title={p.title} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen loading="lazy" />
                </div>
              ) : null}
              {/* HTML đã được BE lọc theo allowlist (sanitize-html) khi lưu */}
              <div className="prose" dangerouslySetInnerHTML={{ __html: p.contentHtml || '' }} />
              {p.attachments?.length ? (
                <div className="attachments">
                  <h2>Tài liệu đính kèm</h2>
                  {p.attachments.map((a) => (
                    <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer" download>
                      <span>{a.name}</span><span className="meta">{fileSize(a.sizeBytes)}</span>
                    </a>
                  ))}
                </div>
              ) : null}
            </article>
            <aside className="aside-list" aria-label="Tin liên quan">
              <h2>Đọc tiếp</h2>
              {p.related?.length ? p.related.map((r) => <StoryItem key={r.id} p={r} />) : <p className="meta">Chưa có tin liên quan.</p>}
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}

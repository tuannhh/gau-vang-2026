// Trang chi tiết bài viết: dùng chung cho /<chuyên mục>/<bài> và /tin-tuc/<bài>.
import { cache } from 'react';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { formatDate, fileSize } from '@/lib/text';
import { StoryItem } from '@/components/Sections';
import { categoryHref } from '@/components/NewsListing';
import ShareFacebook from '@/components/ShareFacebook';
import ArticleLightbox from '@/components/ArticleLightbox';
import { imgProps, optimizeProseHtml } from '@/lib/img';
// Font người soạn chọn trong CMS (class ql-font-*) — chỉ nạp ở trang bài viết; trình duyệt chỉ tải file font khi có chữ dùng tới.
import '@fontsource-variable/montserrat/wght.css';
import '@fontsource-variable/montserrat/wght-italic.css';
import '@fontsource-variable/google-sans/wght.css';
import '@fontsource-variable/google-sans/wght-italic.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/400-italic.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/400-italic.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';

const SITE_URL = (process.env.SITE_URL || 'http://localhost:3140').replace(/\/$/, '');

/**
 * 1 lượt xem = 1 lần gọi BE: metadata và nội dung dùng chung kết quả (cache theo request), vì mỗi lần
 * gọi /posts/:slug BE tăng lượt xem. BE lỗi tạm thời → ném lỗi (trang lỗi 500, có nút thử lại), không trả 404.
 */
export const loadPost = cache(async (slug) => {
  if (!/^[a-z0-9-]{1,190}$/.test(slug)) return null;
  const r = await apiGet(`/posts/${slug}`, { allow404: true, throwOnError: true });
  return r?.data || null;
});

export async function articleMetadata(slug) {
  const p = await loadPost(slug);
  if (!p) return { title: 'Không tìm thấy bài viết' };
  // Ảnh chia sẻ Facebook = ảnh thumbnail (1200×630, tỉ lệ 1.91:1)
  const img = p.thumbnail ? [{ url: p.thumbnail.url, width: p.thumbnail.width || undefined, height: p.thumbnail.height || undefined, alt: p.thumbnail.alt }] : [];
  return {
    title: p.title,
    description: p.excerpt,
    alternates: { canonical: p.path },
    openGraph: { type: 'article', url: p.path, title: p.title, description: p.excerpt || undefined, images: img, publishedTime: p.publishedAt || undefined },
  };
}

/** Render bài; nếu đường dẫn không đúng chuyên mục hiện tại của bài thì chuyển hướng 308 về đường dẫn chuẩn. */
export default async function Article({ category, slug }) {
  const p = await loadPost(slug);
  if (!p) notFound();
  if (p.path !== `/${category}/${slug}`) permanentRedirect(p.path);
  const shareUrl = `${SITE_URL}${p.path}`;

  return (
    <>
      <section className="page-hero" style={{ paddingBottom: 56 }}>
        <div className="container article-head">
          <nav className="crumbs" aria-label="Đường dẫn">
            <Link href="/">Trang chủ</Link><span>/</span><Link href="/tin-tuc">Tin tức</Link>
            {/* Chuyên mục trùng tên trang tổng hợp ("Tin tức") thì không lặp lại "Tin tức / Tin tức" */}
            {p.category && p.category.name.trim().toLowerCase() !== 'tin tức'
              ? <><span>/</span><Link href={categoryHref(p.category.slug)}>{p.category.name}</Link></> : null}
          </nav>
          <h1>{p.title}</h1>
          {p.excerpt ? <p className="sapo">{p.excerpt}</p> : null}
          <p className="meta article-meta">
            {p.authorName ? <span>Người viết: <b>{p.authorName}</b></span> : null}
            <span>{formatDate(p.publishedAt, true)}</span>
            <span>{p.viewCount.toLocaleString('vi-VN')} lượt xem</span>
          </p>
          <ShareFacebook url={shareUrl} className="on-dark" />
        </div>
      </section>
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="article" style={{ marginTop: 48 }}>
            <article>
              {/* Ảnh đầu bài (không bắt buộc): vừa chiều ngang cột nội dung, giữ nguyên tỉ lệ ảnh */}
              {p.cover && !p.videoEmbedUrl ? (
                <figure className="article-cover">
                  <img {...imgProps(p.cover.url, { widths: [640, 828, 1080, 1200, 1920], sizes: '(max-width: 960px) 92vw, 748px', maxW: p.cover.width || undefined, fallbackW: 1080 })} data-full={p.cover.url} alt={p.cover.alt} width={p.cover.width || undefined} height={p.cover.height || undefined} decoding="async" />
                </figure>
              ) : null}
              {p.videoEmbedUrl ? (
                <div className="video-embed">
                  <iframe src={p.videoEmbedUrl} title={p.title} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen loading="lazy" />
                </div>
              ) : null}
              {/* HTML đã được BE lọc theo allowlist (sanitize-html) khi lưu */}
              <div className="prose" dangerouslySetInnerHTML={{ __html: optimizeProseHtml(p.contentHtml) }} />
              <ArticleLightbox />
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
              <div className="share-bar">
                <span>Thấy bài viết hay? Chia sẻ cho đồng nghiệp cùng đọc.</span>
                <ShareFacebook url={shareUrl} />
              </div>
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

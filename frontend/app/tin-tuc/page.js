import { redirect } from 'next/navigation';
import { getSite } from '@/lib/api';
import NewsListing from '@/components/NewsListing';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ searchParams }) {
  const sp = await searchParams;
  return { title: sp['chuyen-muc'] === 'tin-tuc' ? 'Tin tức' : 'Tin tức Gấu vàng' };
}

// Trang tổng hợp mọi tin. Link cũ /tin-tuc?chuyen-muc=<slug> chuyển sang /<slug>.
export default async function NewsPage({ searchParams }) {
  const sp = await searchParams;
  const slug = typeof sp['chuyen-muc'] === 'string' ? sp['chuyen-muc'] : '';
  const page = Math.max(1, parseInt(sp.trang, 10) || 1);
  const site = await getSite();
  const cat = site.categories.find((c) => c.slug === slug) || null;
  if (cat && cat.slug !== 'tin-tuc') redirect(`/${cat.slug}`);
  return <NewsListing site={site} cat={cat} page={page} basePath="/tin-tuc" />;
}

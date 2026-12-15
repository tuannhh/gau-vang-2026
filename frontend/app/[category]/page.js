import { notFound } from 'next/navigation';
import { getSite } from '@/lib/api';
import NewsListing from '@/components/NewsListing';

export const dynamic = 'force-dynamic';

async function findCategory(slug) {
  const site = await getSite();
  return { site, cat: site.categories.find((c) => c.slug === slug) || null };
}

export async function generateMetadata({ params }) {
  const { category } = await params;
  const { cat } = await findCategory(category);
  return cat ? { title: cat.name, description: cat.description } : { title: 'Không tìm thấy trang' };
}

export default async function CategoryPage({ params, searchParams }) {
  const { category } = await params;
  const sp = await searchParams;
  const { site, cat } = await findCategory(category);
  if (!cat) notFound();
  const page = Math.max(1, parseInt(sp.trang, 10) || 1);
  return <NewsListing site={site} cat={cat} page={page} basePath={`/${cat.slug}`} />;
}

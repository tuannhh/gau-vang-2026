import { notFound } from 'next/navigation';
import Article, { articleMetadata } from '@/components/Article';

export const dynamic = 'force-dynamic';

const SEG = /^[a-z0-9-]{1,190}$/;

export async function generateMetadata({ params }) {
  const { slug } = await params;
  return articleMetadata(slug);
}

export default async function CategoryArticlePage({ params }) {
  const { category, slug } = await params;
  if (!SEG.test(category) || !SEG.test(slug)) notFound();
  return <Article category={category} slug={slug} />;
}

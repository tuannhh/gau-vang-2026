import Article, { articleMetadata } from '@/components/Article';

export const dynamic = 'force-dynamic';

// Bài thuộc chuyên mục "Tin tức" (/tin-tuc/<bài>); bài chuyên mục khác vào link cũ sẽ được chuyển về /<chuyên mục>/<bài>.
export async function generateMetadata({ params }) {
  const { slug } = await params;
  return articleMetadata(slug);
}

export default async function TinTucArticlePage({ params }) {
  const { slug } = await params;
  return <Article category="tin-tuc" slug={slug} />;
}

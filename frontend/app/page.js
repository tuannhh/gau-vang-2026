import { apiGet, getSite } from '@/lib/api';
import Hero from '@/components/Hero';
import LaureateExplorer from '@/components/LaureateExplorer';
import NameWall from '@/components/NameWall';
import Gallery from '@/components/Gallery';
import { AwardStrip, NewsSection, AboutSection, PerformanceSection, ContactSection, SecTitle } from '@/components/Sections';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const site = await getSite();
  const { settings, categories, awards, laureateStats, years } = site;
  const firstYear = years[0]?.year;

  const videoCat = categories.find((c) => c.layout === 'video');
  const homeCats = categories.filter((c) => c.showOnHome && c.layout !== 'video' && !c.parentId);

  const [latest, perf, firstYearList, names, gallery, ...catLists] = await Promise.all([
    apiGet('/posts?limit=5'),
    videoCat ? apiGet(`/posts?category=${videoCat.slug}&limit=3`) : null,
    firstYear ? apiGet(`/laureates?year=${firstYear}&limit=200`) : null,
    apiGet('/laureates/names?limit=120'),
    apiGet('/gallery'),
    ...homeCats.map((c) => apiGet(`/posts?category=${c.slug}&limit=3`)),
  ]);

  const leadIds = new Set((latest?.data || []).map((p) => p.id));
  const byCategory = homeCats
    .map((c, i) => ({ category: c, items: (catLists[i]?.data || []).filter((p) => !leadIds.has(p.id)).slice(0, 3) }))
    .filter((b) => b.items.length);

  return (
    <>
      <Hero settings={settings} />
      <AwardStrip awards={awards} />
      <NewsSection posts={latest?.data || []} categories={categories} byCategory={byCategory} />
      <AboutSection settings={settings} awards={awards} stats={laureateStats} />

      <section className="section royal" id="gau-vang" aria-labelledby="gau-vang-title">
        <div className="container">
          <div className="sec-head" data-reveal>
            <div>
              <SecTitle id="gau-vang-title">Danh sách Gấu&nbsp;vàng qua các năm</SecTitle>
              <p style={{ marginTop: 10 }}>Chọn năm, rê chuột hoặc chạm vào từng cái tên để xem chức danh và đơn vị.</p>
            </div>
          </div>
          {firstYear ? (
            <LaureateExplorer years={years} awards={awards} initialYear={firstYear} initialItems={firstYearList?.data || []} />
          ) : <p className="empty">Danh sách đang được cập nhật.</p>}
        </div>
      </section>

      <NameWall names={names?.data || []} />
      <PerformanceSection category={videoCat} posts={perf?.data || []} />
      <Gallery items={gallery?.data || []} />
      <ContactSection settings={settings} />
    </>
  );
}

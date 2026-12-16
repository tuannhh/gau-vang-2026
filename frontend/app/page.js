import { apiGet, getSite } from '@/lib/api';
import Hero from '@/components/Hero';
import LaureateExplorer from '@/components/LaureateExplorer';
import NameWall from '@/components/NameWall';
import Gallery from '@/components/Gallery';
import { NewsSection, AboutSection, ContactSection, SecTitle } from '@/components/Sections';
import Performances from '@/components/Performances';
import { honorSummary, fullYears, laureatesText, sectionIntro } from '@/lib/kv';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const site = await getSite();
  const { settings, categories, awards, laureateStats, years, locations = [] } = site;
  const firstYear = years[0]?.year;
  const lt = laureatesText(settings);

  const homeCats = categories.filter((c) => c.showOnHome && c.layout !== 'video' && !c.parentId);

  const [latest, perf, firstYearList, names, gallery, ...catLists] = await Promise.all([
    apiGet('/posts?limit=5'),
    apiGet('/performances'),
    firstYear ? apiGet(`/laureates?year=${firstYear}&limit=200`) : null,
    apiGet('/laureates/names?limit=1000'),
    apiGet('/gallery'),
    ...homeCats.map((c) => apiGet(`/posts?category=${c.slug}&limit=3`)),
  ]);

  const leadIds = new Set((latest?.data || []).map((p) => p.id));
  const byCategory = homeCats
    .map((c, i) => ({ category: c, items: (catLists[i]?.data || []).filter((p) => !leadIds.has(p.id)).slice(0, 3) }))
    .filter((b) => b.items.length);

  return (
    <>
      <Hero settings={settings} locations={locations} awards={awards} />
      <NewsSection posts={latest?.data || []} categories={categories} byCategory={byCategory} intro={sectionIntro(settings, 'news')} />
      <AboutSection settings={settings} awards={awards} stats={laureateStats} />

      <section className="section royal" id="gau-vang" aria-labelledby="gau-vang-title">
        <div className="container">
          <div className="sec-head" data-reveal>
            <div>
              <SecTitle id="gau-vang-title">{lt.title.replace('Gấu vàng', 'Gấu\u00a0vàng')}</SecTitle>
              <p style={{ marginTop: 10 }}>{lt.intro}</p>
            </div>
          </div>
          {firstYear ? (
            <LaureateExplorer years={fullYears(years, settings.honor_since)} awards={awards} initialYear={firstYear} initialItems={firstYearList?.data || []} emptyText={lt.empty} />
          ) : <p className="empty">Danh sách đang được cập nhật.</p>}
        </div>
      </section>

      <NameWall names={names?.data || []} summary={honorSummary(settings, laureateStats)} intro={sectionIntro(settings, 'wall')} />
      <Performances title={settings.perf_title} intro={settings.perf_intro} items={perf?.data || []} />
      <Gallery items={gallery?.data || []} intro={sectionIntro(settings, 'gallery')} />
      <ContactSection settings={settings} />
    </>
  );
}

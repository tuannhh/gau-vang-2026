import Link from 'next/link';
import { apiGet, getSite } from '@/lib/api';
import LaureateExplorer from '@/components/LaureateExplorer';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Danh sách Gấu vàng qua các năm' };

export default async function LaureatesPage({ searchParams }) {
  const sp = await searchParams;
  const { awards, years, laureateStats } = await getSite();
  const want = parseInt(sp.nam, 10);
  const award = typeof sp.giai === 'string' && awards.some((a) => a.slug === sp.giai) ? sp.giai : '';
  let year = years.some((y) => y.year === want) ? want : years[0]?.year;
  if (award && !years.some((y) => y.year === want)) {
    // Mở từ thẻ giải thưởng: nhảy tới năm gần nhất có giải đó
    const latest = await apiGet(`/laureates?award=${award}&limit=1`);
    year = latest?.data?.[0]?.year || year;
  }
  const list = year ? await apiGet(`/laureates?year=${year}&limit=200`) : null;

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <nav className="crumbs" aria-label="Đường dẫn"><Link href="/">Trang chủ</Link><span>/</span><span>Gấu vàng MISA</span></nav>
          <h1>Danh sách Gấu&nbsp;vàng qua các năm</h1>
          <p>{laureateStats.total.toLocaleString('vi-VN')} lượt vinh danh ở {awards.length} hạng mục, từ năm {laureateStats.firstYear} đến nay.</p>
        </div>
      </section>
      <section className="section royal" style={{ paddingTop: 48 }}>
        <div className="container">
          {year ? (
            <LaureateExplorer key={`${year}-${award}`} years={years} awards={awards} initialYear={year} initialAward={award} initialItems={list?.data || []} />
          ) : <p className="empty">Danh sách đang được cập nhật.</p>}
        </div>
      </section>
    </>
  );
}

'use strict';
/**
 * API công khai (CỐ Ý không yêu cầu xác thực) — chỉ ĐỌC dữ liệu đã xuất bản cho website FE.
 * Rủi ro đã cân nhắc: chỉ trả bài viết published + chuyên mục hiển thị; không trả mã NV/thông tin nhân sự;
 * có rate-limit theo IP và cache ngắn.
 */
const express = require('express');
const posts = require('../services/post.service');
const catalog = require('../services/catalog.service');
const laureates = require('../services/laureate.service');
const events = require('../services/event.service');
const { parse, z, pageQuery, slug } = require('../common/validate');

const router = express.Router();

function cache(seconds) {
  return (req, res, next) => {
    res.set('Cache-Control', `public, max-age=${seconds}, stale-while-revalidate=${seconds * 4}`);
    next();
  };
}

router.get('/site', cache(60), async (req, res) => {
  const [settings, categories, awards, stats, years, locations] = await Promise.all([
    catalog.getSettings(),
    catalog.listCategories({ visibleOnly: true }),
    catalog.listAwards(),
    laureates.stats(),
    laureates.years(),
    events.listLocations({ visibleOnly: true }),
  ]);
  res.json({
    data: {
      settings,
      categories: categories.map((c) => ({ id: c.id, parentId: c.parentId, name: c.name, slug: c.slug, description: c.description, layout: c.layout, showOnHome: !!c.showOnHome, postCount: c.postCount })),
      awards: awards.map((a) => ({ id: a.id, name: a.name, slug: a.slug, description: a.description, iconUrl: a.iconUrl, laureateCount: a.laureateCount })),
      laureateStats: stats,
      years,
      locations: locations.map(({ id, name, venue, address, eventAt, bannerUrl }) => ({ id, name, venue, address, eventAt, bannerUrl })),
    },
  });
});

router.get('/posts', cache(30), async (req, res) => {
  const q = parse(
    pageQuery.extend({
      category: slug.optional(),
      featured: z.enum(['1', 'true']).optional(),
      q: z.string().trim().max(100).optional(),
      exclude: z.coerce.number().int().positive().optional(),
    }),
    req.query,
  );
  res.json(await posts.publicList({ categorySlug: q.category, featured: !!q.featured, q: q.q, page: q.page, limit: q.limit, excludeId: q.exclude }));
});

router.get('/posts/:slug', cache(30), async (req, res) => {
  const s = parse(z.object({ slug }), req.params).slug;
  res.json({ data: await posts.publicDetail(s) });
});

router.get('/laureates', cache(60), async (req, res) => {
  const q = parse(
    pageQuery.extend({
      year: z.coerce.number().int().min(2000).max(2100).optional(),
      award: slug.optional(),
      q: z.string().trim().max(100).optional(),
      limit: z.coerce.number().int().min(1).max(200).default(50),
    }),
    req.query,
  );
  res.json(await laureates.list({ year: q.year, awardSlug: q.award, q: q.q, page: q.page, limit: q.limit }));
});

router.get('/laureates/names', cache(30), async (req, res) => {
  const { limit } = parse(z.object({ limit: z.coerce.number().int().min(1).max(1000).default(60) }), req.query);
  res.json({ data: await laureates.randomNames(limit) });
});

router.get('/performances', cache(60), async (req, res) => {
  const items = await events.listPerformances({ visibleOnly: true });
  res.json({ data: items.map(({ id, title, provider, year, thumbnailUrl, embedUrl, watchUrl }) => ({ id, title, provider, year, thumbnailUrl, embedUrl, watchUrl })) });
});

router.get('/gallery', cache(60), async (req, res) => {
  const { year } = parse(z.object({ year: z.coerce.number().int().min(2000).max(2100).optional() }), req.query);
  const items = await catalog.listGallery({ visibleOnly: true, year });
  res.json({ data: items.map(({ id, year: y, caption, url, width, height, altText }) => ({ id, year: y, caption, url, width, height, alt: altText || caption || '' })) });
});

module.exports = router;

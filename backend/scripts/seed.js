'use strict';
/**
 * Tạo dữ liệu MẪU cho database trống — idempotent, chạy lại nhiều lần không nhân bản. Chạy sau khi đã dựng bảng (npm run migrate):
 *   npm run seed                 → bản chạy thử trên máy
 *   npm run seed -- --remote     → Cloudflare thật (KHÔNG dùng nếu định chuyển dữ liệu từ Cloud Run sang)
 *   thêm --admin-only            → chỉ tạo tài khoản quản trị đầu tiên, không thêm dữ liệu mẫu
 *  - Tài khoản admin đầu tiên (từ ADMIN_EMAIL/ADMIN_PASSWORD) nếu chưa có user nào
 *  - 11 hạng mục giải + biểu tượng, danh sách người đạt giải 2012–2025 (seed/laureates.json)
 *  - Chuyên mục, bài viết mẫu, thư viện ảnh mẫu (ảnh minh hoạ do AI tạo — thay bằng ảnh thật trong CMS)
 */
const fs = require('fs');
const path = require('path');
const { openForScript } = require('./lib/platform');

// Nạp trong main() sau khi openForScript() đã đặt biến môi trường
let db; let log; let auth; let mediaSvc; let mediaRepo; let slugify; let searchKey;

const ASSETS = path.join(__dirname, '..', 'seed', 'assets');

async function seedMedia(file, altText) {
  const full = path.join(ASSETS, file);
  if (!fs.existsSync(full)) return null;
  const existed = await mediaRepo.findBySourceRef('seed', file);
  if (existed) return existed.id;
  const m = await mediaSvc.store(fs.readFileSync(full), { originalName: file, source: 'seed', sourceRef: file, altText });
  return m.id;
}

const AWARDS = [
  ['Huy chương sáng tạo', 'award-medal.png'],
  ['Ấn kiếm Ngọc', 'award-sword-seal-jade.png'],
  ['Ấn kiếm vàng', 'award-sword-seal-gold.png'],
  ['Bút nghiên vàng', 'award-brush-inkstone.png'],
  ['Tinh kỳ vàng', 'award-flag.png'],
  ['Thanh kiếm vàng', 'award-sword.png'],
  ['Mũi tên vàng', 'award-arrow.png'],
  ['Chiến binh vàng', 'award-warrior.png'],
  ['Sản phẩm vàng', 'award-product.png'],
  ['Cây kèn vàng', 'award-trumpet.png'],
  ['Bàn tay vàng', 'award-hand.png'],
];

const CATEGORIES = [
  { name: 'Sự kiện 2026', slug: 'su-kien-2026', layout: 'news', description: 'Tin tức về Lễ trao giải Gấu Vàng 2026' },
  { name: 'Tin tức', slug: 'tin-tuc', layout: 'news', description: 'Tin bài về giải thưởng Gấu vàng MISA' },
  { name: 'Câu chuyện Gấu vàng', slug: 'cau-chuyen-gau-vang', layout: 'story', description: 'Hành trình và những người truyền cảm hứng' },
  { name: 'Văn nghệ Gấu vàng', slug: 'van-nghe-gau-vang', layout: 'video', description: 'Tiết mục văn nghệ, khoảnh khắc sân khấu' },
];

async function ensureAdmin() {
  const { n } = await db.one('SELECT COUNT(*) AS n FROM users');
  if (n > 0) return;
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    log.warn('Chưa có tài khoản nào và thiếu ADMIN_EMAIL/ADMIN_PASSWORD — bỏ qua tạo admin');
    return;
  }
  await auth.createUser({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, displayName: 'Quản trị viên', role: 'admin' });
  log.info('Đã tạo tài khoản quản trị đầu tiên');
}

async function ensureAwards() {
  const ids = {};
  let order = 1;
  for (const [name, icon] of AWARDS) {
    const slug = slugify(name);
    let row = await db.one('SELECT id, icon_media_id AS iconId FROM awards WHERE slug = ?', [slug]);
    const iconId = await seedMedia(icon, `Biểu tượng ${name}`);
    if (!row) {
      const r = await db.query('INSERT INTO awards (name, slug, icon_media_id, sort_order) VALUES (?,?,?,?)', [name, slug, iconId, order]);
      row = { id: r.insertId };
    } else if (!row.iconId && iconId) {
      await db.query('UPDATE awards SET icon_media_id = ? WHERE id = ?', [iconId, row.id]);
    }
    ids[name] = row.id;
    order++;
  }
  return ids;
}

async function ensureLaureates(awardIds) {
  const { n } = await db.one('SELECT COUNT(*) AS n FROM laureates');
  if (n > 0) return;
  const file = path.join(__dirname, '..', 'seed', 'laureates.json');
  const { laureates } = JSON.parse(fs.readFileSync(file, 'utf8'));
  const statements = laureates.map((l) => {
    let position = l.position || null;
    // 2012: cột "chức vụ" của giải Bàn tay vàng ghi tên người thân đạt giải
    if (l.award === 'Bàn tay vàng' && l.year === 2012 && position && !/\s-\s|nhân viên|trưởng/i.test(position)) position = `Người thân của ${position}`;
    return db.stmt('INSERT INTO laureates (year, award_id, full_name, position, unit, sort_order, search_text) VALUES (?,?,?,?,?,?,?)',
      [l.year, awardIds[l.award], l.fullName, position, l.unit || null, l.sortOrder, searchKey(l.fullName, l.unit, position)]);
  });
  await db.batch(statements);
  log.info('Đã nhập danh sách người đạt giải', { total: laureates.length });
}

async function ensureCategories() {
  const ids = {};
  let order = 1;
  for (const c of CATEGORIES) {
    let row = await db.one('SELECT id FROM categories WHERE slug = ?', [c.slug]);
    if (!row) {
      const r = await db.query('INSERT INTO categories (name, slug, description, layout, sort_order, is_visible, show_on_home) VALUES (?,?,?,?,?,1,1)', [c.name, c.slug, c.description, c.layout, order]);
      row = { id: r.insertId };
    }
    ids[c.slug] = row.id;
    order++;
  }
  return ids;
}

async function ensurePosts(catIds, awardIds) {
  const { n } = await db.one('SELECT COUNT(*) AS n FROM posts');
  if (n > 0) return;
  const posts = require('../seed/posts');
  const author = await db.one("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
  const now = Date.now();
  let i = 0;
  for (const p of posts.build({ awardNames: Object.keys(awardIds) })) {
    const coverId = p.cover ? await seedMedia(p.cover, p.title) : null;
    const publishedAt = new Date(now - i * 26 * 3600 * 1000);
    await db.query(
      `INSERT INTO posts (category_id, title, slug, excerpt, content_html, cover_media_id, status, is_featured, published_at, author_id, search_text)
       VALUES (?,?,?,?,?,?,'published',?,?,?,?)`,
      [catIds[p.category], p.title, slugify(p.title), p.excerpt, p.html, coverId, p.featured ? 1 : 0, publishedAt, author ? author.id : null, searchKey(p.title, p.excerpt)],
    );
    i++;
  }
  log.info('Đã tạo bài viết mẫu', { total: i });
}

async function ensureGallery() {
  const { n } = await db.one('SELECT COUNT(*) AS n FROM gallery_items');
  if (n > 0) return;
  const items = [
    ['news-ceremony.jpg', 2025, 'Toàn cảnh hội trường lễ trao giải'],
    ['news-trophy-hands.jpg', 2025, 'Khoảnh khắc nâng khiên Gấu vàng'],
    ['news-red-carpet.jpg', 2024, 'Thảm đỏ đêm vinh danh'],
    ['news-performance.jpg', 2024, 'Tiết mục văn nghệ mở màn'],
    ['news-team-celebrate.jpg', 2023, 'Niềm vui của đồng đội'],
    ['news-office.jpg', 2023, 'Những ngày làm việc miệt mài'],
    ['hero-stage.jpg', 2022, 'Sân khấu trước giờ G'],
  ];
  let order = 1;
  for (const [file, year, caption] of items) {
    const mid = await seedMedia(file, caption);
    if (!mid) continue;
    await db.query('INSERT INTO gallery_items (year, media_id, caption, sort_order, is_visible) VALUES (?,?,?,?,1)', [year, mid, `${caption} (ảnh minh hoạ)`, order++]);
  }
}

async function seed({ adminOnly = false } = {}) {
  db = require('../src/repositories/db');
  log = require('../src/common/logger');
  auth = require('../src/services/auth.service');
  mediaSvc = require('../src/services/media.service');
  mediaRepo = require('../src/repositories/media.repo');
  ({ slugify, searchKey } = require('../src/common/text'));
  await ensureAdmin();
  if (adminOnly) return;
  const awardIds = await ensureAwards();
  await ensureLaureates(awardIds);
  const catIds = await ensureCategories();
  await ensurePosts(catIds, awardIds);
  await ensureGallery();
  log.info('Seed hoàn tất');
}

if (require.main === module) {
  (async () => {
    const handle = await openForScript({ remote: process.argv.includes('--remote') });
    try { await seed({ adminOnly: process.argv.includes('--admin-only') }); } finally { await handle.dispose(); }
  })().catch((err) => { console.error('Seed thất bại:', err); process.exitCode = 1; });
}

module.exports = { seed };

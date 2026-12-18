'use strict';
/** API quản trị CMS — mọi route yêu cầu đăng nhập + header CSRF; quyền theo vai trò (admin/editor). */
const express = require('express');
const multer = require('multer');
const config = require('../config');
const posts = require('../services/post.service');
const catalog = require('../services/catalog.service');
const laureates = require('../services/laureate.service');
const mediaSvc = require('../services/media.service');
const events = require('../services/event.service');
const mediaRepo = require('../repositories/media.repo');
const storage = require('../storage');
const auth = require('../services/auth.service');
const users = require('../repositories/user.repo');
const { audit } = require('../repositories/misc.repo');
const { requireAuth, requireRole, requireCsrfHeader, auditTrail } = require('../middleware');
const userImport = require('../services/user-import.service');
const { userCreate, userUpdate } = require('../validators/user');
const { parse, z, id, optionalId, pageQuery, bool } = require('../common/validate');
const { badRequest } = require('../common/errors');
const { concurrencyLimit } = require('../common/concurrency');

const router = express.Router();
router.use(requireAuth, requireCsrfHeader);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.storage.maxUploadMb * 1024 * 1024, files: 10 },
});

// Upload và nhập Drive nén ảnh trong RAM: giới hạn số request chạy cùng lúc (xem common/concurrency.js)
const heavyMedia = concurrencyLimit({
  max: config.storage.uploadConcurrency,
  queueMax: config.storage.uploadQueueMax,
  waitMs: 60_000,
  message: 'Máy chủ đang xử lý nhiều file cùng lúc, vui lòng thử lại sau ít phút',
});

const idParam = (req) => parse(z.object({ id }), req.params).id;
const text = (max) => z.string().trim().max(max);
const created = (res, data) => { res.locals.createdId = data?.id; res.status(201).json({ data }); };

// ---------------- Tổng quan ----------------
router.get('/dashboard', async (req, res) => {
  const [p, cats, l, recent] = await Promise.all([
    posts.adminList({ page: 1, limit: 5 }),
    catalog.listCategories(),
    laureates.stats(),
    audit.recent(10),
  ]);
  res.json({ data: { postTotal: p.meta.total, recentPosts: p.data, categoryTotal: cats.length, laureates: l, recentActivity: recent } });
});

// ---------------- Chuyên mục ----------------
const categorySchema = z.object({
  name: text(120).min(1, 'Cần nhập tên chuyên mục'),
  slug: text(160).optional().default(''),
  description: text(500).optional().nullable(),
  parentId: optionalId,
  layout: z.enum(['news', 'video', 'story']).default('news'),
  sortOrder: z.coerce.number().int().min(-9999).max(9999).default(0),
  isVisible: bool,
  showOnHome: bool,
});
router.use('/categories', auditTrail('category'));
router.get('/categories', async (req, res) => res.json({ data: await catalog.listCategories() }));
router.post('/categories', async (req, res) => created(res, await catalog.saveCategory(0, parse(categorySchema, req.body))));
router.put('/categories/:id', async (req, res) => res.json({ data: await catalog.saveCategory(idParam(req), parse(categorySchema, req.body)) }));
router.delete('/categories/:id', async (req, res) => { await catalog.removeCategory(idParam(req)); res.status(204).end(); });

// ---------------- Bài viết ----------------
const postSchema = z.object({
  title: text(255).min(1, 'Cần nhập tiêu đề'),
  slug: text(190).optional().default(''),
  excerpt: text(600).optional().nullable(),
  contentHtml: z.string().max(2_000_000).optional().default(''),
  categoryId: optionalId,
  coverMediaId: optionalId,
  thumbnailMediaId: optionalId,
  videoUrl: z.union([z.string().trim().url('Link video không hợp lệ').max(500), z.literal(''), z.null()]).optional().transform((v) => v || null),
  status: z.enum(['draft', 'published']).default('draft'),
  isFeatured: bool,
  publishedAt: z.union([z.string().datetime({ offset: true }), z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/), z.literal(''), z.null()]).optional().transform((v) => v || null),
  attachmentIds: z.array(z.coerce.number().int().positive()).max(30).optional().default([]),
  relatedIds: z.array(z.coerce.number().int().positive()).max(6, 'Tối đa 6 tin liên quan').optional().default([]),
});
router.use('/posts', auditTrail('post'));
router.get('/posts', async (req, res) => {
  const q = parse(pageQuery.extend({ q: text(100).optional(), status: z.enum(['draft', 'published']).optional(), categoryId: z.coerce.number().int().positive().optional() }), req.query);
  res.json(await posts.adminList(q));
});
router.get('/posts/lookup', async (req, res) => {
  const q = parse(z.object({ link: text(1000).min(1, 'Cần dán link bài viết') }), req.query);
  res.json({ data: await posts.findByLink(q.link) });
});
router.get('/posts/:id', async (req, res) => res.json({ data: await posts.detail(idParam(req)) }));
router.post('/posts', async (req, res) => created(res, await posts.create(parse(postSchema, req.body), req.user.id)));
router.put('/posts/:id', async (req, res) => res.json({ data: await posts.update(idParam(req), parse(postSchema, req.body), req.user.id) }));
router.delete('/posts/:id', async (req, res) => { await posts.remove(idParam(req)); res.status(204).end(); });

// ---------------- Thư viện file / Google Drive ----------------
router.use('/media', auditTrail('media'));
router.get('/media', async (req, res) => {
  const q = parse(pageQuery.extend({ q: text(100).optional(), type: z.enum(['image', 'file']).optional(), limit: z.coerce.number().int().min(1).max(100).default(30) }), req.query);
  res.json(await mediaSvc.list(q));
});
router.post('/media', heavyMedia, upload.array('files', 10), async (req, res) => {
  if (!req.files?.length) throw badRequest('Chưa chọn file');
  res.status(201).json({ data: await mediaSvc.uploadMany(req.files, req.user.id) });
});
router.post('/media/import-drive', heavyMedia, async (req, res) => {
  const { url } = parse(z.object({ url: text(500).min(10, 'Cần dán link Google Drive') }), req.body);
  res.status(201).json({ data: await mediaSvc.importFromDrive(url, req.user.id) });
});
// Trả nội dung ảnh cùng domain CMS để công cụ cắt ảnh đọc được pixel (ảnh trên bucket khác domain sẽ bị trình duyệt chặn)
router.get('/media/:id/file', async (req, res) => {
  const m = await mediaRepo.findById(idParam(req));
  if (!m || !m.mimeType.startsWith('image/')) throw badRequest('Chỉ hỗ trợ file ảnh');
  const buf = await storage.read(m.storageKey);
  res.set({ 'Content-Type': m.mimeType, 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff' });
  res.send(buf);
});
router.delete('/media/:id', async (req, res) => { await mediaSvc.remove(idParam(req)); res.status(204).end(); });

// ---------------- Giải thưởng ----------------
const awardSchema = z.object({
  name: text(120).min(1, 'Cần nhập tên giải'),
  slug: text(160).optional().default(''),
  description: text(600).optional().nullable(),
  iconMediaId: optionalId,
  sortOrder: z.coerce.number().int().min(-9999).max(9999).default(0),
});
router.use('/awards', auditTrail('award'));
router.get('/awards', async (req, res) => res.json({ data: await catalog.listAwards() }));
router.post('/awards', async (req, res) => created(res, await catalog.saveAward(0, parse(awardSchema, req.body))));
router.put('/awards/:id', async (req, res) => res.json({ data: await catalog.saveAward(idParam(req), parse(awardSchema, req.body)) }));
router.delete('/awards/:id', async (req, res) => { await catalog.removeAward(idParam(req)); res.status(204).end(); });

// ---------------- Người đạt giải ----------------
const laureateSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  awardId: id,
  fullName: text(160).min(1, 'Cần nhập họ tên'),
  position: text(300).optional().nullable(),
  unit: text(300).optional().nullable(),
  photoMediaId: optionalId,
  quote: text(500).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).max(99999).default(0),
});
router.use('/laureates', auditTrail('laureate'));
router.get('/laureates', async (req, res) => {
  const q = parse(pageQuery.extend({ year: z.coerce.number().int().optional(), awardId: z.coerce.number().int().positive().optional(), q: text(100).optional(), limit: z.coerce.number().int().min(1).max(100).default(30) }), req.query);
  res.json(await laureates.list(q));
});
router.get('/laureates/years', async (req, res) => res.json({ data: await laureates.years() }));
router.post('/laureates', async (req, res) => created(res, await laureates.create(parse(laureateSchema, req.body))));
router.put('/laureates/:id', async (req, res) => res.json({ data: await laureates.update(idParam(req), parse(laureateSchema, req.body)) }));
router.delete('/laureates/:id', async (req, res) => { await laureates.remove(idParam(req)); res.status(204).end(); });

// ---------------- Thư viện ảnh ----------------
const gallerySchema = z.object({
  year: z.union([z.coerce.number().int().min(2000).max(2100), z.null()]).optional(),
  mediaId: id,
  caption: text(300).optional().nullable(),
  sortOrder: z.coerce.number().int().min(-9999).max(9999).default(0),
  isVisible: bool,
});
router.use('/gallery', auditTrail('gallery'));
router.get('/gallery', async (req, res) => res.json({ data: await catalog.listGallery({}) }));
// Thêm nhiều ảnh vào album 1 năm trong 1 lần (ảnh vừa tải lên hoặc chọn từ thư viện)
router.post('/gallery/batch', async (req, res) => {
  const b = parse(z.object({
    year: z.coerce.number().int().min(2000).max(2100),
    items: z.array(z.object({ mediaId: id, caption: text(300).optional().nullable() })).min(1).max(100),
  }), req.body);
  res.status(201).json({ data: await catalog.addGalleryBatch(b.year, b.items) });
});
router.post('/gallery', async (req, res) => created(res, await catalog.saveGallery(0, parse(gallerySchema, req.body))));
router.put('/gallery/:id', async (req, res) => res.json({ data: await catalog.saveGallery(idParam(req), parse(gallerySchema, req.body)) }));
router.delete('/gallery/:id', async (req, res) => { await catalog.removeGallery(idParam(req)); res.status(204).end(); });

// ---------------- Địa điểm lễ trao giải (slide banner + đếm ngược) ----------------
const locationSchema = z.object({
  name: text(120).min(1, 'Cần nhập tên địa điểm'),
  venue: text(255).optional().nullable(),
  address: text(255).optional().nullable(),
  eventAt: z.string().datetime({ offset: true, message: 'Cần chọn ngày giờ tổ chức' }),
  bannerMediaId: optionalId,
  sortOrder: z.coerce.number().int().min(-9999).max(9999).default(0),
  isVisible: bool,
});
router.use('/locations', auditTrail('location'));
router.get('/locations', async (req, res) => res.json({ data: await events.listLocations() }));
router.post('/locations', async (req, res) => created(res, await events.saveLocation(0, parse(locationSchema, req.body))));
router.put('/locations/:id', async (req, res) => res.json({ data: await events.saveLocation(idParam(req), parse(locationSchema, req.body)) }));
router.delete('/locations/:id', async (req, res) => { await events.removeLocation(idParam(req)); res.status(204).end(); });

// ---------------- Văn nghệ (video YouTube / Vimeo) ----------------
const performanceSchema = z.object({
  title: text(255).optional().default(''),
  videoUrl: z.string().trim().url('Link video không hợp lệ').max(500),
  thumbnailMediaId: optionalId,
  year: z.union([z.coerce.number().int().min(2000).max(2100), z.literal(''), z.null()]).optional().transform((v) => (v === '' ? null : v ?? null)),
  sortOrder: z.coerce.number().int().min(-9999).max(9999).default(0),
  isVisible: bool,
});
router.use('/performances', auditTrail('performance'));
router.get('/performances', async (req, res) => res.json({ data: await events.listPerformances() }));
router.post('/performances', async (req, res) => created(res, await events.savePerformance(0, parse(performanceSchema, req.body))));
router.put('/performances/:id', async (req, res) => res.json({ data: await events.savePerformance(idParam(req), parse(performanceSchema, req.body)) }));
router.delete('/performances/:id', async (req, res) => { await events.removePerformance(idParam(req)); res.status(204).end(); });

// ---------------- Cài đặt site (chỉ admin) ----------------
router.get('/settings', async (req, res) => res.json({ data: await catalog.getSettings() }));
router.put('/settings', requireRole('admin'), auditTrail('settings'), async (req, res) => {
  const body = parse(z.record(z.string().max(80), z.union([z.string().max(5000), z.number(), z.null()])), req.body);
  res.json({ data: await catalog.saveSettings(body) });
});

// ---------------- Người dùng (chỉ admin) ----------------
router.use('/users', requireRole('admin'), auditTrail('user'));
router.get('/users', async (req, res) => res.json({ data: await users.list() }));
router.post('/users', async (req, res) => created(res, await auth.createUser(parse(userCreate, req.body))));
// Import danh sách tài khoản từ Excel: tải file mẫu → xem trước (không ghi) → tạo
const xlsxUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const importFile = (req) => {
  if (!req.file) throw badRequest('Chưa chọn file Excel');
  if (!/\.xlsx$/i.test(req.file.originalname || '')) throw badRequest('Chỉ nhận file Excel .xlsx (file .xls cũ hãy mở bằng Excel rồi Lưu thành .xlsx)');
  return req.file.buffer;
};
router.get('/users/import-template', (req, res) => {
  res.set({ 'Content-Type': XLSX_MIME, 'Content-Disposition': 'attachment; filename="mau-import-tai-khoan.xlsx"', 'Cache-Control': 'no-store' });
  res.send(userImport.template());
});
router.post('/users/import/preview', xlsxUpload.single('file'), async (req, res) => {
  res.locals.skipAudit = true; // chỉ kiểm tra, không thay đổi dữ liệu
  res.json({ data: await userImport.preview(importFile(req)) });
});
router.post('/users/import', xlsxUpload.single('file'), async (req, res) => {
  res.json({ data: await userImport.run(importFile(req)) });
});
router.put('/users/:id', async (req, res) => res.json({ data: await auth.updateUser(req.user.id, idParam(req), parse(userUpdate, req.body)) }));

module.exports = router;

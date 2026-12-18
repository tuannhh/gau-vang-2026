'use strict';
const db = require('../repositories/db');
const posts = require('../repositories/post.repo');
const categories = require('../repositories/category.repo');
const mediaRepo = require('../repositories/media.repo');
const mediaService = require('./media.service');
const storage = require('../storage');
const { cleanHtml, slugify, toEmbedUrl } = require('../common/text');
const { paged, offsetOf } = require('../common/pagination');
const { notFound, badRequest } = require('../common/errors');

/** Đường dẫn công khai của bài: /<slug chuyên mục>/<slug bài>; bài chưa phân loại nằm dưới /tin-tuc. */
function postPath(categorySlug, slug) {
  return `/${categorySlug || 'tin-tuc'}/${slug}`;
}

function toListDto(p) {
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    path: postPath(p.categorySlug, p.slug),
    authorName: p.authorName || null,
    excerpt: p.excerpt,
    status: p.status,
    isFeatured: !!p.isFeatured,
    publishedAt: p.publishedAt,
    updatedAt: p.updatedAt,
    viewCount: p.viewCount,
    videoUrl: p.videoUrl,
    videoEmbedUrl: toEmbedUrl(p.videoUrl),
    category: p.categoryId ? { id: p.categoryId, name: p.categoryName, slug: p.categorySlug, layout: p.categoryLayout } : null,
    // Ảnh đầu bài (không bắt buộc, hiện vừa chiều ngang bài)
    cover: p.coverKey ? { url: storage.publicUrl(p.coverKey), alt: p.coverAlt || p.title, width: p.coverWidth, height: p.coverHeight } : null,
    // Thumbnail ở danh sách tin + ảnh chia sẻ Facebook; chưa chọn thì dùng tạm ảnh đầu bài
    thumbnail: p.thumbKey
      ? { url: storage.publicUrl(p.thumbKey), alt: p.thumbAlt || p.title, width: p.thumbWidth, height: p.thumbHeight }
      : (p.coverKey ? { url: storage.publicUrl(p.coverKey), alt: p.coverAlt || p.title, width: p.coverWidth, height: p.coverHeight } : null),
  };
}

async function uniqueSlug(base, exceptId) {
  const root = slugify(base) || 'bai-viet';
  let slug = root;
  for (let i = 2; await posts.slugExists(slug, exceptId); i++) slug = `${root}-${i}`;
  return slug;
}

async function normalizeInput(input, exceptId = 0, userId = null) {
  if (input.categoryId && !(await categories.findById(input.categoryId))) throw badRequest('Chuyên mục không tồn tại');
  for (const [key, label] of [['coverMediaId', 'Ảnh đầu bài'], ['thumbnailMediaId', 'Ảnh thumbnail']]) {
    if (!input[key]) continue;
    const m = await mediaRepo.findById(input[key]);
    if (!m || !m.mimeType.startsWith('image/')) throw badRequest(`${label} không hợp lệ`);
  }
  if (input.videoUrl && !toEmbedUrl(input.videoUrl)) throw badRequest('Link video chỉ hỗ trợ YouTube hoặc Google Drive');
  const slug = input.slug ? await uniqueSlug(input.slug, exceptId) : await uniqueSlug(input.title, exceptId);
  let publishedAt = input.publishedAt ? new Date(input.publishedAt) : null;
  if (input.status === 'published' && !publishedAt) publishedAt = new Date();
  // Cột DATETIME làm tròn mili-giây lên giây kế tiếp → bài vừa đăng có thể "ở tương lai" vài trăm ms.
  if (publishedAt) publishedAt.setMilliseconds(0);
  // Lọc HTML rồi tải ảnh đang nằm ở trang ngoài về máy chủ (được nén như ảnh tải lên)
  const localized = await mediaService.localizeImages(cleanHtml(input.contentHtml), userId);
  return { ...input, slug, contentHtml: localized.html, publishedAt, imageReport: { localized: localized.done, failed: localized.failed } };
}

/** Chuẩn hoá + kiểm tra file đính kèm TRƯỚC khi ghi bài (dữ liệu sai không được làm bài lưu dở). */
async function checkAttachments(ids = []) {
  const unique = [...new Set(ids)].slice(0, 30);
  for (const mid of unique) if (!(await mediaRepo.findById(mid))) throw badRequest(`File đính kèm #${mid} không tồn tại`);
  return unique;
}

// Key file trong kho (storage/index.js buildKey): uploads/YYYY/MM/<32 hex>.<đuôi>
const MEDIA_KEY_RE = /uploads\/\d{4}\/\d{2}\/[0-9a-f]{32}\.[a-z0-9]{2,5}/g;

/**
 * Câu đầu tiên của transaction lưu bài: khoá chia sẻ mọi file bài dùng (ảnh bìa, thumbnail, đính kèm, ảnh trong
 * nội dung) rồi kiểm tra lại chúng còn tồn tại. Xoá file chạy cùng lúc phải chờ (→ 409), hoặc đã xoá xong (→ 400 ở đây).
 * Key đã có sẵn trong nội dung HIỆN HÀNH của bài mà không còn bản ghi (ảnh vỡ từ trước) thì cho qua để vẫn sửa được bài.
 * Nội dung hiện hành phải đọc trong chính transaction này (khoá dòng bài): nội dung đọc từ trước có thể đã cũ —
 * người khác vừa gỡ ảnh X khỏi bài rồi xoá X, dùng bản cũ sẽ ghi lại URL ảnh đã mất.
 */
async function lockReferencedMedia(tx, data, attachmentIds, postId = 0) {
  const ids = [...new Set([data.coverMediaId, data.thumbnailMediaId, ...attachmentIds].filter(Boolean))];
  const keys = [...new Set(String(data.contentHtml || '').match(MEDIA_KEY_RE) || [])];
  const rows = await mediaRepo.lockForUse(tx, ids, keys);
  const haveIds = new Set(rows.map((r) => r.id));
  const haveKeys = new Set(rows.map((r) => r.storageKey));
  if (ids.some((i) => !haveIds.has(i))) throw badRequest('Ảnh đầu bài, thumbnail hoặc file đính kèm vừa bị xoá khỏi thư viện. Hãy chọn lại rồi lưu.');
  let currentHtml = '';
  if (postId) {
    const current = await posts.lockContent(tx, postId);
    if (!current) throw notFound('Không tìm thấy bài viết');
    currentHtml = String(current.contentHtml || '');
  }
  if (keys.some((k) => !haveKeys.has(k) && !currentHtml.includes(k))) {
    throw badRequest('Có ảnh trong nội dung vừa bị xoá khỏi thư viện. Hãy chèn lại ảnh rồi lưu.');
  }
}

const MAX_RELATED = 6;

/** Chuẩn hoá tin liên quan theo thứ tự người đăng chọn: bỏ trùng, bỏ chính bài này, kiểm tra bài tồn tại.
 *  Gọi TRƯỚC khi ghi bài để dữ liệu sai không làm bài được lưu dở. */
async function checkRelated(postId, ids = []) {
  const unique = [...new Set(ids)].filter((rid) => rid !== postId).slice(0, MAX_RELATED);
  for (const rid of unique) if (!(await posts.findById(rid))) throw badRequest(`Bài liên quan #${rid} không tồn tại`);
  return unique;
}

async function detail(id) {
  const p = await posts.findById(id);
  if (!p) throw notFound('Không tìm thấy bài viết');
  const files = await posts.attachments(id);
  const related = await posts.relatedForAdmin(id);
  return {
    ...toListDto(p), contentHtml: p.contentHtml, coverMediaId: p.coverMediaId, thumbnailMediaId: p.thumbnailMediaId,
    attachments: files.map((f) => ({ ...f, url: storage.publicUrl(f.storageKey) })),
    relatedPosts: related.map((r) => ({ id: r.id, title: r.title, status: r.status, path: postPath(r.categorySlug, r.slug) })),
  };
}

/**
 * Gắn width/height thật (từ thư viện file) cho ảnh trong nội dung bài: trình duyệt giữ chỗ đúng tỉ lệ (không giật trang),
 * FE biết ảnh gốc lớn hơn khung hiển thị để cho bấm phóng to và chọn cỡ ảnh nén phù hợp.
 */
async function withImageSizes(html) {
  const base = storage.publicBase();
  const tags = [...String(html || '').matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const keyOf = (tag) => {
    const src = (tag.match(/\ssrc="([^"]+)"/i) || [])[1] || '';
    return src.startsWith(base) ? src.slice(base.length) : null;
  };
  const keys = [...new Set(tags.map(keyOf).filter(Boolean))].slice(0, 200);
  if (!keys.length) return html;
  const dims = new Map((await mediaRepo.dimsByKeys(keys)).map((d) => [d.storageKey, d]));
  let out = html;
  for (const tag of new Set(tags)) {
    const d = dims.get(keyOf(tag));
    if (!d || !d.width || !d.height || /\swidth=/i.test(tag)) continue;
    out = out.split(tag).join(tag.replace(/^<img\b/i, `<img width="${d.width}" height="${d.height}"`));
  }
  return out;
}

/** Lấy slug bài từ link dán vào (đầy đủ hoặc chỉ đường dẫn): đoạn cuối của path, bỏ ?query và #hash. */
function slugFromLink(link) {
  let path = String(link || '').trim();
  try { path = new URL(path, 'http://x').pathname; } catch { return null; }
  const last = decodeURIComponent(path).split('/').filter(Boolean).pop() || '';
  return /^[a-z0-9-]{1,190}$/.test(last) ? last : null;
}

module.exports = {
  toListDto,
  /** CMS: tìm bài theo link (dùng cho ô chọn tin liên quan) — mọi trạng thái, kể cả nháp. */
  async findByLink(link) {
    const slug = slugFromLink(link);
    if (!slug) throw badRequest('Link bài viết không hợp lệ');
    const p = await posts.findBySlug(slug);
    if (!p) throw notFound('Không tìm thấy bài viết theo link này');
    return toListDto(p);
  },
  postPath,
  async adminList({ q, status, categoryId, page, limit }) {
    const { rows, total } = await posts.listPlain({ q, status, categoryId }, { limit, offset: offsetOf(page, limit), sort: 'updated' });
    return paged(rows.map(toListDto), total, page, limit);
  },
  detail,
  async create(input, userId) {
    const related = await checkRelated(0, input.relatedIds);
    const attachments = await checkAttachments(input.attachmentIds);
    const data = await normalizeInput(input, 0, userId);
    // Bài + đính kèm + tin liên quan: cùng commit hoặc cùng rollback
    const id = await db.withTransaction(async (tx) => {
      await lockReferencedMedia(tx, data, attachments);
      const newId = await posts.create({ ...data, authorId: userId }, tx);
      await posts.replaceAttachments(tx, newId, attachments);
      await posts.replaceRelated(tx, newId, related);
      return newId;
    });
    return { ...(await detail(id)), imageReport: data.imageReport };
  },
  async update(id, input, userId = null) {
    if (!(await posts.findById(id))) throw notFound('Không tìm thấy bài viết');
    const related = await checkRelated(id, input.relatedIds);
    const attachments = await checkAttachments(input.attachmentIds);
    const data = await normalizeInput(input, id, userId);
    await db.withTransaction(async (tx) => {
      await lockReferencedMedia(tx, data, attachments, id);
      await posts.update(id, data, tx);
      await posts.replaceAttachments(tx, id, attachments);
      await posts.replaceRelated(tx, id, related);
    });
    return { ...(await detail(id)), imageReport: data.imageReport };
  },
  async remove(id) {
    if (!(await posts.findById(id))) throw notFound('Không tìm thấy bài viết');
    await posts.remove(id);
  },

  // ---- Public ----
  async publicList({ categorySlug, featured, q, page, limit, excludeId }) {
    let categoryIds;
    if (categorySlug) {
      const cat = await categories.findBySlug(categorySlug);
      if (!cat || !cat.isVisible) throw notFound('Không tìm thấy chuyên mục');
      const children = (await categories.list({ visibleOnly: true })).filter((c) => c.parentId === cat.id).map((c) => c.id);
      categoryIds = [cat.id, ...children];
    }
    const { rows, total } = await posts.list({ publicOnly: true, categoryIds, featured, q, excludeId }, { limit, offset: offsetOf(page, limit) });
    return paged(rows.map(toListDto), total, page, limit);
  },
  async publicDetail(slug) {
    const p = await posts.findPublicBySlug(slug);
    if (!p) throw notFound('Không tìm thấy bài viết');
    posts.incrementView(p.id).catch(() => {});
    const files = await posts.attachments(p.id);
    // "Đọc tiếp": ưu tiên tin người đăng chọn; bài chưa chọn thì lấy tin mới nhất cùng chuyên mục
    const picked = await posts.relatedPublic(p.id);
    const related = picked.length
      ? picked
      : (await posts.list({ publicOnly: true, categoryId: p.categoryId || undefined, excludeId: p.id }, { limit: 4, offset: 0 })).rows;
    return {
      ...toListDto(p),
      contentHtml: await withImageSizes(p.contentHtml),
      attachments: files.map((f) => ({ id: f.id, name: f.originalName, mimeType: f.mimeType, sizeBytes: f.sizeBytes, url: storage.publicUrl(f.storageKey) })),
      related: related.map(toListDto),
    };
  },
};

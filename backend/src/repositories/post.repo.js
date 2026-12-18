'use strict';
const db = require('./db');

const LIST_COLS = `p.id, p.title, p.slug, p.excerpt, p.status, p.is_featured AS isFeatured, p.published_at AS publishedAt,
  p.video_url AS videoUrl, p.view_count AS viewCount, p.updated_at AS updatedAt,
  c.id AS categoryId, c.name AS categoryName, c.slug AS categorySlug, c.layout AS categoryLayout,
  m.storage_key AS coverKey, m.alt_text AS coverAlt, m.width AS coverWidth, m.height AS coverHeight,
  t.storage_key AS thumbKey, t.alt_text AS thumbAlt, t.width AS thumbWidth, t.height AS thumbHeight,
  u.display_name AS authorName`;

const FROM = `FROM posts p
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN media m ON m.id = p.cover_media_id
  LEFT JOIN media t ON t.id = p.thumbnail_media_id
  LEFT JOIN users u ON u.id = p.author_id`;

const PUBLIC_WHERE = "p.status = 'published' AND p.published_at <= UTC_TIMESTAMP() AND (c.id IS NULL OR c.is_visible = 1)";

/** Danh sách cột được phép sắp xếp (allowlist, không nhận tên cột tuỳ ý từ client) */
const SORTS = { newest: 'p.published_at DESC, p.id DESC', updated: 'p.updated_at DESC', popular: 'p.view_count DESC, p.id DESC' };

function buildWhere({ publicOnly, categoryId, categoryIds, status, featured, q, excludeId }) {
  const where = [];
  const params = [];
  if (publicOnly) where.push(PUBLIC_WHERE);
  if (status) { where.push('p.status = ?'); params.push(status); }
  if (categoryId) { where.push('p.category_id = ?'); params.push(categoryId); }
  if (categoryIds && categoryIds.length) { where.push(`p.category_id IN (${categoryIds.map(() => '?').join(',')})`); params.push(...categoryIds); }
  if (featured) where.push('p.is_featured = 1');
  if (q) { where.push('(p.title LIKE ? OR p.excerpt LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  if (excludeId) { where.push('p.id <> ?'); params.push(excludeId); }
  return { w: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

module.exports = {
  list: async (filter, { limit, offset, sort = 'newest' }) => {
    const { w, params } = buildWhere(filter);
    const orderBy = SORTS[sort] || SORTS.newest;
    const rows = await db.queryRaw(`SELECT ${LIST_COLS} ${FROM} ${w} ORDER BY p.is_featured DESC, ${orderBy} LIMIT ? OFFSET ?`, [...params, limit, offset]);
    const { n } = await db.one(`SELECT COUNT(*) AS n ${FROM} ${w}`, params);
    return { rows, total: n };
  },
  listPlain: async (filter, { limit, offset, sort = 'newest' }) => {
    const { w, params } = buildWhere(filter);
    const rows = await db.queryRaw(`SELECT ${LIST_COLS} ${FROM} ${w} ORDER BY ${SORTS[sort] || SORTS.newest} LIMIT ? OFFSET ?`, [...params, limit, offset]);
    const { n } = await db.one(`SELECT COUNT(*) AS n ${FROM} ${w}`, params);
    return { rows, total: n };
  },
  findById: (id) => db.one(`SELECT ${LIST_COLS}, p.content_html AS contentHtml, p.cover_media_id AS coverMediaId, p.thumbnail_media_id AS thumbnailMediaId ${FROM} WHERE p.id = ?`, [id]),
  findBySlug: (slug) => db.one(`SELECT ${LIST_COLS} ${FROM} WHERE p.slug = ?`, [slug]),
  findPublicBySlug: (slug) =>
    db.one(
      `SELECT ${LIST_COLS}, p.content_html AS contentHtml ${FROM}
       WHERE p.slug = ? AND p.status = 'published' AND p.published_at <= UTC_TIMESTAMP() AND (c.id IS NULL OR c.is_visible = 1)`,
      [slug],
    ),
  slugExists: async (slug, exceptId = 0) => !!(await db.one('SELECT id FROM posts WHERE slug = ? AND id <> ?', [slug, exceptId])),
  create: async (p, q = db) => {
    const r = await q.query(
      `INSERT INTO posts (category_id, title, slug, excerpt, content_html, cover_media_id, thumbnail_media_id, video_url, status, is_featured, published_at, author_id)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [p.categoryId ?? null, p.title, p.slug, p.excerpt ?? null, p.contentHtml, p.coverMediaId ?? null, p.thumbnailMediaId ?? null, p.videoUrl ?? null, p.status, p.isFeatured ? 1 : 0, p.publishedAt, p.authorId ?? null],
    );
    return r.insertId;
  },
  /** Đọc nội dung hiện hành của bài và khoá dòng bài đến hết transaction lưu (gọi SAU khi đã khoá file — thứ tự media → bài). */
  lockContent: async (tx, id) => (await tx.query('SELECT content_html AS contentHtml FROM posts WHERE id = ? FOR UPDATE', [id]))[0] || null,
  update: (id, p, q = db) =>
    q.query(
      `UPDATE posts SET category_id=?, title=?, slug=?, excerpt=?, content_html=?, cover_media_id=?, thumbnail_media_id=?, video_url=?, status=?, is_featured=?, published_at=? WHERE id=?`,
      [p.categoryId ?? null, p.title, p.slug, p.excerpt ?? null, p.contentHtml, p.coverMediaId ?? null, p.thumbnailMediaId ?? null, p.videoUrl ?? null, p.status, p.isFeatured ? 1 : 0, p.publishedAt, id],
    ),
  remove: (id) => db.query('DELETE FROM posts WHERE id = ?', [id]),
  incrementView: (id) => db.query('UPDATE posts SET view_count = view_count + 1 WHERE id = ?', [id]),
  attachments: (postId) =>
    db.query(
      `SELECT m.id, m.storage_key AS storageKey, m.original_name AS originalName, m.mime_type AS mimeType, m.size_bytes AS sizeBytes
       FROM post_attachments pa JOIN media m ON m.id = pa.media_id WHERE pa.post_id = ? ORDER BY pa.sort_order, m.id`,
      [postId],
    ),
  /** Tin liên quan người đăng đã chọn (CMS): cả bài nháp, để người soạn thấy đủ. */
  relatedForAdmin: (postId) =>
    db.query(
      `SELECT p.id, p.title, p.slug, p.status, c.slug AS categorySlug
       FROM post_related pr JOIN posts p ON p.id = pr.related_post_id LEFT JOIN categories c ON c.id = p.category_id
       WHERE pr.post_id = ? ORDER BY pr.sort_order, p.id`,
      [postId],
    ),
  /** Tin liên quan cho trang công khai: chỉ bài đã xuất bản, đúng thứ tự người đăng sắp. */
  relatedPublic: (postId) =>
    db.queryRaw(
      `SELECT ${LIST_COLS} ${FROM} JOIN post_related pr ON pr.related_post_id = p.id
       WHERE pr.post_id = ? AND ${PUBLIC_WHERE} ORDER BY pr.sort_order, p.id`,
      [postId],
    ),
  /** Thay toàn bộ tin liên quan — chạy trong transaction của lần lưu bài (tx do service truyền vào). */
  replaceRelated: async (tx, postId, ids) => {
    await tx.query('DELETE FROM post_related WHERE post_id = ?', [postId]);
    let i = 0;
    for (const rid of ids) {
      await tx.query('INSERT INTO post_related (post_id, related_post_id, sort_order) VALUES (?,?,?)', [postId, rid, i++]);
    }
  },
  /** Thay toàn bộ file đính kèm — chạy trong transaction của lần lưu bài. */
  replaceAttachments: async (tx, postId, mediaIds) => {
    await tx.query('DELETE FROM post_attachments WHERE post_id = ?', [postId]);
    let i = 0;
    for (const mid of mediaIds) {
      await tx.query('INSERT INTO post_attachments (post_id, media_id, sort_order) VALUES (?,?,?)', [postId, mid, i++]);
    }
  },
};

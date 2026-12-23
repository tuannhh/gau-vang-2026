'use strict';
const db = require('./db');
const { searchKey } = require('../common/text');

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

const PUBLIC_WHERE = `p.status = 'published' AND p.published_at <= ${db.NOW} AND (c.id IS NULL OR c.is_visible = 1)`;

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
  if (q) { where.push('instr(p.search_text, ?) > 0'); params.push(searchKey(q)); }
  if (excludeId) { where.push('p.id <> ?'); params.push(excludeId); }
  return { w: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

module.exports = {
  list: async (filter, { limit, offset, sort = 'newest' }) => {
    const { w, params } = buildWhere(filter);
    const orderBy = SORTS[sort] || SORTS.newest;
    const rows = await db.query(`SELECT ${LIST_COLS} ${FROM} ${w} ORDER BY p.is_featured DESC, ${orderBy} LIMIT ? OFFSET ?`, [...params, limit, offset]);
    const { n } = await db.one(`SELECT COUNT(*) AS n ${FROM} ${w}`, params);
    return { rows, total: n };
  },
  listPlain: async (filter, { limit, offset, sort = 'newest' }) => {
    const { w, params } = buildWhere(filter);
    const rows = await db.query(`SELECT ${LIST_COLS} ${FROM} ${w} ORDER BY ${SORTS[sort] || SORTS.newest} LIMIT ? OFFSET ?`, [...params, limit, offset]);
    const { n } = await db.one(`SELECT COUNT(*) AS n ${FROM} ${w}`, params);
    return { rows, total: n };
  },
  findById: (id) => db.one(`SELECT ${LIST_COLS}, p.content_html AS contentHtml, p.cover_media_id AS coverMediaId, p.thumbnail_media_id AS thumbnailMediaId ${FROM} WHERE p.id = ?`, [id]),
  findBySlug: (slug) => db.one(`SELECT ${LIST_COLS} ${FROM} WHERE p.slug = ?`, [slug]),
  findPublicBySlug: (slug) =>
    db.one(
      `SELECT ${LIST_COLS}, p.content_html AS contentHtml ${FROM}
       WHERE p.slug = ? AND ${PUBLIC_WHERE}`,
      [slug],
    ),
  slugExists: async (slug, exceptId = 0) => !!(await db.one('SELECT id FROM posts WHERE slug = ? AND id <> ?', [slug, exceptId])),
  /**
   * Lưu bài (id = 0: tạo mới) cùng file đính kèm và tin liên quan trong 1 lô: cùng ghi hoặc không ghi gì.
   * Chốt đầu lô kiểm tra lại ngay lúc ghi, để xoá file chạy cùng lúc không tạo ra bài có ảnh vỡ:
   *  - media_missing: ảnh bìa, thumbnail hoặc file đính kèm không còn bản ghi.
   *  - media_key_missing: ảnh chèn trong nội dung không còn bản ghi. Key đã có sẵn trong nội dung HIỆN HÀNH của bài
   *    (ảnh vỡ từ trước) thì cho qua để vẫn sửa được bài. Nội dung hiện hành đọc ngay trong lô nên không thể cũ.
   *  - post_missing: bài vừa bị xoá.
   */
  save: async (id, p, { attachmentIds, relatedIds, mediaIds, mediaKeys }) => {
    const ids = JSON.stringify(mediaIds);
    const statements = [
      db.guard('media_missing', 'NOT EXISTS (SELECT 1 FROM json_each(?) j WHERE NOT EXISTS (SELECT 1 FROM media WHERE id = j.value))', [ids]),
    ];
    if (id) statements.push(db.guard('post_missing', 'EXISTS (SELECT 1 FROM posts WHERE id = ?)', [id]));
    statements.push(db.guard(
      'media_key_missing',
      `NOT EXISTS (SELECT 1 FROM json_each(?) j WHERE NOT EXISTS (SELECT 1 FROM media WHERE storage_key = j.value)
        AND instr(COALESCE((SELECT content_html FROM posts WHERE id = ?), ''), j.value) = 0)`,
      [JSON.stringify(mediaKeys), id],
    ));
    const values = [p.categoryId ?? null, p.title, p.slug, p.excerpt ?? null, p.contentHtml, p.coverMediaId ?? null, p.thumbnailMediaId ?? null,
      p.videoUrl ?? null, p.status, p.isFeatured ? 1 : 0, p.publishedAt, searchKey(p.title, p.excerpt)];
    statements.push(id
      ? db.stmt(`UPDATE posts SET category_id=?, title=?, slug=?, excerpt=?, content_html=?, cover_media_id=?, thumbnail_media_id=?, video_url=?,
          status=?, is_featured=?, published_at=?, search_text=?, updated_at=${db.NOW} WHERE id=? RETURNING id`, [...values, id])
      : db.stmt(`INSERT INTO posts (category_id, title, slug, excerpt, content_html, cover_media_id, thumbnail_media_id, video_url,
          status, is_featured, published_at, search_text, author_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`, [...values, p.authorId ?? null]));
    const writeIndex = statements.length - 1;
    // Slug là duy nhất → tìm lại id của bài vừa ghi trong cùng lô (id bài mới chưa biết khi dựng câu lệnh)
    const postId = '(SELECT id FROM posts WHERE slug = ?)';
    statements.push(
      db.stmt(`DELETE FROM post_attachments WHERE post_id = ${postId}`, [p.slug]),
      db.stmt(`INSERT INTO post_attachments (post_id, media_id, sort_order) SELECT ${postId}, value, key FROM json_each(?)`, [p.slug, JSON.stringify(attachmentIds)]),
      db.stmt(`DELETE FROM post_related WHERE post_id = ${postId}`, [p.slug]),
      db.stmt(`INSERT INTO post_related (post_id, related_post_id, sort_order) SELECT ${postId}, value, key FROM json_each(?)`, [p.slug, JSON.stringify(relatedIds)]),
    );
    return (await db.batch(statements))[writeIndex][0].id;
  },
  remove: (id) => db.query('DELETE FROM posts WHERE id = ?', [id]),
  incrementView: (id) => db.query(`UPDATE posts SET view_count = view_count + 1, updated_at = ${db.NOW} WHERE id = ?`, [id]),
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
    db.query(
      `SELECT ${LIST_COLS} ${FROM} JOIN post_related pr ON pr.related_post_id = p.id
       WHERE pr.post_id = ? AND ${PUBLIC_WHERE} ORDER BY pr.sort_order, p.id`,
      [postId],
    ),
};

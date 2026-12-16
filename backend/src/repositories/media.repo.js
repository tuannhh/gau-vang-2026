'use strict';
const db = require('./db');

const COLS = `id, storage_key AS storageKey, original_name AS originalName, mime_type AS mimeType, size_bytes AS sizeBytes,
  width, height, alt_text AS altText, source, source_ref AS sourceRef, created_at AS createdAt`;

module.exports = {
  create: async (m, q = db) => {
    const r = await q.query(
      `INSERT INTO media (storage_key, original_name, mime_type, size_bytes, width, height, alt_text, source, source_ref, uploaded_by)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [m.storageKey, m.originalName, m.mimeType, m.sizeBytes, m.width ?? null, m.height ?? null, m.altText ?? null, m.source, m.sourceRef ?? null, m.uploadedBy ?? null],
    );
    return r.insertId;
  },
  findById: (id) => db.one(`SELECT ${COLS} FROM media WHERE id = ?`, [id]),
  findByIds: (ids, q = db) => (ids.length
    ? q.query(`SELECT ${COLS} FROM media WHERE id IN (${ids.map(() => '?').join(',')})`, ids)
    : Promise.resolve([])),
  /** Trong danh sách key, key nào đang có bản ghi (để chỉ dọn object thật sự mồ côi) */
  existingKeys: async (keys) => (keys.length
    ? (await db.query(`SELECT storage_key AS k FROM media WHERE storage_key IN (${keys.map(() => '?').join(',')})`, keys)).map((r) => r.k)
    : []),
  /** Kích thước ảnh theo danh sách storage key (gắn width/height cho ảnh trong nội dung bài) */
  dimsByKeys: (keys) => (keys.length
    ? db.query(`SELECT storage_key AS storageKey, width, height FROM media WHERE storage_key IN (${keys.map(() => '?').join(',')})`, keys)
    : Promise.resolve([])),
  findBySourceRef: (source, ref) => db.one(`SELECT ${COLS} FROM media WHERE source = ? AND source_ref = ? LIMIT 1`, [source, ref]),
  list: async ({ q, type, limit, offset }) => {
    const where = [];
    const params = [];
    if (q) { where.push('original_name LIKE ?'); params.push(`%${q}%`); }
    if (type === 'image') where.push("mime_type LIKE 'image/%'");
    if (type === 'file') where.push("mime_type NOT LIKE 'image/%'");
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await db.queryRaw(`SELECT ${COLS} FROM media ${w} ORDER BY id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
    const { n } = await db.one(`SELECT COUNT(*) AS n FROM media ${w}`, params);
    return { rows, total: n };
  },
  remove: (id, q = db) => q.query('DELETE FROM media WHERE id = ?', [id]),
  /** Khoá độc quyền 1 file trước khi kiểm tra nơi dùng và xoá (phải là câu đầu tiên của transaction xoá). */
  lockById: async (tx, id) => (await tx.query(`SELECT ${COLS} FROM media WHERE id = ? FOR UPDATE`, [id]))[0] || null,
  /**
   * Khoá chia sẻ các file một bài đang dùng (theo id tăng dần) đến hết transaction lưu bài:
   * lệnh xoá file đó phải chờ, và thấy bài đã lưu khi kiểm tra nơi dùng.
   */
  lockForUse: async (tx, ids, keys) => {
    const all = new Set(ids);
    if (keys.length) {
      const found = await tx.query(`SELECT id FROM media WHERE storage_key IN (${keys.map(() => '?').join(',')})`, keys);
      found.forEach((r) => all.add(r.id));
    }
    const sorted = [...all].sort((x, y) => x - y);
    if (!sorted.length) return [];
    // Phải khoá theo KHOÁ CHÍNH: khoá chia sẻ qua index phụ "phủ" cột cần đọc (storage_key → id) chỉ khoá
    // bản ghi index phụ, không khoá dòng chính → lệnh xoá (khoá theo id) không phải chờ. Đã kiểm trên MySQL 8.4.
    return tx.query(`SELECT id, storage_key AS storageKey FROM media WHERE id IN (${sorted.map(() => '?').join(',')}) ORDER BY id FOR SHARE`, sorted);
  },
  /** Ảnh đang được dùng ở đâu (để chặn xoá nhầm) */
  usage: async (id, q = db) => {
    const [r] = await q.query(
      `SELECT (SELECT COUNT(*) FROM posts WHERE cover_media_id = ? OR thumbnail_media_id = ?) +
              (SELECT COUNT(*) FROM post_attachments WHERE media_id = ?) +
              (SELECT COUNT(*) FROM awards WHERE icon_media_id = ?) +
              (SELECT COUNT(*) FROM laureates WHERE photo_media_id = ?) +
              (SELECT COUNT(*) FROM gallery_items WHERE media_id = ?) +
              (SELECT COUNT(*) FROM event_locations WHERE banner_media_id = ?) +
              (SELECT COUNT(*) FROM performances WHERE thumbnail_media_id = ?) +
              -- Ảnh chèn trong nội dung bài: key là chuỗi hex ngẫu nhiên nên tìm chuỗi là đủ chính xác
              (SELECT COUNT(*) FROM posts p JOIN media mm ON mm.id = ? WHERE p.content_html LIKE CONCAT('%', mm.storage_key, '%')) AS n`,
      [id, id, id, id, id, id, id, id, id],
    );
    return r.n;
  },
};

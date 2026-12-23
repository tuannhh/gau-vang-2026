'use strict';
const db = require('./db');
const { searchKey } = require('../common/text');

const COLS = `id, storage_key AS storageKey, original_name AS originalName, mime_type AS mimeType, size_bytes AS sizeBytes,
  width, height, alt_text AS altText, source, source_ref AS sourceRef, created_at AS createdAt`;

module.exports = {
  /** Tạo bản ghi cho cả lô file trong 1 transaction: cả lô cùng hiện ra trong thư viện, hoặc không file nào. Trả id theo thứ tự. */
  createMany: async (records) => {
    const results = await db.batch(records.map((m) => db.stmt(
      `INSERT INTO media (storage_key, original_name, mime_type, size_bytes, width, height, alt_text, source, source_ref, uploaded_by, search_text)
       VALUES (?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
      [m.storageKey, m.originalName, m.mimeType, m.sizeBytes, m.width ?? null, m.height ?? null, m.altText ?? null, m.source, m.sourceRef ?? null, m.uploadedBy ?? null, searchKey(m.originalName)],
    )));
    return results.map((r) => r[0].id);
  },
  findById: (id) => db.one(`SELECT ${COLS} FROM media WHERE id = ?`, [id]),
  // Danh sách truyền dưới dạng 1 tham số JSON: D1 chỉ cho tối đa 100 tham số mỗi câu lệnh
  findByIds: (ids) => db.query(`SELECT ${COLS} FROM media WHERE id IN (SELECT value FROM json_each(?))`, [JSON.stringify(ids)]),
  /** Trong danh sách key, key nào đang có bản ghi (để chỉ dọn object thật sự mồ côi) */
  existingKeys: async (keys) =>
    (await db.query('SELECT storage_key AS k FROM media WHERE storage_key IN (SELECT value FROM json_each(?))', [JSON.stringify(keys)])).map((r) => r.k),
  /** Kích thước ảnh theo danh sách storage key (gắn width/height cho ảnh trong nội dung bài) */
  dimsByKeys: (keys) =>
    db.query('SELECT storage_key AS storageKey, width, height FROM media WHERE storage_key IN (SELECT value FROM json_each(?))', [JSON.stringify(keys)]),
  findBySourceRef: (source, ref) => db.one(`SELECT ${COLS} FROM media WHERE source = ? AND source_ref = ? LIMIT 1`, [source, ref]),
  list: async ({ q, type, limit, offset }) => {
    const where = [];
    const params = [];
    if (q) { where.push('instr(search_text, ?) > 0'); params.push(searchKey(q)); }
    if (type === 'image') where.push("mime_type LIKE 'image/%'");
    if (type === 'file') where.push("mime_type NOT LIKE 'image/%'");
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await db.query(`SELECT ${COLS} FROM media ${w} ORDER BY id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
    const { n } = await db.one(`SELECT COUNT(*) AS n FROM media ${w}`, params);
    return { rows, total: n };
  },
  /**
   * Xoá bản ghi nếu file không được dùng ở đâu. Kiểm tra nơi dùng và xoá nằm trong 1 lô nên bài viết vừa lưu xong
   * luôn được thấy. Đang được dùng → GuardError 'media_in_use'; không còn bản ghi → 'media_missing'.
   */
  removeIfUnused: (id) =>
    db.batch([
      db.guard('media_missing', 'EXISTS (SELECT 1 FROM media WHERE id = ?)', [id]),
      db.guard('media_in_use', `NOT EXISTS (SELECT 1 FROM posts WHERE cover_media_id = ? OR thumbnail_media_id = ?)
        AND NOT EXISTS (SELECT 1 FROM post_attachments WHERE media_id = ?)
        AND NOT EXISTS (SELECT 1 FROM awards WHERE icon_media_id = ?)
        AND NOT EXISTS (SELECT 1 FROM laureates WHERE photo_media_id = ?)
        AND NOT EXISTS (SELECT 1 FROM gallery_items WHERE media_id = ?)
        AND NOT EXISTS (SELECT 1 FROM event_locations WHERE banner_media_id = ?)
        AND NOT EXISTS (SELECT 1 FROM performances WHERE thumbnail_media_id = ?)
        -- Ảnh chèn trong nội dung bài: key là chuỗi hex ngẫu nhiên nên tìm chuỗi là đủ chính xác
        AND NOT EXISTS (SELECT 1 FROM posts p JOIN media mm ON mm.id = ? WHERE instr(p.content_html, mm.storage_key) > 0)`,
      [id, id, id, id, id, id, id, id, id]),
      db.stmt('DELETE FROM media WHERE id = ?', [id]),
    ]),
};

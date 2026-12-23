'use strict';
/** Repo nhỏ: thư viện ảnh, cài đặt site, nhật ký thao tác. */
const db = require('./db');

const gallery = {
  list: ({ visibleOnly, year }) => {
    const w = [];
    const params = [];
    if (visibleOnly) w.push('g.is_visible = 1');
    if (year) { w.push('g.year = ?'); params.push(year); }
    return db.query(
      `SELECT g.id, g.year, g.caption, g.sort_order AS sortOrder, g.is_visible AS isVisible, g.media_id AS mediaId,
        m.storage_key AS storageKey, m.width, m.height, m.alt_text AS altText
       FROM gallery_items g JOIN media m ON m.id = g.media_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''}
       ORDER BY g.year DESC, g.sort_order, g.id DESC`,
      params,
    );
  },
  findById: (id) => db.one('SELECT id FROM gallery_items WHERE id = ?', [id]),
  create: async (g) => {
    const r = await db.query('INSERT INTO gallery_items (year, media_id, caption, sort_order, is_visible) VALUES (?,?,?,?,?)', [g.year ?? null, g.mediaId, g.caption ?? null, g.sortOrder, g.isVisible ? 1 : 0]);
    return r.insertId;
  },
  /**
   * Thêm cả lô ảnh vào cuối album của năm bằng 1 câu lệnh: tất cả cùng vào hoặc không ảnh nào, số thứ tự nối tiếp ảnh
   * cuối (MAX, không phải COUNT — album có thể đã xoá ảnh ở giữa) và không trùng dù 2 lô cùng năm chạy đồng thời.
   */
  appendToYear: async (year, items) => {
    const rows = await db.query(
      `WITH last AS MATERIALIZED (SELECT COALESCE(MAX(sort_order), 0) AS n FROM gallery_items WHERE year IS ?)
       INSERT INTO gallery_items (year, media_id, caption, sort_order, is_visible)
       SELECT ?, json_extract(j.value, '$.mediaId'), json_extract(j.value, '$.caption'), last.n + j.key + 1, 1
       FROM json_each(?) j, last ORDER BY j.key
       RETURNING id`,
      [year ?? null, year ?? null, JSON.stringify(items.map((it) => ({ mediaId: it.mediaId, caption: it.caption || null })))],
    );
    return rows.map((r) => r.id).sort((a, b) => a - b);
  },
  update: (id, g) => db.query('UPDATE gallery_items SET year=?, media_id=?, caption=?, sort_order=?, is_visible=? WHERE id=?', [g.year ?? null, g.mediaId, g.caption ?? null, g.sortOrder, g.isVisible ? 1 : 0, id]),
  remove: (id) => db.query('DELETE FROM gallery_items WHERE id = ?', [id]),
};

const settings = {
  all: async () => {
    const rows = await db.query('SELECT setting_key AS k, setting_value AS v FROM site_settings');
    return Object.fromEntries(rows.map((r) => [r.k, r.v]));
  },
  upsertMany: (entries) =>
    db.batch(entries.map(([k, v]) => db.stmt(
      `INSERT INTO site_settings (setting_key, setting_value) VALUES (?,?)
       ON CONFLICT (setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = ${db.NOW}`, [k, v]))),
};

const audit = {
  write: (userId, action, entity, entityId, ip) =>
    db.query('INSERT INTO audit_logs (user_id, action, entity, entity_id, ip) VALUES (?,?,?,?,?)', [userId ?? null, action, entity, entityId == null ? null : String(entityId), ip ?? null]),
  recent: (limit) =>
    db.query(`SELECT a.id, a.action, a.entity, a.entity_id AS entityId, a.created_at AS createdAt, u.display_name AS userName
      FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.entity <> 'auth' ORDER BY a.id DESC LIMIT ?` /* đăng nhập không chen vào "Hoạt động gần đây" */, [limit]),
};

module.exports = { gallery, settings, audit };

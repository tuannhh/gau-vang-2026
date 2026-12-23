'use strict';
const db = require('./db');

const COLS = `a.id, a.name, a.slug, a.description, a.sort_order AS sortOrder, a.icon_media_id AS iconMediaId, m.storage_key AS iconKey`;

module.exports = {
  list: () =>
    db.query(
      `SELECT ${COLS}, (SELECT COUNT(*) FROM laureates l WHERE l.award_id = a.id) AS laureateCount
       FROM awards a LEFT JOIN media m ON m.id = a.icon_media_id ORDER BY a.sort_order, a.id`,
    ),
  findById: (id) => db.one(`SELECT ${COLS} FROM awards a LEFT JOIN media m ON m.id = a.icon_media_id WHERE a.id = ?`, [id]),
  findBySlug: (slug) => db.one(`SELECT ${COLS} FROM awards a LEFT JOIN media m ON m.id = a.icon_media_id WHERE a.slug = ?`, [slug]),
  create: async (a) => {
    const r = await db.query('INSERT INTO awards (name, slug, description, icon_media_id, sort_order) VALUES (?,?,?,?,?)', [a.name, a.slug, a.description ?? null, a.iconMediaId ?? null, a.sortOrder]);
    return r.insertId;
  },
  update: (id, a) =>
    db.query(`UPDATE awards SET name=?, slug=?, description=?, icon_media_id=?, sort_order=?, updated_at=${db.NOW} WHERE id=?`, [a.name, a.slug, a.description ?? null, a.iconMediaId ?? null, a.sortOrder, id]),
  remove: (id) => db.query('DELETE FROM awards WHERE id = ?', [id]),
  countLaureates: async (id) => (await db.one('SELECT COUNT(*) AS n FROM laureates WHERE award_id = ?', [id])).n,
};

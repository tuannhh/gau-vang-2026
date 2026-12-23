'use strict';
const db = require('./db');
const { searchKey } = require('../common/text');

const COLS = `l.id, l.year, l.full_name AS fullName, l.position, l.unit, l.quote, l.sort_order AS sortOrder,
  l.photo_media_id AS photoMediaId, pm.storage_key AS photoKey,
  a.id AS awardId, a.name AS awardName, a.slug AS awardSlug, a.sort_order AS awardOrder, am.storage_key AS awardIconKey`;
const FROM = `FROM laureates l JOIN awards a ON a.id = l.award_id
  LEFT JOIN media pm ON pm.id = l.photo_media_id LEFT JOIN media am ON am.id = a.icon_media_id`;

/** Nội dung tìm kiếm của 1 người: họ tên, đơn vị, chức danh (không dấu) */
const keyOf = (l) => searchKey(l.fullName, l.unit, l.position);

function where({ year, awardId, q }) {
  const w = [];
  const params = [];
  if (year) { w.push('l.year = ?'); params.push(year); }
  if (awardId) { w.push('l.award_id = ?'); params.push(awardId); }
  if (q) { w.push('instr(l.search_text, ?) > 0'); params.push(searchKey(q)); }
  return { w: w.length ? `WHERE ${w.join(' AND ')}` : '', params };
}

module.exports = {
  list: async (filter, { limit, offset }) => {
    const { w, params } = where(filter);
    const rows = await db.query(`SELECT ${COLS} ${FROM} ${w} ORDER BY l.year DESC, a.sort_order, l.sort_order, l.id LIMIT ? OFFSET ?`, [...params, limit, offset]);
    const { n } = await db.one(`SELECT COUNT(*) AS n ${FROM} ${w}`, params);
    return { rows, total: n };
  },
  years: () =>
    db.query(`SELECT l.year, COUNT(*) AS total, SUM(l.photo_media_id IS NOT NULL) AS withPhoto FROM laureates l GROUP BY l.year ORDER BY l.year DESC`),
  /** Ngẫu nhiên N tên cho "bức tường vinh danh" (trang chủ lấy toàn bộ để tường hiện đủ người) */
  randomNames: (limit) =>
    db.query(`SELECT l.full_name AS fullName, l.year, a.name AS awardName, a.slug AS awardSlug FROM laureates l JOIN awards a ON a.id = l.award_id
      ORDER BY RANDOM() LIMIT ?`, [limit]),
  stats: () => db.one('SELECT COUNT(*) AS total, COUNT(DISTINCT year) AS seasons, MIN(year) AS firstYear FROM laureates'),
  findById: (id) => db.one(`SELECT ${COLS} ${FROM} WHERE l.id = ?`, [id]),
  create: async (l) => {
    const r = await db.query(
      'INSERT INTO laureates (year, award_id, full_name, position, unit, photo_media_id, quote, sort_order, search_text) VALUES (?,?,?,?,?,?,?,?,?)',
      [l.year, l.awardId, l.fullName, l.position ?? null, l.unit ?? null, l.photoMediaId ?? null, l.quote ?? null, l.sortOrder, keyOf(l)],
    );
    return r.insertId;
  },
  update: (id, l) =>
    db.query(
      `UPDATE laureates SET year=?, award_id=?, full_name=?, position=?, unit=?, photo_media_id=?, quote=?, sort_order=?, search_text=?,
       updated_at=${db.NOW} WHERE id=?`,
      [l.year, l.awardId, l.fullName, l.position ?? null, l.unit ?? null, l.photoMediaId ?? null, l.quote ?? null, l.sortOrder, keyOf(l), id],
    ),
  remove: (id) => db.query('DELETE FROM laureates WHERE id = ?', [id]),
};

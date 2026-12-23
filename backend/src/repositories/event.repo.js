'use strict';
/** Repo: địa điểm tổ chức lễ trao giải và tiết mục văn nghệ. */
const db = require('./db');

const locations = {
  list: ({ visibleOnly } = {}) =>
    db.query(
      `SELECT l.id, l.name, l.venue, l.address, l.event_at AS eventAt, l.sort_order AS sortOrder, l.is_visible AS isVisible,
        l.banner_media_id AS bannerMediaId, m.storage_key AS bannerKey
       FROM event_locations l LEFT JOIN media m ON m.id = l.banner_media_id
       ${visibleOnly ? 'WHERE l.is_visible = 1' : ''}
       ORDER BY l.sort_order, l.event_at, l.id`,
    ),
  findById: (id) => db.one('SELECT id FROM event_locations WHERE id = ?', [id]),
  create: async (l) => {
    const r = await db.query(
      'INSERT INTO event_locations (name, venue, address, event_at, banner_media_id, sort_order, is_visible) VALUES (?,?,?,?,?,?,?)',
      [l.name, l.venue ?? null, l.address ?? null, l.eventAt, l.bannerMediaId ?? null, l.sortOrder, l.isVisible ? 1 : 0],
    );
    return r.insertId;
  },
  update: (id, l) =>
    db.query(
      `UPDATE event_locations SET name=?, venue=?, address=?, event_at=?, banner_media_id=?, sort_order=?, is_visible=?, updated_at=${db.NOW} WHERE id=?`,
      [l.name, l.venue ?? null, l.address ?? null, l.eventAt, l.bannerMediaId ?? null, l.sortOrder, l.isVisible ? 1 : 0, id],
    ),
  remove: (id) => db.query('DELETE FROM event_locations WHERE id = ?', [id]),
};

const performances = {
  list: ({ visibleOnly } = {}) =>
    db.query(
      `SELECT p.id, p.title, p.video_url AS videoUrl, p.provider, p.video_id AS videoId, p.year,
        p.thumbnail_media_id AS thumbnailMediaId, p.provider_thumb_url AS providerThumbUrl,
        p.sort_order AS sortOrder, p.is_visible AS isVisible, m.storage_key AS thumbKey
       FROM performances p LEFT JOIN media m ON m.id = p.thumbnail_media_id
       ${visibleOnly ? 'WHERE p.is_visible = 1' : ''}
       ORDER BY p.sort_order, p.id DESC`,
    ),
  findById: (id) => db.one('SELECT id, video_url AS videoUrl, provider_thumb_url AS providerThumbUrl, title FROM performances WHERE id = ?', [id]),
  create: async (p) => {
    const r = await db.query(
      `INSERT INTO performances (title, video_url, provider, video_id, thumbnail_media_id, provider_thumb_url, year, sort_order, is_visible)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [p.title, p.videoUrl, p.provider, p.videoId, p.thumbnailMediaId ?? null, p.providerThumbUrl ?? null, p.year ?? null, p.sortOrder, p.isVisible ? 1 : 0],
    );
    return r.insertId;
  },
  update: (id, p) =>
    db.query(
      `UPDATE performances SET title=?, video_url=?, provider=?, video_id=?, thumbnail_media_id=?, provider_thumb_url=?, year=?, sort_order=?, is_visible=?,
       updated_at=${db.NOW} WHERE id=?`,
      [p.title, p.videoUrl, p.provider, p.videoId, p.thumbnailMediaId ?? null, p.providerThumbUrl ?? null, p.year ?? null, p.sortOrder, p.isVisible ? 1 : 0, id],
    ),
  remove: (id) => db.query('DELETE FROM performances WHERE id = ?', [id]),
};

module.exports = { locations, performances };

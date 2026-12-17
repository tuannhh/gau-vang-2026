'use strict';
const db = require('./db');

const COLS = `c.id, c.parent_id AS parentId, c.name, c.slug, c.description, c.layout, c.sort_order AS sortOrder,
  c.is_visible AS isVisible, c.show_on_home AS showOnHome`;

module.exports = {
  list: ({ visibleOnly = false } = {}) =>
    db.query(
      `SELECT ${COLS},
        (SELECT COUNT(*) FROM posts p WHERE p.category_id = c.id AND p.status = 'published') AS postCount
       FROM categories c ${visibleOnly ? 'WHERE c.is_visible = 1' : ''} ORDER BY c.sort_order, c.id`,
    ),
  findById: (id) => db.one(`SELECT ${COLS} FROM categories c WHERE c.id = ?`, [id]),
  findBySlug: (slug) => db.one(`SELECT ${COLS} FROM categories c WHERE c.slug = ?`, [slug]),
  create: async (c) => {
    const r = await db.query(
      'INSERT INTO categories (parent_id, name, slug, description, layout, sort_order, is_visible, show_on_home) VALUES (?,?,?,?,?,?,?,?)',
      [c.parentId ?? null, c.name, c.slug, c.description ?? null, c.layout, c.sortOrder, c.isVisible ? 1 : 0, c.showOnHome ? 1 : 0],
    );
    return r.insertId;
  },
  update: (id, c) =>
    db.query(
      'UPDATE categories SET parent_id=?, name=?, slug=?, description=?, layout=?, sort_order=?, is_visible=?, show_on_home=? WHERE id=?',
      [c.parentId ?? null, c.name, c.slug, c.description ?? null, c.layout, c.sortOrder, c.isVisible ? 1 : 0, c.showOnHome ? 1 : 0, id],
    ),
  remove: (id) => db.query('DELETE FROM categories WHERE id = ?', [id]),
  countChildren: async (id) => (await db.one('SELECT COUNT(*) AS n FROM categories WHERE parent_id = ?', [id])).n,
  countPosts: async (id) => (await db.one('SELECT COUNT(*) AS n FROM posts WHERE category_id = ?', [id])).n,
};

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
  /**
   * Tạo (id = 0) hoặc sửa chuyên mục. Kiểm tra cấu trúc cây nằm ngay trong lô ghi: 2 thao tác cùng lúc (chuyển A xuống C
   * + tạo B dưới A) không thể cùng qua kiểm tra rồi tạo ra cấp 3. Sai điều kiện → GuardError, không ghi gì.
   */
  save: async (id, c) => {
    const parentId = c.parentId || null;
    const values = [parentId, c.name, c.slug, c.description ?? null, c.layout, c.sortOrder, c.isVisible ? 1 : 0, c.showOnHome ? 1 : 0];
    const guards = [db.guard('category_slug_taken', 'NOT EXISTS (SELECT 1 FROM categories WHERE slug = ? AND id <> ?)', [c.slug, id])];
    if (id) guards.push(db.guard('category_missing', 'EXISTS (SELECT 1 FROM categories WHERE id = ?)', [id]));
    if (parentId) {
      guards.push(db.guard('category_parent_missing', 'EXISTS (SELECT 1 FROM categories WHERE id = ?)', [parentId]));
      guards.push(db.guard('category_parent_nested', 'NOT EXISTS (SELECT 1 FROM categories WHERE id = ? AND parent_id IS NOT NULL)', [parentId]));
      // Chuyên mục đang có con mà đưa vào dưới chuyên mục khác → con của nó thành cấp 3 (website không hiển thị)
      guards.push(db.guard('category_has_children', 'NOT EXISTS (SELECT 1 FROM categories WHERE parent_id = ?)', [id]));
    }
    const write = id
      ? db.stmt(`UPDATE categories SET parent_id=?, name=?, slug=?, description=?, layout=?, sort_order=?, is_visible=?, show_on_home=?,
          updated_at=${db.NOW} WHERE id=? RETURNING id`, [...values, id])
      : db.stmt(`INSERT INTO categories (parent_id, name, slug, description, layout, sort_order, is_visible, show_on_home)
          VALUES (?,?,?,?,?,?,?,?) RETURNING id`, values);
    const results = await db.batch([...guards, write]);
    return results[results.length - 1][0].id;
  },
  remove: (id) => db.query('DELETE FROM categories WHERE id = ?', [id]),
  countPosts: async (id) => (await db.one('SELECT COUNT(*) AS n FROM posts WHERE category_id = ?', [id])).n,
};

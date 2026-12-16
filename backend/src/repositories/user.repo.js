'use strict';
const db = require('./db');

const SAFE_COLS = 'id, email, display_name AS displayName, role, is_active AS isActive, last_login_at AS lastLoginAt, created_at AS createdAt';

module.exports = {
  findAuthByEmail: (email) =>
    db.one('SELECT id, email, password_hash AS passwordHash, display_name AS displayName, role, is_active AS isActive, token_version AS tokenVersion FROM users WHERE email = ?', [email]),
  findAuthById: (id) =>
    db.one('SELECT id, email, display_name AS displayName, role, is_active AS isActive, token_version AS tokenVersion FROM users WHERE id = ?', [id]),
  findById: (id) => db.one(`SELECT ${SAFE_COLS} FROM users WHERE id = ?`, [id]),
  list: () => db.query(`SELECT ${SAFE_COLS} FROM users ORDER BY id`),
  /** Email nào trong danh sách đã có tài khoản (so không phân biệt hoa thường theo collation của cột) */
  existingEmails: async (emails) => {
    if (!emails.length) return [];
    const rows = await db.query(`SELECT email FROM users WHERE email IN (${emails.map(() => '?').join(',')})`, emails);
    return rows.map((r) => r.email);
  },
  create: async ({ email, passwordHash, displayName, role }) => {
    const r = await db.query('INSERT INTO users (email, password_hash, display_name, role) VALUES (?,?,?,?)', [email, passwordHash, displayName, role]);
    return r.insertId;
  },
  /** Khoá (FOR UPDATE) tập admin đang hoạt động theo thứ tự id rồi tới dòng cần sửa — dùng trong transaction
   *  để kiểm tra "còn ít nhất 1 admin" không bị 2 thao tác đồng thời cùng vượt qua. */
  lockActiveAdminIds: async (tx) => (await tx.query("SELECT id FROM users WHERE role = 'admin' AND is_active = 1 ORDER BY id FOR UPDATE")).map((r) => r.id),
  lockById: async (tx, id) => (await tx.query(`SELECT ${SAFE_COLS} FROM users WHERE id = ? FOR UPDATE`, [id]))[0] || null,
  update: (id, { displayName, role, isActive }, q = db) =>
    q.query('UPDATE users SET display_name = ?, role = ?, is_active = ?, token_version = token_version + IF(? = 0, 1, 0) WHERE id = ?', [displayName, role, isActive ? 1 : 0, isActive ? 1 : 0, id]),
  setPassword: (id, passwordHash, q = db) =>
    q.query('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [passwordHash, id]),
  touchLogin: (id) => db.query('UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?', [id]),
};

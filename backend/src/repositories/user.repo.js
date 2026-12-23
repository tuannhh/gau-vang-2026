'use strict';
const db = require('./db');

const SAFE_COLS = 'id, email, display_name AS displayName, role, is_active AS isActive, last_login_at AS lastLoginAt, created_at AS createdAt';

/** Đổi mật khẩu kèm tăng token_version: mọi phiên đăng nhập cũ hết hiệu lực. */
const setPasswordStmt = (id, passwordHash) =>
  db.stmt(`UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = ${db.NOW} WHERE id = ?`, [passwordHash, id]);

module.exports = {
  findAuthByEmail: (email) =>
    db.one('SELECT id, email, password_hash AS passwordHash, display_name AS displayName, role, is_active AS isActive, token_version AS tokenVersion FROM users WHERE email = ?', [email]),
  findAuthById: (id) =>
    db.one('SELECT id, email, display_name AS displayName, role, is_active AS isActive, token_version AS tokenVersion FROM users WHERE id = ?', [id]),
  findById: (id) => db.one(`SELECT ${SAFE_COLS} FROM users WHERE id = ?`, [id]),
  list: () => db.query(`SELECT ${SAFE_COLS} FROM users ORDER BY id`),
  /** Email nào trong danh sách đã có tài khoản (cột email so không phân biệt hoa thường) */
  existingEmails: async (emails) => {
    if (!emails.length) return [];
    const rows = await db.query('SELECT email FROM users WHERE email IN (SELECT value FROM json_each(?))', [JSON.stringify(emails)]);
    return rows.map((r) => r.email);
  },
  create: async ({ email, passwordHash, displayName, role }) => {
    const r = await db.query('INSERT INTO users (email, password_hash, display_name, role) VALUES (?,?,?,?)', [email, passwordHash, displayName, role]);
    return r.insertId;
  },
  /**
   * Sửa hồ sơ (và mật khẩu nếu có) trong 1 lô ghi. Các chốt đầu lô bảo đảm: tài khoản còn tồn tại; không mất quản trị viên
   * đang hoạt động cuối cùng, kể cả khi 2 admin hạ quyền nhau cùng lúc; không tự khoá mình.
   * Sai điều kiện → GuardError 'user_missing' | 'last_admin' | 'self_lock', không ghi gì.
   */
  update: (id, { displayName, role, isActive, passwordHash }, actorId) => {
    const active = isActive ? 1 : 0;
    const keepsAdmin = role === 'admin' && isActive ? 1 : 0;
    const statements = [
      db.guard('user_missing', 'EXISTS (SELECT 1 FROM users WHERE id = ?)', [id]),
      db.guard('last_admin', `? = 1 OR NOT EXISTS (SELECT 1 FROM users WHERE id = ? AND role = 'admin' AND is_active = 1)
        OR (SELECT COUNT(*) FROM users WHERE role = 'admin' AND is_active = 1) > 1`, [keepsAdmin, id]),
      db.guard('self_lock', '? = 1', [actorId === id && !isActive ? 0 : 1]),
      db.stmt(`UPDATE users SET display_name = ?, role = ?, is_active = ?, token_version = token_version + ?, updated_at = ${db.NOW} WHERE id = ?`,
        [displayName, role, active, active ? 0 : 1, id]),
    ];
    if (passwordHash) statements.push(setPasswordStmt(id, passwordHash));
    return db.batch(statements);
  },
  setPassword: (id, passwordHash) => db.batch([setPasswordStmt(id, passwordHash)]),
  touchLogin: (id) => db.query(`UPDATE users SET last_login_at = ${db.NOW}, updated_at = ${db.NOW} WHERE id = ?`, [id]),
};

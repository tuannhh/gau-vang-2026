'use strict';
/**
 * Store cho express-rate-limit lưu bộ đếm trong MySQL → mọi instance dùng chung 1 bộ đếm.
 * Thời gian lấy theo đồng hồ DB (NOW(3)) nên các instance không lệch nhau.
 * Mỗi lượt: 1 transaction (upsert khoá dòng rồi đọc lại) → đếm đúng khi nhiều request cùng lúc.
 */
const db = require('./db');
const log = require('../common/logger');

class MysqlRateLimitStore {
  constructor({ prefix }) {
    this.prefix = prefix;
    this.localKeys = false;
  }

  init(options) {
    this.windowUs = options.windowMs * 1000;
  }

  key(k) {
    return `${this.prefix}:${k}`.slice(0, 190);
  }

  async increment(key) {
    const k = this.key(key);
    const row = await db.withTransaction(async (tx) => {
      // Hết cửa sổ → đếm lại từ 1. Vế phải của các phép gán dùng reset_at cũ (hits gán trước, reset_at gán sau).
      await tx.query(
        `INSERT INTO rate_limits (k, hits, reset_at) VALUES (?, 1, NOW(3) + INTERVAL ? MICROSECOND)
         ON DUPLICATE KEY UPDATE
           hits = IF(reset_at <= NOW(3), 1, hits + 1),
           reset_at = IF(reset_at <= NOW(3), NOW(3) + INTERVAL ? MICROSECOND, reset_at)`,
        [k, this.windowUs, this.windowUs],
      );
      const [r] = await tx.query('SELECT hits, TIMESTAMPDIFF(MICROSECOND, NOW(3), reset_at) AS leftUs FROM rate_limits WHERE k = ?', [k]);
      return r;
    });
    if (Math.random() < 0.01) this.cleanup();
    return { totalHits: Number(row.hits), resetTime: new Date(Date.now() + Math.max(0, Number(row.leftUs)) / 1000) };
  }

  async get(key) {
    const rows = await db.query('SELECT hits, TIMESTAMPDIFF(MICROSECOND, NOW(3), reset_at) AS leftUs FROM rate_limits WHERE k = ? AND reset_at > NOW(3)', [this.key(key)]);
    if (!rows.length) return undefined;
    return { totalHits: Number(rows[0].hits), resetTime: new Date(Date.now() + Number(rows[0].leftUs) / 1000) };
  }

  async decrement(key) {
    await db.query('UPDATE rate_limits SET hits = IF(hits > 0, hits - 1, 0) WHERE k = ? AND reset_at > NOW(3)', [this.key(key)]);
  }

  async resetKey(key) {
    await db.query('DELETE FROM rate_limits WHERE k = ?', [this.key(key)]);
  }

  /** Dọn dòng đã hết hạn lâu (thỉnh thoảng, không chờ). */
  cleanup() {
    db.query('DELETE FROM rate_limits WHERE reset_at < NOW(3) - INTERVAL 1 DAY LIMIT 1000')
      .catch((e) => log.warn('Dọn rate_limits lỗi', { error: e.message }));
  }
}

module.exports = { MysqlRateLimitStore };

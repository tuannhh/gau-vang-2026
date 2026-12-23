'use strict';
/**
 * Store cho express-rate-limit lưu bộ đếm trong D1 → mọi tiến trình Worker trên toàn thế giới dùng chung 1 bộ đếm.
 * Mỗi lượt là 1 câu UPSERT nguyên tử (đọc và ghi trong cùng câu) → đếm đúng khi nhiều request cùng lúc.
 * Thời gian lấy theo đồng hồ của D1.
 */
const db = require('./db');
const log = require('../common/logger');
const platform = require('../platform');

const NOW_MS = "CAST(unixepoch('subsec') * 1000 AS INTEGER)";

class D1RateLimitStore {
  constructor({ prefix }) {
    this.prefix = prefix;
    this.localKeys = false;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  key(k) {
    return `${this.prefix}:${k}`.slice(0, 190);
  }

  static info(row) {
    return { totalHits: Number(row.hits), resetTime: new Date(Date.now() + Math.max(0, Number(row.leftMs))) };
  }

  async increment(key) {
    // Hết cửa sổ → đếm lại từ 1. Trong DO UPDATE, tên cột không có tiền tố là giá trị CŨ của dòng.
    const [row] = await db.query(
      `INSERT INTO rate_limits (k, hits, reset_at) VALUES (?, 1, ${NOW_MS} + ?)
       ON CONFLICT (k) DO UPDATE SET
         hits = CASE WHEN reset_at <= ${NOW_MS} THEN 1 ELSE hits + 1 END,
         reset_at = CASE WHEN reset_at <= ${NOW_MS} THEN excluded.reset_at ELSE reset_at END
       RETURNING hits, reset_at - ${NOW_MS} AS leftMs`,
      [this.key(key), this.windowMs],
    );
    if (Math.random() < 0.01) this.cleanup();
    return D1RateLimitStore.info(row);
  }

  async get(key) {
    const row = await db.one(`SELECT hits, reset_at - ${NOW_MS} AS leftMs FROM rate_limits WHERE k = ? AND reset_at > ${NOW_MS}`, [this.key(key)]);
    return row ? D1RateLimitStore.info(row) : undefined;
  }

  async decrement(key) {
    await db.query(`UPDATE rate_limits SET hits = MAX(hits - 1, 0) WHERE k = ? AND reset_at > ${NOW_MS}`, [this.key(key)]);
  }

  async resetKey(key) {
    await db.query('DELETE FROM rate_limits WHERE k = ?', [this.key(key)]);
  }

  /** Dọn dòng đã hết hạn lâu (thỉnh thoảng, chạy nền). */
  cleanup() {
    platform.background(
      db.query(`DELETE FROM rate_limits WHERE reset_at < ${NOW_MS} - 86400000`)
        .catch((e) => log.warn('Dọn rate_limits lỗi', { error: e.message })),
    );
  }
}

module.exports = { D1RateLimitStore };

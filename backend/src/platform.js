'use strict';
/**
 * Cầu nối tới dịch vụ Cloudflare: D1 (env.DB), R2 (env.MEDIA), Images (env.IMAGES), Rate limit (env.PUBLIC_LIMITER).
 * src/worker.mjs gọi init() khi chạy trên Cloudflare; test và script gọi init() với bản mô phỏng cục bộ của wrangler.
 */
let current = null;

module.exports = {
  init({ env, waitUntil }) {
    current = { env, waitUntil: waitUntil || (() => {}) };
  },
  get env() {
    if (!current) throw new Error('Chưa khởi tạo platform (thiếu binding Cloudflare)');
    return current.env;
  },
  /** Việc chạy nền sau khi đã trả lời khách (ghi nhật ký...): Worker phải được báo để không bị dừng giữa chừng. */
  background(promise) {
    if (!current) throw new Error('Chưa khởi tạo platform (thiếu binding Cloudflare)');
    current.waitUntil(promise);
    return promise;
  },
};

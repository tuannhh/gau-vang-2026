'use strict';
const config = require('./config'); // fail-fast nếu thiếu cấu hình
const log = require('./common/logger');
const db = require('./repositories/db');
const { createApp } = require('./app');

const app = createApp();
const server = app.listen(config.port, () => log.info('CMS Gấu Vàng đang chạy', { port: config.port, env: config.env, storage: config.storage.driver }));
server.keepAliveTimeout = 65000;

// Graceful shutdown: Cloud Run/Docker gửi SIGTERM — ngừng nhận request mới, đóng pool DB rồi thoát
let closing = false;
function shutdown(signal) {
  if (closing) return;
  closing = true;
  log.info('Đang dừng dịch vụ', { signal });
  server.close(async () => {
    await db.close().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (err) => log.error('unhandledRejection', { error: String(err?.message || err) }));

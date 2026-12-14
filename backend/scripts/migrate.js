'use strict';
/**
 * Chạy các file migrations/*.sql theo thứ tự tên. Idempotent: file đã chạy được ghi vào schema_migrations.
 * Dùng GET_LOCK để nhiều instance (Cloud Run) khởi động cùng lúc không chạy trùng.
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../src/config');
const log = require('../src/common/logger');

async function connectWithRetry(retries = 20) {
  for (let i = 1; ; i++) {
    try {
      return await mysql.createConnection({
        host: config.db.socketPath ? undefined : config.db.host,
        port: config.db.socketPath ? undefined : config.db.port,
        socketPath: config.db.socketPath || undefined,
        user: config.db.user,
        password: config.db.password,
        database: config.db.database,
        multipleStatements: true,
        charset: 'utf8mb4',
      });
    } catch (err) {
      if (i >= retries) throw err;
      log.warn('Chờ MySQL sẵn sàng...', { attempt: i, code: err.code });
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

async function migrate() {
  const conn = await connectWithRetry();
  try {
    const [[lock]] = await conn.query("SELECT GET_LOCK('gauvang_migrate', 60) AS ok");
    if (!lock.ok) throw new Error('Không lấy được khoá migration');
    await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(190) PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    const [doneRows] = await conn.query('SELECT name FROM schema_migrations');
    const done = new Set(doneRows.map((r) => r.name));
    const dir = path.join(__dirname, '..', 'migrations');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      if (done.has(file)) continue;
      log.info('Áp dụng migration', { file });
      await conn.query(fs.readFileSync(path.join(dir, file), 'utf8'));
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
    }
    await conn.query("SELECT RELEASE_LOCK('gauvang_migrate')");
    log.info('Migration hoàn tất', { total: files.length });
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  migrate().catch((err) => {
    log.error('Migration thất bại', { error: err.message });
    process.exit(1);
  });
}

module.exports = { migrate };

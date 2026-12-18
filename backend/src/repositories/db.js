'use strict';
const mysql = require('mysql2/promise');
const config = require('../config');
const log = require('../common/logger');
const { AppError } = require('../common/errors');

let pool;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: config.db.socketPath ? undefined : config.db.host,
      port: config.db.socketPath ? undefined : config.db.port,
      socketPath: config.db.socketPath || undefined,
      user: config.db.user,
      password: config.db.password,
      database: config.db.database,
      connectionLimit: config.db.connectionLimit,
      waitForConnections: true,
      queueLimit: 100,
      charset: 'utf8mb4',
      timezone: 'Z',
      dateStrings: false,
      connectTimeout: 10000,
      namedPlaceholders: false,
      multipleStatements: false,
    });
  }
  return pool;
}

/** Chỉ dùng câu lệnh tham số hoá (?) — không bao giờ nối chuỗi giá trị người dùng vào SQL. */
async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

/** Dùng query (không prepared) cho câu có LIMIT/OFFSET đã ép kiểu số nguyên phía server. */
async function queryRaw(sql, params = []) {
  const [rows] = await getPool().query(sql, params);
  return rows;
}

async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

/** Chạy fn(tx) trong transaction trên kết nối conn đã lấy sẵn; lỗi => rollback toàn bộ. */
async function runTransaction(conn, fn) {
  await conn.beginTransaction();
  try {
    const tx = {
      query: async (sql, params = []) => (await conn.execute(sql, params))[0],
    };
    const result = await fn(tx);
    await conn.commit();
    return result;
  } catch (err) {
    // Giữ lỗi gốc; lỗi rollback chỉ ghi log (kết nối hỏng thì MySQL tự huỷ transaction)
    await conn.rollback().catch((e) => log.warn('Rollback lỗi', { error: e.message }));
    throw err;
  }
}

/** Chạy callback trong transaction; lỗi => rollback toàn bộ. */
async function withTransaction(fn) {
  const conn = await getPool().getConnection();
  try {
    return await runTransaction(conn, fn);
  } finally {
    conn.release();
  }
}

/**
 * Giữ khoá tên (GET_LOCK) rồi chạy transaction fn(tx) trên CÙNG 1 kết nối; khoá nhả sau commit/rollback.
 * Dùng để tuần tự hoá thao tác không có sẵn dòng nào để khoá (cấp số thứ tự, sửa cấu trúc cây).
 * Không được giữ khoá trên 1 kết nối rồi xin thêm kết nối khác: N request giữ đủ N kết nối của pool sẽ chờ nhau mãi.
 */
async function withLockedTransaction(name, fn, timeoutSec = 10) {
  const conn = await getPool().getConnection();
  let locked = false;
  let healthy = true;
  try {
    const [[{ ok }]] = await conn.query('SELECT GET_LOCK(?, ?) AS ok', [name, timeoutSec]);
    if (ok !== 1) throw new AppError(503, 'Hệ thống đang bận xử lý thao tác khác, vui lòng thử lại');
    locked = true;
    return await runTransaction(conn, fn);
  } finally {
    if (locked) {
      await conn.query('SELECT RELEASE_LOCK(?)', [name]).catch((e) => {
        healthy = false;
        log.warn('Không nhả được khoá tên', { name, error: e.message });
      });
    }
    // Không trả về pool 1 kết nối có thể vẫn giữ khoá: huỷ nó để MySQL tự nhả khoá theo phiên
    if (healthy) conn.release(); else conn.destroy();
  }
}

async function ping() {
  await query('SELECT 1');
}

async function close() {
  if (pool) await pool.end();
  pool = undefined;
}

module.exports = { getPool, query, queryRaw, one, withTransaction, withLockedTransaction, ping, close };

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

/** Chạy callback trong transaction; lỗi => rollback toàn bộ. */
async function withTransaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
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
  } finally {
    conn.release();
  }
}

/**
 * Chạy fn khi đang giữ khoá tên (GET_LOCK) trên 1 kết nối riêng; khoá chỉ nhả sau khi fn xong — tức là sau khi
 * transaction bên trong đã commit. Dùng để tuần tự hoá việc cấp số thứ tự khi không có dòng nào để khoá.
 */
async function withNamedLock(name, fn, timeoutSec = 10) {
  const conn = await getPool().getConnection();
  try {
    const [[{ ok }]] = await conn.query('SELECT GET_LOCK(?, ?) AS ok', [name, timeoutSec]);
    if (ok !== 1) throw new AppError(503, 'Hệ thống đang bận xử lý thao tác khác, vui lòng thử lại');
    try {
      return await fn();
    } finally {
      await conn.query('SELECT RELEASE_LOCK(?)', [name]).catch((e) => log.warn('Không nhả được khoá tên', { name, error: e.message }));
    }
  } finally {
    conn.release();
  }
}

async function ping() {
  await query('SELECT 1');
}

async function close() {
  if (pool) await pool.end();
  pool = undefined;
}

module.exports = { getPool, query, queryRaw, one, withTransaction, withNamedLock, ping, close };

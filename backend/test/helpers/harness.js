'use strict';
/**
 * Khung chạy test tích hợp: mỗi file test có 1 database riêng (gauvang_t_<tên file>) trên MySQL test
 * (docker-compose.test.yml, cổng 127.0.0.1:3407), migrate từ trống, khởi động app thật trên cổng ngẫu nhiên
 * và gọi HTTP như CMS/FE. File lưu vào thư mục tạm riêng. Không bao giờ chạm DB dev/production.
 *
 * PHẢI được require trước mọi module trong src/ (config đọc biến môi trường lúc nạp).
 */
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');

const testFile = path.basename(process.argv[1] || 'adhoc', '.js').replace(/\.test$/, '');
const DB_NAME = `gauvang_t_${testFile.replace(/\W/g, '_')}`.slice(0, 60);
const TEST_DB = {
  host: process.env.TEST_DB_HOST || '127.0.0.1',
  port: Number(process.env.TEST_DB_PORT || 3407),
  user: process.env.TEST_DB_USER || 'root',
  password: process.env.TEST_DB_PASSWORD || 'test-only-root',
};

// Chốt an toàn: chỉ chạy với MySQL trên máy (hoặc service MySQL của CI), không bao giờ với Cloud SQL.
if (!['127.0.0.1', 'localhost'].includes(TEST_DB.host)) {
  throw new Error(`Test chỉ được chạy với MySQL cục bộ, không phải ${TEST_DB.host}`);
}
if (process.env.DB_SOCKET_PATH) throw new Error('Không chạy test khi đang trỏ tới Cloud SQL socket');

const STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), `gauvang-${testFile}-`));

// Xoá mọi biến có thể rò từ shell (khoá Google, tài khoản admin...) rồi đặt cấu hình test.
for (const k of ['GOOGLE_API_KEY', 'ADMIN_EMAIL', 'ADMIN_PASSWORD', 'GCS_BUCKET', 'GCS_PUBLIC_BASE_URL', 'DB_SOCKET_PATH']) delete process.env[k];
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_HOST: TEST_DB.host,
  DB_PORT: String(TEST_DB.port),
  DB_USER: TEST_DB.user,
  DB_PASSWORD: TEST_DB.password,
  DB_NAME,
  DB_POOL_SIZE: process.env.DB_POOL_SIZE || '10', // file test có thể thu nhỏ pool (tái hiện cạn kết nối)
  JWT_SECRET: 'test-jwt-secret-only-for-automated-tests-000',
  STORAGE_DRIVER: 'local',
  STORAGE_DIR,
  PUBLIC_BASE_URL: 'http://test.local',
  INTERNAL_API_TOKEN: '',
  TRUST_PROXY: '0',
});

// Log thông tin (mỗi request 1 dòng) làm rối kết quả test; cảnh báo/lỗi vẫn ra stderr.
const log = require('../../src/common/logger');
if (!process.env.TEST_LOG) log.info = () => {};

const ROOT = path.join(__dirname, '..', '..');
let server;
let baseUrl;
let rootConn;

async function resetDatabase() {
  rootConn = await mysql.createConnection({ ...TEST_DB, multipleStatements: true });
  await rootConn.query(`DROP DATABASE IF EXISTS \`${DB_NAME}\``);
  await rootConn.query(`CREATE DATABASE \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await rootConn.query(`USE \`${DB_NAME}\``);
  const { migrate } = require(path.join(ROOT, 'scripts', 'migrate.js'));
  await migrate();
}

async function start() {
  await resetDatabase();
  const { createApp } = require('../../src/app');
  const app = createApp();
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

async function stop() {
  if (server) await new Promise((r) => server.close(r));
  await require('../../src/repositories/db').close().catch(() => {});
  if (rootConn) {
    if (!process.env.TEST_KEEP_DB) await rootConn.query(`DROP DATABASE IF EXISTS \`${DB_NAME}\``).catch(() => {});
    await rootConn.end().catch(() => {});
  }
  fs.rmSync(STORAGE_DIR, { recursive: true, force: true });
}

/** Truy vấn trực tiếp DB test (đọc ngược sau thao tác, gắn trigger tiêm lỗi...). */
async function sql(query, params = []) {
  const [rows] = await rootConn.query(query, params);
  return rows;
}

const bcrypt = require('bcryptjs');
/** Tạo người dùng trực tiếp trong DB (hash cost thấp để test nhanh) và trả cookie phiên đã ký. */
async function createUser({ email, role = 'editor', password = 'Test-password-123', displayName, isActive = true, cost = 4 }) {
  const hash = await bcrypt.hash(password, cost);
  const r = await sql('INSERT INTO users (email, password_hash, display_name, role, is_active) VALUES (?,?,?,?,?)',
    [email, hash, displayName || email.split('@')[0], role, isActive ? 1 : 0]);
  const u = (await sql('SELECT id, role, token_version AS tokenVersion FROM users WHERE id = ?', [r.insertId]))[0];
  return { id: u.id, email, password, role, cookie: cookieFor(u) };
}

function cookieFor(u) {
  const { signToken } = require('../../src/services/auth.service');
  return `gv_admin=${signToken(u)}`;
}

/**
 * Gọi API như CMS: tự gắn header CSRF cho lệnh ghi (trừ khi csrf:false), JSON hoặc FormData.
 * Trả { status, body, headers }.
 */
async function api(method, url, { cookie, body, form, csrf = true, headers = {} } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  if (csrf && method !== 'GET') h['x-requested-with'] = 'gauvang-admin';
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(baseUrl + url, { method, headers: h, body: payload, redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, body: json, headers: res.headers, raw: text };
}

/** Ảnh PNG thật (đủ lớn để nén) sinh bằng sharp. */
async function pngBuffer(w = 64, h = 64, color = { r: 200, g: 120, b: 40 }) {
  const sharp = require('sharp');
  return sharp({ create: { width: w, height: h, channels: 3, background: color } }).png().toBuffer();
}

/** Liệt kê file đang có trong kho lưu trữ tạm của test (để phát hiện file mồ côi). */
function storedFiles() {
  const out = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else out.push(path.relative(path.join(STORAGE_DIR, 'public'), p).replace(/\\/g, '/'));
    }
  };
  walk(path.join(STORAGE_DIR, 'public'));
  return out;
}

const uid = () => crypto.randomBytes(4).toString('hex');

module.exports = { start, stop, api, sql, createUser, cookieFor, pngBuffer, storedFiles, uid, DB_NAME, STORAGE_DIR, get baseUrl() { return baseUrl; } };

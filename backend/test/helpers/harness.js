'use strict';
/**
 * Khung chạy test tích hợp: mỗi file test có D1, R2, Images, bộ đếm riêng do wrangler mô phỏng trên máy (workerd thật,
 * dữ liệu trong thư mục tạm), dựng lược đồ từ d1-migrations, khởi động app thật trên cổng ngẫu nhiên và gọi HTTP như CMS/FE.
 * Không bao giờ chạm tới tài khoản Cloudflare: remoteBindings luôn tắt.
 *
 * PHẢI được require trước mọi module trong src/ (config đọc biến môi trường lúc nạp).
 */
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const crypto = require('node:crypto');

const testFile = path.basename(process.argv[1] || 'adhoc', '.js').replace(/\.test$/, '');
const STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), `gauvang-${testFile}-`));

// Xoá mọi biến có thể rò từ shell (khoá Google...) rồi đặt cấu hình test.
for (const k of ['GOOGLE_API_KEY', 'MEDIA_PUBLIC_BASE_URL']) delete process.env[k];
Object.assign(process.env, {
  NODE_ENV: 'test',
  JWT_SECRET: 'test-jwt-secret-only-for-automated-tests-000',
  PUBLIC_BASE_URL: 'http://test.local',
  INTERNAL_API_TOKEN: process.env.TEST_INTERNAL_TOKEN || '',
  TRUST_PROXY: '0',
});

// Log thông tin (mỗi request 1 dòng) làm rối kết quả test; cảnh báo/lỗi vẫn ra stderr.
const log = require('../../src/common/logger');
if (!process.env.TEST_LOG) log.info = () => {};

const { openPlatform, applyMigrations } = require('../../scripts/lib/platform');
let handle;
let server;
let baseUrl;

async function start() {
  handle = await openPlatform({ persistTo: STATE_DIR });
  await applyMigrations(handle.env.DB);
  const { createApp } = require('../../src/app');
  const app = createApp();
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

async function stop() {
  if (server) await new Promise((r) => server.close(r));
  if (handle) await handle.dispose();
  try { fs.rmSync(STATE_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows còn giữ file: hệ điều hành tự dọn thư mục tạm */ }
}

/** Truy vấn trực tiếp DB test (đọc ngược sau thao tác, gắn trigger tiêm lỗi...). */
async function sql(query, params = []) {
  const r = await handle.env.DB.prepare(query).bind(...params).all();
  const rows = r.results || [];
  rows.insertId = r.meta?.last_row_id;
  return rows;
}

/**
 * Chặn lô ghi đầu tiên thoả `match` ngay TRƯỚC khi nó chạy, để thao tác khác chen vào giữa bước kiểm tra và bước ghi
 * (D1 không có khoá nên đây chính là khoảng hở cần chứng minh là an toàn).
 * Trả { reached: Promise (lô đã tới chỗ chặn), release(), restore() }.
 */
function holdBatch(match) {
  const db = require('../../src/repositories/db');
  const original = db.batch;
  let release;
  let arrived;
  const gate = new Promise((r) => { release = r; });
  const reached = new Promise((r) => { arrived = r; });
  let used = false;
  db.batch = async (statements) => {
    if (!used && match(statements)) { used = true; arrived(); await gate; }
    return original(statements);
  };
  return { reached, release, restore: () => { release(); db.batch = original; } };
}
/** Điều kiện hay dùng: lô có câu nào mang tham số chứa chuỗi này. */
const hasParam = (text) => (statements) => statements.some((s) => s.params.some((p) => typeof p === 'string' && p.includes(text)));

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

/** Liệt kê file đang có trong kho R2 của test (để phát hiện file mồ côi). */
async function storedFiles() {
  const out = [];
  let cursor;
  do {
    const page = await handle.env.MEDIA.list({ cursor });
    out.push(...page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return out;
}

/** Nội dung file thật trong kho. */
const readStored = async (key) => Buffer.from(await (await handle.env.MEDIA.get(key)).arrayBuffer());

const uid = () => crypto.randomBytes(4).toString('hex');

module.exports = {
  start, stop, api, sql, createUser, cookieFor, pngBuffer, storedFiles, readStored, holdBatch, hasParam, uid,
  get baseUrl() { return baseUrl; }, get env() { return handle.env; },
};

'use strict';
/**
 * Công cụ chuyển dữ liệu Cloud Run → Cloudflare, chạy với MySQL thật (docker-compose.test.yml, cổng 3407),
 * lược đồ dựng từ đúng các migration đang chạy trên Cloud Run (backend/migrations).
 *   docker compose -f docker-compose.test.yml up -d --wait && npm run test:transfer
 */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const h = require('../helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const server = { host: process.env.TEST_DB_HOST || '127.0.0.1', port: Number(process.env.TEST_DB_PORT || 3407), user: 'root', password: 'test-only-root' };
const database = 'gauvang_transfer_test';
const FILES = { 'uploads/2026/12/aaaa.webp': Buffer.from('anh-1'), 'uploads/2026/12/bbbb.pdf': Buffer.from('%PDF-1.4 file') };
let db;
let files;
let base;
let requests = 0;
const LOG = () => {};

before(async () => {
  await h.start();
  db = await mysql.createConnection({ ...server, multipleStatements: true, charset: 'utf8mb4', timezone: 'Z' });
  await db.query(`DROP DATABASE IF EXISTS ${database}; CREATE DATABASE ${database} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; USE ${database}`);
  const dir = path.join(__dirname, '..', '..', 'migrations');
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) await db.query(fs.readFileSync(path.join(dir, f), 'utf8'));
  files = http.createServer((req, res) => {
    requests++;
    const body = FILES[req.url.replace(/^\/bucket\//, '')];
    res.writeHead(body ? 200 : 404).end(body || 'x');
  });
  await new Promise((r) => files.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${files.address().port}/bucket`;

  const hash = await bcrypt.hash('Mat-khau-cu-2026', 4);
  await db.query('INSERT INTO users (id, email, password_hash, display_name, role, token_version, last_login_at) VALUES (7, ?, ?, ?, ?, 3, ?)', ['bien.tap@test.local', hash, 'Biên tập Đỗ', 'editor', '2026-12-20 01:02:03']);
  const [a, b] = Object.keys(FILES);
  await db.query("INSERT INTO media (id, storage_key, original_name, mime_type, size_bytes, width, height, source, uploaded_by) VALUES (11, ?, 'Ảnh lễ.webp', 'image/webp', ?, 10, 5, 'url', 7), (12, ?, 'Kế hoạch.pdf', 'application/pdf', ?, NULL, NULL, 'upload', NULL)", [a, FILES[a].length, b, FILES[b].length]);
  // Chuyên mục con có id NHỎ hơn cha: ghi theo id thì vấp khoá ngoại
  await db.query("INSERT INTO categories (id, name, slug) VALUES (5, 'Cha', 'cha'); INSERT INTO categories (id, parent_id, name, slug) VALUES (2, 5, 'Con', 'con')");
  await db.query("INSERT INTO posts (id, category_id, title, slug, excerpt, content_html, cover_media_id, status, published_at, author_id, view_count) VALUES (21, 2, 'Đêm hội', 'dem-hoi', 'Tôn vinh', ?, 11, 'published', '2026-12-01 03:04:05', 7, 99), (22, NULL, 'Nháp', 'nhap', NULL, NULL, NULL, 'draft', NULL, NULL, 0)",
    [`<p>'Trích' &amp; <img src="${base}/${a}"> <img src="https://i.ytimg.com/x.jpg"></p>`]);
  await db.query('INSERT INTO post_attachments VALUES (21, 12, 1); INSERT INTO post_related VALUES (21, 22, 1)');
  await db.query("INSERT INTO awards (id, name, slug, icon_media_id) VALUES (3, 'Mũi tên vàng', 'mui-ten-vang', 11)");
  await db.query("INSERT INTO laureates (id, year, award_id, full_name, unit, photo_media_id) VALUES (31, 2025, 3, 'Trần Thị Đào', 'Kế toán', 11)");
  await db.query("INSERT INTO gallery_items (year, media_id, caption) VALUES (2025, 11, '🎉 Vui')");
  await db.query("INSERT INTO performances (title, video_url, provider, video_id) VALUES ('Hát', 'https://youtu.be/x', 'youtube', 'x')");
  await db.query("INSERT INTO site_settings (setting_key, setting_value) VALUES ('b_key', '1'), ('a_key', NULL)");
  await db.query("INSERT INTO event_locations (name, event_at) VALUES ('TP.HCM', '2027-01-16 11:00:00')");
  await db.query("INSERT INTO audit_logs (user_id, action, entity) VALUES (7, 'login', 'auth')");
  await db.query("INSERT INTO rate_limits (k, hits, reset_at) VALUES ('login:x', 9, NOW(3) + INTERVAL 1 HOUR)");
});
after(async () => {
  if (db) { await db.query(`DROP DATABASE IF EXISTS ${database}`); await db.end(); }
  if (files) await new Promise((r) => files.close(r));
  await h.stop();
});

const { transfer } = require('../../scripts/migrate-from-cloudrun');
const run = (o = {}) => transfer({ env: h.env, source: { ...server, database }, sourceBases: [base], targetBase: 'http://test.local/media/', log: LOG, ...o });
const checksum = async () => (await db.query('CHECKSUM TABLE users, media, categories, posts, post_attachments, post_related, awards, laureates, gallery_items, event_locations, performances, site_settings, audit_logs, rate_limits'))[0];

test('chạy thử (dry-run): không ghi gì vào đích', async () => {
  await run({ dryRun: true });
  assert.equal((await h.sql('SELECT COUNT(*) AS n FROM users'))[0].n, 0);
  assert.deepEqual(await h.storedFiles(), []);
});

test('chuyển đủ dữ liệu và file, nguồn không đổi, website và CMS bản mới dùng được ngay', async () => {
  const before = await checksum();
  const r = await run();
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.files.failed, []);
  assert.equal(r.files.copied, 2);
  assert.deepEqual(await checksum(), before, 'dữ liệu nguồn bị thay đổi');

  // Mật khẩu cũ đăng nhập được
  const login = await h.api('POST', '/api/v1/auth/login', { body: { email: 'bien.tap@test.local', password: 'Mat-khau-cu-2026' } });
  assert.equal(login.status, 200);
  // Bài viết: id, ngày giờ, đường dẫn giữ nguyên; ảnh trỏ sang kho mới, link ngoài giữ nguyên
  const post = (await h.api('GET', '/api/v1/public/posts/dem-hoi')).body.data;
  assert.equal(post.id, 21);
  assert.equal(new Date(post.publishedAt).toISOString(), '2026-12-01T03:04:05.000Z');
  assert.match(post.contentHtml, /src="http:\/\/test\.local\/media\/uploads\/2026\/12\/aaaa\.webp"/);
  assert.match(post.contentHtml, /i\.ytimg\.com/);
  assert.ok(!post.contentHtml.includes(base));
  assert.equal((await h.api('GET', '/api/v1/public/laureates?q=tran thi dao')).body.meta.total, 1, 'tìm không dấu');
  assert.equal((await h.sql('SELECT parent_id AS p FROM categories WHERE id=2'))[0].p, 5);
  assert.deepEqual((await h.sql('SELECT name, event_at AS t FROM event_locations ORDER BY id')).map((x) => [x.name, x.t]), [['Hà Nội', '2027-01-14T11:00:00.000Z'], ['TP.HCM', '2027-01-16T11:00:00.000Z']]);
  assert.equal((await h.sql('SELECT COUNT(*) AS n FROM rate_limits WHERE k=?', ['login:x']))[0].n, 0);
  assert.ok((await h.readStored('uploads/2026/12/aaaa.webp')).equals(FILES['uploads/2026/12/aaaa.webp']));
  // Bản ghi tạo mới sau khi chuyển không đụng id cũ
  const E = await h.createUser({ email: 'moi@test.local', role: 'editor' });
  const created = await h.api('POST', '/api/v1/admin/posts', { cookie: E.cookie, body: { title: 'Bài mới' } });
  assert.ok(created.body.data.id > 22);
});

test('đích đã có dữ liệu: từ chối nếu không có --reset; có --reset thì chuyển lại, không tải lại file', async () => {
  await assert.rejects(run(), /--reset/);
  requests = 0;
  const r = await run({ reset: true });
  assert.deepEqual(r.problems, []);
  assert.equal(r.files.skipped, 2);
  assert.equal(requests, 0);
  assert.equal((await h.sql("SELECT COUNT(*) AS n FROM posts WHERE title='Bài mới'"))[0].n, 0);
});

test('gói dữ liệu: xuất ra thư mục rồi nạp lại cho kết quả đúng như chuyển trực tiếp; tài khoản nằm riêng ở private', async () => {
  const { exportPackage, readPackage } = require('../../scripts/data-package');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'gauvang-goi-'));
  try {
    await db.query('UPDATE media SET original_name=? WHERE id=12', [Buffer.from(Buffer.from('Kế hoạch.pdf').toString('latin1')).toString('latin1')]); // tên bị bản cũ làm vỡ dấu 2 lần
    const out = await exportPackage({ source: { ...server, database }, sourceBases: [base], dir, log: LOG });
    assert.deepEqual(out.problems, []);
    const inGit = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.parentPath.includes('private'))
      .map((f) => fs.readFileSync(path.join(f.parentPath, f.name), 'latin1')).join();
    assert.ok(!inGit.includes('bien.tap@test.local') && !inGit.includes('$2'), 'email hoặc mật khẩu băm lọt vào phần đưa lên git');

    requests = 0;
    const load = (pkg) => transfer({ env: h.env, ...pkg, targetBase: 'http://test.local/media/', reset: true, log: LOG });
    await h.env.MEDIA.delete(Object.keys(FILES));
    const r = await load(readPackage({ dir }));
    assert.deepEqual([r.problems, r.files.failed, r.files.copied, requests], [[], [], 2, 0]);
    assert.equal((await h.api('POST', '/api/v1/auth/login', { body: { email: 'bien.tap@test.local', password: 'Mat-khau-cu-2026' } })).status, 200);
    assert.equal((await h.sql('SELECT original_name AS n FROM media WHERE id=12'))[0].n, 'Kế hoạch.pdf');
    assert.equal((await h.sql('SELECT original_name AS n FROM media WHERE id=11'))[0].n, 'Ảnh lễ.webp');

    // Người triển khai chỉ có phần trong git
    fs.rmSync(path.join(dir, 'private'), { recursive: true });
    assert.throws(() => readPackage({ dir }), /--no-accounts/);
    assert.deepEqual((await load(readPackage({ dir, accounts: false }))).problems, []);
    assert.equal((await h.sql('SELECT COUNT(*) AS n FROM users'))[0].n, 0);
    assert.equal((await h.api('GET', '/api/v1/public/posts/dem-hoi')).status, 200);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('file nguồn bị mất hoặc sai dung lượng: báo rõ file nào, dữ liệu còn lại vẫn chuyển', async () => {
  await db.query("INSERT INTO media (id, storage_key, original_name, mime_type, size_bytes, source) VALUES (13, 'uploads/2026/12/mat.webp', 'mat.webp', 'image/webp', 5, 'upload')");
  const r = await run({ reset: true });
  assert.deepEqual(r.files.failed.map((f) => f.id), [13]);
  assert.deepEqual(r.problems, []);
});

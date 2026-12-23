'use strict';
/**
 * Chạy Worker thật (wrangler dev = đúng runtime của Cloudflare) và gọi như trình duyệt. Các test khác chạy Express trong Node
 * nên không thấy được khác biệt của runtime: đọc file tải lên, sự kiện finish/close, việc chạy nền, file tĩnh CMS.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..', '..');
const PORT = 8799;
const BASE = `http://127.0.0.1:${PORT}`;
const STATE = fs.mkdtempSync(path.join(os.tmpdir(), 'gauvang-worker-'));
const EMAIL = 'worker@test.local';
const PASSWORD = `${crypto.randomBytes(12).toString('hex')}Aa1`;
let child;
let cookie;
let output = '';

before(async () => {
  Object.assign(process.env, { JWT_SECRET: 'test-jwt-secret-only-for-automated-tests-000', PUBLIC_BASE_URL: BASE });
  const { openPlatform, applyMigrations } = require('../../scripts/lib/platform');
  const handle = await openPlatform({ persistTo: STATE });
  await applyMigrations(handle.env.DB);
  await require('../../src/services/auth.service').createUser({ email: EMAIL, password: PASSWORD, displayName: 'QA', role: 'admin' });
  await handle.dispose();

  // File biến riêng (không đọc .dev.vars của máy) và tên riêng (không giành chỗ của `wrangler dev` đang mở, website local đang nối tới nó)
  const envFile = path.join(STATE, 'test.env');
  fs.writeFileSync(envFile, `NODE_ENV=test\nJWT_SECRET=${process.env.JWT_SECRET}\nPUBLIC_BASE_URL=${BASE}\nINTERNAL_API_TOKEN=${'x'.repeat(32)}\n`);
  child = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js'), 'dev', '--name', 'gau-vang-api-test', '--port', String(PORT),
    '--ip', '127.0.0.1', '--inspector-port', '0', '--persist-to', STATE, '--env-file', envFile, '--show-interactive-dev-session=false'],
  { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { output += d; });
  for (let i = 0; ; i++) {
    if (await fetch(`${BASE}/readyz`).then((r) => r.ok, () => false)) break;
    if (i > 120 || child.exitCode !== null) throw new Error(`Worker không khởi động:\n${output.slice(-3000)}`);
    await new Promise((r) => setTimeout(r, 500));
  }
});
after(() => {
  // wrangler sinh tiến trình con (workerd): dừng cả cây tiến trình do chính test này tạo ra
  if (child?.pid && child.exitCode === null) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
    else child.kill('SIGTERM');
  }
  try { fs.rmSync(STATE, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* hệ điều hành tự dọn thư mục tạm */ }
});

const call = async (method, url, { json, form, headers } = {}) => {
  const r = await fetch(`${BASE}/api/v1${url}`, {
    method, headers: { ...(cookie ? { Cookie: cookie } : {}), 'X-Requested-With': 'gauvang-admin', ...(json ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: json ? JSON.stringify(json) : form,
  });
  const text = await r.text();
  return { status: r.status, headers: r.headers, body: text ? JSON.parse(text) : null };
};
const filesForm = (list) => { const f = new FormData(); for (const [buf, name] of list) f.append('files', new Blob([buf]), name); return f; };
const noise = (w, h) => sharp(crypto.randomBytes(w * h * 3), { raw: { width: w, height: h, channels: 3 } });

test('trang CMS, thư viện soạn thảo và font: có đủ, kèm header bảo mật và cache', async () => {
  const page = await fetch(`${BASE}/admin/`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(page.headers.get('x-frame-options'), 'SAMEORIGIN');
  const html = await page.text();
  const css = await (await fetch(`${BASE}/admin/fonts.css`)).text();
  const refs = [...html.matchAll(/(?:src|href)="([^":]+\.(?:js|css|png|svg|webp))[^"]*"/g), ...css.matchAll(/["'(]([^"'()]*vendor\/[^"'()]+\.css)/g)].map((m) => m[1]);
  assert.ok(refs.length > 8, refs.join());
  for (const ref of refs) {
    const r = await fetch(new URL(ref, `${BASE}/admin/`));
    assert.equal(r.status, 200, ref);
    if (ref.includes('vendor/')) assert.equal(r.headers.get('cache-control'), 'public, max-age=604800', ref);
  }
  assert.equal((await fetch(`${BASE}/`, { redirect: 'manual' })).headers.get('location'), '/admin/');
});

test('đăng nhập: sai mật khẩu 401, đúng 200', async () => {
  assert.equal((await call('POST', '/auth/login', { json: { email: EMAIL, password: 'sai-mat-khau-1' } })).status, 401);
  const r = await call('POST', '/auth/login', { json: { email: EMAIL, password: PASSWORD } });
  assert.equal(r.status, 200);
  cookie = r.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('GET', '/admin/posts')).status, 200);
});

test('tải nhiều ảnh lớn cùng lúc: nén WebP, bỏ GPS, xem lại được qua /media', async () => {
  const photo = await noise(3000, 2000).jpeg({ quality: 90 }).withExif({ IFD0: { Make: 'TestCam' }, IFD3: { GPSLatitudeRef: 'N' } }).toBuffer();
  const png = await sharp({ create: { width: 200, height: 100, channels: 3, background: '#c33' } }).png().toBuffer();
  const r = await call('POST', '/admin/media', { form: filesForm([[photo, 'Ảnh lễ.jpg'], [png, 'logo.png'], [Buffer.from('%PDF-1.4\n'), 'kế hoạch.pdf']]) });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.deepEqual(r.body.data.map((m) => m.originalName), ['Ảnh lễ.webp', 'logo.webp', 'kế hoạch.pdf']);
  assert.equal(r.body.data[0].width, 2560);
  const file = await fetch(r.body.data[0].url);
  assert.equal(file.headers.get('content-type'), 'image/webp');
  const data = Buffer.from(await file.arrayBuffer());
  assert.equal((await sharp(data).metadata()).exif, undefined);
  assert.equal((await fetch(r.body.data[0].url, { headers: { range: 'bytes=0-9' } })).status, 206);
});

test('nhiều người tải ảnh cùng lúc: xếp hàng, tất cả đều xong (lượt được trả sau mỗi request)', async () => {
  const img = await noise(1200, 900).jpeg().toBuffer();
  const res = await Promise.all(Array.from({ length: 5 }, (_, i) => call('POST', '/admin/media', { form: filesForm([[img, `cung-luc-${i}.jpg`]]) })));
  assert.deepEqual(res.map((r) => r.status), [201, 201, 201, 201, 201]);
});

test('file hỏng hoặc quá 25MB: báo lỗi rõ, không sập, request sau vẫn chạy', async () => {
  const bad = await call('POST', '/admin/media', { form: filesForm([[Buffer.from('khong phai anh'), 'x.jpg']]) });
  assert.equal(bad.status, 400);
  const big = await call('POST', '/admin/media', { form: filesForm([[Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(26 * 1024 * 1024)]), 'to.pdf']]) });
  assert.equal(big.status, 413);
  assert.match(big.body.error.message, /quá lớn/);
  assert.equal((await call('GET', '/admin/media')).status, 200);
});

test('đăng bài rồi xem ở API công khai; xoá ảnh đang dùng bị chặn', async () => {
  const media = (await call('GET', '/admin/media?q=anh le')).body.data[0];
  const post = await call('POST', '/admin/posts', { json: { title: 'Bài thử trên Worker', status: 'published', contentHtml: `<p>Xin chào</p><p><img src="${media.url}"></p>` } });
  assert.equal(post.status, 201, JSON.stringify(post.body));
  const pub = await call('GET', `/public/posts/${post.body.data.slug}`);
  assert.equal(pub.status, 200);
  assert.match(pub.body.data.contentHtml, /width="2560"/);
  assert.equal((await call('DELETE', `/admin/media/${media.id}`)).status, 409);
  // Nhật ký ghi SAU khi đã trả lời (việc chạy nền): runtime không được cắt giữa chừng
  await new Promise((r) => setTimeout(r, 500));
  const activity = (await call('GET', '/admin/dashboard')).body.data.recentActivity;
  assert.ok(activity.some((a) => a.entity === 'post' && a.entityId === String(post.body.data.id)), JSON.stringify(activity));
});

test('đăng nhập sai quá nhiều lần: 429', async () => {
  let last;
  for (let i = 0; i < 12; i++) last = await call('POST', '/auth/login', { json: { email: 'ai-do@test.local', password: 'sai-mat-khau-1' }, headers: { 'X-Forwarded-For': `9.9.9.${i}` } });
  assert.equal(last.status, 429, 'đổi X-Forwarded-For giả không được né giới hạn');
});

test('runtime không báo lỗi hay cảnh báo "treo"', () => {
  const bad = output.split('\n').filter((l) => /\bhanging|will never|Cannot perform I\/O|Uncaught|ERROR/.test(l));
  assert.deepEqual(bad, []);
});

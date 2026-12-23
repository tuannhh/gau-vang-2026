'use strict';
/** Phần riêng của bản Cloudflare: phục vụ file R2, tìm kiếm không dấu, giới hạn API công khai, giới hạn của D1, tải ảnh ngoài. */
process.env.TEST_INTERNAL_TOKEN = 'test-internal-token-000000000000000000000';
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serveMedia } = require('../src/storage/serve');
const { fetchBuffer } = require('../src/common/safe-fetch');

let E;
before(async () => {
  await h.start();
  E = await h.createUser({ email: 'editor@test.local', role: 'editor' });
});
after(h.stop);

const admin = (method, path, body) => h.api(method, `/api/v1/admin${path}`, { cookie: E.cookie, body });

// ---- Phục vụ file ----
const KEY = 'uploads/2026/12/0123456789abcdef0123456789abcdef.mp4';
const get = (path, headers = {}, method = 'GET') => serveMedia(new Request(`http://x${path}`, { method, headers }), h.env.MEDIA);

test('/media: trả file kèm loại nội dung, cache 1 năm, ETag; hỏi lại bằng ETag được 304', async () => {
  await h.env.MEDIA.put(KEY, '0123456789', { httpMetadata: { contentType: 'video/mp4' } });
  const r = await get(`/media/${KEY}`);
  assert.equal(r.status, 200);
  assert.equal(await r.text(), '0123456789');
  assert.equal(r.headers.get('content-type'), 'video/mp4');
  assert.match(r.headers.get('cache-control'), /immutable/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await get(`/media/${KEY}`, { 'if-none-match': r.headers.get('etag') })).status, 304);
});

test('/media: tua video (Range) trả đúng đoạn; ngoài phạm vi 416', async () => {
  for (const [range, body, cr] of [['bytes=2-4', '234', 'bytes 2-4/10'], ['bytes=7-', '789', 'bytes 7-9/10'], ['bytes=-3', '789', 'bytes 7-9/10'], ['bytes=5-999', '56789', 'bytes 5-9/10']]) {
    const r = await get(`/media/${KEY}`, { range });
    assert.equal(r.status, 206, range);
    assert.equal(await r.text(), body, range);
    assert.equal(r.headers.get('content-range'), cr);
  }
  assert.equal((await get(`/media/${KEY}`, { range: 'bytes=50-60' })).status, 416);
});

test('/media: không có file, đường dẫn lạ, đi ngược thư mục → 404; ghi/xoá → 405', async () => {
  await h.env.MEDIA.put('private/secret.txt', 'x');
  for (const p of ['/media/uploads/khong-co.png', '/media/private/secret.txt', '/media/uploads/%2e%2e/private/secret.txt', '/media/uploads/..%2fprivate/secret.txt']) {
    assert.equal((await get(p)).status, 404, p);
  }
  assert.equal((await get(`/media/${KEY}`, {}, 'DELETE')).status, 405);
  assert.ok(await h.env.MEDIA.head(KEY));
});

// ---- Tìm kiếm ----
test('tìm kiếm không phân biệt dấu và hoa thường: bài viết, thư viện file, người đạt giải; ký tự % và _ hiểu đúng nghĩa đen', async () => {
  await admin('POST', '/posts', { title: 'Đêm vinh danh Gấu Vàng', excerpt: 'Nguyễn Văn A nhận giải 100%', status: 'published' });
  const found = async (q) => (await h.api('GET', `/api/v1/public/posts?q=${encodeURIComponent(q)}`)).body.meta.total;
  for (const q of ['gau vang', 'GẤU VÀNG', 'dem vinh', 'Đêm', 'nguyen van', '100%']) assert.equal(await found(q), 1, q);
  for (const q of ['khong co', '1%0', 'g_u']) assert.equal(await found(q), 0, q);

  const f = new FormData();
  f.append('files', new Blob([Buffer.from('%PDF-1.4\n')]), 'Ke hoach.pdf');
  await h.api('POST', '/api/v1/admin/media', { cookie: E.cookie, form: f });
  assert.equal((await admin('GET', '/media?q=KẾ HOẠCH')).body.meta.total, 1);

  const award = (await admin('POST', '/awards', { name: 'Mũi tên vàng' })).body.data;
  const l = (await admin('POST', '/laureates', { year: 2025, awardId: award.id, fullName: 'Trần Thị Đào', unit: 'Phòng Kế toán' })).body.data;
  const names = async (q) => (await h.api('GET', `/api/v1/public/laureates?q=${encodeURIComponent(q)}`)).body.meta.total;
  assert.equal(await names('tran thi dao'), 1);
  assert.equal(await names('ke toan'), 1);
  await admin('PUT', `/laureates/${l.id}`, { year: 2025, awardId: award.id, fullName: 'Lê Văn Bình' });
  assert.equal(await names('dao'), 0, 'sửa tên xong phải tìm theo tên mới');
  assert.equal(await names('le van binh'), 1);
});

// ---- Giới hạn của D1 ----
test('từ khoá dài 100 ký tự và bài có hơn 100 ảnh: không vấp giới hạn của D1', async () => {
  assert.equal((await h.api('GET', `/api/v1/public/posts?q=${encodeURIComponent('ạ'.repeat(100))}`)).status, 200);
  const keys = Array.from({ length: 150 }, (_, i) => `uploads/2026/12/${String(i).padStart(32, '0')}.webp`);
  await h.env.DB.batch(keys.map((k) => h.env.DB.prepare("INSERT INTO media (storage_key, original_name, mime_type, size_bytes, width, height) VALUES (?, 'a.webp', 'image/webp', 1, 20, 10)").bind(k)));
  const html = keys.map((k) => `<img src="http://test.local/media/${k}">`).join('');
  const r = await admin('POST', '/posts', { title: 'Nhiều ảnh', contentHtml: html, status: 'published' });
  assert.equal(r.status, 201);
  const pub = await h.api('GET', `/api/v1/public/posts/${r.body.data.slug}`);
  assert.equal(pub.status, 200);
  assert.equal([...pub.body.data.contentHtml.matchAll(/width="20"/g)].length, 150);
});

test('nội dung vượt cỡ dòng của D1: 400 kèm lời nhắn, không phải 500', async () => {
  const r = await admin('POST', '/posts', { title: 'Quá dài', contentHtml: `<p>${'ế'.repeat(900_000)}</p>` });
  assert.equal(r.status, 400);
  assert.match(r.body.error.message, /quá dài/);
});

// ---- Giới hạn API công khai ----
test('API công khai: website render không bị tính; khách qua website tính theo IP thật; vượt mức 429', async () => {
  const platform = require('../src/platform');
  const real = platform.env;
  const keys = [];
  platform.init({ env: { DB: real.DB, MEDIA: real.MEDIA, IMAGES: real.IMAGES, PUBLIC_LIMITER: { limit: async ({ key }) => { keys.push(key); return { success: key !== '203.0.113.9' }; } } } });
  const site = (headers) => h.api('GET', '/api/v1/public/performances', { headers });
  const token = { 'x-internal-token': process.env.TEST_INTERNAL_TOKEN };
  try {
    assert.equal((await site(token)).status, 200);
    assert.deepEqual(keys, [], 'lượt render của website không được tính');
    assert.equal((await site({ ...token, 'x-client-ip': '203.0.113.9' })).status, 429);
    assert.equal((await site({ 'x-client-ip': '203.0.113.9' })).status, 200, 'không có mã nội bộ thì không tin IP khách tự khai');
    platform.init({ env: { DB: real.DB, PUBLIC_LIMITER: { limit: async () => { throw new Error('limiter down'); } } } });
    assert.equal((await site({})).status, 200, 'bộ đếm lỗi không được làm website ngừng chạy');
  } finally { platform.init({ env: real }); }
});

// ---- Tải ảnh từ link ngoài ----
const dnsOf = (map) => ({ resolve4: async (n) => { if (!map[n]) throw new Error('ENOTFOUND'); return map[n]; }, resolve6: async () => [] });
const resolver = dnsOf({ 'anh.example.com': ['93.184.216.34'], 'noi-bo.example.com': ['10.0.0.5'], 'lan.example.com': ['93.184.216.34', '169.254.169.254'] });

test('tải ảnh ngoài: chặn địa chỉ nội bộ (viết thẳng, qua tên miền, qua chuyển hướng), không gửi request nào tới đó', async () => {
  const calls = [];
  const fetchImpl = async (u) => {
    calls.push(String(u));
    return String(u).includes('/chuyen') ? new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest' } }) : new Response('ok');
  };
  const load = (u) => fetchBuffer(u, { resolver, fetchImpl, maxBytes: 100 });
  for (const u of ['http://127.0.0.1/a', 'http://2130706433/a', 'http://[::1]/a', 'http://[::ffff:10.0.0.1]/a', 'http://localhost/a', 'http://may.local/a',
    'http://noi-bo.example.com/a', 'http://lan.example.com/a', 'ftp://anh.example.com/a', 'http://anh.example.com:8080/a', 'http://u:p@anh.example.com/a']) {
    await assert.rejects(load(u), (e) => e.code === 'EBLOCKED', u);
  }
  assert.deepEqual(calls, []);
  await assert.rejects(load('https://anh.example.com/chuyen'), (e) => e.code === 'EBLOCKED');
  assert.equal(calls.length, 1, 'không được đi theo chuyển hướng tới địa chỉ nội bộ');
  assert.equal((await load('https://anh.example.com/a')).toString(), 'ok');
});

test('tải ảnh ngoài: quá dung lượng thì dừng, chuyển hướng vòng lặp thì dừng', async () => {
  const big = async () => new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(60)); } }));
  await assert.rejects(fetchBuffer('https://anh.example.com/a', { resolver, fetchImpl: big, maxBytes: 100 }), /quá lớn/);
  let n = 0;
  const loop = async () => { n++; return new Response(null, { status: 302, headers: { location: '/lai' } }); };
  await assert.rejects(fetchBuffer('https://anh.example.com/a', { resolver, fetchImpl: loop }), /nhiều lần/);
  assert.equal(n, 4);
});

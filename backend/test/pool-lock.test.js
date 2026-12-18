'use strict';
/** Pool nhỏ để tái hiện cạn kết nối khi giữ khoá tên trên 1 kết nối rồi xin thêm kết nối khác cho transaction. */
process.env.DB_POOL_SIZE = '2';
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let E;
const mediaIds = [];
before(async () => {
  await h.start();
  E = await h.createUser({ email: 'editor@test.local', role: 'editor' });
  for (let i = 0; i < 6; i++) {
    const r = await h.sql("INSERT INTO media (storage_key, original_name, mime_type, size_bytes, source) VALUES (?,?,?,?, 'upload')",
      [`uploads/t/pool-${i}.webp`, `pool-${i}.webp`, 'image/webp', 100]);
    mediaIds.push(r.insertId);
  }
});
after(h.stop);

const batch = (year, items) => h.api('POST', '/api/v1/admin/gallery/batch', { cookie: E.cookie, body: { year, items } });

test('[BUG R3 P1-B] nhiều lô album khác năm cùng lúc (nhiều hơn số kết nối pool): tất cả hoàn tất, API khác vẫn chạy', async () => {
  const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error(`quá ${ms}ms: pool cạn kết nối (treo)`)), ms));
  const all = Promise.all(mediaIds.map((m, i) => batch(2001 + i, [{ mediaId: m, caption: `pool ${i}` }])));
  const res = await Promise.race([all, timeout(8000)]);
  assert.deepEqual(res.map((r) => r.status), mediaIds.map(() => 201));
  const other = await Promise.race([h.api('GET', '/api/v1/admin/gallery?year=2001', { cookie: E.cookie }), timeout(3000)]);
  assert.equal(other.status, 200);
});

'use strict';
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

before(h.start);
after(h.stop);

test('healthz không chạm DB, readyz kiểm tra DB', async () => {
  assert.equal((await h.api('GET', '/healthz')).status, 200);
  const r = await h.api('GET', '/readyz');
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'ready');
});

test('GET /public/site trả đủ khối dữ liệu trang chủ', async () => {
  const r = await h.api('GET', '/api/v1/public/site');
  assert.equal(r.status, 200);
  for (const k of ['settings', 'categories', 'awards', 'laureateStats', 'years']) assert.ok(k in r.body.data, `thiếu ${k}`);
});

test('các API công khai khác trả 200 với DB trống', async () => {
  for (const p of ['/posts', '/laureates', '/laureates/names', '/performances', '/gallery']) {
    const r = await h.api('GET', `/api/v1/public${p}`);
    assert.equal(r.status, 200, `${p} → ${r.status}`);
  }
});

test('đường dẫn không tồn tại: 404 dạng JSON thống nhất', async () => {
  const r = await h.api('GET', '/api/v1/khong-co');
  assert.equal(r.status, 404);
  assert.ok(r.body.error && r.body.error.message);
});

test('bài không tồn tại: 404; tham số sai kiểu: 400 không phải 500', async () => {
  assert.equal((await h.api('GET', '/api/v1/public/posts/khong-ton-tai')).status, 404);
  const bad = await h.api('GET', '/api/v1/public/posts?page=abc&limit=-5');
  assert.equal(bad.status, 400);
});

test('JSON hỏng: 400', async () => {
  const res = await fetch(`${h.baseUrl}/api/v1/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'gauvang-admin' }, body: '{bad',
  });
  assert.equal(res.status, 400);
});

test('header bảo mật có mặt', async () => {
  const r = await h.api('GET', '/api/v1/public/site');
  assert.ok(r.headers.get('content-security-policy'));
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('x-powered-by'), null);
});

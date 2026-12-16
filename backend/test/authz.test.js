'use strict';
/** Ma trận phân quyền cho TOÀN BỘ route quản trị: khách 401, biên tập viên 403 ở route chỉ admin, thiếu CSRF 403. */
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let A;
let E;
before(async () => {
  await h.start();
  A = await h.createUser({ email: 'admin@test.local', role: 'admin' });
  E = await h.createUser({ email: 'editor@test.local', role: 'editor' });
});
after(h.stop);

// [method, path, chỉ admin?] — khớp khai báo trong src/routes/admin.routes.js
const ROUTES = [
  ['GET', '/dashboard'],
  ['GET', '/categories'], ['POST', '/categories'], ['PUT', '/categories/999999'], ['DELETE', '/categories/999999'],
  ['GET', '/posts'], ['GET', '/posts/lookup?link=x'], ['GET', '/posts/999999'], ['POST', '/posts'], ['PUT', '/posts/999999'], ['DELETE', '/posts/999999'],
  ['GET', '/media'], ['POST', '/media'], ['POST', '/media/import-drive'], ['GET', '/media/999999/file'], ['DELETE', '/media/999999'],
  ['GET', '/awards'], ['POST', '/awards'], ['PUT', '/awards/999999'], ['DELETE', '/awards/999999'],
  ['GET', '/laureates'], ['GET', '/laureates/years'], ['POST', '/laureates'], ['PUT', '/laureates/999999'], ['DELETE', '/laureates/999999'],
  ['GET', '/gallery'], ['POST', '/gallery/batch'], ['POST', '/gallery'], ['PUT', '/gallery/999999'], ['DELETE', '/gallery/999999'],
  ['GET', '/locations'], ['POST', '/locations'], ['PUT', '/locations/999999'], ['DELETE', '/locations/999999'],
  ['GET', '/performances'], ['POST', '/performances'], ['PUT', '/performances/999999'], ['DELETE', '/performances/999999'],
  ['GET', '/settings'], ['PUT', '/settings', true],
  ['GET', '/users', true], ['POST', '/users', true], ['GET', '/users/import-template', true],
  ['POST', '/users/import/preview', true], ['POST', '/users/import', true], ['PUT', '/users/999999', true],
];

test('đủ 46 route quản trị trong ma trận', () => assert.equal(ROUTES.length, 46));

test('khách chưa đăng nhập: mọi route quản trị trả 401', async () => {
  for (const [m, p] of ROUTES) {
    const r = await h.api(m, `/api/v1/admin${p}`, { body: m === 'GET' ? undefined : {} });
    assert.equal(r.status, 401, `${m} ${p} → ${r.status}`);
  }
});

test('biên tập viên: route chỉ dành cho admin trả 403', async () => {
  for (const [m, p, adminOnly] of ROUTES) {
    if (!adminOnly) continue;
    const r = await h.api(m, `/api/v1/admin${p}`, { cookie: E.cookie, body: m === 'GET' ? undefined : {} });
    assert.equal(r.status, 403, `${m} ${p} → ${r.status}`);
  }
});

test('biên tập viên: route chung không bị chặn quyền (không 401/403)', async () => {
  for (const [m, p, adminOnly] of ROUTES) {
    if (adminOnly) continue;
    const r = await h.api(m, `/api/v1/admin${p}`, { cookie: E.cookie, body: m === 'GET' ? undefined : {} });
    assert.ok(![401, 403].includes(r.status), `${m} ${p} → ${r.status}`);
    assert.ok(r.status < 500, `${m} ${p} → ${r.status} (lỗi hệ thống với dữ liệu rỗng)`);
  }
});

test('lệnh ghi thiếu header CSRF trả 403 (kể cả admin)', async () => {
  for (const [m, p] of ROUTES) {
    if (m === 'GET') continue;
    const r = await h.api(m, `/api/v1/admin${p}`, { cookie: A.cookie, body: {}, csrf: false });
    assert.equal(r.status, 403, `${m} ${p} → ${r.status}`);
  }
});

test('token giả mạo chữ ký bị từ chối', async () => {
  const forged = A.cookie.slice(0, -4) + 'AAAA';
  assert.equal((await h.api('GET', '/api/v1/admin/dashboard', { cookie: forged })).status, 401);
});

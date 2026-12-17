'use strict';
/**
 * Giới hạn đăng nhập sai dùng chung giữa các instance (duyệt 9.2).
 * "Instance thứ 2" = nạp lại toàn bộ mã nguồn (bộ nhớ riêng, pool DB riêng) trên cùng DB test.
 */
const h = require('./helpers/harness');
const path = require('node:path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let second;
let secondUrl;
before(h.start);
after(async () => {
  if (second) await new Promise((r) => second.server.close(r));
  if (second) await second.db.close().catch(() => {});
  await h.stop();
});

async function startSecondInstance() {
  const SRC = path.join(__dirname, '..', 'src') + path.sep;
  const isSrc = (k) => k.startsWith(SRC);
  const saved = {};
  for (const k of Object.keys(require.cache)) if (isSrc(k)) { saved[k] = require.cache[k]; delete require.cache[k]; }
  let app;
  let db;
  try {
    // createApp nạp route/middleware bên trong hàm → phải gọi khi đang dùng bộ module mới
    app = require('../src/app').createApp();
    db = require('../src/repositories/db');
  } finally {
    for (const k of Object.keys(require.cache)) if (isSrc(k)) delete require.cache[k];
    Object.assign(require.cache, saved); // trả lại module cũ cho instance 1
  }
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  second = { server, db };
  secondUrl = `http://127.0.0.1:${server.address().port}`;
}

const loginAt = (base, email) => fetch(`${base}/api/v1/auth/login`, {
  method: 'POST', headers: { 'content-type': 'application/json', 'X-Requested-With': 'gauvang-admin' },
  body: JSON.stringify({ email, password: 'wrong-password-1' }),
});

test('[BUG 9.2] sai 10 lần ở instance 1 → instance 2 cũng chặn (429)', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await loginAt(h.baseUrl, 'flood@test.local')).status, 401);
  assert.equal((await loginAt(h.baseUrl, 'flood@test.local')).status, 429);
  await startSecondInstance();
  const r = await loginAt(secondUrl, 'flood@test.local');
  assert.equal(r.status, 429, 'instance 2 phải thấy số lần sai của instance 1');
});

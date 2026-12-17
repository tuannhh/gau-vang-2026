'use strict';
/** Nhật ký đăng nhập / đổi mật khẩu (duyệt 9.3): đủ để điều tra, không chứa mật khẩu, email đã che. */
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let U;
before(async () => {
  await h.start();
  U = await h.createUser({ email: 'nguyenvana@test.local', role: 'editor' });
});
after(h.stop);

const login = (email, password) => h.api('POST', '/api/v1/auth/login', { body: { email, password } });
const lastAudit = async () => (await h.sql("SELECT user_id, action, entity, entity_id, ip FROM audit_logs WHERE entity='auth' ORDER BY id DESC LIMIT 1"))[0];

test('[BUG 9.3] đăng nhập thành công được ghi nhật ký (người dùng, IP)', async () => {
  assert.equal((await login(U.email, U.password)).status, 200);
  const a = await lastAudit();
  assert.ok(a, 'phải có dòng nhật ký đăng nhập');
  assert.equal(a.action, 'login');
  assert.equal(a.user_id, U.id);
  assert.ok(a.ip);
});

test('[BUG 9.3] đăng nhập sai được ghi nhật ký: email đã che, không có mật khẩu', async () => {
  const secret = 'Sai-mat-khau-dac-biet-9';
  assert.equal((await login('nguyenvana@test.local', secret)).status, 401);
  const a = await lastAudit();
  assert.ok(a, 'phải có dòng nhật ký');
  assert.equal(a.action, 'login_failed');
  assert.equal(a.user_id, null);
  assert.equal(a.entity_id, 'ng***@test.local');
  const all = JSON.stringify(await h.sql('SELECT * FROM audit_logs'));
  assert.ok(!all.includes(secret), 'nhật ký không được chứa mật khẩu');
  assert.ok(!all.includes('nguyenvana@'), 'nhật ký không chứa email đầy đủ');
});

test('[BUG 9.3] đổi mật khẩu được ghi nhật ký; đổi sai mật khẩu cũ cũng được ghi', async () => {
  const u = await h.createUser({ email: 'pw-audit@test.local' });
  await h.api('POST', '/api/v1/auth/change-password', { cookie: u.cookie, body: { currentPassword: 'nope-nope-1', newPassword: 'New-password-123' } });
  let a = await lastAudit();
  assert.equal(a?.action, 'password_change_failed');
  assert.equal(a.user_id, u.id);
  const ok = await h.api('POST', '/api/v1/auth/change-password', { cookie: u.cookie, body: { currentPassword: u.password, newPassword: 'New-password-123' } });
  assert.equal(ok.status, 200);
  a = await lastAudit();
  assert.equal(a.action, 'password_change');
  assert.equal(a.user_id, u.id);
});

test('nhật ký đăng nhập không làm đầy mục "Hoạt động gần đây" của trang tổng quan', async () => {
  const adm = await h.createUser({ email: 'adm-audit@test.local', role: 'admin' });
  const r = await h.api('GET', '/api/v1/admin/dashboard', { cookie: adm.cookie });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.recentActivity.every((x) => x.entity !== 'auth'));
});

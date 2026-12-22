'use strict';
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let admin;
before(async () => {
  await h.start();
  admin = await h.createUser({ email: 'admin.a@test.local', role: 'admin' });
});
after(h.stop);

const login = (email, password, opts = {}) => h.api('POST', '/api/v1/auth/login', { body: { email, password }, ...opts });

test('đăng nhập đúng: 200, cookie httpOnly + SameSite=Strict, không trả hash', async () => {
  const r = await login(admin.email, admin.password);
  assert.equal(r.status, 200);
  const sc = r.headers.get('set-cookie') || '';
  assert.match(sc, /^gv_admin=/);
  assert.match(sc, /HttpOnly/i);
  assert.match(sc, /SameSite=Strict/i);
  assert.equal(r.body.data.email, admin.email);
  assert.ok(!JSON.stringify(r.body).includes('$2'), 'không được lộ password hash');
});

test('sai mật khẩu và email không tồn tại trả cùng 401 + cùng thông điệp (chống dò email)', async () => {
  const a = await login(admin.email, 'wrong-password-xx');
  const b = await login('nobody@test.local', 'wrong-password-xx');
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.body.error.message, b.body.error.message);
});

test('tài khoản bị khoá không đăng nhập được', async () => {
  const k = await h.createUser({ email: 'locked@test.local', isActive: false });
  const r = await login(k.email, k.password);
  assert.equal(r.status, 401);
});

test('đăng nhập thiếu header CSRF bị chặn 403', async () => {
  const r = await login(admin.email, admin.password, { csrf: false });
  assert.equal(r.status, 403);
});

test('[BUG P1-7] thời gian từ chối email không tồn tại ~ bằng sai mật khẩu (bcrypt cùng cost)', async () => {
  // Tài khoản tạo qua API dùng cost thật của hệ thống
  const created = await h.api('POST', '/api/v1/admin/users', {
    cookie: admin.cookie,
    body: { email: 'timing@test.local', displayName: 'Timing', role: 'editor', password: 'Timing-password-1' },
  });
  assert.equal(created.status, 201);
  // Đo thời gian CPU của tiến trình (server chạy cùng tiến trình với test), không đo giờ đồng hồ: các file test
  // khác chạy song song tranh CPU làm giờ đồng hồ lệch hơn 2 lần dù code đúng (CI đỏ ngày 18/12/2026).
  const time = async (email) => {
    const start = process.cpuUsage();
    const r = await login(email, 'definitely-wrong-1');
    assert.equal(r.status, 401, 'mẫu đo phải là lần từ chối thật, không phải 429');
    const used = process.cpuUsage(start);
    return (used.user + used.system) / 1000;
  };
  const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  // 5 mẫu mỗi loại, đo xen kẽ để nhiễu máy chia đều; xoá bộ đếm giới hạn đăng nhập để không chạm ngưỡng 10 lần
  await h.sql('DELETE FROM rate_limits');
  const k = [];
  const u = [];
  for (let i = 0; i < 5; i++) { k.push(await time('timing@test.local')); u.push(await time('ghost@test.local')); }
  await h.sql('DELETE FROM rate_limits');
  const known = median(k);
  const unknown = median(u);
  const ratio = known / unknown;
  // Ngưỡng gốc 0,5–2 (Round 1); so sánh hai cách đo: evidence/round3/r3-05b-cpu-time.txt
  assert.ok(ratio > 0.5 && ratio < 2, `chênh thời gian CPU lộ email tồn tại: có tài khoản ${known.toFixed(0)}ms, không có ${unknown.toFixed(0)}ms`);
});

test('[BUG P1-7] email không tồn tại vẫn so bcrypt với hash cùng cost với mật khẩu thật (kiểm tra xác định, không phụ thuộc thời gian)', async () => {
  const bcrypt = require('bcryptjs');
  const { BCRYPT_COST } = require('../src/services/auth.service');
  const orig = bcrypt.compare;
  const seen = [];
  bcrypt.compare = (plain, hash, ...rest) => { seen.push(hash); return orig.call(bcrypt, plain, hash, ...rest); };
  try {
    const r = await login('nobody-cost@test.local', 'definitely-wrong-1');
    assert.equal(r.status, 401);
  } finally {
    bcrypt.compare = orig;
  }
  assert.equal(seen.length, 1, 'email không tồn tại phải vẫn chạy bcrypt.compare đúng 1 lần');
  assert.equal(bcrypt.getRounds(seen[0]), BCRYPT_COST);
});

test('/auth/me: có phiên trả người dùng, không có phiên 401', async () => {
  const ok = await h.api('GET', '/api/v1/auth/me', { cookie: admin.cookie });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.id, admin.id);
  const no = await h.api('GET', '/api/v1/auth/me');
  assert.equal(no.status, 401);
});

test('đổi mật khẩu: sai mật khẩu cũ không đổi gì; đúng thì phiên cũ hết hiệu lực', async () => {
  const u = await h.createUser({ email: 'pw@test.local' });
  const before = (await h.sql('SELECT password_hash FROM users WHERE id=?', [u.id]))[0].password_hash;
  const bad = await h.api('POST', '/api/v1/auth/change-password', { cookie: u.cookie, body: { currentPassword: 'nope-nope-1', newPassword: 'New-password-123' } });
  assert.equal(bad.status, 400);
  assert.equal((await h.sql('SELECT password_hash FROM users WHERE id=?', [u.id]))[0].password_hash, before);

  const ok = await h.api('POST', '/api/v1/auth/change-password', { cookie: u.cookie, body: { currentPassword: u.password, newPassword: 'New-password-123' } });
  assert.equal(ok.status, 200);
  const old = await h.api('GET', '/api/v1/auth/me', { cookie: u.cookie });
  assert.equal(old.status, 401, 'token cũ phải bị thu hồi sau khi đổi mật khẩu');
});

test('đăng xuất xoá cookie', async () => {
  const r = await h.api('POST', '/api/v1/auth/logout', { cookie: admin.cookie });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('set-cookie') || '', /gv_admin=;/);
});

test('giới hạn đăng nhập: vượt 10 lần/15 phút trả 429', async () => {
  let last;
  for (let i = 0; i < 12; i++) {
    last = await login('flood@test.local', 'x');
    if (last.status === 429) break;
  }
  assert.equal(last.status, 429);
});

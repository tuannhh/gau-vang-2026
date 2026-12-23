'use strict';
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let A;
let B;
let E;
before(async () => {
  await h.start();
  A = await h.createUser({ email: 'a@test.local', role: 'admin' });
  B = await h.createUser({ email: 'b@test.local', role: 'admin' });
  E = await h.createUser({ email: 'e@test.local', role: 'editor' });
});
after(h.stop);

const put = (actor, target, body) => h.api('PUT', `/api/v1/admin/users/${target.id}`, { cookie: actor.cookie, body });
const activeAdmins = async () => (await h.sql("SELECT COUNT(*) AS n FROM users WHERE role='admin' AND is_active=1"))[0].n;

test('biên tập viên không vào được quản lý tài khoản (403)', async () => {
  assert.equal((await h.api('GET', '/api/v1/admin/users', { cookie: E.cookie })).status, 403);
  assert.equal((await h.api('POST', '/api/v1/admin/users', { cookie: E.cookie, body: {} })).status, 403);
});

test('danh sách tài khoản không chứa password hash', async () => {
  const r = await h.api('GET', '/api/v1/admin/users', { cookie: A.cookie });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.length >= 3);
  assert.ok(!JSON.stringify(r.body).includes('$2'));
});

test('tạo tài khoản: email lưu chữ thường; trùng email 409', async () => {
  const body = { email: 'New.User@Test.Local', displayName: 'Người mới', role: 'editor', password: 'Password-1234' };
  const r = await h.api('POST', '/api/v1/admin/users', { cookie: A.cookie, body });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.email, 'new.user@test.local');
  const dup = await h.api('POST', '/api/v1/admin/users', { cookie: A.cookie, body });
  assert.equal(dup.status, 409);
});

test('không tự khoá được chính mình', async () => {
  const r = await put(A, A, { displayName: 'A', role: 'admin', isActive: false });
  assert.equal(r.status, 400);
});

test('khoá tài khoản thì phiên của người đó hết hiệu lực ngay', async () => {
  const v = await h.createUser({ email: 'victim@test.local' });
  assert.equal((await h.api('GET', '/api/v1/auth/me', { cookie: v.cookie })).status, 200);
  assert.equal((await put(A, v, { displayName: 'V', role: 'editor', isActive: false })).status, 200);
  assert.equal((await h.api('GET', '/api/v1/auth/me', { cookie: v.cookie })).status, 401);
});

test('hạ quyền khi chỉ còn 1 admin bị chặn', async () => {
  // Tạm khoá B để A là admin duy nhất
  await h.sql('UPDATE users SET is_active=0 WHERE id=?', [B.id]);
  try {
    // A tự hạ quyền mình khi là admin cuối
    const r = await put(A, A, { displayName: 'A', role: 'editor', isActive: true });
    assert.equal(r.status, 400);
    assert.equal(await activeAdmins(), 1);
  } finally {
    await h.sql("UPDATE users SET is_active=1, role='admin' WHERE id IN (?,?)", [A.id, B.id]);
  }
});

test('[BUG P1-1] hai admin hạ quyền nhau cùng lúc vẫn phải còn ít nhất 1 admin', async () => {
  try {
  for (let round = 0; round < 6; round++) {
    await h.sql("UPDATE users SET role='admin', is_active=1 WHERE id IN (?,?)", [A.id, B.id]);
    await h.sql("UPDATE users SET role='editor' WHERE role='admin' AND id NOT IN (?,?)", [A.id, B.id]);
    // Phiên mới cho mỗi vòng (token_version có thể đã tăng ở vòng trước)
    const ca = { cookie: h.cookieFor((await h.sql('SELECT id, role, token_version AS tokenVersion FROM users WHERE id=?', [A.id]))[0]) };
    const cb = { cookie: h.cookieFor((await h.sql('SELECT id, role, token_version AS tokenVersion FROM users WHERE id=?', [B.id]))[0]) };
    const [r1, r2] = await Promise.all([
      put(ca, B, { displayName: 'B', role: 'editor', isActive: true }),
      put(cb, A, { displayName: 'A', role: 'editor', isActive: true }),
    ]);
    const n = await activeAdmins();
    assert.ok(n >= 1, `vòng ${round}: còn ${n} admin (kết quả ${r1.status}/${r2.status})`);
    // Đúng 1 lệnh thành công; lệnh kia bị từ chối, không được là 500 (deadlock). Từ chối hợp lệ có 2 dạng:
    // 400 — cả hai cùng qua kiểm tra quyền, lệnh sau vấp quy tắc "phải còn 1 admin";
    // 403 — lệnh trước commit xong trước khi lệnh sau kiểm tra quyền: người gửi đã thành editor (máy CI nhanh gặp).
    const sorted = [r1.status, r2.status].sort();
    assert.ok(sorted[0] === 200 && [400, 403].includes(sorted[1]), `vòng ${round}: ${r1.status}/${r2.status}`);
    const roles = (await h.sql('SELECT id, role FROM users WHERE id IN (?,?) ORDER BY id', [A.id, B.id])).map((u) => u.role);
    assert.deepEqual([...roles].sort(), ['admin', 'editor'], `vòng ${round}: A/B phải còn đúng 1 admin, thấy ${roles}`);
  }
  } finally {
    // Luôn trả lại 2 admin cho các test sau, kể cả khi test này đỏ
    await h.sql("UPDATE users SET role='admin', is_active=1 WHERE id IN (?,?)", [A.id, B.id]);
  }
});

test('[BUG P1-1] A hạ quyền B chen vào đúng lúc B sắp hạ quyền A: lệnh sau bị từ chối 400 ngay tại bước ghi', async () => {
  await h.sql("UPDATE users SET role='editor' WHERE role='admin' AND id NOT IN (?,?)", [A.id, B.id]);
  const fresh = async (u) => ({ cookie: h.cookieFor((await h.sql('SELECT id, role, token_version AS tokenVersion FROM users WHERE id=?', [u.id]))[0]) });
  const [ca, cb] = [await fresh(A), await fresh(B)];
  const hold = h.holdBatch(h.hasParam('A bị hạ'));
  try {
    const second = put(cb, A, { displayName: 'A bị hạ', role: 'editor', isActive: true });
    await hold.reached; // đã qua kiểm tra quyền khi vẫn còn 2 admin
    assert.equal((await put(ca, B, { displayName: 'B', role: 'editor', isActive: true })).status, 200);
    hold.release();
    assert.equal((await second).status, 400);
    assert.equal(await activeAdmins(), 1);
  } finally {
    hold.restore();
    await h.sql("UPDATE users SET role='admin', is_active=1 WHERE id IN (?,?)", [A.id, B.id]);
  }
});

test('[BUG P1-1] đổi hồ sơ + mật khẩu là một thao tác: mật khẩu lỗi thì hồ sơ không đổi', async () => {
  const u = await h.createUser({ email: 'atomic@test.local', displayName: 'Tên cũ' });
  // Tiêm lỗi ở bước ghi mật khẩu bằng trigger chỉ có trong DB test
  await h.sql(`CREATE TRIGGER t_fail_pw BEFORE UPDATE ON users WHEN NEW.password_hash <> OLD.password_hash AND OLD.email = 'atomic@test.local'
    BEGIN SELECT RAISE(ABORT, 'injected'); END`);
  try {
    const r = await put(A, u, { displayName: 'Tên mới', role: 'editor', isActive: true, password: 'Brand-new-pass-1' });
    assert.equal(r.status, 500);
    const row = (await h.sql('SELECT display_name FROM users WHERE id=?', [u.id]))[0];
    assert.equal(row.display_name, 'Tên cũ', 'lưu hồ sơ dở dang khi đổi mật khẩu lỗi');
  } finally {
    await h.sql('DROP TRIGGER IF EXISTS t_fail_pw');
  }
});

test('[BUG P2-1] isActive gửi dạng chuỗi "false" phải hiểu là false', async () => {
  const u = await h.createUser({ email: 'strbool@test.local' });
  const r = await put(A, u, { displayName: 'S', role: 'editor', isActive: 'false' });
  assert.equal(r.status, 200);
  const row = (await h.sql('SELECT is_active FROM users WHERE id=?', [u.id]))[0];
  assert.equal(row.is_active, 0, 'chuỗi "false" bị hiểu thành true');
});

test('import Excel: tải mẫu, xem trước không ghi, import tạo đúng và không trả mật khẩu', async () => {
  A.cookie = h.cookieFor((await h.sql('SELECT id, role, token_version AS tokenVersion FROM users WHERE id=?', [A.id]))[0]);
  const tpl = await h.api('GET', '/api/v1/admin/users/import-template', { cookie: A.cookie });
  assert.equal(tpl.status, 200);
  assert.match(tpl.headers.get('content-type'), /spreadsheetml/);

  const { buildXlsx } = require('../src/common/xlsx');
  const xlsx = buildXlsx([{ name: 'Danh sách', rows: [
    ['Email', 'Tên hiển thị', 'Vai trò', 'Mật khẩu'],
    ['imp1@test.local', 'Nhập 1', 'Biên tập viên', 'Import-pass-01'],
    ['imp2@test.local', 'Nhập 2', 'Quản trị viên', 'Import-pass-02'],
    ['a@test.local', 'Trùng', 'Biên tập viên', 'Import-pass-03'],
    ['sai-email', 'Lỗi', 'Biên tập viên', 'Import-pass-04'],
  ] }]);
  const form = () => { const f = new FormData(); f.append('file', new Blob([xlsx]), 'ds.xlsx'); return f; };
  const count = async () => (await h.sql('SELECT COUNT(*) AS n FROM users'))[0].n;
  const before = await count();
  const pv = await h.api('POST', '/api/v1/admin/users/import/preview', { cookie: A.cookie, form: form() });
  assert.equal(pv.status, 200);
  assert.equal(await count(), before, 'xem trước không được ghi');
  const run = await h.api('POST', '/api/v1/admin/users/import', { cookie: A.cookie, form: form() });
  assert.equal(run.status, 200);
  assert.equal(await count(), before + 2);
  assert.ok(!run.raw.includes('Import-pass'), 'kết quả không được chứa mật khẩu');
  const again = await h.api('POST', '/api/v1/admin/users/import', { cookie: A.cookie, form: form() });
  assert.equal(again.status, 200);
  assert.equal(await count(), before + 2, 'import lại không tạo trùng');
});

test('[BUG 9.12] sửa tài khoản thiếu isActive → 400, không âm thầm khoá tài khoản', async () => {
  const u = await h.createUser({ email: 'missing-active@test.local' });
  const r = await put(A, u, { displayName: 'Đổi tên', role: 'editor' });
  assert.equal(r.status, 400);
  assert.match(r.body.error.message, /hoạt động/i);
  const row = (await h.sql('SELECT is_active, display_name FROM users WHERE id=?', [u.id]))[0];
  assert.equal(row.is_active, 1, 'tài khoản không được bị khoá');
  assert.notEqual(row.display_name, 'Đổi tên', 'không lưu gì khi thiếu trường bắt buộc');
});

test('[BUG R3 9.12] isActive: null → 400, giữ nguyên trạng thái và phiên đăng nhập', async () => {
  const u = await h.createUser({ email: 'null-active@test.local' });
  const before = (await h.sql('SELECT token_version FROM users WHERE id=?', [u.id]))[0].token_version;
  const r = await put(A, u, { displayName: 'Đổi tên null', role: 'editor', isActive: null });
  assert.equal(r.status, 400);
  const row = (await h.sql('SELECT is_active, display_name, token_version FROM users WHERE id=?', [u.id]))[0];
  assert.equal(row.is_active, 1, 'null bị hiểu thành false → khoá nhầm tài khoản');
  assert.notEqual(row.display_name, 'Đổi tên null');
  assert.equal(row.token_version, before, 'phiên đăng nhập không được bị huỷ');
});

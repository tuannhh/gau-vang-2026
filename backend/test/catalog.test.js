'use strict';
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let A;
before(async () => {
  await h.start();
  A = await h.createUser({ email: 'admin@test.local', role: 'admin' });
});
after(h.stop);

const post = (path, body) => h.api('POST', `/api/v1/admin${path}`, { cookie: A.cookie, body });
const put = (path, body) => h.api('PUT', `/api/v1/admin${path}`, { cookie: A.cookie, body });

test('chuyên mục: tạo cấp 3 trực tiếp bị chặn (400)', async () => {
  const top = await post('/categories', { name: 'Cha trực tiếp' });
  const mid = await post('/categories', { name: 'Con trực tiếp', parentId: top.body.data.id });
  assert.equal(mid.status, 201);
  const deep = await post('/categories', { name: 'Cháu trực tiếp', parentId: mid.body.data.id });
  assert.equal(deep.status, 400);
});

test('[BUG B07] chuyển chuyên mục đang có con vào dưới chuyên mục khác → 400 (không thành 3 cấp)', async () => {
  const c = (await post('/categories', { name: 'Gốc C' })).body.data;
  const a = (await post('/categories', { name: 'Gốc A' })).body.data;
  const b = (await post('/categories', { name: 'Con B', parentId: a.id })).body.data;
  const r = await put(`/categories/${a.id}`, { name: 'Gốc A', parentId: c.id });
  assert.equal(r.status, 400);
  assert.match(r.body.error.message, /2 cấp/);
  const row = (await h.sql('SELECT parent_id FROM categories WHERE id=?', [a.id]))[0];
  assert.equal(row.parent_id, null, 'A vẫn là chuyên mục gốc');
  assert.equal((await h.sql('SELECT parent_id FROM categories WHERE id=?', [b.id]))[0].parent_id, a.id);
});

test('chuyên mục không có con vẫn chuyển vào dưới chuyên mục khác được', async () => {
  const c = (await post('/categories', { name: 'Gốc D' })).body.data;
  const a = (await post('/categories', { name: 'Lẻ E' })).body.data;
  const r = await put(`/categories/${a.id}`, { name: 'Lẻ E', parentId: c.id });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.parentId, c.id);
});

test('[BUG B08] giải thưởng có tên không tạo được slug (chỉ ký hiệu) → 400, không lưu', async () => {
  const before = (await h.sql('SELECT COUNT(*) AS n FROM awards'))[0].n;
  const r = await post('/awards', { name: '★★★' });
  assert.equal(r.status, 400);
  assert.match(r.body.error.message, /tên giải/i);
  assert.equal((await h.sql('SELECT COUNT(*) AS n FROM awards'))[0].n, before);
});

test('giải thưởng: tên tiếng Việt bình thường tự sinh slug', async () => {
  const r = await post('/awards', { name: 'Ấn kiếm Ngọc thử' });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.slug, 'an-kiem-ngoc-thu');
});

test('[BUG R3 B07] chuyển A xuống C và tạo B dưới A chạy đồng thời → không hình thành 3 cấp', async () => {
  const c = (await post('/categories', { name: 'Gốc đồng thời C' })).body.data;
  const a = (await post('/categories', { name: 'Gốc đồng thời A' })).body.data;
  // Lệnh chuyển A chậm 1 giây ngay lúc ghi → lệnh tạo B chen vào giữa bước kiểm tra và bước ghi
  await h.sql(`CREATE TRIGGER t_slow_cat_move BEFORE UPDATE ON categories FOR EACH ROW
    BEGIN IF NEW.name = 'slowmove A' THEN DO SLEEP(1); END IF; END`);
  try {
    const move = put(`/categories/${a.id}`, { name: 'slowmove A', parentId: c.id });
    await new Promise((r) => setTimeout(r, 300));
    const child = await post('/categories', { name: 'Con đồng thời B', parentId: a.id });
    const moved = await move;
    const depth3 = await h.sql(`SELECT COUNT(*) AS n FROM categories x JOIN categories y ON x.parent_id = y.id
      WHERE y.parent_id IS NOT NULL`);
    assert.equal(depth3[0].n, 0, `đã có chuyên mục cấp 3 (chuyển: ${moved.status}, tạo con: ${child.status})`);
    assert.ok([moved.status, child.status].includes(400), 'một trong hai thao tác phải bị từ chối');
  } finally {
    await h.sql('DROP TRIGGER IF EXISTS t_slow_cat_move');
  }
});

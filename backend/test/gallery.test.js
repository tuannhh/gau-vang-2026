'use strict';
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let E;
const mediaIds = [];
before(async () => {
  await h.start();
  E = await h.createUser({ email: 'editor@test.local', role: 'editor' });
  for (let i = 0; i < 4; i++) {
    const r = await h.sql("INSERT INTO media (storage_key, original_name, mime_type, size_bytes, source) VALUES (?,?,?,?, 'upload')",
      [`uploads/t/${i}.webp`, `${i}.webp`, 'image/webp', 100]);
    mediaIds.push(r.insertId);
  }
});
after(h.stop);

const batch = (year, items) => h.api('POST', '/api/v1/admin/gallery/batch', { cookie: E.cookie, body: { year, items } });
const countYear = async (y) => (await h.sql('SELECT COUNT(*) AS n FROM gallery_items WHERE year=?', [y]))[0].n;

test('thêm lô ảnh: 201, thứ tự nối tiếp ảnh đã có', async () => {
  const a = await batch(2024, [{ mediaId: mediaIds[0] }, { mediaId: mediaIds[1] }]);
  assert.equal(a.status, 201);
  const b = await batch(2024, [{ mediaId: mediaIds[2] }]);
  assert.equal(b.status, 201);
  const rows = await h.sql('SELECT media_id, sort_order FROM gallery_items WHERE year=2024 ORDER BY sort_order');
  assert.deepEqual(rows.map((r) => r.media_id), [mediaIds[0], mediaIds[1], mediaIds[2]]);
});

test('ảnh không tồn tại trong lô: 400, không thêm ảnh nào', async () => {
  const before = await countYear(2023);
  const r = await batch(2023, [{ mediaId: mediaIds[0] }, { mediaId: 987654 }]);
  assert.equal(r.status, 400);
  assert.equal(await countYear(2023), before);
});

test('[BUG P1-3] lỗi DB ở ảnh thứ 3 của lô: không được để lại 2 ảnh đầu', async () => {
  await h.sql(`CREATE TRIGGER t_fail_gal BEFORE INSERT ON gallery_items FOR EACH ROW
    BEGIN IF NEW.caption = '__fail__' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'injected'; END IF; END`);
  try {
    const before = await countYear(2022);
    const r = await batch(2022, [{ mediaId: mediaIds[0] }, { mediaId: mediaIds[1] }, { mediaId: mediaIds[2], caption: '__fail__' }]);
    assert.equal(r.status, 500);
    assert.equal(await countYear(2022), before, 'lô ảnh bị ghi dở dang');
  } finally {
    await h.sql('DROP TRIGGER IF EXISTS t_fail_gal');
  }
});

test('[BUG R2-06] album đã xoá ảnh giữa danh sách (1, 3): lô mới nối tiếp từ 4, không trùng thứ tự', async () => {
  for (const [i, so] of [[0, 1], [1, 3]]) {
    await h.sql('INSERT INTO gallery_items (year, media_id, sort_order, is_visible) VALUES (2021, ?, ?, 1)', [mediaIds[i], so]);
  }
  assert.equal((await batch(2021, [{ mediaId: mediaIds[2] }])).status, 201);
  const orders = (await h.sql('SELECT sort_order FROM gallery_items WHERE year=2021 ORDER BY sort_order')).map((r) => r.sort_order);
  assert.deepEqual(orders, [1, 3, 4]);
});

test('[BUG R2-06] 2 lô cùng năm chạy song song: không trùng thứ tự, mỗi lô liền mạch', async () => {
  // Ảnh có chú thích __slow__ chèn chậm 0,8 giây để 2 lô chồng lên nhau
  await h.sql(`CREATE TRIGGER t_slow_gal BEFORE INSERT ON gallery_items FOR EACH ROW
    BEGIN IF NEW.caption = '__slow__' THEN DO SLEEP(0.8); END IF; END`);
  try {
    const [a, b] = await Promise.all([
      batch(2020, [{ mediaId: mediaIds[0], caption: '__slow__' }, { mediaId: mediaIds[1], caption: 'a2' }]),
      (async () => { await new Promise((r) => setTimeout(r, 200)); return batch(2020, [{ mediaId: mediaIds[2], caption: 'b1' }, { mediaId: mediaIds[3], caption: 'b2' }]); })(),
    ]);
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    const rows = await h.sql('SELECT caption, sort_order FROM gallery_items WHERE year=2020 ORDER BY sort_order');
    const orders = rows.map((r) => r.sort_order);
    assert.equal(new Set(orders).size, orders.length, `trùng thứ tự: ${JSON.stringify(rows)}`);
    const pos = (c) => rows.findIndex((r) => r.caption === c);
    assert.equal(pos('a2') - pos('__slow__'), 1, 'lô A bị xen giữa');
    assert.equal(pos('b2') - pos('b1'), 1, 'lô B bị xen giữa');
  } finally {
    await h.sql('DROP TRIGGER IF EXISTS t_slow_gal');
  }
});

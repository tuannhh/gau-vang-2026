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
  await h.sql(`CREATE TRIGGER t_fail_gal BEFORE INSERT ON gallery_items WHEN NEW.caption = '__fail__'
    BEGIN SELECT RAISE(ABORT, 'injected'); END`);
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
  // Nhiều lượt bắn cùng lúc: cả lô là 1 câu lệnh nên không lô nào chen được vào giữa lô khác
  const names = Array.from({ length: 6 }, (_, i) => [`${i}-1`, `${i}-2`]);
  const res = await Promise.all(names.map(([a, b], i) => batch(2020, [{ mediaId: mediaIds[i % 4], caption: a }, { mediaId: mediaIds[(i + 1) % 4], caption: b }])));
  res.forEach((r) => assert.equal(r.status, 201));
  const rows = await h.sql('SELECT caption, sort_order FROM gallery_items WHERE year=2020 ORDER BY sort_order');
  assert.deepEqual(rows.map((r) => r.sort_order), Array.from({ length: 12 }, (_, i) => i + 1), `thứ tự trùng hoặc hở: ${JSON.stringify(rows)}`);
  for (const [a, b] of names) {
    const pos = (c) => rows.findIndex((r) => r.caption === c);
    assert.equal(pos(b) - pos(a), 1, `lô ${a} bị xen giữa`);
  }
});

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

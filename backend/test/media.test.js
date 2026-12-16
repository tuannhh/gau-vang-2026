'use strict';
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

let E;
before(async () => {
  await h.start();
  E = await h.createUser({ email: 'editor@test.local', role: 'editor' });
});
after(h.stop);

const mediaCount = async () => (await h.sql('SELECT COUNT(*) AS n FROM media'))[0].n;
async function upload(files) {
  const f = new FormData();
  for (const [buf, name] of files) f.append('files', new Blob([buf]), name);
  return h.api('POST', '/api/v1/admin/media', { cookie: E.cookie, form: f });
}

test('tải ảnh PNG: 201, có bản ghi + file trong kho', async () => {
  const r = await upload([[await h.pngBuffer(300, 200), 'anh.png']]);
  assert.equal(r.status, 201);
  assert.equal(r.body.data.length, 1);
  assert.ok(h.storedFiles().includes(r.body.data[0].storageKey));
});

test('file không hỗ trợ: 400, không lưu gì', async () => {
  const before = await mediaCount();
  const r = await upload([[Buffer.from('MZ fake exe content'), 'virus.exe']]);
  assert.equal(r.status, 400);
  assert.equal(await mediaCount(), before);
});

test('[BUG P1-3] lô 2 file có 1 file sai: không được lưu dở file hợp lệ mà vẫn báo lỗi', async () => {
  const beforeCount = await mediaCount();
  const beforeFiles = h.storedFiles().length;
  const r = await upload([[await h.pngBuffer(120, 120), 'ok.png'], [Buffer.from('not an image'), 'bad.txt']]);
  assert.equal(r.status, 400);
  assert.equal(await mediaCount(), beforeCount, 'ảnh hợp lệ đã được lưu trong khi API báo lỗi cả lô');
  assert.equal(h.storedFiles().length, beforeFiles);
});

test('[BUG P2-1] gửi quá 10 file: lỗi nhập liệu 400, không phải 500', async () => {
  const png = await h.pngBuffer(20, 20);
  const r = await upload(Array.from({ length: 11 }, (_, i) => [png, `a${i}.png`]));
  assert.equal(r.status, 400, `nhận ${r.status}`);
});

test('xoá ảnh đang làm ảnh bìa bài viết bị chặn 409', async () => {
  const m = (await upload([[await h.pngBuffer(90, 90), 'cover.png']])).body.data[0];
  const p = await h.api('POST', '/api/v1/admin/posts', { cookie: E.cookie, body: { title: 'Có ảnh bìa', coverMediaId: m.id } });
  assert.equal(p.status, 201);
  assert.equal((await h.api('DELETE', `/api/v1/admin/media/${m.id}`, { cookie: E.cookie })).status, 409);
});

test('[BUG P1-4] xoá ảnh chỉ được chèn trong nội dung bài viết cũng phải bị chặn', async () => {
  const m = (await upload([[await h.pngBuffer(95, 95), 'inline.png']])).body.data[0];
  const p = await h.api('POST', '/api/v1/admin/posts', {
    cookie: E.cookie, body: { title: 'Ảnh trong bài', contentHtml: `<p>Xem ảnh</p><p><img src="${m.url}" alt=""></p>` },
  });
  assert.equal(p.status, 201);
  const del = await h.api('DELETE', `/api/v1/admin/media/${m.id}`, { cookie: E.cookie });
  assert.equal(del.status, 409, 'ảnh trong bài bị xoá → bài hiện ảnh vỡ');
  assert.ok(h.storedFiles().includes(m.storageKey));
});

test('xoá ảnh không dùng ở đâu: 204, xoá cả bản ghi và file', async () => {
  const m = (await upload([[await h.pngBuffer(70, 70), 'free.png']])).body.data[0];
  assert.equal((await h.api('DELETE', `/api/v1/admin/media/${m.id}`, { cookie: E.cookie })).status, 204);
  assert.equal((await h.sql('SELECT COUNT(*) AS n FROM media WHERE id=?', [m.id]))[0].n, 0);
  assert.ok(!h.storedFiles().includes(m.storageKey));
});

test('GET /media/:id/file chỉ trả ảnh, tài liệu bị từ chối', async () => {
  const img = (await upload([[await h.pngBuffer(40, 40), 'x.png']])).body.data[0];
  const ok = await h.api('GET', `/api/v1/admin/media/${img.id}/file`, { cookie: E.cookie });
  assert.equal(ok.status, 200);
  const pdf = (await upload([[Buffer.from('%PDF-1.4\n%test\n'), 'doc.pdf']])).body.data[0];
  assert.equal((await h.api('GET', `/api/v1/admin/media/${pdf.id}/file`, { cookie: E.cookie })).status, 400);
});

test('[P1-3] lỗi DB ở file thứ 2 của lô: gỡ cả file thứ 1 đã lưu (bản ghi + file trong kho)', async () => {
  await h.sql(`CREATE TRIGGER t_fail_media BEFORE INSERT ON media FOR EACH ROW
    BEGIN IF NEW.original_name LIKE 'fail%' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'injected'; END IF; END`);
  try {
    const beforeCount = await mediaCount();
    const beforeFiles = h.storedFiles().length;
    const r = await upload([[await h.pngBuffer(110, 110), 'first.png'], [await h.pngBuffer(111, 111), 'fail.png']]);
    assert.equal(r.status, 500);
    assert.equal(await mediaCount(), beforeCount, 'còn bản ghi của lô lỗi');
    assert.equal(h.storedFiles().length, beforeFiles, 'còn file mồ côi trong kho');
  } finally {
    await h.sql('DROP TRIGGER IF EXISTS t_fail_media');
  }
});

test('[BUG R2-03] tải JPEG cắt cụt có GPS: byte thật trong kho không còn EXIF; JPEG hỏng hẳn: 400, không lưu', async () => {
  const raw = Buffer.alloc(400 * 400 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24;
  const jpg = await sharp(raw, { raw: { width: 400, height: 400, channels: 3 } }).jpeg({ quality: 70 })
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '21/1 1/1 0/1' } }).toBuffer();
  const r = await upload([[jpg.subarray(0, Math.floor(jpg.length * 0.6)), 'cut.jpg']]);
  assert.equal(r.status, 201);
  const stored = fs.readFileSync(path.join(h.STORAGE_DIR, 'public', r.body.data[0].storageKey));
  assert.equal((await sharp(stored, { failOn: 'none' }).metadata()).exif, undefined, 'kho đang giữ ảnh còn GPS');

  const beforeCount = await mediaCount();
  const beforeFiles = h.storedFiles().length;
  // Đầu JPEG hợp lệ (qua được kiểm tra magic bytes) + dữ liệu rác: sharp không đọc được ở chế độ nào
  const bad = await upload([[Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 0x41)]), 'hong.jpg']]);
  assert.equal(bad.status, 400);
  assert.equal(await mediaCount(), beforeCount);
  assert.equal(h.storedFiles().length, beforeFiles);
});

test('[BUG R2-01] file của lô chưa xong không được hiện cho người khác dùng (bù trừ không xoá nhầm file đã dùng)', async () => {
  // File thứ 2 chậm 1,5 giây rồi lỗi DB: trong khoảng đó người khác mở thư viện không được thấy file thứ 1
  await h.sql(`CREATE TRIGGER t_slow_fail_media BEFORE INSERT ON media FOR EACH ROW
    BEGIN IF NEW.original_name LIKE 'slowfail%' THEN DO SLEEP(1.5); SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'injected'; END IF; END`);
  try {
    const pending = upload([[await h.pngBuffer(130, 130), 'r201-first.png'], [await h.pngBuffer(131, 131), 'slowfail.png']]);
    // Thăm dò liên tục trong lúc lô đang chạy (giống người khác mở thư viện)
    let visible = 0;
    let done = false;
    pending.finally(() => { done = true; });
    while (!done) {
      visible = Math.max(visible, (await h.sql("SELECT id FROM media WHERE original_name LIKE 'r201-first%'")).length);
      await new Promise((r) => setTimeout(r, 50));
    }
    const r = await pending;
    assert.equal(r.status, 500);
    assert.equal(visible, 0, 'file thứ 1 đã hiện trong thư viện trước khi lô hoàn tất → người khác dùng rồi bị bù trừ xoá mất');
    assert.equal((await h.sql("SELECT COUNT(*) AS n FROM media WHERE original_name LIKE 'r201-first%'"))[0].n, 0);
  } finally {
    await h.sql('DROP TRIGGER IF EXISTS t_slow_fail_media');
  }
});

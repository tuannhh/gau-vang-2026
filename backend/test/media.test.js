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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('[BUG R2-02] lưu bài (chứa ảnh X) đang chạy thì xoá X phải chờ và bị từ chối 409', async () => {
  const x = (await upload([[await h.pngBuffer(140, 140), 'r202-save.png']])).body.data[0];
  const p = await h.api('POST', '/api/v1/admin/posts', { cookie: E.cookie, body: { title: 'slowsave bài', contentHtml: '<p>Chưa có ảnh</p>' } });
  assert.equal(p.status, 201);
  // UPDATE bài chậm 1,2 giây (đang trong transaction lưu bài) → xoá X chen vào giữa
  await h.sql(`CREATE TRIGGER t_slow_post_update BEFORE UPDATE ON posts FOR EACH ROW
    BEGIN IF NEW.title LIKE 'slowsave%' THEN DO SLEEP(1.2); END IF; END`);
  try {
    const save = h.api('PUT', `/api/v1/admin/posts/${p.body.data.id}`, {
      cookie: E.cookie, body: { title: 'slowsave bài', contentHtml: `<p><img src="${x.url}" alt=""></p>` },
    });
    await sleep(400);
    const del = await h.api('DELETE', `/api/v1/admin/media/${x.id}`, { cookie: E.cookie });
    assert.equal((await save).status, 200);
    assert.equal(del.status, 409, 'xoá được ảnh mà bài vừa lưu đang dùng → ảnh vỡ');
    assert.equal((await h.sql('SELECT COUNT(*) AS n FROM media WHERE id=?', [x.id]))[0].n, 1);
    assert.ok(h.storedFiles().includes(x.storageKey));
  } finally {
    await h.sql('DROP TRIGGER IF EXISTS t_slow_post_update');
  }
});

test('[BUG R2-02] xoá ảnh X đang chạy thì lưu bài chứa X phải chờ và bị từ chối 400 (không lưu bài có ảnh vỡ)', async () => {
  const x = (await upload([[await h.pngBuffer(141, 141), 'slowdel.png']])).body.data[0];
  await h.sql(`CREATE TRIGGER t_slow_media_delete BEFORE DELETE ON media FOR EACH ROW
    BEGIN IF OLD.original_name LIKE 'slowdel%' THEN DO SLEEP(1.2); END IF; END`);
  try {
    const del = h.api('DELETE', `/api/v1/admin/media/${x.id}`, { cookie: E.cookie });
    await sleep(400);
    const save = await h.api('POST', '/api/v1/admin/posts', {
      cookie: E.cookie, body: { title: 'Bài dùng ảnh đang bị xoá', contentHtml: `<p><img src="${x.url}" alt=""></p>` },
    });
    assert.equal((await del).status, 204);
    assert.equal(save.status, 400, 'bài được lưu với ảnh đã bị xoá → ảnh vỡ');
    assert.equal((await h.sql("SELECT COUNT(*) AS n FROM posts WHERE title='Bài dùng ảnh đang bị xoá'"))[0].n, 0);
  } finally {
    await h.sql('DROP TRIGGER IF EXISTS t_slow_media_delete');
  }
});

test('[BUG R3 P1-A] PUT dùng nội dung cũ: ảnh X đã bị gỡ khỏi bài và xoá trong lúc chờ → PUT bị từ chối, không đưa X trở lại', async () => {
  // Y tạo trước X để có id nhỏ hơn: lệnh lưu khoá Y trước (theo id tăng dần) và chờ ở đó, chưa đụng tới X
  const y = (await upload([[await h.pngBuffer(150, 150), 'p1a-y.png']])).body.data[0];
  const x = (await upload([[await h.pngBuffer(151, 151), 'p1a-x.png']])).body.data[0];
  const p = await h.api('POST', '/api/v1/admin/posts', { cookie: E.cookie, body: { title: 'Bài P1-A', contentHtml: `<p><img src="${x.url}" alt=""></p>` } });
  assert.equal(p.status, 201);
  const mysql = require('mysql2/promise');
  const hold = await mysql.createConnection({ host: '127.0.0.1', port: Number(process.env.TEST_DB_PORT || 3407), user: process.env.TEST_DB_USER || 'root',
    password: process.env.TEST_DB_PASSWORD || 'test-only-root', database: h.DB_NAME });
  try {
    await hold.beginTransaction();
    await hold.query('SELECT id FROM media WHERE id = ? FOR UPDATE', [y.id]);
    // PUT A: soạn từ bản có X, thêm Y → đọc nội dung cũ (có X) rồi chờ khoá Y
    const putA = h.api('PUT', `/api/v1/admin/posts/${p.body.data.id}`, {
      cookie: E.cookie, body: { title: 'Bài P1-A', contentHtml: `<p><img src="${x.url}" alt=""><img src="${y.url}" alt=""></p>` },
    });
    await sleep(400);
    // PUT B gỡ X rồi xoá X: hợp lệ vì không còn bài nào dùng X
    const putB = await h.api('PUT', `/api/v1/admin/posts/${p.body.data.id}`, { cookie: E.cookie, body: { title: 'Bài P1-A', contentHtml: '<p>Đã gỡ ảnh</p>' } });
    assert.equal(putB.status, 200);
    assert.equal((await h.api('DELETE', `/api/v1/admin/media/${x.id}`, { cookie: E.cookie })).status, 204);
    await hold.rollback();
    const a = await putA;
    const html = (await h.sql('SELECT content_html FROM posts WHERE id=?', [p.body.data.id]))[0].content_html;
    assert.equal(a.status, 400, 'PUT A được lưu dù X đã bị xoá → bài có ảnh vỡ');
    assert.ok(!html.includes(x.storageKey), 'URL ảnh đã xoá bị ghi lại vào bài');
  } finally {
    await hold.end().catch(() => {});
  }
});

test('bài cũ đã có sẵn ảnh vỡ (key không còn trong thư viện) vẫn sửa được', async () => {
  const ghost = 'uploads/2020/01/0123456789abcdef0123456789abcdef.webp';
  const [ins] = await Promise.all([h.sql("INSERT INTO posts (title, slug, content_html, status) VALUES ('Bài cũ ảnh vỡ', ?, ?, 'draft')",
    [`bai-cu-${h.uid()}`, `<p><img src="/media/${ghost}"></p>`])]);
  const r = await h.api('PUT', `/api/v1/admin/posts/${ins.insertId}`, {
    cookie: E.cookie, body: { title: 'Bài cũ ảnh vỡ (đã sửa)', contentHtml: `<p>Sửa chữ</p><p><img src="/media/${ghost}"></p>` },
  });
  assert.equal(r.status, 200);
});

// ---- R3-04: lỗi ngay trong bước dọn object của lần lưu lỗi ----
// Các ca dưới kiểm hành vi đã có từ e8ce52c (không phải tái hiện lỗi mới): xanh ngay, bổ sung độ phủ theo Codex.
const mediaRepo = require('../src/repositories/media.repo');
const storageMod = require('../src/storage');
const logger = require('../src/common/logger');

async function failingBatch(prefix) {
  await h.sql(`CREATE TRIGGER t_fail_${prefix} BEFORE INSERT ON media FOR EACH ROW
    BEGIN IF NEW.original_name LIKE '${prefix}-fail%' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'injected'; END IF; END`);
  const before = h.storedFiles().length;
  const warns = [];
  const origWarn = logger.warn;
  logger.warn = (msg, meta) => { warns.push(msg); origWarn.call(logger, msg, meta); };
  try {
    const r = await upload([[await h.pngBuffer(160, 160), `${prefix}-ok.png`], [await h.pngBuffer(161, 161), `${prefix}-fail.png`]]);
    return { r, before, after: h.storedFiles().length, warns, rows: (await h.sql('SELECT COUNT(*) AS n FROM media WHERE original_name LIKE ?', [`${prefix}%`]))[0].n };
  } finally {
    logger.warn = origWarn;
    await h.sql(`DROP TRIGGER IF EXISTS t_fail_${prefix}`);
  }
}

test('R3-04: INSERT lỗi + không kiểm tra được bản ghi (existingKeys lỗi) → DB rollback, giữ lại object, ghi log file mồ côi', async () => {
  const orig = mediaRepo.existingKeys;
  mediaRepo.existingKeys = async () => { throw new Error('db down (injected)'); };
  let res;
  try { res = await failingBatch('r304a'); } finally { mediaRepo.existingKeys = orig; }
  assert.equal(res.r.status, 500);
  assert.equal(res.rows, 0, 'transaction phải rollback cả lô');
  assert.equal(res.after - res.before, 2, 'không kiểm tra được DB thì không được xoá object');
  assert.ok(res.warns.some((m) => /mồ côi/.test(m)), 'phải ghi log file mồ côi');
});

test('R3-04: INSERT lỗi + xoá object lỗi (storage.remove lỗi) → vẫn trả lỗi gốc, DB rollback, ghi log file mồ côi', async () => {
  const orig = storageMod.remove;
  storageMod.remove = async () => { throw new Error('storage down (injected)'); };
  let res;
  try { res = await failingBatch('r304b'); } finally { storageMod.remove = orig; }
  assert.equal(res.r.status, 500);
  assert.equal(res.rows, 0);
  assert.equal(res.after - res.before, 2, 'xoá lỗi thì object còn lại');
  assert.equal(res.warns.filter((m) => /mồ côi/.test(m)).length, 2, 'mỗi object không xoá được có 1 dòng log');
});

test('R3-04: DB xác nhận object đã có bản ghi (commit thành công nhưng báo lỗi) → không xoá object đang được tham chiếu', async () => {
  const orig = mediaRepo.existingKeys;
  mediaRepo.existingKeys = async (keys) => keys; // giả lập: mọi key đều đã có bản ghi
  let res;
  try { res = await failingBatch('r304c'); } finally { mediaRepo.existingKeys = orig; }
  assert.equal(res.r.status, 500);
  assert.equal(res.after - res.before, 2, 'object có bản ghi tham chiếu không được bị xoá');
});

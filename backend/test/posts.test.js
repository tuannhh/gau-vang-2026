'use strict';
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let E;
before(async () => {
  await h.start();
  E = await h.createUser({ email: 'editor@test.local', role: 'editor' });
});
after(h.stop);

const create = (body) => h.api('POST', '/api/v1/admin/posts', { cookie: E.cookie, body });
const postCount = async () => (await h.sql('SELECT COUNT(*) AS n FROM posts'))[0].n;

test('tạo bài: 201, hai bài cùng tiêu đề có slug khác nhau', async () => {
  const a = await create({ title: 'Lễ trao giải Gấu Vàng', status: 'published' });
  const b = await create({ title: 'Lễ trao giải Gấu Vàng', status: 'published' });
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  assert.notEqual(a.body.data.slug, b.body.data.slug);
});

test('bài nháp không lộ ra trang công khai, bài đã đăng thì có', async () => {
  const d = await create({ title: 'Bài nháp bí mật', status: 'draft' });
  const p = await create({ title: 'Bài đã đăng', status: 'published' });
  assert.equal((await h.api('GET', `/api/v1/public/posts/${d.body.data.slug}`)).status, 404);
  assert.equal((await h.api('GET', `/api/v1/public/posts/${p.body.data.slug}`)).status, 200);
  const list = await h.api('GET', '/api/v1/public/posts?limit=50');
  const slugs = list.body.data.map((x) => x.slug);
  assert.ok(slugs.includes(p.body.data.slug));
  assert.ok(!slugs.includes(d.body.data.slug));
});

test('nội dung được lọc: bỏ <script> và thuộc tính on*', async () => {
  const r = await create({ title: 'XSS', contentHtml: '<p onclick="x()">Chào</p><script>alert(1)</script><img src=x onerror=alert(1)>' });
  assert.equal(r.status, 201);
  const html = (await h.sql('SELECT content_html FROM posts WHERE id=?', [r.body.data.id]))[0].content_html;
  assert.ok(!/script|onclick|onerror/i.test(html), html);
  assert.match(html, /Chào/);
});

test('tin liên quan không tồn tại: 400 và KHÔNG tạo bài', async () => {
  const before = await postCount();
  const r = await create({ title: 'Có liên quan sai', relatedIds: [987654] });
  assert.equal(r.status, 400);
  assert.equal(await postCount(), before);
});

test('[BUG P1-2] file đính kèm không tồn tại: 400 và KHÔNG được tạo bài dở dang', async () => {
  const before = await postCount();
  const r = await create({ title: 'Đính kèm sai', attachmentIds: [987654] });
  assert.equal(r.status, 400);
  assert.equal(await postCount(), before, 'bài đã bị lưu dù API báo lỗi → người dùng bấm lưu lại sẽ sinh bài trùng');
});

test('[BUG P1-2] sửa bài với đính kèm không tồn tại: 400 và nội dung cũ giữ nguyên', async () => {
  const p = await create({ title: 'Bản gốc', contentHtml: '<p>Nội dung gốc</p>' });
  const r = await h.api('PUT', `/api/v1/admin/posts/${p.body.data.id}`, {
    cookie: E.cookie, body: { title: 'Bản sửa', contentHtml: '<p>Nội dung mới</p>', attachmentIds: [987654] },
  });
  assert.equal(r.status, 400);
  const row = (await h.sql('SELECT title, content_html FROM posts WHERE id=?', [p.body.data.id]))[0];
  assert.equal(row.title, 'Bản gốc', 'tiêu đề đã bị ghi đè dù API báo lỗi');
});

test('[P1-2] sửa bài đã có đính kèm + tin liên quan, lỗi DB khi ghi tin liên quan: cả 3 bảng giữ nguyên bản cũ', async () => {
  const mk = async (n) => (await h.sql("INSERT INTO media (storage_key, original_name, mime_type, size_bytes, source) VALUES (?,?, 'application/pdf', 10, 'upload')",
    [`uploads/t/${h.uid()}.pdf`, n])).insertId;
  const [fa, fb] = [await mk('a.pdf'), await mk('b.pdf')];
  const r1 = (await create({ title: 'Liên quan 1', status: 'published' })).body.data.id;
  const r2 = (await create({ title: 'Liên quan 2', status: 'published' })).body.data.id;
  const p = (await create({ title: 'Bài có đính kèm', contentHtml: '<p>Cũ</p>', attachmentIds: [fa], relatedIds: [r1] })).body.data.id;
  const snapshot = async () => ({
    post: (await h.sql('SELECT title, content_html AS html FROM posts WHERE id=?', [p]))[0],
    files: (await h.sql('SELECT media_id FROM post_attachments WHERE post_id=? ORDER BY media_id', [p])).map((x) => x.media_id),
    related: (await h.sql('SELECT related_post_id AS r FROM post_related WHERE post_id=? ORDER BY r', [p])).map((x) => x.r),
  });
  const before = await snapshot();
  assert.deepEqual(before.files, [fa]);
  assert.deepEqual(before.related, [r1]);
  await h.sql(`CREATE TRIGGER t_fail_rel_upd BEFORE INSERT ON post_related FOR EACH ROW
    BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'injected'; END`);
  try {
    const r = await h.api('PUT', `/api/v1/admin/posts/${p}`, {
      cookie: E.cookie, body: { title: 'Bản sửa', contentHtml: '<p>Mới</p>', attachmentIds: [fb], relatedIds: [r2] },
    });
    assert.equal(r.status, 500);
  } finally {
    await h.sql('DROP TRIGGER IF EXISTS t_fail_rel_upd');
  }
  assert.deepEqual(await snapshot(), before);
});

test('[BUG P1-2] lỗi DB khi ghi tin liên quan: bài, đính kèm, liên quan cùng rollback', async () => {
  const rel = await create({ title: 'Bài để liên kết', status: 'published' });
  await h.sql(`CREATE TRIGGER t_fail_rel BEFORE INSERT ON post_related FOR EACH ROW
    BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'injected'; END`);
  try {
    const before = await postCount();
    const r = await create({ title: 'Lỗi giữa chừng', relatedIds: [rel.body.data.id] });
    assert.equal(r.status, 500);
    assert.equal(await postCount(), before, 'bài được tạo dù bước ghi tin liên quan lỗi');
  } finally {
    await h.sql('DROP TRIGGER IF EXISTS t_fail_rel');
  }
});

test('tin liên quan: bỏ trùng, bỏ chính nó, giữ thứ tự, tối đa 6', async () => {
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push((await create({ title: `R${i}`, status: 'published' })).body.data.id);
  const p = await create({ title: 'Chính', status: 'published', relatedIds: [ids[2], ids[0], ids[2]] });
  assert.equal(p.status, 201);
  const rows = await h.sql('SELECT related_post_id AS id FROM post_related WHERE post_id=? ORDER BY sort_order', [p.body.data.id]);
  assert.deepEqual(rows.map((r) => r.id), [ids[2], ids[0]]);
  const tooMany = await create({ title: 'Quá nhiều', relatedIds: [1, 2, 3, 4, 5, 6, 7] });
  assert.equal(tooMany.status, 400);
});

test('xoá bài: 204, đọc lại 404', async () => {
  const p = await create({ title: 'Sẽ xoá' });
  assert.equal((await h.api('DELETE', `/api/v1/admin/posts/${p.body.data.id}`, { cookie: E.cookie })).status, 204);
  assert.equal((await h.api('GET', `/api/v1/admin/posts/${p.body.data.id}`, { cookie: E.cookie })).status, 404);
});

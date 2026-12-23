'use strict';
/** Giới hạn số request upload xử lý đồng thời (mỗi tiến trình Worker chỉ có 128MB RAM). */
process.env.UPLOAD_CONCURRENCY = '1';
process.env.UPLOAD_QUEUE_MAX = '1';
const h = require('./helpers/harness');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

let E;
before(async () => {
  await h.start();
  E = await h.createUser({ email: 'editor@test.local', role: 'editor' });
});
after(h.stop);

async function upload(name) {
  const f = new FormData();
  f.append('files', new Blob([await h.pngBuffer(60, 60)]), name);
  const t0 = Date.now();
  const r = await h.api('POST', '/api/v1/admin/media', { cookie: E.cookie, form: f });
  return { status: r.status, end: Date.now(), ms: Date.now() - t0, msg: r.body?.error?.message };
}

test('[BUG R3-11] vượt số upload đồng thời: request sau xếp hàng chờ, hàng đầy → 503 có lời nhắn', async () => {
  const hold = h.holdBatch(h.hasParam('slowup')); // request A dừng ở bước cuối, vẫn đang chiếm lượt
  try {
    const a = upload('slowup-a.png');
    await hold.reached;
    const b = upload('b.png'); // xếp hàng
    await new Promise((r) => setTimeout(r, 100));
    const c = await upload('c.png'); // hàng đợi (1 chỗ) đã đầy
    hold.release();
    const [ra, rb] = await Promise.all([a, b]);
    assert.equal(ra.status, 201);
    assert.equal(rb.status, 201);
    assert.ok(rb.end >= ra.end, `request B xử lý song song với A (B xong lúc ${rb.end - ra.end}ms so với A) → nhiều upload cùng lúc làm tràn RAM`);
    assert.equal(c.status, 503);
    assert.match(c.msg, /thử lại/);
  } finally {
    hold.restore();
  }
  assert.equal((await upload('after.png')).status, 201, 'hết tải thì upload bình thường trở lại');
});

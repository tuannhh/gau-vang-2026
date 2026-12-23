// worker.js: ảnh nén được giữ trong cache; dịch vụ nén lỗi thì dùng ảnh gốc, link lạ vẫn bị chặn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gauvang-web-'));
fs.mkdirSync(path.join(dir, '.open-next'));
fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
fs.writeFileSync(path.join(dir, '.open-next', 'worker.js'), 'export default { fetch: (...a) => globalThis.openNext(...a) };');
fs.copyFileSync(new URL('../worker.js', import.meta.url), path.join(dir, 'worker.js'));
const worker = (await import(pathToFileURL(path.join(dir, 'worker.js')))).default;

const store = new Map();
globalThis.caches = { default: { match: async (r) => store.get(r.url)?.clone(), put: async (r, res) => { store.set(r.url, res); } } };
const SOURCE = 'https://api.example.com/media/uploads/a.webp';
const load = async (w, openNext) => {
  let calls = 0;
  globalThis.openNext = async (...a) => { calls++; return openNext(...a); };
  const waits = [];
  const res = await worker.fetch(new Request(`https://web.example.com/_next/image?url=${encodeURIComponent(SOURCE)}&w=${w}&q=75`), {}, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  return { res, calls };
};

test('ảnh nén xong được giữ lại, lần sau không nén lại', async () => {
  assert.equal((await load(640, () => new Response('nho'))).calls, 1);
  const again = await load(640, () => { throw new Error('không được gọi'); });
  assert.equal(again.calls, 0);
  assert.equal(await again.res.text(), 'nho');
});

test('dịch vụ nén lỗi hoặc hết hạn mức: chuyển sang ảnh gốc, không lưu cache lỗi', async () => {
  for (const fail of [() => { throw new Error('9422'); }, () => new Response('x', { status: 500 })]) {
    const { res } = await load(828, fail);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), SOURCE);
  }
  assert.equal(await (await load(828, () => new Response('ok'))).res.text(), 'ok');
});

test('link ngoài danh sách (400) và ảnh không tồn tại (404): giữ nguyên, không chuyển hướng', async () => {
  for (const status of [400, 404]) assert.equal((await load(1080, () => new Response('x', { status }))).res.status, status);
});

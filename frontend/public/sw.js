/* Service worker Gấu Vàng — tải nhanh lần sau, xem lại được trang đã mở khi mất mạng.
   - Tài nguyên tĩnh có hash (/_next/static), ảnh key visual, font: lấy từ cache trước.
   - Trang HTML: luôn lấy mới từ mạng; mất mạng thì dùng bản đã lưu gần nhất.
   - Không cache API, CMS, file ngoài domain. */
const VERSION = 'gv-v3';
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.add('/')).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const isStatic = (url) => url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/kv/') || url.pathname.startsWith('/brand/') || /\.(woff2?|ttf)$/.test(url.pathname);

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (isStatic(url)) {
    e.respondWith(caches.open(STATIC).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(PAGES).then((c) => c.put(req, copy)); }
      return res;
    }).catch(async () => (await caches.match(req)) || (await caches.match('/')) || Response.error()));
  }
});

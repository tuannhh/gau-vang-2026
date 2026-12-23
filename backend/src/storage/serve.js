'use strict';
/**
 * Trả file công khai trong R2 tại /media/<key> (dùng Request/Response chuẩn web, không qua Express để truyền thẳng
 * luồng dữ liệu, không nạp cả file vào RAM). Hỗ trợ ETag (304) và Range (tua video MP4).
 */
const KEY_RE = /^uploads\/[\w./-]+$/;

const text = (status, message) => new Response(JSON.stringify({ error: { message } }), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

/** "bytes=0-99", "bytes=100-", "bytes=-50" → { offset, length } theo cỡ file; null = không có/không hiểu; false = ngoài phạm vi */
function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header || '');
  if (!m || (!m[1] && !m[2])) return null;
  let start;
  let end;
  if (!m[1]) { start = Math.max(0, size - Number(m[2])); end = size - 1; if (Number(m[2]) === 0) return false; } else {
    start = Number(m[1]);
    end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  }
  if (start >= size || start > end) return false;
  return { offset: start, length: end - start + 1 };
}

async function serveMedia(request, bucket) {
  if (!['GET', 'HEAD'].includes(request.method)) return text(405, 'Phương thức không được hỗ trợ');
  let key;
  try { key = decodeURIComponent(new URL(request.url).pathname.replace(/^\/media\//, '')); } catch { return text(400, 'Đường dẫn không hợp lệ'); }
  if (!KEY_RE.test(key) || key.includes('..')) return text(404, 'Không tìm thấy file');

  const head = await bucket.head(key);
  if (!head) return text(404, 'Không tìm thấy file');
  const headers = new Headers({
    'content-type': head.httpMetadata?.contentType || 'application/octet-stream',
    'cache-control': head.httpMetadata?.cacheControl || 'public, max-age=31536000, immutable',
    etag: head.httpEtag,
    'accept-ranges': 'bytes',
    'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'cross-origin', // website ở domain khác nhúng ảnh
  });
  if ((request.headers.get('if-none-match') || '').split(',').some((t) => t.trim().replace(/^W\//, '') === head.httpEtag)) {
    return new Response(null, { status: 304, headers });
  }
  const range = parseRange(request.headers.get('range'), head.size);
  if (range === false) {
    headers.set('content-range', `bytes */${head.size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set('content-length', String(range ? range.length : head.size));
  if (range) headers.set('content-range', `bytes ${range.offset}-${range.offset + range.length - 1}/${head.size}`);
  const status = range ? 206 : 200;
  if (request.method === 'HEAD') return new Response(null, { status, headers });
  const obj = await bucket.get(key, range ? { range } : undefined);
  if (!obj) return text(404, 'Không tìm thấy file');
  return new Response(obj.body, { status, headers });
}

module.exports = { serveMedia };

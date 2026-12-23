/**
 * Điểm vào của website trên Cloudflare Workers: bọc Worker do OpenNext sinh ra (.open-next/worker.js),
 * thêm 2 việc cho ảnh đã nén (/_next/image) mà OpenNext chưa làm:
 *  - Giữ kết quả trong cache của Cloudflare (chỉ có tác dụng khi gắn tên miền riêng, *.workers.dev không có cache này).
 *  - Dịch vụ nén ảnh lỗi hoặc hết hạn mức tháng → chuyển sang ảnh gốc: trang tải nặng hơn nhưng không vỡ ảnh.
 */
import openNext from './.open-next/worker.js';

async function optimizedImage(request, env, ctx) {
  const cached = await caches.default.match(request);
  if (cached) return cached;
  let res;
  try {
    res = await openNext.fetch(request, env, ctx);
  } catch (err) {
    console.warn(JSON.stringify({ severity: 'WARN', msg: 'Nén ảnh lỗi, dùng ảnh gốc', error: String(err?.message || err) }));
  }
  if (res && res.status < 500) {
    if (res.status === 200 && request.method === 'GET') ctx.waitUntil(caches.default.put(request, res.clone()));
    return res;
  }
  // Tới đây link ảnh đã qua danh sách cho phép (link lạ bị trả 400 ở trên) nên chuyển hướng là an toàn
  const source = new URL(request.url).searchParams.get('url');
  return new Response(null, { status: 302, headers: { Location: source, 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname === '/_next/image') return optimizedImage(request, env, ctx);
    return openNext.fetch(request, env, ctx);
  },
};

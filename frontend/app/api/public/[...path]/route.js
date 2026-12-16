// Proxy CHỈ ĐỌC từ trình duyệt -> BE (để component phía client không cần biết URL nội bộ BE).
// Chỉ cho các đường dẫn public đã liệt kê, chỉ phương thức GET.
import { isIP } from 'node:net';
import { apiBase, internalHeaders } from '@/lib/api';

// IP khách: Cloud Run nối IP thật vào CUỐI X-Forwarded-For (các phần đầu do khách tự gửi, không tin được).
function clientIp(req) {
  const last = (req.headers.get('x-forwarded-for') || '').split(',').pop().trim();
  return isIP(last) ? last : '';
}

const ALLOWED = /^(laureates(\/names)?|gallery|posts)$/;

export async function GET(req, { params }) {
  const { path } = await params;
  const p = (path || []).join('/');
  if (!ALLOWED.test(p)) return Response.json({ error: { message: 'Không hỗ trợ' } }, { status: 404 });
  const search = new URL(req.url).search;
  try {
    const res = await fetch(`${apiBase}/api/v1/public/${p}${search}`, {
      cache: 'no-store',
      // Luôn kèm IP (kể cả rỗng thì BE dùng IP máy chủ FE) để lượt gọi từ trình duyệt vẫn bị giới hạn
      headers: internalHeaders(clientIp(req) || '0.0.0.0'),
      signal: AbortSignal.timeout(8000),
    });
    const body = await res.text();
    // Chỉ cho trình duyệt/CDN giữ phản hồi thành công; lỗi (429, 5xx) không được cache như dữ liệu
    const cacheControl = res.ok ? 'public, max-age=30' : 'no-store';
    return new Response(body, { status: res.status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cacheControl } });
  } catch {
    return Response.json({ error: { message: 'Máy chủ nội dung tạm thời không phản hồi' } }, { status: 502 });
  }
}

// Proxy CHỈ ĐỌC từ trình duyệt -> BE (để component phía client không cần biết URL nội bộ BE).
// Chỉ cho các đường dẫn public đã liệt kê, chỉ phương thức GET.
import { apiBase } from '@/lib/api';

const ALLOWED = /^(laureates(\/names)?|gallery|posts)$/;

export async function GET(req, { params }) {
  const { path } = await params;
  const p = (path || []).join('/');
  if (!ALLOWED.test(p)) return Response.json({ error: { message: 'Không hỗ trợ' } }, { status: 404 });
  const search = new URL(req.url).search;
  try {
    const res = await fetch(`${apiBase}/api/v1/public/${p}${search}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const body = await res.text();
    return new Response(body, { status: res.status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=30' } });
  } catch {
    return Response.json({ error: { message: 'Máy chủ nội dung tạm thời không phản hồi' } }, { status: 502 });
  }
}

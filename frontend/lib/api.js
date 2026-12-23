// Gọi API công khai của BE từ phía server Next.js.
// Trên Cloudflare: gọi thẳng Worker API qua service binding (env.API) — không đi vòng ra Internet, không tính thêm lượt gọi.
// Chạy `next dev` hoặc lúc build (không có binding): gọi qua địa chỉ API_INTERNAL_URL.
import { cache } from 'react';
import { getCloudflareContext } from '@opennextjs/cloudflare';

const BASE = (process.env.API_INTERNAL_URL || 'http://localhost:8787').replace(/\/+$/, '');

function apiBinding() {
  try { return getCloudflareContext().env.API; } catch { return undefined; }
}

/** Gọi BE bằng đường dẫn tương đối, vd "/api/v1/public/site". */
export function apiFetch(path, init) {
  const api = apiBinding();
  return api ? api.fetch(`https://api.internal${path}`, init) : fetch(`${BASE}${path}`, init);
}

/** Header gửi BE: mã nội bộ (để BE không tính giới hạn lượt render trang) và IP khách khi đi qua proxy. */
export function internalHeaders(clientIp) {
  const token = process.env.INTERNAL_API_TOKEN || '';
  const h = {};
  if (token) h['X-Internal-Token'] = token;
  if (token && clientIp) h['X-Client-IP'] = clientIp;
  return h;
}

/**
 * GET API công khai. Mặc định lỗi (mạng, 5xx, 429) trả null để trang vẫn hiển thị khung.
 * throwOnError: ném lỗi thay vì trả null — dùng cho trang mà "không có dữ liệu" nghĩa là 404,
 * để BE gián đoạn tạm thời không bị hiểu nhầm thành "bài không tồn tại" (Google gỡ trang, Facebook mất ảnh chia sẻ).
 */
export async function apiGet(path, { allow404 = false, throwOnError = false } = {}) {
  let res;
  try {
    res = await apiFetch(`/api/v1/public${path}`, { cache: 'no-store', headers: internalHeaders(), signal: AbortSignal.timeout(8000) });
  } catch (err) {
    if (throwOnError) throw new Error(`API ${path} không phản hồi: ${err.message}`);
    return null; // BE chưa sẵn sàng: trang vẫn hiển thị khung, không sập
  }
  if (res.status === 404 && allow404) return null;
  if (!res.ok) {
    if (throwOnError) throw new Error(`API ${path} lỗi ${res.status}`);
    return null;
  }
  return res.json();
}

/** Dữ liệu chung của site — gom về 1 lần gọi BE cho mỗi lượt render (metadata + trang dùng chung). */
export const getSite = cache(async () => {
  const r = await apiGet('/site');
  return (
    r?.data || {
      settings: {},
      categories: [],
      awards: [],
      laureateStats: { total: 0, seasons: 0 },
      years: [],
      unavailable: true, // BE lỗi: nơi nào cần phân biệt "không có" với "chưa tải được" thì kiểm tra cờ này
    }
  );
});

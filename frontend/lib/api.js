// Gọi API công khai của BE từ phía server Next.js (mạng nội bộ Docker / Cloud Run).
import { cache } from 'react';
const BASE = (process.env.API_INTERNAL_URL || 'http://localhost:8140').replace(/\/+$/, '');

const TOKEN = process.env.INTERNAL_API_TOKEN || '';

/** Header gửi BE: mã nội bộ (để BE không tính giới hạn lượt render trang) và IP khách khi đi qua proxy. */
export function internalHeaders(clientIp) {
  const h = {};
  if (TOKEN) h['X-Internal-Token'] = TOKEN;
  if (TOKEN && clientIp) h['X-Client-IP'] = clientIp;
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
    res = await fetch(`${BASE}/api/v1/public${path}`, { cache: 'no-store', headers: internalHeaders(), signal: AbortSignal.timeout(8000) });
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

export const apiBase = BASE;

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

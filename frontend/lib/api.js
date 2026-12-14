// Gọi API công khai của BE từ phía server Next.js (mạng nội bộ Docker / Cloud Run).
const BASE = (process.env.API_INTERNAL_URL || 'http://localhost:8140').replace(/\/+$/, '');

const TOKEN = process.env.INTERNAL_API_TOKEN || '';

/** Header gửi BE: mã nội bộ (để BE không tính giới hạn lượt render trang) và IP khách khi đi qua proxy. */
export function internalHeaders(clientIp) {
  const h = {};
  if (TOKEN) h['X-Internal-Token'] = TOKEN;
  if (TOKEN && clientIp) h['X-Client-IP'] = clientIp;
  return h;
}

export async function apiGet(path, { allow404 = false } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}/api/v1/public${path}`, { cache: 'no-store', headers: internalHeaders(), signal: AbortSignal.timeout(8000) });
  } catch {
    return null; // BE chưa sẵn sàng: trang vẫn hiển thị khung, không sập
  }
  if (res.status === 404 && allow404) return null;
  if (!res.ok) return null;
  return res.json();
}

export const apiBase = BASE;

export async function getSite() {
  const r = await apiGet('/site');
  return (
    r?.data || {
      settings: {},
      categories: [],
      awards: [],
      laureateStats: { total: 0, seasons: 0 },
      years: [],
    }
  );
}

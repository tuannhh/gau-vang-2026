// Gọi API công khai của BE từ phía server Next.js (mạng nội bộ Docker / Cloud Run).
const BASE = (process.env.API_INTERNAL_URL || 'http://localhost:8140').replace(/\/+$/, '');

export async function apiGet(path, { allow404 = false } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}/api/v1/public${path}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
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

// Asset key visual gốc (xuất bởi scripts/prepare_kv_assets.py) — kèm kích thước thật để trình duyệt giữ đúng tỉ lệ.

export const KV = {
  stage: { src: '/kv/stage.jpg', w: 2560, h: 1589 },
  shield: { src: '/kv/shield.webp', w: 900, h: 1143 },
  titleTop: { src: '/kv/title-le-trao-giai.webp', w: 1400, h: 226 },
  titleMain: { src: '/kv/title-gau-vang-2026.webp', w: 2200, h: 285 },
  sloganTanTam: { src: '/kv/slogan-tan-tam.webp', w: 585, h: 317 },
  sloganAi: { src: '/kv/slogan-lam-chu-ai.webp', w: 336, h: 220 },
  sloganBenVung: { src: '/kv/slogan-phat-trien.webp', w: 610, h: 338 },
  misaTab: { src: '/kv/misa-tab.webp', w: 640, h: 301 },
};

// Chữ vàng 3D tên từng hạng mục giải (bộ ELEMENTS của key visual)
const AWARD_ART = {
  'huy-chuong-sang-tao': [1100, 102],
  'but-nghien-vang': [1100, 113],
  'thanh-kiem-vang': [1100, 122],
  'chien-binh-vang': [1100, 129],
  'san-pham-vang': [1100, 138],
  'ban-tay-vang': [1100, 141],
  'an-kiem-ngoc': [1100, 169],
  'an-kiem-vang': [1100, 157],
  'tinh-ky-vang': [1100, 147],
  'mui-ten-vang': [1100, 146],
  'cay-ken-vang': [1100, 141],
};

/** Ảnh chữ vàng của giải; null nếu giải mới chưa có trong bộ key visual (khi đó hiển thị chữ thường). */
export function awardArt(slug) {
  const d = AWARD_ART[slug];
  return d ? { src: `/kv/awards/${slug}.webp`, w: d[0], h: d[1] } : null;
}

/** "Hà Nội, ngày 14 tháng 01 năm 2027" — đúng cách ghi trên key visual. */
export function eventDateLine(dateStr, venue) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return venue || '';
  const text = `ngày ${m[3]} tháng ${m[2]} năm ${m[1]}`;
  return venue ? `${venue}, ${text}` : text.charAt(0).toUpperCase() + text.slice(1);
}

/** Số ngày còn lại tới ngày diễn ra (tính theo giờ Việt Nam); null nếu chưa có ngày hoặc đã qua. */
export function daysUntil(dateStr, now = Date.now()) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const eventStartVN = Date.UTC(+m[1], +m[2] - 1, +m[3]) - 7 * 3600 * 1000; // 00:00 giờ VN
  const diff = eventStartVN - now;
  if (diff <= 0) return null;
  return Math.ceil(diff / 86400000);
}

// Asset key visual gốc (xuất bởi scripts/prepare_kv_assets.py) — kèm kích thước thật để trình duyệt giữ đúng tỉ lệ.

export const KV = {
  // Bản nén WebP (scripts nén bằng sharp): 1920px cho màn lớn, 1280px cho điện thoại
  stage: { src: '/kv/stage-1920.webp', w: 1920, h: 1192, srcSet: '/kv/stage-1280.webp 1280w, /kv/stage-1920.webp 1920w' },
  shield: { src: '/kv/shield-v2.webp', w: 760, h: 965 },
  shieldIcon: { src: '/kv/shield-icon.webp', w: 120, h: 152 }, // biểu tượng nhỏ (dải giải, tường vinh danh)
  titleTop: { src: '/kv/title-top-v2.webp', w: 1100, h: 178 },
  titleMain: { src: '/kv/title-main-v2.webp', w: 1600, h: 207 },
  titleGauVang: { src: '/kv/title-gau-vang.webp', w: 1422, h: 285 }, // cắt từ titleMain, bỏ "2026"
  sloganTanTam: { src: '/kv/slogan-tan-tam.webp', w: 585, h: 317 },
  sloganAi: { src: '/kv/slogan-lam-chu-ai.webp', w: 336, h: 220 },
  sloganBenVung: { src: '/kv/slogan-phat-trien.webp', w: 610, h: 338 },
  misaTab: { src: '/kv/misa-tab.webp', w: 640, h: 301 },
  misaLogo: { src: '/brand/misa-logo.webp', w: 720, h: 333 },
  hcstLogo: { src: '/kv/awards/huy-chuong-sang-tao-logo.webp', w: 771, h: 614 },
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

/** Ngày tháng năm theo giờ Việt Nam từ chuỗi ISO / "YYYY-MM-DD". */
function vnDateParts(value) {
  const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return { y: m[1], mo: m[2], d: m[3] };
  const t = new Date(value);
  if (Number.isNaN(t.getTime())) return null;
  const vn = new Date(t.getTime() + 7 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return { y: String(vn.getUTCFullYear()), mo: pad(vn.getUTCMonth() + 1), d: pad(vn.getUTCDate()) };
}

/** Dòng dưới tiêu đề banner của 1 địa điểm: "Hà Nội, ngày 14 tháng 01 năm 2027". */
export function locationLine(loc) {
  const p = vnDateParts(loc.eventAt);
  if (!p) return loc.name || '';
  return eventDateLine(`${p.y}-${p.mo}-${p.d}`, loc.name);
}

/** "2027-01-14" theo giờ Việt Nam. */
export function vnDay(value) {
  const p = vnDateParts(value);
  return p ? `${p.y}-${p.mo}-${p.d}` : '';
}

const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
/** "14:00, Thứ Năm 14/01/2027" theo giờ Việt Nam; chỉ có ngày thì bỏ giờ. */
export function eventTimeLine(eventAt) {
  const p = vnDateParts(eventAt);
  if (!p) return '';
  const wd = WEEKDAYS[new Date(Date.UTC(+p.y, +p.mo - 1, +p.d)).getUTCDay()];
  const date = `${wd} ${p.d}/${p.mo}/${p.y}`.replace(/ /g, '\u00a0');
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(eventAt))) return date;
  const vn = new Date(new Date(eventAt).getTime() + 7 * 3600 * 1000);
  return `${String(vn.getUTCHours()).padStart(2, '0')}:${String(vn.getUTCMinutes()).padStart(2, '0')}, ${date}`;
}

/** Thời gian còn lại tới lúc bắt đầu: { d, h, m, s } — "còn 30 ngày 22 giờ 15 phút 08 giây". done=true khi đã tới giờ. */
export function countdownParts(eventAt, now = Date.now()) {
  const zero = { done: true, d: 0, h: 0, m: 0, s: 0 };
  const ymd = String(eventAt || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const target = ymd ? Date.UTC(+ymd[1], +ymd[2] - 1, +ymd[3]) - 7 * 3600 * 1000 : new Date(eventAt).getTime();
  if (Number.isNaN(target)) return zero;
  const diff = target - now;
  if (diff <= 0) return zero;
  const secs = Math.floor(diff / 1000);
  return { done: false, d: Math.floor(secs / 86400), h: Math.floor(secs / 3600) % 24, m: Math.floor(secs / 60) % 60, s: secs % 60 };
}

/** Dải năm đầy đủ từ năm mới nhất về năm bắt đầu vinh danh: năm chưa nhập danh sách vẫn có tab (total = 0). */
export function fullYears(years = [], since) {
  if (!years.length) return years;
  const have = new Map(years.map((y) => [y.year, y]));
  const top = Math.max(...have.keys());
  const first = Math.min(Number(since) || Infinity, ...have.keys());
  const out = [];
  for (let y = top; y >= first; y--) out.push(have.get(y) || { year: y, total: 0 });
  return out;
}

/** Dòng mô tả dưới tiêu đề các khối trang chủ (sửa trong CMS > Cài đặt); trống thì dùng câu mặc định. */
export const SECTION_INTRO = {
  news: 'Cập nhật mới nhất về mùa giải 2026 và những câu chuyện phía sau danh hiệu.',
  wall: '{total} Gấu vàng xuất sắc MISA được vinh danh từ năm {since}. Mỗi cái tên là một câu chuyện.',
  gallery: 'Mỗi mùa giải là một album. Bấm vào album để xem trình chiếu.',
};
export function sectionIntro(settings = {}, key) {
  return String(settings[`${key}_intro`] || SECTION_INTRO[key] || '').trim();
}
/** Điền {total}, {since} vào câu mô tả tường vinh danh; số và năm không tách khỏi chữ đi kèm khi xuống dòng. */
export function fillHonor(text, { total, since }) {
  return String(text)
    .replace(/\{total\}\s*/g, total ? `${Number(total).toLocaleString('vi-VN')}\u00a0` : '')
    .replace(/\s*từ năm \{since\}/g, since ? ` từ năm\u00a0${since}` : '')
    .replace(/\{since\}/g, since || '');
}

/** Chữ của khối "Danh sách Gấu vàng qua các năm" (sửa trong CMS > Cài đặt). */
export function laureatesText(settings = {}) {
  return {
    title: settings.laureates_title || 'Danh sách Gấu vàng qua các năm',
    intro: settings.laureates_intro || 'Chọn năm hoặc hạng mục để xem danh sách Gấu vàng.',
    empty: settings.laureates_empty || 'Dữ liệu đang cập nhật.',
  };
}

/** Số Gấu vàng đã vinh danh và năm bắt đầu: ưu tiên cấu hình CMS (honor_total, honor_since), trống thì đếm từ dữ liệu. */
export function honorSummary(settings = {}, stats = {}) {
  const total = Number(String(settings.honor_total || '').replace(/\D/g, '')) || stats.total || 0;
  const since = settings.honor_since || stats.firstYear || '';
  return { total, since };
}

// Ảnh tải lên (Cloud Storage) đi qua bộ tối ưu ảnh của Next (/_next/image, dùng sharp): trả đúng bề rộng cần hiển thị,
// định dạng WebP, chất lượng 75 → nhẹ hơn nhiều so với ảnh gốc mà vẫn nét. Ảnh ở máy chủ khác (YouTube…) giữ nguyên.
// Bề rộng phải nằm trong deviceSizes/imageSizes mặc định của Next.
const OPT_HOSTS = new Set(['storage.googleapis.com']);
const QUALITY = 75;

export function canOptimize(url) {
  try { return OPT_HOSTS.has(new URL(url).hostname); } catch { return false; }
}

/** Link ảnh đã nén ở bề rộng w (không phóng to quá ảnh gốc nếu biết bề rộng gốc). */
export function imgSrc(url, w) {
  if (!url || !canOptimize(url)) return url;
  return `/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=${QUALITY}`;
}

/** srcset cho nhiều bề rộng; bỏ các cỡ lớn hơn ảnh gốc (maxW) để không phóng to. */
export function imgSrcSet(url, widths, maxW) {
  if (!url || !canOptimize(url)) return undefined;
  let ws = maxW ? widths.filter((w) => w <= maxW) : widths;
  if (!ws.length) ws = [widths[0]];
  return ws.map((w) => `${imgSrc(url, w)} ${w}w`).join(', ');
}

/** Thuộc tính <img> gọn: src (cỡ mặc định) + srcSet + sizes. */
export function imgProps(url, { widths, sizes, maxW, fallbackW }) {
  const ws = maxW ? widths.filter((w) => w <= maxW) : widths;
  const def = fallbackW || ws[Math.min(ws.length - 1, 1)] || widths[0];
  return { src: imgSrc(url, def), srcSet: imgSrcSet(url, widths, maxW), sizes };
}

const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const unescAttr = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const PROSE_WIDTHS = [640, 828, 1080, 1200, 1920];

/**
 * Ảnh trong nội dung bài (HTML đã được BE lọc): đổi sang ảnh nén đúng cỡ + srcset, tải lười,
 * giữ link ảnh gốc ở data-full để bấm phóng to.
 */
export function optimizeProseHtml(html) {
  return String(html || '').replace(/<img\b[^>]*>/gi, (tag) => {
    const srcM = tag.match(/\ssrc="([^"]+)"/i);
    if (!srcM) return tag;
    const full = unescAttr(srcM[1]);
    const w = Number((tag.match(/\swidth="(\d+)"/i) || [])[1]) || 0;
    let out = tag;
    if (canOptimize(full)) {
      const srcset = imgSrcSet(full, PROSE_WIDTHS, w || undefined);
      const def = imgSrc(full, w && w < 1080 ? (PROSE_WIDTHS.filter((x) => x <= w).pop() || 640) : 1080);
      out = out.replace(srcM[0], ` src="${escAttr(def)}" srcset="${escAttr(srcset)}" sizes="(max-width: 960px) 92vw, 748px"`);
    }
    const extra = ` data-full="${escAttr(full)}"${/\sloading=/i.test(tag) ? '' : ' loading="lazy"'} decoding="async"`;
    return out.replace(/^<img\b/i, `<img${extra}`);
  });
}

'use strict';
const crypto = require('crypto');
const sanitizeHtml = require('sanitize-html');

/** Tạo slug không dấu từ tiếng Việt: "Gấu Vàng 2026" -> "gau-vang-2026" */
function slugify(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

/**
 * Khoá tìm kiếm: bỏ dấu tiếng Việt + chữ thường, để "nguyen" tìm thấy "Nguyễn" (SQLite không tự làm như MySQL).
 * Dùng cho cả cột search_text lẫn từ khoá người dùng gõ.
 */
function searchKey(...parts) {
  return parts
    .map((p) => String(p ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase())
    .join('\n');
}

/** Chuỗi ngẫu nhiên khó đoán dùng làm tên file công khai */
function randomKey(bytes = 16) {
  return crypto.randomBytes(bytes).toString('hex');
}

/** Lọc HTML nội dung bài viết theo allowlist — chống XSS khi FE render.
 *  Giữ các định dạng Quill tạo ra (kể cả khi dán từ Word): căn lề, thụt dòng, cỡ chữ, màu chữ, danh sách (bỏ màu nền). */
const COLOR = [/^#[0-9a-f]{3,8}$/i, /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)$/i];
/** Font chọn được trong bộ soạn thảo (khớp EDITOR_FONTS ở admin/app.js và CSS .prose .ql-font-* ở frontend) */
const FONT_CLASSES = ['montserrat', 'barlow', 'google-sans', 'be-vietnam-pro'].map((f) => `ql-font-${f}`);
const BLOCK_CLASSES = ['ql-align-center', 'ql-align-right', 'ql-align-justify', 'lead', ...Array.from({ length: 8 }, (_, i) => `ql-indent-${i + 1}`)];
function cleanHtml(html) {
  return sanitizeHtml(String(html || ''), {
    allowedTags: [
      'p', 'br', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'blockquote', 'ul', 'ol', 'li',
      'a', 'img', 'figure', 'figcaption', 'hr', 'span', 'iframe', 'pre', 'code',
      'table', 'thead', 'tbody', 'tr', 'td', 'th',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height'],
      iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder'],
      span: ['class', 'style'],
      strong: ['style'], em: ['style'], u: ['style'], s: ['style'],
      p: ['class'], h2: ['class'], h3: ['class'], h4: ['class'], li: ['class', 'data-list'], blockquote: ['class'],
      td: ['class', 'data-row'], th: ['class'], // data-row: mã dòng của bảng Quill, cần để sửa lại bảng trên CMS
      '*': [],
    },
    allowedClasses: {
      span: ['ql-size-large', 'ql-size-small', 'ql-size-huge', ...FONT_CLASSES],
      td: BLOCK_CLASSES, th: BLOCK_CLASSES,
      p: BLOCK_CLASSES, h2: BLOCK_CLASSES, h3: BLOCK_CLASSES, h4: BLOCK_CLASSES, li: BLOCK_CLASSES, blockquote: BLOCK_CLASSES,
    },
    // Không giữ màu nền: nội dung dán từ trang khác thường kèm nền trắng → hiện thành dải "highlight" trên nền trang
    allowedStyles: { '*': { color: COLOR } },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'drive.google.com', 'player.vimeo.com'],
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }, true),
      h1: 'h2', // tiêu đề cấp 1 dán từ Word → cấp 2 (cấp 1 dành cho tiêu đề bài)
    },
  });
}

/** Chuyển link YouTube/Drive video sang link nhúng an toàn; trả null nếu không hỗ trợ. */
function toEmbedUrl(url) {
  if (!url) return null;
  let u;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^www\./, '');
  if (host === 'youtu.be') return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.pathname.slice(1))}`;
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const v = u.searchParams.get('v') || (u.pathname.startsWith('/embed/') ? u.pathname.split('/')[2] : null)
      || (u.pathname.startsWith('/shorts/') ? u.pathname.split('/')[2] : null);
    return v && /^[\w-]{6,20}$/.test(v) ? `https://www.youtube-nocookie.com/embed/${v}` : null;
  }
  if (host === 'drive.google.com') {
    const m = u.pathname.match(/\/file\/d\/([\w-]{20,})/);
    return m ? `https://drive.google.com/file/d/${m[1]}/preview` : null;
  }
  return null;
}

/** Che email để ghi nhật ký: "nguyenvana@misa.com.vn" → "ng***@misa.com.vn" (tối đa 40 ký tự). */
function maskEmail(email) {
  const [local = '', domain = ''] = String(email || '').toLowerCase().split('@');
  const head = local.slice(0, local.length > 2 ? 2 : 1);
  return `${head}***${domain ? `@${domain}` : ''}`.slice(0, 40);
}

module.exports = { slugify, searchKey, randomKey, cleanHtml, toEmbedUrl, maskEmail };

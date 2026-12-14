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

/** Chuỗi ngẫu nhiên khó đoán dùng làm tên file công khai */
function randomKey(bytes = 16) {
  return crypto.randomBytes(bytes).toString('hex');
}

/** Lọc HTML nội dung bài viết theo allowlist — chống XSS khi FE render. */
function cleanHtml(html) {
  return sanitizeHtml(String(html || ''), {
    allowedTags: [
      'p', 'br', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's', 'blockquote', 'ul', 'ol', 'li',
      'a', 'img', 'figure', 'figcaption', 'hr', 'span', 'iframe', 'pre', 'code',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height'],
      iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder'],
      span: ['class'],
      p: ['class'],
      '*': [],
    },
    allowedClasses: { span: ['ql-size-large', 'ql-size-small', 'hl'], p: ['ql-align-center', 'ql-align-right', 'lead'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'drive.google.com', 'player.vimeo.com'],
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }, true),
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

module.exports = { slugify, randomKey, cleanHtml, toEmbedUrl };

'use strict';
/** Header bảo mật dùng chung cho API (helmet) và trang CMS tĩnh (scripts/build-assets.js ghi vào file _headers). */
const helmetOptions = {
  crossOriginResourcePolicy: { policy: 'cross-origin' }, // FE khác domain cần nhúng ảnh /media
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      frameSrc: ['https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://drive.google.com', 'https://player.vimeo.com'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
    },
  },
};

module.exports = { helmetOptions };

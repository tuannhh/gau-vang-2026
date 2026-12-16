'use strict';
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');
const db = require('./repositories/db');
const storage = require('./storage');
const mw = require('./middleware');

function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');

  app.use(mw.requestLog);
  app.use(
    helmet({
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
    }),
  );

  // Health-check cho Docker/Cloud Run: liveness không chạm DB, readiness kiểm tra DB
  app.get('/healthz', (req, res) => res.json({ status: 'ok' }));
  app.get('/readyz', async (req, res) => {
    try { await db.ping(); res.json({ status: 'ready' }); } catch { res.status(503).json({ status: 'db-unavailable' }); }
  });

  // File công khai (chỉ thư mục public — không bao giờ trỏ vào dữ liệu riêng tư)
  if (storage.isLocal) {
    app.use('/media', express.static(storage.localPublicRoot, { maxAge: '365d', immutable: true, index: false, dotfiles: 'deny' }));
  }

  // Trang quản trị CMS (HTML/JS thuần) + thư viện soạn thảo Quill tự host
  app.use('/admin/vendor/cropper', express.static(path.join(path.dirname(require.resolve('cropperjs/package.json')), 'dist'), { maxAge: '7d' }));
  // Font cho bộ soạn thảo CMS (tự host từ gói npm @fontsource, giấy phép OFL) — xem admin/fonts.css
  const FONT_PKGS = {
    inter: '@fontsource-variable/inter',
    montserrat: '@fontsource-variable/montserrat',
    'google-sans': '@fontsource-variable/google-sans',
    barlow: '@fontsource/barlow',
    'be-vietnam-pro': '@fontsource/be-vietnam-pro',
  };
  for (const [key, pkg] of Object.entries(FONT_PKGS)) {
    app.use(`/admin/vendor/fonts/${key}`, express.static(path.dirname(require.resolve(`${pkg}/package.json`)), { maxAge: '30d' }));
  }
  app.use('/admin/vendor/quill', express.static(path.join(path.dirname(require.resolve('quill/package.json')), 'dist'), { maxAge: '7d' }));
  // CMS (index.html, app.js, admin.css) không có số phiên bản trong tên file → luôn hỏi lại máy chủ (ETag, trả 304 nếu không đổi)
  // để sau mỗi lần deploy người quản trị dùng ngay bản mới, không bị bản cũ lưu trong trình duyệt.
  app.use('/admin', express.static(path.join(__dirname, '..', 'admin'), { index: 'index.html', setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
  app.get('/', (req, res) => res.redirect('/admin/'));

  app.use(express.json({ limit: '3mb' }));
  app.use(cookieParser());

  app.use('/api/v1/public', mw.publicCors, mw.publicLimiter, require('./routes/public.routes'));
  app.use('/api/v1/auth', require('./routes/auth.routes'));
  app.use('/api/v1/admin', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, require('./routes/admin.routes'));

  app.use(mw.notFoundHandler);
  app.use(mw.errorHandler);
  return app;
}

module.exports = { createApp };

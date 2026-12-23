'use strict';
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');
const db = require('./repositories/db');
const { helmetOptions } = require('./common/security-headers');
const mw = require('./middleware');

function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');

  app.use(mw.requestLog);
  app.use(helmet(helmetOptions));

  // Health-check: liveness không chạm DB, readiness kiểm tra DB
  app.get('/healthz', (req, res) => res.json({ status: 'ok' }));
  app.get('/readyz', async (req, res) => {
    try { await db.ping(); res.json({ status: 'ready' }); } catch { res.status(503).json({ status: 'db-unavailable' }); }
  });

  // File tĩnh không đi qua Express:
  //  - /admin/* (trang CMS, bộ soạn thảo, font): Workers Static Assets, dựng bởi scripts/build-assets.js
  //  - /media/* (ảnh tải lên trong R2): src/worker.mjs → src/storage/serve.js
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

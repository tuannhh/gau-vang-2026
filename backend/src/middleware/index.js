'use strict';
const crypto = require('crypto');
const net = require('net');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { D1RateLimitStore } = require('../repositories/rate-limit.store');
const platform = require('../platform');
const config = require('../config');
const log = require('../common/logger');
const auth = require('../services/auth.service');
const { audit } = require('../repositories/misc.repo');
const { AppError, unauthorized, forbidden } = require('../common/errors');

/** Gắn request-id + log truy cập 1 dòng JSON */
function requestLog(req, res, next) {
  const start = process.hrtime.bigint();
  req.id = req.get('x-request-id') || Math.random().toString(36).slice(2, 10);
  res.on('finish', () => {
    if (req.path === '/healthz') return;
    log.info('http', {
      reqId: req.id, method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode,
      ms: Number(process.hrtime.bigint() - start) / 1e6,
    });
  });
  next();
}

/** CORS chỉ cho API public (đọc) với origin FE nằm trong allowlist. API quản trị không mở CORS. */
function publicCors(req, res, next) {
  const origin = req.get('origin');
  if (origin && config.corsOrigins.includes(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
}

/** Bắt buộc đăng nhập (cookie httpOnly). */
async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[config.auth.cookieName];
    if (!token) throw unauthorized();
    req.user = await auth.verify(token);
    next();
  } catch (err) {
    next(err);
  }
}

const requireRole = (...roles) => (req, res, next) => (roles.includes(req.user?.role) ? next() : next(forbidden()));

/**
 * Chống CSRF cho API quản trị: cookie SameSite=Strict + bắt buộc header tuỳ biến
 * (form/ảnh từ site khác không gửi được header này mà không qua preflight CORS — vốn bị chặn).
 */
function requireCsrfHeader(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-requested-with') !== 'gauvang-admin') return next(forbidden('Thiếu header bảo vệ CSRF'));
  next();
}

/** Ghi nhật ký thao tác ghi dữ liệu (sau khi thành công). */
function auditTrail(entity) {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    res.on('finish', () => {
      if (res.statusCode >= 400 || res.locals.skipAudit) return;
      const action = { POST: 'create', PUT: 'update', PATCH: 'update', DELETE: 'delete' }[req.method] || req.method;
      const entityId = req.params.id || res.locals.createdId || null;
      platform.background(
        audit.write(req.user?.id, action, entity, entityId, req.ip).catch((e) => log.warn('audit lỗi', { error: e.message })),
      );
    });
    next();
  };
}

// Đăng nhập: bộ đếm trong D1, dùng chung giữa mọi tiến trình Worker (đếm riêng từng tiến trình thì cho phép 10 lần × số tiến trình)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  store: new D1RateLimitStore({ prefix: 'login' }),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { message: 'Đăng nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút' } },
});

/** Request đến từ server FE (có mã nội bộ đúng)? So sánh thời gian hằng để không lộ mã qua đo thời gian. */
function isInternalCall(req) {
  const expected = config.internalApiToken;
  const got = req.get('x-internal-token');
  if (!expected || !got) return false;
  const a = crypto.createHash('sha256').update(got).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

/** IP khách thật do FE chuyển tiếp (chỉ tin khi request đã qua isInternalCall). */
function forwardedClientIp(req) {
  const ip = String(req.get('x-client-ip') || '').trim();
  return net.isIP(ip) ? ip : '';
}

/**
 * API công khai: 300 lượt/phút mỗi người (binding Rate Limiting, khai trong wrangler.jsonc). Bộ đếm theo từng cụm máy chủ
 * Cloudflare, xấp xỉ — đủ để chặn quét dữ liệu. Bộ đếm lỗi thì cho qua: không để website tối vì bộ phận phụ.
 */
async function publicLimiter(req, res, next) {
  const internal = isInternalCall(req);
  const clientIp = internal ? forwardedClientIp(req) : '';
  // FE render trang (có mã nội bộ, không kèm IP khách): không tính, vì mọi khách xem đều chung máy chủ FE.
  if (internal && !clientIp) return next();
  try {
    // Trình duyệt gọi qua proxy của FE: tính theo IP thật của từng người.
    const { success } = await platform.env.PUBLIC_LIMITER.limit({ key: ipKeyGenerator(clientIp || req.ip || '0.0.0.0') });
    if (!success) return res.status(429).set('Retry-After', '60').json({ error: { message: 'Quá nhiều yêu cầu, vui lòng thử lại sau' } });
  } catch (e) {
    log.warn('Bộ đếm giới hạn API công khai lỗi, cho qua', { error: e.message });
  }
  return next();
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: { message: 'Không tìm thấy đường dẫn' } });
}

/** Xử lý lỗi tổng: lỗi nghiệp vụ trả thông điệp rõ ràng; lỗi hệ thống chỉ log, không lộ chi tiết. */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.type === 'entity.too.large' || err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: { message: 'Dữ liệu gửi lên quá lớn' } });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: { message: 'JSON không hợp lệ' } });
  // Lỗi multipart do người dùng (quá số file, sai tên trường...) là lỗi nhập liệu, không phải lỗi hệ thống
  if (err.name === 'MulterError') {
    const msg = { LIMIT_FILE_COUNT: 'Gửi quá nhiều file trong một lần', LIMIT_UNEXPECTED_FILE: 'Trường file không hợp lệ hoặc quá nhiều file' }[err.code];
    return res.status(400).json({ error: { message: msg || 'Dữ liệu tải lên không hợp lệ' } });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { message: err.message, ...(err.details ? { details: err.details } : {}) } });
  }
  if (err.code === 'DUPLICATE') return res.status(409).json({ error: { message: 'Dữ liệu bị trùng' } });
  log.error('Lỗi không xử lý', { reqId: req.id, error: err.message, stack: config.isProd ? undefined : err.stack });
  res.status(500).json({ error: { message: 'Hệ thống đang gặp sự cố, vui lòng thử lại sau', reqId: req.id } });
}

module.exports = {
  requestLog, publicCors, requireAuth, requireRole, requireCsrfHeader, auditTrail,
  loginLimiter, publicLimiter, notFoundHandler, errorHandler,
};

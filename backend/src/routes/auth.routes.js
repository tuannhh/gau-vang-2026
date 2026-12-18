'use strict';
const express = require('express');
const config = require('../config');
const auth = require('../services/auth.service');
const { requireAuth, requireCsrfHeader, loginLimiter } = require('../middleware');
const { parse, z } = require('../common/validate');
const { maskEmail } = require('../common/text');
const { audit } = require('../repositories/misc.repo');
const log = require('../common/logger');

/** Nhật ký đăng nhập/đổi mật khẩu (entity 'auth'). Không bao giờ ghi mật khẩu; lỗi ghi nhật ký không chặn thao tác. */
const recordAuth = (req, userId, action, detail = null) =>
  audit.write(userId, action, 'auth', detail, req.ip).catch((e) => log.warn('audit đăng nhập lỗi', { error: e.message }));

const router = express.Router();

function cookieOptions() {
  return {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'strict',
    path: '/',
    maxAge: config.auth.tokenTtlHours * 3600 * 1000,
  };
}

router.post('/login', loginLimiter, requireCsrfHeader, async (req, res) => {
  const body = parse(z.object({ email: z.string().trim().email('Email không hợp lệ').max(190), password: z.string().min(1, 'Cần nhập mật khẩu').max(200) }), req.body);
  let result;
  try {
    result = await auth.login(body.email, body.password);
  } catch (e) {
    if (e.status === 401) await recordAuth(req, null, 'login_failed', maskEmail(body.email));
    throw e;
  }
  const { token, user } = result;
  await recordAuth(req, user.id, 'login');
  res.cookie(config.auth.cookieName, token, cookieOptions());
  res.json({ data: user });
});

router.post('/logout', requireCsrfHeader, (req, res) => {
  res.clearCookie(config.auth.cookieName, { ...cookieOptions(), maxAge: undefined });
  res.json({ data: { ok: true } });
});

router.get('/me', requireAuth, (req, res) => res.json({ data: req.user }));

router.post('/change-password', requireAuth, requireCsrfHeader, async (req, res) => {
  const body = parse(z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(10, 'Mật khẩu mới tối thiểu 10 ký tự').max(200) }), req.body);
  try {
    await auth.changeOwnPassword(req.user.id, body.currentPassword, body.newPassword);
  } catch (e) {
    if (e.status === 400) await recordAuth(req, req.user.id, 'password_change_failed');
    throw e;
  }
  await recordAuth(req, req.user.id, 'password_change');
  res.clearCookie(config.auth.cookieName, { ...cookieOptions(), maxAge: undefined });
  res.json({ data: { ok: true } });
});

module.exports = router;

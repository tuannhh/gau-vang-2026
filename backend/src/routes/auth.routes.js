'use strict';
const express = require('express');
const config = require('../config');
const auth = require('../services/auth.service');
const { requireAuth, requireCsrfHeader, loginLimiter } = require('../middleware');
const { parse, z } = require('../common/validate');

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
  const { token, user } = await auth.login(body.email, body.password);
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
  await auth.changeOwnPassword(req.user.id, body.currentPassword, body.newPassword);
  res.clearCookie(config.auth.cookieName, { ...cookieOptions(), maxAge: undefined });
  res.json({ data: { ok: true } });
});

module.exports = router;

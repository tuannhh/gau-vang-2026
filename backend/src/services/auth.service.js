'use strict';
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const users = require('../repositories/user.repo');
const { unauthorized, conflict, badRequest, notFound } = require('../common/errors');

/** Cost bcrypt dùng chung cho mọi mật khẩu (form, import Excel, đổi mật khẩu). */
const BCRYPT_COST = 12;
const hashPassword = (plain) => bcrypt.hash(plain, BCRYPT_COST);

// Hash giả dùng khi email không tồn tại — giữ thời gian phản hồi tương đương, tránh dò email.
// Viết sẵn (không phải mật khẩu của ai): Workers không cho tính toán nặng / tạo số ngẫu nhiên lúc khởi động.
// Phải cùng cost với BCRYPT_COST (test/auth.test.js kiểm tra).
const DUMMY_HASH = '$2b$12$KQSB7hiVlPEQosuGR6chu.yOUgMtlFtuWbnYyYdcYXRdVCpeiCuYG';

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, tv: user.tokenVersion }, config.auth.jwtSecret, {
    expiresIn: `${config.auth.tokenTtlHours}h`,
    algorithm: 'HS256',
  });
}

async function login(email, password) {
  const user = await users.findAuthByEmail(email.toLowerCase());
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok || !user.isActive) throw unauthorized('Email hoặc mật khẩu không đúng');
  await users.touchLogin(user.id);
  return { token: signToken(user), user: publicUser(user) };
}

/** Xác thực token + đối chiếu DB mỗi request: khoá tài khoản/đổi mật khẩu có hiệu lực ngay (token_version). */
async function verify(token) {
  let payload;
  try {
    payload = jwt.verify(token, config.auth.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw unauthorized('Phiên đăng nhập đã hết hạn');
  }
  const user = await users.findAuthById(payload.sub);
  if (!user || !user.isActive || user.tokenVersion !== payload.tv) throw unauthorized('Phiên đăng nhập không còn hiệu lực');
  return publicUser(user);
}

function publicUser(u) {
  return { id: u.id, email: u.email, displayName: u.displayName, role: u.role };
}

async function createUser({ email, password, displayName, role }) {
  if (await users.findAuthByEmail(email.toLowerCase())) throw conflict('Email đã tồn tại');
  const id = await users.create({ email: email.toLowerCase(), passwordHash: await hashPassword(password), displayName, role });
  return users.findById(id);
}

async function updateUser(actorId, id, { displayName, role, isActive, password }) {
  const passwordHash = password ? await hashPassword(password) : null; // bcrypt chậm: tính trước khi mở lô ghi
  try {
    await users.update(id, { displayName, role, isActive, passwordHash }, actorId);
  } catch (err) {
    if (err.guard === 'user_missing') throw notFound('Không tìm thấy người dùng');
    if (err.guard === 'last_admin') throw badRequest('Phải còn ít nhất 1 quản trị viên đang hoạt động');
    if (err.guard === 'self_lock') throw badRequest('Không thể tự khoá tài khoản của mình');
    throw err;
  }
  return users.findById(id);
}

async function changeOwnPassword(userId, currentPassword, newPassword) {
  const u = await users.findById(userId);
  const auth = await users.findAuthByEmail(u.email);
  if (!(await bcrypt.compare(currentPassword, auth.passwordHash))) throw badRequest('Mật khẩu hiện tại không đúng');
  await users.setPassword(userId, await hashPassword(newPassword));
}

module.exports = { login, verify, createUser, updateUser, changeOwnPassword, signToken, hashPassword, BCRYPT_COST };

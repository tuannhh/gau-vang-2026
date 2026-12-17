'use strict';
/** Quy tắc dữ liệu tài khoản — dùng chung cho form thêm/sửa (admin.routes) và import Excel (user-import.service) */
const { z, requiredBool } = require('../common/validate');

const text = (max) => z.string().trim().max(max);

const password = z.string().min(10, 'Mật khẩu tối thiểu 10 ký tự').max(200, 'Mật khẩu tối đa 200 ký tự');
const ROLES = ['admin', 'editor'];

const userCreate = z.object({
  email: z.string().trim().email('Email không hợp lệ').max(190),
  displayName: text(120).min(1, 'Cần nhập tên hiển thị'),
  role: z.enum(ROLES).default('editor'),
  password,
});
const userUpdate = z.object({
  displayName: text(120).min(1),
  role: z.enum(ROLES),
  isActive: requiredBool('trạng thái hoạt động (isActive)'), // thiếu mà mặc định false sẽ khoá nhầm tài khoản
  password: z.union([password, z.literal('')]).optional(),
});

module.exports = { userCreate, userUpdate, ROLES };

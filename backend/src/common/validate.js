'use strict';
const { z } = require('zod');
const { badRequest } = require('./errors');

/** Validate dữ liệu theo schema zod; lỗi => 400 với thông điệp tiếng Việt dễ hiểu. */
function parse(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    const issues = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    const first = issues[0];
    throw badRequest(first ? `${first.field ? first.field + ': ' : ''}${first.message}` : 'Dữ liệu không hợp lệ', issues);
  }
  return result.data;
}

const id = z.coerce.number().int().positive();
const optionalId = z.union([z.coerce.number().int().positive(), z.null()]).optional();
const slug = z
  .string()
  .trim()
  .max(180)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang');
/**
 * Cờ bật/tắt: nhận true/false (JSON) và dạng chuỗi/số "true"/"false"/"1"/"0" (form, query).
 * Không dùng z.coerce.boolean vì Boolean("false") === true. Giá trị khác → 400. Thiếu → false.
 */
const TRUE_VALUES = new Set([true, 1, 'true', '1', 'on']);
const FALSE_VALUES = new Set([false, 0, 'false', '0', 'off', '', null]); // null: giữ như hành vi cũ
const toBool = (v) => (TRUE_VALUES.has(v) ? true : FALSE_VALUES.has(v) ? false : v);
const bool = z.preprocess(toBool, z.boolean({ error: 'Giá trị bật/tắt không hợp lệ' })).default(false);
/** Cờ bắt buộc gửi: thiếu hoặc null → 400 (dùng khi "thiếu = false" gây hậu quả, ví dụ khoá tài khoản). */
const requiredBool = (label) => z.preprocess((v) => (v === null ? v : toBool(v)), z.boolean({
  error: (iss) => (iss.input == null ? `Thiếu ${label}` : `${label[0].toUpperCase()}${label.slice(1)} không hợp lệ`),
}));
const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

module.exports = { z, parse, id, optionalId, slug, pageQuery, bool, requiredBool };

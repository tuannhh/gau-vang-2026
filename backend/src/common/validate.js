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
const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

module.exports = { z, parse, id, optionalId, slug, pageQuery };

'use strict';
/**
 * Tầng truy cập D1 (SQLite của Cloudflare).
 *
 * D1 không có transaction tương tác (BEGIN … đọc … ghi … COMMIT) và không có khoá dòng như MySQL. Thay vào đó:
 *  - Nhiều câu ghi phải cùng thành công → batch([...]): chạy lần lượt trong 1 transaction, 1 câu lỗi thì huỷ cả lô.
 *  - Điều kiện phải còn đúng tại thời điểm ghi (file chưa bị xoá, còn ít nhất 1 admin…) → đặt guard(...) ở đầu lô.
 *    D1 chạy tuần tự từng lô nên không thao tác nào chen được vào giữa guard và câu ghi.
 */
const platform = require('../platform');

/** Thời điểm hiện tại theo đồng hồ D1, cùng định dạng với các cột thời gian. */
const NOW = "strftime('%Y-%m-%dT%H:%M:%S.000Z','now')";

class GuardError extends Error {
  constructor(guard) {
    super(`Điều kiện ghi không còn đúng: ${guard}`);
    this.guard = guard;
  }
}

/** D1 chỉ nhận chữ, số, null: ngày → ISO, bật/tắt → 1/0. */
function toParam(v) {
  if (v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v;
}

/** Chuyển lỗi D1 thành lỗi mà tầng trên hiểu được. */
function translate(err) {
  const msg = String(err?.message || err);
  if (/UNIQUE constraint failed/i.test(msg)) return Object.assign(new Error(msg), { code: 'DUPLICATE' });
  const g = msg.match(/CHECK constraint failed: (\w+)/i);
  if (g && GUARDS.has(g[1])) return new GuardError(g[1]);
  return err;
}

const GUARDS = new Set([
  'media_missing', 'media_key_missing', 'media_in_use', 'post_missing',
  'category_missing', 'category_slug_taken', 'category_parent_missing', 'category_parent_nested', 'category_has_children',
  'user_missing', 'last_admin', 'self_lock',
]);

/** Câu lệnh tham số hoá (?) — không bao giờ nối chuỗi giá trị người dùng vào SQL. */
const stmt = (sql, params = []) => ({ sql, params });

/** Chốt điều kiện: `condition` (biểu thức SQL) sai → cả lô bị huỷ, batch() ném GuardError với mã `code`. */
function guard(code, condition, params = []) {
  if (!GUARDS.has(code)) throw new Error(`Mã guard chưa khai báo: ${code}`);
  return stmt(`INSERT INTO tx_guards (code) SELECT '${code}' WHERE NOT (${condition})`, params);
}

const prepare = ({ sql, params }) => platform.env.DB.prepare(sql).bind(...params.map(toParam));

/** Kết quả: mảng dòng (SELECT / RETURNING), kèm insertId và affectedRows cho câu ghi. */
function unwrap(result) {
  const rows = result.results || [];
  rows.insertId = result.meta?.last_row_id;
  rows.affectedRows = result.meta?.changes;
  return rows;
}

async function query(sql, params = []) {
  try {
    return unwrap(await prepare({ sql, params }).all());
  } catch (err) {
    throw translate(err);
  }
}

async function one(sql, params = []) {
  return (await query(sql, params))[0] || null;
}

/** Chạy nhiều câu trong 1 transaction: tất cả cùng ghi hoặc không câu nào được ghi. */
async function batch(statements) {
  if (!statements.length) return [];
  try {
    return (await platform.env.DB.batch(statements.map(prepare))).map(unwrap);
  } catch (err) {
    throw translate(err);
  }
}

async function ping() {
  await query('SELECT 1');
}

module.exports = { NOW, GuardError, stmt, guard, query, one, batch, ping };

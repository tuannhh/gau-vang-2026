'use strict';
/**
 * Chuyển toàn bộ dữ liệu bản Cloud Run (MySQL + Cloud Storage) sang Cloudflare (D1 + R2).
 *
 *   npm run transfer -- --dry-run            → chỉ đọc và báo cáo, không ghi gì
 *   npm run transfer                         → ghi vào bản chạy thử trên máy
 *   npm run transfer -- --remote             → ghi vào Cloudflare thật
 *   thêm --reset                             → xoá dữ liệu đang có ở ĐÍCH rồi chuyển lại từ đầu
 *
 * An toàn cho bản đang chạy: phía nguồn chỉ có câu SELECT trong giao dịch READ ONLY (MySQL từ chối mọi lệnh ghi),
 * file tải qua link công khai. Chạy lại bao nhiêu lần cũng được.
 *
 * Giữ nguyên id, mật khẩu (đã băm), ngày giờ, lượt xem, nhật ký. Không chuyển: bộ đếm đăng nhập sai (tạm thời).
 * Phiên đăng nhập CMS cũ hết hiệu lực vì khoá ký khác → mọi người đăng nhập lại bằng mật khẩu cũ.
 *
 * Cấu hình nguồn: file .env.tools (xem .env.tools.example).
 */
const { openForScript } = require('./lib/platform');

/** Thứ tự ghi: bảng được trỏ tới đứng trước. `key` = khoá sắp xếp khi đọc và đối chiếu. */
const TABLES = [
  { name: 'users', key: 'id' },
  { name: 'media', key: 'id', search: (r) => [r.original_name] },
  { name: 'categories', key: 'id' },
  { name: 'posts', key: 'id', search: (r) => [r.title, r.excerpt], links: ['content_html'] },
  { name: 'post_attachments', key: 'post_id, media_id' },
  { name: 'post_related', key: 'post_id, related_post_id' },
  { name: 'awards', key: 'id' },
  { name: 'laureates', key: 'id', search: (r) => [r.full_name, r.unit, r.position] },
  { name: 'gallery_items', key: 'id' },
  { name: 'event_locations', key: 'id' },
  { name: 'performances', key: 'id' },
  { name: 'site_settings', key: 'setting_key', links: ['setting_value'] },
  { name: 'audit_logs', key: 'id' },
];
/** Giới hạn mỗi dòng của D1 là 2.000.000 byte */
const MAX_ROW_BYTES = 1_950_000;
const DATETIME = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(\.\d+)?$/;

/** Đọc mọi bảng tại cùng một thời điểm (snapshot), không khoá và không ghi gì vào nguồn. */
async function readSource(connection) {
  const conn = await require('mysql2/promise').createConnection({ charset: 'utf8mb4', dateStrings: true, ...connection });
  try {
    await conn.query("SET SESSION time_zone = '+00:00'");
    await conn.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    const data = {};
    for (const t of TABLES) [data[t.name]] = await conn.query(`SELECT * FROM ${t.name} ORDER BY ${t.key}`);
    await conn.query('ROLLBACK');
    return data;
  } finally {
    await conn.end();
  }
}

/** Đổi 1 dòng MySQL sang dạng của D1: ngày giờ ISO, cột tìm kiếm không dấu, link ảnh sang kho mới. */
function convertRow(table, row, { sourceBases, targetBase, searchKey }) {
  const out = {};
  for (const [k, v] of Object.entries(row)) out[k] = typeof v === 'string' && /_at$/.test(k) && DATETIME.test(v) ? `${v.slice(0, 10)}T${v.slice(11, 19)}.000Z` : v;
  for (const col of table.links || []) {
    if (out[col]) for (const base of sourceBases) out[col] = out[col].replaceAll(`${base}/uploads/`, `${targetBase}uploads/`);
  }
  if (table.search) out.search_text = searchKey(...table.search(row));
  return out;
}

/** Chuyên mục cha phải được ghi trước chuyên mục con. */
const parentsFirst = (rows) => [...rows].sort((a, b) => (a.parent_id ? 1 : 0) - (b.parent_id ? 1 : 0));

async function each(items, limit, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: limit }, async () => { while (queue.length) await fn(queue.shift()); }));
}

/** Chép file sang R2; file đã có đúng dung lượng thì bỏ qua (chạy lại không tải lại từ đầu). */
async function copyFiles(media, { bucket, sourceBase, log }) {
  const result = { copied: 0, skipped: 0, bytes: 0, failed: [] };
  await each(media, 4, async (m) => {
    try {
      const existing = await bucket.head(m.storage_key);
      if (existing && existing.size === m.size_bytes) { result.skipped++; return; }
      const res = await fetch(`${sourceBase}/${m.storage_key}`, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) throw new Error(`máy chủ nguồn trả lỗi ${res.status}`);
      const data = Buffer.from(await res.arrayBuffer());
      if (data.length !== m.size_bytes) throw new Error(`dung lượng ${data.length} khác ${m.size_bytes} trong database`);
      await bucket.put(m.storage_key, data, { httpMetadata: { contentType: m.mime_type, cacheControl: 'public, max-age=31536000, immutable' } });
      result.copied++;
      result.bytes += data.length;
      if (result.copied % 50 === 0) log(`  … đã chép ${result.copied} file`);
    } catch (err) {
      result.failed.push({ id: m.id, name: m.original_name, reason: err.message });
    }
  });
  return result;
}

async function writeTables(DB, rowsByTable) {
  for (const t of TABLES) {
    const rows = t.name === 'categories' ? parentsFirst(rowsByTable[t.name]) : rowsByTable[t.name];
    let batch = [];
    let bytes = 0;
    const flush = async () => { if (batch.length) await DB.batch(batch); batch = []; bytes = 0; };
    for (const row of rows) {
      const cols = Object.keys(row);
      const size = Buffer.byteLength(JSON.stringify(row));
      if (batch.length >= 50 || bytes + size > 4_000_000) await flush();
      batch.push(DB.prepare(`INSERT INTO ${t.name} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...Object.values(row)));
      bytes += size;
    }
    await flush();
  }
}

/** Đọc ngược từ D1, so từng ô với dữ liệu đã đọc từ nguồn. */
async function verify(DB, rowsByTable) {
  const problems = [];
  for (const t of TABLES) {
    const expected = rowsByTable[t.name];
    let i = 0;
    for (; ;) {
      const { results } = await DB.prepare(`SELECT * FROM ${t.name} ORDER BY ${t.key} LIMIT ? OFFSET ?`).bind(t.name === 'posts' ? 10 : 500, i).all();
      for (const actual of results) {
        const want = expected[i++];
        const diff = want ? Object.keys(actual).filter((k) => (want[k] ?? null) !== actual[k]) : ['dòng thừa'];
        if (diff.length) problems.push(`${t.name} dòng ${i}: khác ở ${diff.join(', ')}`);
      }
      if (!results.length) break;
    }
    if (i !== expected.length) problems.push(`${t.name}: ${i} dòng, nguồn có ${expected.length}`);
  }
  return problems;
}

async function transfer({ env, source, sourceBases, targetBase, dryRun = false, reset = false, log = console.log }) {
  const { searchKey } = require('../src/common/text');
  const { DB, MEDIA } = env;

  log('1. Đọc dữ liệu nguồn (chỉ đọc)');
  const data = await readSource(source);
  const rows = {};
  for (const t of TABLES) {
    rows[t.name] = data[t.name].map((r) => convertRow(t, r, { sourceBases, targetBase, searchKey }));
    log(`   ${t.name}: ${rows[t.name].length}`);
  }
  // SQLite so chữ theo mã ký tự, MySQL theo bảng chữ cái → sắp lại khoá chữ để đối chiếu đúng thứ tự
  rows.site_settings.sort((a, b) => (a.setting_key < b.setting_key ? -1 : 1));

  const tooBig = TABLES.flatMap((t) => rows[t.name].filter((r) => Buffer.byteLength(JSON.stringify(r)) > MAX_ROW_BYTES).map((r) => `${t.name} id ${r.id}`));
  if (tooBig.length) throw new Error(`Vượt giới hạn 2MB mỗi dòng của D1, cần rút ngắn ở CMS cũ trước: ${tooBig.join('; ')}`);
  const oldLinks = rows.posts.filter((p) => sourceBases.some((b) => (p.content_html || '').includes(b))).map((p) => p.id);
  if (oldLinks.length) throw new Error(`Bài còn link về kho cũ mà không đổi được: id ${oldLinks.join(', ')}`);

  const count = async (t) => (await DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first()).n;
  const existing = [];
  // event_locations không tính: lược đồ mới luôn có sẵn 1 địa điểm mặc định, sẽ được thay bằng danh sách từ nguồn
  for (const t of TABLES) if (t.name !== 'event_locations') { const n = await count(t.name); if (n) existing.push(`${t.name}: ${n}`); }

  const totalBytes = rows.media.reduce((s, m) => s + m.size_bytes, 0);
  log(`2. File: ${rows.media.length} file, ${(totalBytes / 1048576).toFixed(1)} MB`);
  if (dryRun) {
    log(existing.length ? `Đích ĐANG CÓ dữ liệu (${existing.join(', ')}): khi chạy thật cần --reset để ghi đè.` : 'Đích đang trống, sẵn sàng chuyển.');
    return { dryRun: true, rows };
  }
  if (existing.length && !reset) throw new Error(`Đích đã có dữ liệu (${existing.join(', ')}). Thêm --reset nếu chắc chắn muốn XOÁ dữ liệu ở đích rồi chuyển lại.`);

  const files = await copyFiles(rows.media, { bucket: MEDIA, sourceBase: sourceBases[0], log });
  log(`   chép mới ${files.copied}, đã có sẵn ${files.skipped}, lỗi ${files.failed.length}`);

  log('3. Ghi database');
  await DB.batch([...TABLES].reverse().map((t) => DB.prepare(`DELETE FROM ${t.name}`)));
  await writeTables(DB, rows);

  log('4. Đối chiếu từng dòng với nguồn');
  const problems = await verify(DB, rows);
  return { files, problems, rows };
}

function required(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Thiếu ${name} trong .env.tools`);
  return v;
}

async function main() {
  const flags = new Set(process.argv.slice(2));
  const unknown = [...flags].filter((f) => !['--remote', '--reset', '--dry-run'].includes(f));
  if (unknown.length) throw new Error(`Không hiểu tuỳ chọn: ${unknown.join(' ')}`);
  const source = {
    host: required('SOURCE_DB_HOST'), port: Number(process.env.SOURCE_DB_PORT || 3306),
    user: required('SOURCE_DB_USER'), password: required('SOURCE_DB_PASSWORD'), database: required('SOURCE_DB_NAME'),
  };
  const sourceBases = required('SOURCE_MEDIA_BASE_URL').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
  const remote = flags.has('--remote');
  const handle = await openForScript({ remote });
  try {
    const targetBase = require('../src/storage').publicBase();
    console.log(`Đích: ${remote ? 'CLOUDFLARE THẬT' : 'bản chạy thử trên máy'}, link ảnh mới bắt đầu bằng ${targetBase}`);
    const r = await transfer({ env: handle.env, source, sourceBases, targetBase, dryRun: flags.has('--dry-run'), reset: flags.has('--reset') });
    if (r.dryRun) return;
    for (const f of r.files.failed) console.warn(`  ! File chưa chép được: #${f.id} ${f.name} (${f.reason})`);
    for (const p of r.problems.slice(0, 20)) console.error(`  ! Lệch dữ liệu: ${p}`);
    if (r.problems.length || r.files.failed.length) {
      console.error(`CHƯA HOÀN TẤT: ${r.problems.length} chỗ lệch, ${r.files.failed.length} file chưa chép. Chạy lại với --reset (file đã chép được bỏ qua).`);
      process.exitCode = 2;
    } else console.log('HOÀN TẤT: mọi dòng dữ liệu khớp nguồn, mọi file đã sang R2.');
  } finally {
    await handle.dispose();
  }
}

if (require.main === module) main().catch((err) => { console.error(`Dừng: ${err.message}`); process.exitCode = 1; });

module.exports = { transfer };

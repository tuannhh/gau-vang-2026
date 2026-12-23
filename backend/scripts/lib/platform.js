'use strict';
/**
 * Mở D1, R2, Images... từ Node (cho script và test) bằng getPlatformProxy của wrangler, theo đúng wrangler.jsonc.
 * - Mặc định: bản mô phỏng trên máy (cùng dữ liệu với `wrangler dev`, hoặc thư mục riêng nếu có persistTo).
 * - remote: true → D1 và R2 THẬT trên Cloudflare (cần `wrangler login`). Chỉ script vận hành dùng, test không bao giờ dùng.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const CONFIG = path.join(ROOT, 'wrangler.jsonc');

/** Bản sao cấu hình với D1/R2 trỏ lên Cloudflare thật (cờ remote của wrangler), ghi cạnh file gốc rồi xoá sau khi đóng. */
function remoteConfig() {
  const { unstable_readConfig: readConfig } = require('wrangler');
  const cfg = readConfig({ config: CONFIG });
  const db = cfg.d1_databases[0];
  if (!db.database_id) throw new Error('wrangler.jsonc chưa có database_id: chạy `npx wrangler d1 create gau-vang` rồi điền vào mục d1_databases');
  const file = path.join(ROOT, `.wrangler-remote-${process.pid}.json`);
  fs.writeFileSync(file, JSON.stringify({
    name: `${cfg.name}-tools`,
    compatibility_date: cfg.compatibility_date,
    compatibility_flags: cfg.compatibility_flags,
    ...(cfg.account_id ? { account_id: cfg.account_id } : {}),
    d1_databases: [{ binding: db.binding, database_name: db.database_name, database_id: db.database_id, remote: true }],
    r2_buckets: cfg.r2_buckets.map((b) => ({ binding: b.binding, bucket_name: b.bucket_name, remote: true })),
    images: { binding: 'IMAGES', remote: true },
  }));
  return file;
}

/**
 * Cho script vận hành: đặt biến môi trường như khi chạy trên Worker (src/config đọc lúc nạp), rồi mở D1/R2.
 * Trên máy dùng .dev.vars, trên Cloudflare dùng "vars" của wrangler.jsonc. Gọi TRƯỚC khi require mọi module trong src/.
 */
async function openForScript({ remote }) {
  const { unstable_readConfig: readConfig } = require('wrangler');
  const { vars } = readConfig({ config: CONFIG });
  const devVars = path.join(ROOT, '.dev.vars');
  const local = !remote && fs.existsSync(devVars) ? require('node:util').parseEnv(fs.readFileSync(devVars, 'utf8')) : {};
  for (const [k, v] of Object.entries({ ...vars, ...local })) process.env[k] = String(v);
  // Script không ký phiên đăng nhập; config chỉ cần biến này có mặt
  if (!process.env.JWT_SECRET) process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
  return openPlatform({ remote });
}

async function openPlatform({ remote = false, persistTo } = {}) {
  const { getPlatformProxy } = require('wrangler');
  const configPath = remote ? remoteConfig() : CONFIG;
  const cleanup = () => { if (remote) fs.rmSync(configPath, { force: true }); };
  let proxy;
  try {
    proxy = await getPlatformProxy({
      configPath,
      envFiles: [], // không nạp .dev.vars: script/test tự đặt cấu hình của mình
      remoteBindings: remote,
      persist: persistTo ? { path: path.join(persistTo, 'v3') } : true,
    });
  } catch (err) { cleanup(); throw err; }
  // Việc chạy nền (ghi nhật ký...) phải xong trước khi đóng, giống waitUntil trên Cloudflare
  const pending = new Set();
  const waitUntil = (p) => { pending.add(p); p.finally(() => pending.delete(p)).catch(() => {}); };
  require('../../src/platform').init({ env: proxy.env, waitUntil });
  return { env: proxy.env, dispose: async () => { await Promise.allSettled([...pending]); await proxy.dispose(); cleanup(); } };
}

/** Các câu lệnh trong d1-migrations (file không có trigger nên tách theo dấu ; cuối dòng là đủ). */
function migrationStatements() {
  const dir = path.join(ROOT, 'd1-migrations');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().flatMap((f) =>
    fs.readFileSync(path.join(dir, f), 'utf8').replace(/^\s*--.*$/gm, '').split(/;\s*$/m).map((s) => s.trim()).filter(Boolean));
}

/** Dựng lược đồ vào D1 trống (test). Môi trường thật dùng `wrangler d1 migrations apply`. */
const applyMigrations = (db) => db.batch(migrationStatements().map((s) => db.prepare(s)));

module.exports = { openPlatform, openForScript, applyMigrations, ROOT };

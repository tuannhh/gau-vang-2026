'use strict';
/**
 * Gói dữ liệu Cloud Run để giao cho người triển khai (không cần quyền vào Google Cloud).
 *
 *   npm run data:export                        → đọc Cloud Run (chỉ đọc), ghi gói vào data/cloudrun/
 *   npm run data:import -- --remote            → nạp gói vào Cloudflare thật (bỏ --remote: bản chạy thử trên máy)
 *     thêm --dry-run                           → chỉ báo cáo, không ghi gì
 *     thêm --reset                             → xoá dữ liệu đang có ở đích rồi nạp lại
 *     thêm --no-accounts                       → nạp khi không có thư mục private (xem dưới)
 *
 * data/cloudrun/tables, files  : nội dung website, có trong git.
 * data/cloudrun/private        : tài khoản CMS (email, mật khẩu đã băm) và nhật ký (địa chỉ IP). KHÔNG đưa vào git, gửi riêng.
 */
const fs = require('node:fs');
const path = require('node:path');
const { transfer, readSource, downloadFrom, runTransfer, readFlags, sourceFromEnv, TABLES } = require('./migrate-from-cloudrun');

const DIR = path.join(__dirname, '..', 'data', 'cloudrun');
const PRIVATE = new Set(['users', 'audit_logs']);
/** Cột trỏ tới tài khoản: để trống khi nạp mà không có tài khoản */
const ACCOUNT_REFS = { media: 'uploaded_by', posts: 'author_id' };

const tableFile = (dir, name) => path.join(dir, PRIVATE.has(name) ? 'private' : 'tables', `${name}.json`);

async function exportPackage({ source, sourceBases, dir = DIR, log = console.log }) {
  const data = await readSource(source);
  for (const sub of ['tables', 'private', 'files']) {
    fs.rmSync(path.join(dir, sub), { recursive: true, force: true });
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
  }
  const counts = {};
  for (const t of TABLES) {
    counts[t.name] = data[t.name].length;
    fs.writeFileSync(tableFile(dir, t.name), `[\n${data[t.name].map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
    log(`  ${t.name}: ${counts[t.name]}${PRIVATE.has(t.name) ? '  (private, không vào git)' : ''}`);
  }
  const download = downloadFrom(sourceBases[0]);
  const problems = [];
  let bytes = 0;
  for (const m of data.media) {
    try {
      const buf = await download(m.storage_key);
      if (buf.length !== m.size_bytes) throw new Error(`dung lượng ${buf.length} khác ${m.size_bytes} trong database`);
      const target = path.join(dir, 'files', m.storage_key);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, buf);
      bytes += buf.length;
    } catch (err) { problems.push(`#${m.id} ${m.original_name}: ${err.message}`); }
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify({ exportedAt: new Date().toISOString(), sourceBases, counts, fileBytes: bytes }, null, 2)}\n`);
  log(`  file: ${data.media.length - problems.length}/${data.media.length}, ${(bytes / 1048576).toFixed(1)} MB`);
  return { counts, problems };
}

/** Đọc gói thành đầu vào của transfer(). */
function readPackage({ dir = DIR, accounts = true } = {}) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const data = {};
  for (const t of TABLES) {
    if (PRIVATE.has(t.name) && !accounts) { data[t.name] = []; continue; }
    const file = tableFile(dir, t.name);
    if (!fs.existsSync(file)) {
      throw new Error(PRIVATE.has(t.name)
        ? `Thiếu ${path.relative(process.cwd(), file)}. Xin người giao gói thư mục "private" (tài khoản CMS, gửi riêng), hoặc thêm --no-accounts để nạp không kèm tài khoản`
        : `Gói thiếu file ${file}`);
    }
    data[t.name] = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data[t.name].length !== manifest.counts[t.name]) throw new Error(`Bảng ${t.name} có ${data[t.name].length} dòng, lúc xuất là ${manifest.counts[t.name]}: gói bị thiếu hoặc lẫn 2 lần xuất`);
  }
  if (!accounts) for (const [table, col] of Object.entries(ACCOUNT_REFS)) data[table] = data[table].map((r) => ({ ...r, [col]: null }));
  return { data, sourceBases: manifest.sourceBases, readFile: async (key) => fs.promises.readFile(path.join(dir, 'files', key)) };
}

async function main([command, ...argv]) {
  if (command === 'export') {
    readFlags(argv, []);
    const { problems } = await exportPackage(sourceFromEnv());
    for (const p of problems) console.error(`  ! File không tải được: ${p}`);
    if (problems.length) process.exitCode = 2;
  } else if (command === 'import') {
    const flags = readFlags(argv, ['--remote', '--reset', '--dry-run', '--no-accounts']);
    await runTransfer(flags, readPackage({ accounts: !flags.has('--no-accounts') }));
  } else throw new Error('Dùng: data-package.js export | import');
}

if (require.main === module) main(process.argv.slice(2)).catch((err) => { console.error(`Dừng: ${err.message}`); process.exitCode = 1; });

module.exports = { exportPackage, readPackage, transfer };

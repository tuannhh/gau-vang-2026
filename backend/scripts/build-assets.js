'use strict';
/**
 * Gom file tĩnh của CMS vào .assets/ để wrangler đưa lên Workers Static Assets:
 *   admin/                → .assets/admin/
 *   Quill, Cropper, font  → .assets/admin/vendor/… (chỉ những file CMS dùng tới)
 *   header bảo mật, cache → .assets/_headers (cùng cấu hình helmet với API)
 * wrangler tự chạy script này trước mỗi lần dev/deploy (mục "build" trong wrangler.jsonc).
 */
const fs = require('node:fs');
const path = require('node:path');
const helmet = require('helmet');
const { helmetOptions } = require('../src/common/security-headers');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, '.assets');
const ADMIN = path.join(OUT, 'admin');
const VENDOR = path.join(ADMIN, 'vendor');
const pkgDir = (name) => path.dirname(require.resolve(`${name}/package.json`));

const FONT_PKGS = {
  inter: '@fontsource-variable/inter',
  montserrat: '@fontsource-variable/montserrat',
  'google-sans': '@fontsource-variable/google-sans',
  barlow: '@fontsource/barlow',
  'be-vietnam-pro': '@fontsource/be-vietnam-pro',
};

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

/** Chép file CSS của gói font và đúng các file font mà CSS đó trỏ tới. */
function copyFonts() {
  const css = fs.readFileSync(path.join(ROOT, 'admin', 'fonts.css'), 'utf8');
  for (const [, key, file] of css.matchAll(/vendor\/fonts\/([\w-]+)\/([\w-]+\.css)/g)) {
    const dir = pkgDir(FONT_PKGS[key]);
    const out = path.join(VENDOR, 'fonts', key);
    copy(path.join(dir, file), path.join(out, file));
    for (const [, ref] of fs.readFileSync(path.join(dir, file), 'utf8').matchAll(/url\(["']?\.\/([^"')]+)/g)) {
      copy(path.join(dir, ref), path.join(out, ref));
    }
  }
}

/** Header mà helmet đặt cho API, để trang CMS tĩnh có cùng mức bảo vệ. */
function securityHeaders() {
  const headers = {};
  const res = { setHeader: (k, v) => { headers[k] = v; }, removeHeader() {} };
  helmet(helmetOptions)({ headers: {} }, res, (err) => { if (err) throw err; });
  return headers;
}

function headersFile() {
  const lines = ['/admin/*', ...Object.entries(securityHeaders()).map(([k, v]) => `  ${k}: ${v}`)];
  // Trang CMS không có số phiên bản trong tên file → mặc định của Workers Assets (luôn hỏi lại, 304 nếu không đổi) là đúng.
  // Thư viện và font đổi rất hiếm → trình duyệt giữ 7 ngày.
  lines.push('', '/admin/vendor/*', '  ! Cache-Control', '  Cache-Control: public, max-age=604800');
  return `${lines.join('\n')}\n`;
}

function build() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'admin'), ADMIN, { recursive: true, filter: (src) => path.basename(src) !== 'desktop.ini' });
  for (const f of ['quill.js', 'quill.snow.css']) copy(path.join(pkgDir('quill'), 'dist', f), path.join(VENDOR, 'quill', f));
  for (const f of ['cropper.min.js', 'cropper.min.css']) copy(path.join(pkgDir('cropperjs'), 'dist', f), path.join(VENDOR, 'cropper', f));
  copyFonts();
  fs.writeFileSync(path.join(OUT, '_headers'), headersFile());
  fs.writeFileSync(path.join(OUT, '.assetsignore'), 'desktop.ini\n'); // Google Drive tự sinh trong thư mục đồng bộ
}

if (require.main === module) build();
module.exports = { build, OUT };

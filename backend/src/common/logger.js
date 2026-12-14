'use strict';
/** Logger JSON 1 dòng — Cloud Logging đọc trực tiếp từ stdout. Không ghi mật khẩu/token. */
function write(level, msg, extra) {
  const line = { severity: level.toUpperCase(), time: new Date().toISOString(), msg, ...(extra || {}) };
  const out = level === 'error' || level === 'warn' ? process.stderr : process.stdout;
  out.write(JSON.stringify(line) + '\n');
}
module.exports = {
  info: (m, e) => write('info', m, e),
  warn: (m, e) => write('warn', m, e),
  error: (m, e) => write('error', m, e),
};

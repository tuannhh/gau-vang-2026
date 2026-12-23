'use strict';
/** Logger JSON 1 dòng — Workers Logs đọc từ console và cho lọc theo từng trường. Không ghi mật khẩu/token. */
function write(level, msg, extra) {
  const line = JSON.stringify({ severity: level.toUpperCase(), time: new Date().toISOString(), msg, ...(extra || {}) });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}
module.exports = {
  info: (m, e) => write('info', m, e),
  warn: (m, e) => write('warn', m, e),
  error: (m, e) => write('error', m, e),
};

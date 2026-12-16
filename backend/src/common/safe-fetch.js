'use strict';
/**
 * Tải file từ link ngoài một cách an toàn (chống SSRF):
 * - Chỉ http/https, cổng mặc định, không kèm user:pass trong link.
 * - Phân giải DNS ngay lúc kết nối và chặn mọi IP nội bộ/loopback/link-local/metadata (kể cả sau chuyển hướng,
 *   kể cả DNS đổi IP giữa chừng) — kiểm tra nằm trong hàm lookup của socket nên không có khe hở kiểm tra-rồi-dùng.
 * - Giới hạn số lần chuyển hướng, dung lượng và tổng thời gian.
 */
const dns = require('dns');
const http = require('http');
const https = require('https');
const net = require('net');

function isBlockedIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127) // CGNAT
      || (a === 169 && b === 254) // link-local, metadata đám mây
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && (b === 168 || b === 0))
      || (a === 198 && (b === 18 || b === 19));
  }
  const v = ip.toLowerCase();
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isBlockedIp(mapped[1]);
  // Mọi địa chỉ bắt đầu bằng "::" (IPv4-mapped dạng hex ::ffff:a00:1, ::1, ::) và NAT64 64:ff9b:: đều chặn
  return v.startsWith('::') || v.startsWith('64:ff9b:') || /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith('ff');
}

function blocked(msg) { return Object.assign(new Error(msg), { code: 'EBLOCKED' }); }

function safeLookup(hostname, options, cb) {
  dns.lookup(hostname, { all: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs.length || addrs.some((a) => isBlockedIp(a.address))) return cb(blocked('Địa chỉ máy chủ không được phép'));
    if (options && options.all) return cb(null, addrs);
    return cb(null, addrs[0].address, addrs[0].family);
  });
}

function fetchBuffer(rawUrl, { maxBytes, timeoutMs = 15000, redirects = 3, accept = '*/*' } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(rawUrl); } catch { return reject(blocked('Link không hợp lệ')); }
    if (!['http:', 'https:'].includes(u.protocol)) return reject(blocked('Chỉ hỗ trợ link http/https'));
    if (u.port && !['80', '443'].includes(u.port)) return reject(blocked('Cổng không được phép'));
    if (u.username || u.password) return reject(blocked('Link không được chứa tài khoản'));
    // Host là IP viết thẳng (vd 169.254.169.254, [::1]) thì socket không gọi lookup → phải tự kiểm tra
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) && isBlockedIp(host)) return reject(blocked('Địa chỉ máy chủ không được phép'));
    const lib = u.protocol === 'https:' ? https : http;
    let done = false;
    const finish = (fn, v) => { if (!done) { done = true; clearTimeout(timer); fn(v); } };
    const req = lib.get(u, { lookup: safeLookup, headers: { 'User-Agent': 'GauVangCMS/1.0 (image import)', Accept: accept } }, (res) => {
      const code = res.statusCode || 0;
      if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
        res.resume();
        if (redirects <= 0) return finish(reject, blocked('Link chuyển hướng quá nhiều lần'));
        let next;
        try { next = new URL(res.headers.location, u).toString(); } catch { return finish(reject, blocked('Link chuyển hướng không hợp lệ')); }
        return fetchBuffer(next, { maxBytes, timeoutMs, redirects: redirects - 1, accept }).then((b) => finish(resolve, b), (e) => finish(reject, e));
      }
      if (code !== 200) { res.resume(); return finish(reject, new Error(`Máy chủ trả lỗi ${code}`)); }
      if (maxBytes && Number(res.headers['content-length'] || 0) > maxBytes) { res.destroy(); return finish(reject, new Error('File quá lớn')); }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (maxBytes && size > maxBytes) { req.destroy(); finish(reject, new Error('File quá lớn')); } else chunks.push(c);
      });
      res.on('end', () => finish(resolve, Buffer.concat(chunks)));
      res.on('error', (e) => finish(reject, e));
      return undefined;
    });
    const timer = setTimeout(() => { req.destroy(); finish(reject, new Error('Hết thời gian tải file')); }, timeoutMs);
    req.on('error', (e) => finish(reject, e));
    return undefined;
  });
}

module.exports = { fetchBuffer, isBlockedIp };

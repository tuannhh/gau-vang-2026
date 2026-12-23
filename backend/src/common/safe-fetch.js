'use strict';
/**
 * Tải file từ link ngoài một cách an toàn (chống SSRF):
 * - Chỉ http/https, cổng mặc định, không kèm user:pass trong link.
 * - Chặn IP nội bộ/loopback/link-local/metadata viết thẳng trong link, tên máy nội bộ, và tên miền trỏ về IP nội bộ.
 *   Kiểm tra lại ở MỌI lần chuyển hướng (tự đi theo từng bước, không để fetch tự chuyển).
 * - Giới hạn số lần chuyển hướng, dung lượng và tổng thời gian.
 *
 * Khác bản Cloud Run: Workers không cho can thiệp bước phân giải DNS của kết nối, nên IP được kiểm tra ngay TRƯỚC khi
 * kết nối. Bù lại, fetch của Worker đi ra Internet công cộng từ mạng Cloudflare: phía sau không có mạng nội bộ của MISA,
 * không có máy chủ metadata để dò.
 */
const dns = require('dns/promises');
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

/** Kiểm tra 1 link được phép tải; trả URL đã phân tích. resolver: thay được khi test. */
async function assertAllowed(rawUrl, resolver) {
  let u;
  try { u = new URL(rawUrl); } catch { throw blocked('Link không hợp lệ'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw blocked('Chỉ hỗ trợ link http/https');
  if (u.port && !['80', '443'].includes(u.port)) throw blocked('Cổng không được phép');
  if (u.username || u.password) throw blocked('Link không được chứa tài khoản');
  const host = u.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (net.isIP(host)) {
    if (isBlockedIp(host)) throw blocked('Địa chỉ máy chủ không được phép');
    return u;
  }
  if (!host.includes('.') || /\.(localhost|local|internal|lan|home|corp)$/i.test(host)) throw blocked('Địa chỉ máy chủ không được phép');
  const answers = await Promise.allSettled([resolver.resolve4(host), resolver.resolve6(host)]);
  const ips = answers.flatMap((a) => (a.status === 'fulfilled' ? a.value : []));
  if (!ips.length) throw new Error('Không tìm thấy địa chỉ máy chủ');
  if (ips.some(isBlockedIp)) throw blocked('Địa chỉ máy chủ không được phép');
  return u;
}

async function readLimited(res, maxBytes) {
  if (maxBytes && Number(res.headers.get('content-length') || 0) > maxBytes) throw new Error('File quá lớn');
  const chunks = [];
  let size = 0;
  for await (const c of res.body || []) {
    size += c.length;
    if (maxBytes && size > maxBytes) throw new Error('File quá lớn');
    chunks.push(Buffer.from(c));
  }
  return Buffer.concat(chunks);
}

async function fetchBuffer(rawUrl, { maxBytes, timeoutMs = 15000, redirects = 3, accept = '*/*', resolver = dns, fetchImpl = fetch } = {}) {
  const signal = AbortSignal.timeout(timeoutMs); // tính cho cả chuỗi chuyển hướng
  let url = rawUrl;
  for (let hop = 0; ; hop++) {
    const u = await assertAllowed(url, resolver);
    const res = await fetchImpl(u, { redirect: 'manual', signal, headers: { 'User-Agent': 'GauVangCMS/1.0 (image import)', Accept: accept } });
    const location = res.headers.get('location');
    if ([301, 302, 303, 307, 308].includes(res.status) && location) {
      await res.body?.cancel();
      if (hop >= redirects) throw blocked('Link chuyển hướng quá nhiều lần');
      try { url = new URL(location, u).toString(); } catch { throw blocked('Link chuyển hướng không hợp lệ'); }
      continue;
    }
    if (res.status !== 200) { await res.body?.cancel(); throw new Error(`Máy chủ trả lỗi ${res.status}`); }
    return readLimited(res, maxBytes);
  }
}

module.exports = { fetchBuffer, isBlockedIp };

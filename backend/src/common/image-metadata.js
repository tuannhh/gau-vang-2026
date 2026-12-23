'use strict';
/**
 * Bỏ thông tin riêng tư (vị trí GPS, máy chụp, chú thích ẩn) khỏi file ảnh mà KHÔNG giải nén/nén lại ảnh.
 * Đọc theo cấu trúc file và chỉ giữ những phần cần để hiển thị (allowlist) — phần lạ thì bỏ.
 * Dùng cho 2 việc: kiểm tra ảnh gốc có "sạch" không, và dự phòng khi dịch vụ Cloudflare Images không xử lý được ảnh.
 */

/** Ảnh không đọc được cấu trúc → ném lỗi: nơi gọi phải từ chối lưu, không bao giờ lưu bản chưa kiểm chứng. */
const invalid = (why) => new Error(`Cấu trúc ảnh không hợp lệ: ${why}`);

/** Hướng xoay (1–8) trong khối EXIF (TIFF); không đọc được → 1. */
function exifOrientation(tiff) {
  try {
    const le = tiff.toString('ascii', 0, 2) === 'II';
    const u16 = (o) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
    const u32 = (o) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
    const ifd = u32(4);
    const n = u16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (u16(e) === 0x0112) { const v = u16(e + 8); return v >= 1 && v <= 8 ? v : 1; }
    }
  } catch { /* EXIF hỏng: coi như không xoay */ }
  return 1;
}

/** Khối EXIF tối thiểu chỉ chứa hướng xoay (để ảnh điện thoại không bị nằm ngang sau khi bỏ EXIF gốc). */
function orientationSegment(orientation) {
  const b = Buffer.alloc(36);
  b.writeUInt16BE(0xffe1, 0);
  b.writeUInt16BE(34, 2);
  b.write('Exif\0\0', 4, 'latin1');
  b.write('MM\0*', 10, 'latin1');
  b.writeUInt32BE(8, 14);
  b.writeUInt16BE(1, 18);
  b.writeUInt16BE(0x0112, 20);
  b.writeUInt16BE(3, 22);
  b.writeUInt32BE(1, 24);
  b.writeUInt16BE(orientation, 28);
  return b;
}

function stripJpeg(buf) {
  if (buf.length < 4 || buf.readUInt16BE(0) !== 0xffd8) throw invalid('không phải JPEG');
  const out = [buf.subarray(0, 2)];
  let removed = false;
  let orientation = 1;
  let hasFrame = false;
  let hasScan = false;
  let ended = false;
  let p = 2;
  while (p < buf.length && !ended) {
    if (buf[p] !== 0xff) { if (hasScan) break; throw invalid('mất đồng bộ'); }
    while (p < buf.length && buf[p + 1] === 0xff) p++; // byte đệm
    const marker = buf[p + 1];
    if (marker === undefined) break;
    if (marker === 0xd9) { out.push(buf.subarray(p, p + 2)); p += 2; ended = true; break; }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { out.push(buf.subarray(p, p + 2)); p += 2; continue; }
    const len = p + 4 <= buf.length ? buf.readUInt16BE(p + 2) : 0;
    const end = p + 2 + len;
    if (len < 2 || end > buf.length) { if (hasScan) break; throw invalid('đoạn dữ liệu bị cụt'); }
    const seg = buf.subarray(p, end);
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const keepApp = marker === 0xe0 || marker === 0xee // JFIF, Adobe (cách mã hoá màu)
      || (marker === 0xe2 && seg.toString('latin1', 4, 16) === 'ICC_PROFILE\0'); // hồ sơ màu
    if (isApp && !keepApp) {
      if (marker === 0xe1 && seg.toString('latin1', 4, 10) === 'Exif\0\0') orientation = exifOrientation(seg.subarray(10));
      removed = true;
    } else if (marker === 0xfe) removed = true; // chú thích
    else out.push(seg);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) hasFrame = true;
    p = end;
    if (marker === 0xda) {
      if (!hasFrame) throw invalid('thiếu khung ảnh');
      hasScan = true;
      const start = p; // dữ liệu điểm ảnh: chạy tới marker kế tiếp (FF00 và FFD0–D7 thuộc dữ liệu)
      while (p < buf.length && !(buf[p] === 0xff && p + 1 < buf.length && buf[p + 1] !== 0 && buf[p + 1] !== 0xff && !(buf[p + 1] >= 0xd0 && buf[p + 1] <= 0xd7))) p++;
      out.push(buf.subarray(start, p));
    }
  }
  if (!hasScan) throw invalid('không có dữ liệu điểm ảnh');
  if (!ended) out.push(Buffer.from([0xff, 0xd9])); // ảnh bị cắt cụt
  // Sau dấu kết thúc có thể còn dữ liệu nối thêm (ảnh phụ kèm GPS của một số máy) → bỏ
  if (ended && p < buf.length) removed = true;
  if (orientation > 1) out.splice(1, 0, orientationSegment(orientation));
  return { buffer: Buffer.concat(out), removed, damaged: !ended, orientation };
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'cICP', 'sBIT', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT']);

function stripPng(buf) {
  if (!buf.subarray(0, 8).equals(PNG_SIG)) throw invalid('không phải PNG');
  const out = [PNG_SIG];
  let removed = false;
  let p = 8;
  for (;;) {
    if (p + 12 > buf.length) throw invalid('PNG bị cụt');
    const end = p + 12 + buf.readUInt32BE(p);
    if (end > buf.length) throw invalid('PNG bị cụt');
    const type = buf.toString('latin1', p + 4, p + 8);
    if (PNG_KEEP.has(type)) out.push(buf.subarray(p, end)); else removed = true;
    p = end;
    if (type === 'IEND') break;
  }
  if (p < buf.length) removed = true;
  return { buffer: Buffer.concat(out), removed };
}

const WEBP_KEEP = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);

function stripWebp(buf) {
  if (buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WEBP') throw invalid('không phải WebP');
  const out = [];
  let removed = false;
  let hasImage = false;
  const stop = Math.min(buf.length, 8 + buf.readUInt32LE(4));
  let p = 12;
  while (p + 8 <= stop) {
    const type = buf.toString('latin1', p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    if (p + 8 + size > buf.length) throw invalid('WebP bị cụt');
    const end = Math.min(p + 8 + size + (size % 2), buf.length);
    if (WEBP_KEEP.has(type)) {
      const chunk = Buffer.from(buf.subarray(p, end));
      if (type === 'VP8X') chunk[8] &= ~0x0c; // tắt cờ "có EXIF" và "có XMP"
      if (type === 'VP8 ' || type === 'VP8L' || type === 'ANMF') hasImage = true;
      out.push(chunk);
      if (chunk.length % 2) out.push(Buffer.alloc(1));
    } else removed = true;
    p = end;
  }
  if (!hasImage) throw invalid('WebP không có ảnh');
  if (stop < buf.length) removed = true;
  const body = Buffer.concat(out);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(4 + body.length, 4);
  head.write('WEBP', 8, 'latin1');
  return { buffer: Buffer.concat([head, body]), removed };
}

const STRIPPERS = { 'image/jpeg': stripJpeg, 'image/png': stripPng, 'image/webp': stripWebp };

/**
 * Trả { buffer: ảnh đã bỏ thông tin riêng tư, removed: ảnh gốc có phần nào bị bỏ không, damaged: ảnh bị cắt cụt,
 * orientation: hướng xoay EXIF của JPEG }.
 * Ảnh hỏng cấu trúc → ném lỗi.
 */
function stripMetadata(buffer, mime) {
  const strip = STRIPPERS[mime];
  if (!strip) throw invalid(`không hỗ trợ ${mime}`);
  return strip(buffer);
}

module.exports = { stripMetadata };

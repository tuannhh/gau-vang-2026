'use strict';
/**
 * Nén ảnh tải lên (máy tính, Google Drive, dán từ Word) bằng dịch vụ Cloudflare Images (binding env.IMAGES).
 * - Xoay đúng chiều theo EXIF, thu nhỏ cạnh dài tối đa 2560px (không phóng to ảnh nhỏ), xuất WebP.
 * - Kết quả luôn được lọc thêm một lần bằng stripMetadata: không dựa vào mặc định của dịch vụ để bảo vệ vị trí GPS.
 * - GIF giữ nguyên (có thể là ảnh động).
 * - Trả null (giữ file gốc) CHỈ khi ảnh gốc không có thông tin riêng tư nào, không cần thu nhỏ và bản nén không nhỏ hơn.
 * - Ảnh lành mà dịch vụ không nén được (file trên 20MB, hết hạn mức tháng, dịch vụ lỗi): lưu ảnh gốc ĐÃ BỎ metadata, không nén,
 *   để việc đăng bài không bị chặn.
 * - Ảnh hỏng (sai cấu trúc, hoặc bị cắt cụt mà dịch vụ cũng không đọc được) → 400: không lưu ảnh vỡ, không lưu bản có thể còn GPS.
 */
const { imageSize } = require('image-size');
const platform = require('../platform');
const log = require('./logger');
const { badRequest } = require('./errors');
const { stripMetadata } = require('./image-metadata');

const MAX_EDGE = 2560;
const COMPRESSIBLE = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SERVICE_BYTES = 20 * 1024 * 1024; // giới hạn đầu vào của Images binding

/** Kích thước ảnh như khi hiển thị (đã tính hướng xoay EXIF) */
function displaySize(buffer, orientation = 1) {
  const { width, height } = imageSize(buffer);
  return orientation >= 5 ? { width: height, height: width } : { width, height };
}

function unreadable(err) {
  log.warn('Không đọc được ảnh, từ chối lưu', { error: err.message });
  return badRequest('Ảnh bị hỏng, hệ thống không đọc được. Hãy mở ảnh, lưu lại rồi tải lên.');
}

async function transform(buffer, mime) {
  const result = await platform.env.IMAGES
    .input(new Blob([buffer]).stream())
    .transform({ width: MAX_EDGE, height: MAX_EDGE, fit: 'scale-down' })
    // PNG thường là logo/ảnh chụp màn hình có chữ → chất lượng cao hơn để chữ không nhoè
    .output({ format: 'image/webp', quality: mime === 'image/png' ? 90 : 80 });
  const res = result.response();
  const data = Buffer.from(await res.arrayBuffer());
  if (!res.ok) throw new Error(`Images trả lỗi ${res.status}: ${data.toString('utf8', 0, 200)}`);
  return stripMetadata(data, 'image/webp').buffer;
}

async function optimizeImage(buffer, mime) {
  if (!COMPRESSIBLE.has(mime)) return null;
  let original;
  try {
    original = stripMetadata(buffer, mime);
    original.size = displaySize(original.buffer, original.orientation);
  } catch (err) {
    throw unreadable(err);
  }
  const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[mime];
  if (buffer.length <= MAX_SERVICE_BYTES) {
    try {
      const data = await transform(buffer, mime);
      const tooLarge = original.size.width > MAX_EDGE || original.size.height > MAX_EDGE;
      if (data.length >= buffer.length && !tooLarge && !original.removed) return null;
      return { buffer: data, mime: 'image/webp', ext: '.webp', ...displaySize(data) };
    } catch (err) {
      if (original.damaged) throw unreadable(err);
      log.warn('Cloudflare Images không xử lý được ảnh, lưu ảnh gốc đã bỏ metadata', { error: err.message, bytes: buffer.length });
    }
  }
  return { buffer: original.buffer, mime, ext, ...original.size };
}

module.exports = { optimizeImage };

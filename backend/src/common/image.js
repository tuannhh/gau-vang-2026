'use strict';
/**
 * Nén ảnh tải lên (máy tính, Google Drive, dán từ Word) bằng sharp để tiết kiệm dung lượng và tải trang nhanh.
 * - Xoay đúng chiều theo EXIF, thu nhỏ cạnh dài tối đa 2560px (không phóng to ảnh nhỏ).
 * - Xuất WebP (giữ nền trong suốt của PNG), bỏ toàn bộ metadata (vị trí GPS, thông tin máy chụp).
 * - GIF giữ nguyên (có thể là ảnh động).
 * - Trả null (giữ file gốc) CHỈ khi đã đọc được ảnh, ảnh không có EXIF/XMP/IPTC và bản nén không nhỏ hơn.
 * - Ảnh lỗi nhẹ (ví dụ JPEG bị cắt cụt): đọc lại ở chế độ dễ dãi và luôn trả bản đã bỏ metadata.
 *   Không đọc được ảnh → 400: không bao giờ lưu bản gốc chưa kiểm chứng được là không có GPS.
 */
const sharp = require('sharp');
const log = require('./logger');
const { badRequest } = require('./errors');

sharp.cache(false); // tiết kiệm RAM trên Cloud Run (512Mi)
sharp.concurrency(2);

const MAX_EDGE = 2560;
const COMPRESSIBLE = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Nén sang WebP. keepOriginalIfSafe: cho phép trả null khi ảnh không có metadata riêng tư và bản nén không nhỏ hơn. */
async function encode(buffer, mime, failOn, keepOriginalIfSafe) {
  const img = sharp(buffer, { failOn, limitInputPixels: 100_000_000 }).rotate();
  const meta = await img.metadata();
  const isPng = mime === 'image/png';
  const { data, info } = await img
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
    // PNG thường là logo/ảnh chụp màn hình có chữ → chất lượng cao hơn để chữ không nhoè
    .webp({ quality: isPng ? 90 : 80, alphaQuality: 100, effort: 5, smartSubsample: true })
    .toBuffer({ resolveWithObject: true });
  const resized = (meta.width || 0) > MAX_EDGE || (meta.height || 0) > MAX_EDGE;
  const hasPrivateMeta = Boolean(meta.exif || meta.xmp || meta.iptc);
  if (keepOriginalIfSafe && data.length >= buffer.length && !resized && !hasPrivateMeta) return null;
  return { buffer: data, width: info.width, height: info.height };
}

async function optimizeImage(buffer, mime) {
  if (!COMPRESSIBLE.has(mime)) return null;
  try {
    return await encode(buffer, mime, 'error', true);
  } catch (err) {
    log.warn('Ảnh lỗi, thử đọc lại ở chế độ dễ dãi', { error: err.message });
  }
  try {
    return await encode(buffer, mime, 'none', false);
  } catch (err) {
    log.warn('Không đọc được ảnh, từ chối lưu', { error: err.message });
    throw badRequest('Ảnh bị hỏng, hệ thống không đọc được. Hãy mở ảnh, lưu lại rồi tải lên.');
  }
}

module.exports = { optimizeImage };

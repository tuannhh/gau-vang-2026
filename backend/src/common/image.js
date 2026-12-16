'use strict';
/**
 * Nén ảnh tải lên (máy tính, Google Drive, dán từ Word) bằng sharp để tiết kiệm dung lượng và tải trang nhanh.
 * - Xoay đúng chiều theo EXIF, thu nhỏ cạnh dài tối đa 2560px (không phóng to ảnh nhỏ).
 * - Xuất WebP (giữ nền trong suốt của PNG), bỏ toàn bộ metadata (vị trí GPS, thông tin máy chụp).
 * - GIF giữ nguyên (có thể là ảnh động). Nếu bản nén không nhỏ hơn bản gốc hoặc sharp lỗi → trả null, giữ file gốc —
 *   trừ khi bản gốc còn EXIF/XMP/IPTC (có thể chứa vị trí GPS): khi đó luôn dùng bản đã nén để không lộ metadata.
 */
const sharp = require('sharp');
const log = require('./logger');

sharp.cache(false); // tiết kiệm RAM trên Cloud Run (512Mi)
sharp.concurrency(2);

const MAX_EDGE = 2560;
const COMPRESSIBLE = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function optimizeImage(buffer, mime) {
  if (!COMPRESSIBLE.has(mime)) return null;
  try {
    const img = sharp(buffer, { failOn: 'error', limitInputPixels: 100_000_000 }).rotate();
    const meta = await img.metadata();
    const isPng = mime === 'image/png';
    const { data, info } = await img
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      // PNG thường là logo/ảnh chụp màn hình có chữ → chất lượng cao hơn để chữ không nhoè
      .webp({ quality: isPng ? 90 : 80, alphaQuality: 100, effort: 5, smartSubsample: true })
      .toBuffer({ resolveWithObject: true });
    const resized = (meta.width || 0) > MAX_EDGE || (meta.height || 0) > MAX_EDGE;
    const hasPrivateMeta = Boolean(meta.exif || meta.xmp || meta.iptc);
    if (data.length >= buffer.length && !resized && !hasPrivateMeta) return null;
    return { buffer: data, width: info.width, height: info.height };
  } catch (err) {
    log.warn('Không nén được ảnh, giữ bản gốc', { error: err.message });
    return null;
  }
}

module.exports = { optimizeImage };

'use strict';
/**
 * Kho file trên R2 (binding env.MEDIA). Nơi gọi chỉ dùng: save(buffer, {ext, mime}) -> key, remove(key), read(key), publicUrl(key).
 * Chỉ lưu file CÔNG KHAI (ảnh, file đính kèm bài viết), tên file là chuỗi ngẫu nhiên khó đoán.
 * File đã lưu không bao giờ đổi nội dung (thay ảnh = file mới, tên mới) → cho trình duyệt/CDN giữ 1 năm.
 */
const platform = require('../platform');
const config = require('../config');
const { randomKey } = require('../common/text');

const CACHE_CONTROL = 'public, max-age=31536000, immutable';

function buildKey(ext) {
  const d = new Date();
  const folder = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  return `uploads/${folder}/${randomKey(16)}${ext}`;
}

/** Phần đầu chung của mọi link file công khai: tên miền riêng của bucket (nếu có) hoặc Worker này tự phục vụ ở /media */
const publicBase = () => `${config.storage.publicBaseUrl || `${config.publicBaseUrl}/media`}/`;

module.exports = {
  async save(buffer, { ext, mime }) {
    const key = buildKey(ext);
    await platform.env.MEDIA.put(key, buffer, { httpMetadata: { contentType: mime, cacheControl: CACHE_CONTROL } });
    return key;
  },
  async remove(key) {
    await platform.env.MEDIA.delete(key);
  },
  /** Đọc nội dung file (dùng cho CMS cắt ảnh từ thư viện — tránh lỗi CORS khi ảnh nằm ở domain khác) */
  async read(key) {
    const obj = await platform.env.MEDIA.get(key);
    if (!obj) throw new Error(`File không còn trong kho: ${key}`);
    return Buffer.from(await obj.arrayBuffer());
  },
  publicUrl: (key) => (key ? publicBase() + key : null),
  /** Dùng để nhận ra ảnh "của nhà" trong nội dung bài */
  publicBase,
};

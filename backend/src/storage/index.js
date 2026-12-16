'use strict';
/**
 * Tầng lưu trữ file trừu tượng: local (Docker volume) hoặc gcs (Cloud Run — không có ổ đĩa cố định).
 * Nơi gọi chỉ dùng: save(buffer, {ext, mime}) -> key, remove(key), publicUrl(key).
 * Chỉ lưu file CÔNG KHAI (ảnh, file đính kèm bài viết), tên file là chuỗi ngẫu nhiên khó đoán.
 */
const fs = require('fs/promises');
const path = require('path');
const config = require('../config');
const { randomKey } = require('../common/text');

function buildKey(ext) {
  const d = new Date();
  const folder = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  return `uploads/${folder}/${randomKey(16)}${ext}`;
}

const localDriver = {
  root: path.join(config.storage.localDir, 'public'),
  async save(buffer, { ext }) {
    const key = buildKey(ext);
    const full = path.join(this.root, key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, buffer, { flag: 'wx' });
    return key;
  },
  async remove(key) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root) + path.sep)) return; // chặn path traversal
    await fs.rm(full, { force: true });
  },
  publicUrl(key) {
    return `${config.publicBaseUrl}/media/${key}`;
  },
  async read(key) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error('Đường dẫn không hợp lệ');
    return fs.readFile(full);
  },
};

let gcsBucket;
const gcsDriver = {
  bucket() {
    if (!gcsBucket) {
      // eslint-disable-next-line global-require
      const { Storage } = require('@google-cloud/storage');
      gcsBucket = new Storage().bucket(config.storage.gcsBucket);
    }
    return gcsBucket;
  },
  async save(buffer, { ext, mime }) {
    const key = buildKey(ext);
    await this.bucket().file(key).save(buffer, {
      contentType: mime,
      resumable: false,
      metadata: { cacheControl: 'public, max-age=31536000, immutable' },
    });
    return key;
  },
  async remove(key) {
    await this.bucket().file(key).delete({ ignoreNotFound: true });
  },
  async read(key) {
    const [buf] = await this.bucket().file(key).download();
    return buf;
  },
  publicUrl(key) {
    const base = config.storage.gcsPublicBaseUrl || `https://storage.googleapis.com/${config.storage.gcsBucket}`;
    return `${base.replace(/\/+$/, '')}/${key}`;
  },
};

const driver = config.storage.driver === 'gcs' ? gcsDriver : localDriver;

module.exports = {
  save: (buffer, meta) => driver.save(buffer, meta),
  remove: (key) => driver.remove(key),
  /** Đọc nội dung file (dùng cho CMS cắt ảnh từ thư viện — tránh lỗi CORS khi ảnh nằm ở bucket khác domain) */
  read: (key) => driver.read(key),
  publicUrl: (key) => (key ? driver.publicUrl(key) : null),
  /** Phần đầu chung của mọi link file công khai (để nhận ra ảnh "của nhà" trong nội dung bài) */
  publicBase: () => driver.publicUrl('__k__').replace(/__k__$/, ''),
  localPublicRoot: localDriver.root,
  isLocal: config.storage.driver === 'local',
};

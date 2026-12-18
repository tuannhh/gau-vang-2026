'use strict';
/**
 * Quản lý file: upload trực tiếp và nhập từ Google Drive.
 * Loại file được nhận dựa trên "magic bytes" (nội dung thật), không tin phần mở rộng/Content-Type client gửi.
 */
const crypto = require('crypto');
const { imageSize } = require('image-size');
const { fetchBuffer } = require('../common/safe-fetch');
const log = require('../common/logger');
const { optimizeImage } = require('../common/image');
const config = require('../config');
const storage = require('../storage');
const db = require('../repositories/db');
const media = require('../repositories/media.repo');
const drive = require('./drive.service');
const { badRequest, notFound, conflict, tooLarge } = require('../common/errors');
const { paged, offsetOf } = require('../common/pagination');

const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'mif2', 'msf1', 'avif', 'avis']);
const SIGNATURES = [
  { mime: 'image/jpeg', ext: '.jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ext: '.png', test: (b) => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/gif', ext: '.gif', test: (b) => b.slice(0, 4).toString('ascii') === 'GIF8' },
  { mime: 'image/webp', ext: '.webp', test: (b) => b.slice(0, 4).toString('ascii') === 'RIFF' && b.slice(8, 12).toString('ascii') === 'WEBP' },
  { mime: 'application/pdf', ext: '.pdf', test: (b) => b.slice(0, 5).toString('ascii') === '%PDF-' },
  // Cùng khung ISO-BMFF "ftyp" nhưng là ảnh HEIF/AVIF (ảnh iPhone) → không được nhận là video MP4
  { mime: 'video/mp4', ext: '.mp4', test: (b) => b.slice(4, 8).toString('ascii') === 'ftyp' && !HEIF_BRANDS.has(b.slice(8, 12).toString('ascii')) },
  // docx/xlsx/pptx là zip — nhận diện thêm theo đuôi file gốc
  { mime: 'application/zip', ext: '.zip', test: (b) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04 },
];
const OFFICE = {
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

function detectType(buffer, originalName) {
  const sig = SIGNATURES.find((s) => s.test(buffer));
  if (!sig) return null;
  if (sig.mime === 'application/zip') {
    const ext = (originalName.match(/\.(docx|xlsx|pptx)$/i) || [])[0];
    return ext ? { mime: OFFICE[ext.toLowerCase()], ext: ext.toLowerCase() } : { mime: sig.mime, ext: sig.ext };
  }
  return { mime: sig.mime, ext: sig.ext };
}

function cleanName(name) {
  return String(name || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 200);
}

function toDto(m) {
  if (!m) return null;
  return { ...m, url: storage.publicUrl(m.storageKey) };
}

/** Kiểm tra file có lưu được không (rỗng, quá cỡ, định dạng) — không ghi gì. Trả loại file nhận diện được. */
function checkStorable(buffer, originalName) {
  if (!buffer || !buffer.length) throw badRequest('File rỗng');
  if (buffer.length > config.storage.maxUploadMb * 1024 * 1024) throw tooLarge(`File vượt quá ${config.storage.maxUploadMb}MB`);
  const type = detectType(buffer, originalName || '');
  if (!type) throw badRequest('Định dạng file không được hỗ trợ (chỉ nhận ảnh JPG/PNG/GIF/WEBP, PDF, MP4, DOCX/XLSX/PPTX)');
  return type;
}

/**
 * Kiểm tra, nén và ghi file vào kho. CHƯA tạo bản ghi nên chưa ai thấy/dùng được file.
 * Trả dữ liệu bản ghi để publish().
 */
async function prepare(buffer, { originalName, source, sourceRef, uploadedBy, altText }) {
  let type = checkStorable(buffer, originalName);
  let width = null;
  let height = null;
  // Nén ảnh trước khi lưu: xoay đúng chiều, thu về tối đa 2560px, chuyển WebP, bỏ metadata (GPS, máy chụp)
  const opt = await optimizeImage(buffer, type.mime);
  if (opt) {
    buffer = opt.buffer;
    type = { mime: 'image/webp', ext: '.webp' };
    originalName = String(originalName || 'anh').replace(/\.[a-z0-9]{2,5}$/i, '') + '.webp';
    ({ width, height } = opt);
  } else if (type.mime.startsWith('image/')) {
    try { ({ width, height } = imageSize(buffer)); } catch { /* ảnh lỗi kích thước vẫn cho lưu */ }
  }
  const key = await storage.save(buffer, { ext: type.ext, mime: type.mime });
  return {
    storageKey: key, originalName: cleanName(originalName), mimeType: type.mime, sizeBytes: buffer.length,
    width, height, altText: altText || null, source, sourceRef, uploadedBy,
  };
}

/** Tạo bản ghi cho các file đã ở trong kho trong 1 transaction: cả lô cùng hiện ra, hoặc không file nào. */
function publish(records) {
  return db.withTransaction(async (tx) => {
    const ids = [];
    for (const r of records) ids.push(await media.create(r, tx));
    const rows = await media.findByIds(ids, tx);
    return ids.map((id) => toDto(rows.find((m) => m.id === id)));
  });
}

/**
 * Dọn object của lần lưu lỗi. Chỉ xoá object mà DB xác nhận KHÔNG có bản ghi (commit có thể đã thành công dù
 * báo lỗi). Không kiểm tra được DB thì giữ lại: file mồ côi vô hại, xoá nhầm file đang dùng thì vỡ ảnh.
 */
async function discard(keys) {
  if (!keys.length) return;
  let existing;
  try {
    existing = new Set(await media.existingKeys(keys));
  } catch (err) {
    log.warn('Không kiểm tra được bản ghi, giữ lại file của lần lưu lỗi (file mồ côi)', { keys, error: err.message });
    return;
  }
  for (const key of keys) {
    if (existing.has(key)) continue;
    await storage.remove(key).catch((e) => log.warn('Không xoá được file của lần lưu lỗi (file mồ côi)', { key, error: e.message }));
  }
}

/** Lưu 1 hay nhiều file (kho + DB): ghi kho từng file, rồi công bố cả lô trong 1 transaction. */
async function storeMany(items) {
  const records = [];
  try {
    for (const { buffer, opts } of items) {
      try {
        records.push(await prepare(buffer, opts));
      } catch (err) {
        if (items.length > 1 && err.expose) err.message = `${cleanName(opts.originalName)}: ${err.message}`;
        throw err;
      }
    }
    return await publish(records);
  } catch (err) {
    await discard(records.map((r) => r.storageKey));
    throw err;
  }
}

/** Lưu 1 buffer; dùng chung cho upload, Drive, link ngoài và seed. */
async function store(buffer, opts) {
  return (await storeMany([{ buffer, opts }]))[0];
}

async function upload(file, userId) {
  return store(file.buffer, { originalName: file.originalname, source: 'upload', uploadedBy: userId });
}

/**
 * Tải nhiều file trong 1 request: kiểm tra TẤT CẢ trước (1 file sai → không lưu gì, báo đúng file), rồi lưu
 * nguyên tử — file của lô chỉ hiện ra khi cả lô đã lưu xong, nên không ai kịp dùng file sắp bị dọn.
 */
async function uploadMany(files, userId) {
  files.forEach((f) => {
    try { checkStorable(f.buffer, f.originalname); } catch (err) {
      err.message = `${cleanName(f.originalname)}: ${err.message}`;
      throw err;
    }
  });
  return storeMany(files.map((f) => ({ buffer: f.buffer, opts: { originalName: f.originalname, source: 'upload', uploadedBy: userId } })));
}

/** Nhập 1 file hoặc cả thư mục Google Drive từ link chia sẻ. */
async function importFromDrive(url, userId) {
  const ref = drive.parseDriveUrl(url);
  if (!ref) throw badRequest('Link Google Drive không hợp lệ');
  if (ref.kind === 'file') {
    const existed = await media.findBySourceRef('gdrive', ref.id);
    if (existed) return { imported: [toDto(existed)], skipped: [], reused: true };
    const f = await drive.downloadFile(ref.id);
    return { imported: [await store(f.buffer, { originalName: f.name, source: 'gdrive', sourceRef: ref.id, uploadedBy: userId })], skipped: [] };
  }
  const { files, unsupported } = await drive.listFolder(ref.id);
  const imported = [];
  const skipped = [...unsupported];
  for (const f of files) {
    try {
      const existed = await media.findBySourceRef('gdrive', f.id);
      if (existed) { imported.push(toDto(existed)); continue; }
      const dl = await drive.downloadFile(f.id);
      imported.push(await store(dl.buffer, { originalName: f.name || dl.name, source: 'gdrive', sourceRef: f.id, uploadedBy: userId }));
    } catch (err) {
      skipped.push({ name: f.name, reason: err.expose ? err.message : 'Lỗi tải file' });
    }
  }
  return { imported, skipped };
}

/** Tải 1 ảnh từ link ngoài về máy chủ (qua bước nén như ảnh tải lên). Cùng link đã tải thì dùng lại. */
async function importFromUrl(url, userId) {
  const ref = `sha256:${crypto.createHash('sha256').update(url).digest('hex')}`;
  const existed = await media.findBySourceRef('url', ref);
  if (existed) return toDto(existed);
  const buffer = await fetchBuffer(url, { maxBytes: config.storage.maxUploadMb * 1024 * 1024, accept: 'image/*' });
  const type = detectType(buffer, '');
  if (!type || !type.mime.startsWith('image/')) throw badRequest('Link không phải ảnh');
  let name = 'anh';
  try { name = decodeURIComponent(new URL(url).pathname.split('/').pop() || 'anh'); } catch { /* giữ tên mặc định */ }
  return store(buffer, { originalName: name.slice(0, 120), source: 'url', sourceRef: ref, uploadedBy: userId });
}

const MAX_LOCALIZE = 40;
/**
 * Ảnh trong nội dung bài đang trỏ sang trang khác (dán từ web/AMIS…) → tải về máy chủ, nén, thay link.
 * Ảnh không tải được thì giữ link cũ, không chặn việc lưu bài.
 */
async function localizeImages(html, userId) {
  const own = [storage.publicBase(), `${config.publicBaseUrl}/media/`];
  const srcs = [...new Set([...String(html || '').matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/gi)].map((m) => m[1]))];
  let out = String(html || '');
  let done = 0;
  let failed = 0;
  for (const raw of srcs.slice(0, MAX_LOCALIZE)) {
    const url = raw.replace(/&amp;/g, '&');
    if (!/^https?:\/\//i.test(url) || own.some((p) => url.startsWith(p))) continue;
    try {
      const m = await importFromUrl(url, userId);
      out = out.split(`src="${raw}"`).join(`src="${m.url}"`);
      done++;
    } catch (err) {
      failed++;
      log.warn('Không tải được ảnh ngoài về máy chủ', { url: url.slice(0, 200), error: err.message });
    }
  }
  return { html: out, done, failed };
}

async function list({ q, type, page, limit }) {
  const { rows, total } = await media.list({ q, type, limit, offset: offsetOf(page, limit) });
  return paged(rows.map(toDto), total, page, limit);
}

async function remove(id) {
  const m = await db.withTransaction(async (tx) => {
    // Khoá là câu ĐẦU TIÊN: lần đọc nơi dùng ngay sau đó lấy ảnh chụp dữ liệu sau khi có khoá, nên thấy mọi
    // bài vừa lưu xong (bài đang lưu giữ khoá chia sẻ trên file này → lệnh xoá chờ tới khi bài commit).
    const row = await media.lockById(tx, id);
    if (!row) throw notFound('Không tìm thấy file');
    if ((await media.usage(id, tx)) > 0) throw conflict('File đang được sử dụng (ảnh bìa, ảnh trong nội dung bài, đính kèm, giải thưởng, thư viện...). Gỡ khỏi nơi dùng trước khi xoá.');
    await media.remove(id, tx);
    return row;
  });
  // Xoá object sau commit. File còn sót trong kho không ảnh hưởng người dùng, nhưng phải để lại dấu vết để dọn
  await storage.remove(m.storageKey).catch((e) => log.warn('Không xoá được file trong kho (file mồ côi)', { key: m.storageKey, error: e.message }));
}

module.exports = { upload, uploadMany, importFromDrive, importFromUrl, localizeImages, list, remove, store, toDto, detectType };

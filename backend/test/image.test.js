'use strict';
/** Xử lý file tải lên không cần DB: nén ảnh (common/image) và nhận diện định dạng (media.service.detectType). */
const h = require('./helpers/harness'); // đặt biến môi trường test trước khi nạp src/
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { optimizeImage } = require('../src/common/image');
const { detectType } = require('../src/services/media.service');

after(h.stop);

/** JPEG nhiễu chất lượng rất thấp: bản WebP không nhỏ hơn được → nhánh "giữ bản gốc". Kèm EXIF có GPS. */
async function noisyJpegWithGps() {
  const raw = Buffer.alloc(200 * 200 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24;
  return sharp(raw, { raw: { width: 200, height: 200, channels: 3 } })
    .jpeg({ quality: 5 })
    .withExif({ IFD0: { Make: 'TestCam' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '21/1 1/1 0/1' } })
    .toBuffer();
}

test('[BUG B09] ảnh có EXIF/GPS không bao giờ được lưu nguyên bản (kể cả khi nén không nhỏ hơn)', async () => {
  const jpg = await noisyJpegWithGps();
  assert.ok((await sharp(jpg).metadata()).exif, 'ảnh mẫu phải có EXIF');
  const r = await optimizeImage(jpg, 'image/jpeg');
  assert.ok(r, 'trả null = lưu bản gốc còn nguyên vị trí GPS lên bucket công khai');
  assert.equal((await sharp(r.buffer).metadata()).exif, undefined);
});

/** JPEG thường (đủ lớn) có GPS, để cắt cụt/làm hỏng mô phỏng ảnh mà sharp đọc lỗi. */
async function jpegWithGps() {
  const raw = Buffer.alloc(400 * 400 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24;
  return sharp(raw, { raw: { width: 400, height: 400, channels: 3 } }).jpeg({ quality: 70 })
    .withExif({ IFD0: { Make: 'TestCam' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '21/1 1/1 0/1' } }).toBuffer();
}
const hasExif = async (buf) => Boolean((await sharp(buf, { failOn: 'none' }).metadata()).exif);

test('[BUG R2-03] JPEG cắt cụt (sharp chế độ chặt báo lỗi) có GPS: vẫn bỏ metadata, không trả bản gốc', async () => {
  const jpg = await jpegWithGps();
  const cut = jpg.subarray(0, Math.floor(jpg.length * 0.6));
  assert.ok(await hasExif(cut), 'mẫu phải còn EXIF');
  const r = await optimizeImage(cut, 'image/jpeg');
  assert.ok(r, 'trả null = lưu nguyên ảnh có GPS');
  assert.equal(await hasExif(r.buffer), false);
});

test('[BUG R2-03] JPEG hỏng hẳn (sharp không đọc được): từ chối 400, không trả bản gốc', async () => {
  const jpg = await jpegWithGps();
  const junk = Buffer.concat([jpg.subarray(0, 600), Buffer.alloc(3000, 0x41)]);
  await assert.rejects(optimizeImage(junk, 'image/jpeg'), (e) => e.status === 400);
});

test('ảnh không có metadata và nén không nhỏ hơn: giữ bản gốc (null)', async () => {
  const tiny = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#123456' } }).webp({ quality: 10 }).toBuffer();
  assert.equal(await optimizeImage(tiny, 'image/webp'), null);
});

test('ảnh lớn được thu về tối đa 2560px, xoay theo EXIF', async () => {
  const big = await sharp({ create: { width: 4000, height: 1000, channels: 3, background: '#c08030' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const r = await optimizeImage(big, 'image/jpeg');
  assert.deepEqual([r.width, r.height], [640, 2560]);
});

const ftyp = (brand) => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from(`ftyp${brand}`, 'ascii'), Buffer.alloc(16)]);

test('[BUG B06] ảnh HEIC/AVIF không bị nhận nhầm là video MP4', () => {
  for (const brand of ['heic', 'heix', 'mif1', 'avif']) assert.equal(detectType(ftyp(brand), `anh.${brand}`), null, brand);
});

test('video MP4 thông thường vẫn nhận đúng', () => {
  for (const brand of ['isom', 'mp42', 'avc1']) assert.equal(detectType(ftyp(brand), 'v.mp4')?.mime, 'video/mp4', brand);
});

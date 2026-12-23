'use strict';
/** Xử lý file tải lên: nén ảnh (common/image) và nhận diện định dạng (media.service.detectType). */
const h = require('./helpers/harness'); // đặt biến môi trường test trước khi nạp src/
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { optimizeImage } = require('../src/common/image');
const { detectType } = require('../src/services/media.service');

before(h.start);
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

test('[BUG R2-03] JPEG cắt cụt có GPS: từ chối 400 — không bao giờ trả null (= lưu nguyên bản còn GPS)', async () => {
  const jpg = await jpegWithGps();
  const cut = jpg.subarray(0, Math.floor(jpg.length * 0.6));
  assert.ok(await hasExif(cut), 'mẫu phải còn EXIF');
  await assert.rejects(optimizeImage(cut, 'image/jpeg'), (e) => e.status === 400);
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

/** Chạy fn khi dịch vụ Images luôn lỗi (hết hạn mức tháng, sự cố). */
async function withImagesDown(fn) {
  const platform = require('../src/platform');
  const real = platform.env;
  platform.init({ env: { ...real, DB: real.DB, MEDIA: real.MEDIA, IMAGES: { input() { throw new Error('IMAGES_TRANSFORM_ERROR 9422'); } } } });
  try { return await fn(); } finally { platform.init({ env: real }); }
}

test('dịch vụ nén ảnh hết hạn mức: ảnh lành vẫn lưu được, đã bỏ GPS, giữ đúng hướng xoay và nguyên chất lượng', async () => {
  const src = await sharp({ create: { width: 300, height: 100, channels: 3, background: '#c08030' } }).jpeg()
    .withMetadata({ orientation: 6 }).withExifMerge({ IFD0: { Make: 'TestCam' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '21/1 1/1 0/1' } }).toBuffer();
  assert.equal((await sharp(src).metadata()).orientation, 6, 'mẫu phải có hướng xoay');
  const r = await withImagesDown(() => optimizeImage(src, 'image/jpeg'));
  assert.equal(r.mime, 'image/jpeg');
  assert.deepEqual([r.width, r.height], [100, 300], 'kích thước tính theo ảnh đã xoay');
  const meta = await sharp(r.buffer).metadata();
  assert.equal(meta.orientation, 6);
  assert.ok(!r.buffer.includes('TestCam'));
  assert.ok(meta.exif.length < 60, 'EXIF chỉ còn hướng xoay');
  const px = (b) => sharp(b).raw().toBuffer();
  assert.ok((await px(r.buffer)).equals(await px(src)), 'điểm ảnh không đổi');
});

test('dịch vụ nén ảnh hết hạn mức: ảnh bị cắt cụt bị từ chối, không lưu ảnh vỡ', async () => {
  const jpg = await jpegWithGps();
  await withImagesDown(() => assert.rejects(optimizeImage(jpg.subarray(0, Math.floor(jpg.length * 0.6)), 'image/jpeg'), (e) => e.status === 400));
});

test('bỏ metadata không cần giải nén: PNG có chữ ẩn, WebP có EXIF, JPEG nối thêm dữ liệu sau ảnh', async () => {
  const { stripMetadata } = require('../src/common/image-metadata');
  const base = sharp({ create: { width: 40, height: 30, channels: 4, background: { r: 10, g: 200, b: 90, alpha: 0.5 } } });
  const exif = { IFD0: { Make: 'BiMat' }, IFD3: { GPSLatitudeRef: 'N' } };
  const same = async (a, b) => (await sharp(a).raw().toBuffer()).equals(await sharp(b).raw().toBuffer());
  for (const [mime, buf] of [['image/png', await base.clone().png().withExif(exif).toBuffer()], ['image/webp', await base.clone().webp({ lossless: true }).withExif(exif).toBuffer()]]) {
    assert.ok(buf.includes('BiMat'), `${mime}: mẫu phải có EXIF`);
    const r = stripMetadata(buf, mime);
    assert.equal(r.removed, true);
    assert.ok(!r.buffer.includes('BiMat'), mime);
    assert.ok(await same(r.buffer, buf), `${mime}: điểm ảnh đổi`);
    assert.equal(stripMetadata(r.buffer, mime).removed, false, `${mime}: chạy lần 2 không còn gì để bỏ`);
  }
  const jpg = await base.clone().flatten().jpeg({ progressive: true }).toBuffer();
  const withTrailer = Buffer.concat([jpg, await jpegWithGps()]); // ảnh phụ kèm GPS nối sau ảnh chính (một số máy điện thoại)
  const r = stripMetadata(withTrailer, 'image/jpeg');
  assert.equal(r.removed, true);
  assert.ok(!r.buffer.includes('TestCam'));
  assert.ok(await same(r.buffer, jpg));
});

const ftyp = (brand) => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from(`ftyp${brand}`, 'ascii'), Buffer.alloc(16)]);

test('[BUG B06] ảnh HEIC/AVIF không bị nhận nhầm là video MP4', () => {
  for (const brand of ['heic', 'heix', 'mif1', 'avif']) assert.equal(detectType(ftyp(brand), `anh.${brand}`), null, brand);
});

test('video MP4 thông thường vẫn nhận đúng', () => {
  for (const brand of ['isom', 'mp42', 'avc1']) assert.equal(detectType(ftyp(brand), 'v.mp4')?.mime, 'video/mp4', brand);
});

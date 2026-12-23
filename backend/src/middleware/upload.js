'use strict';
/**
 * Nhận nhiều file trong 1 request mà không giữ tất cả trong RAM (tiến trình Worker chỉ có 128MB):
 * đọc hết file thứ 1 → kiểm tra, nén, ghi vào kho → giải phóng → mới đọc tiếp file thứ 2.
 * File trong kho CHƯA có bản ghi nên chưa ai thấy; nơi gọi công bố cả lô sau khi mọi file đã xong.
 * 1 file lỗi hoặc request bị huỷ → multer gọi _removeFile cho các file đã ghi, không để lại gì.
 */
const multer = require('multer');
const config = require('../config');
const media = require('../services/media.service');

async function readAll(stream) {
  const chunks = [];
  for await (const c of stream) chunks.push(c);
  return Buffer.concat(chunks);
}

const storeOneByOne = {
  _handleFile(req, file, cb) {
    const previous = req.uploadChain || Promise.resolve();
    const run = previous.then(async () => {
      const buffer = await readAll(file.stream);
      if (file.stream.truncated) throw new multer.MulterError('LIMIT_FILE_SIZE', file.fieldname);
      return media.prepareUpload(buffer, file.originalname, req.user.id);
    });
    req.uploadChain = run;
    // path: dấu hiệu để multer biết file này đã ghi và cần dọn nếu cả lô lỗi
    run.then((record) => cb(null, { record, path: record.storageKey }), (err) => { file.stream.resume(); cb(err); });
  },
  _removeFile(req, file, cb) {
    if (!file.record) return cb(null);
    return media.discard([file.record.storageKey]).then(() => cb(null), cb);
  },
};

const mediaUpload = multer({
  storage: storeOneByOne,
  defParamCharset: 'utf8', // mặc định của multer là latin1 → tên file tiếng Việt bị vỡ dấu
  limits: { fileSize: config.storage.maxUploadMb * 1024 * 1024, files: 10 },
}).array('files', 10);

/** File Excel nhỏ (≤ 2MB): đọc thẳng vào RAM. */
const xlsxUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } }).single('file');

module.exports = { mediaUpload, xlsxUpload };

'use strict';
/**
 * Giới hạn số request xử lý đồng thời cho 1 nhóm route nặng RAM (upload/nén ảnh).
 * Đặt TRƯỚC multer: request đang chờ chưa bị đọc body vào bộ nhớ.
 * Đo trên app thật (23MB/request): 1 request ~230MB RSS, 3 ~460MB, 6 ~600MB — vượt 512Mi của Cloud Run.
 * Hàng đợi có trần và thời gian chờ tối đa; vượt → 503 kèm lời nhắn thử lại.
 */
const { AppError } = require('./errors');

function concurrencyLimit({ max, queueMax, waitMs, message }) {
  let active = 0;
  const queue = [];

  const startNext = () => {
    while (active < max && queue.length) {
      const w = queue.shift();
      clearTimeout(w.timer);
      w.start();
    }
  };

  return function limit(req, res, next) {
    const start = () => {
      active++;
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        active--;
        startNext();
      };
      res.once('finish', release);
      res.once('close', release);
      next();
    };
    if (active < max) return start();
    if (queue.length >= queueMax) return next(new AppError(503, message));
    const w = { start };
    const drop = () => {
      const i = queue.indexOf(w);
      if (i >= 0) queue.splice(i, 1);
      clearTimeout(w.timer);
    };
    w.timer = setTimeout(() => { drop(); next(new AppError(503, message)); }, waitMs);
    res.once('close', drop); // người dùng huỷ khi đang chờ → bỏ khỏi hàng
    queue.push(w);
    return undefined;
  };
}

module.exports = { concurrencyLimit };

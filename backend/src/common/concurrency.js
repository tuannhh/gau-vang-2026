'use strict';
/**
 * Giới hạn số request xử lý đồng thời cho 1 nhóm route nặng RAM (upload/nén ảnh).
 * Đặt TRƯỚC bước đọc file: request đang chờ chưa bị đọc body vào bộ nhớ.
 * Lý do: mỗi tiến trình Worker chỉ có 128MB RAM, dùng chung cho mọi request nó đang phục vụ.
 * Hàng đợi có trần và thời gian chờ tối đa; vượt → 503 kèm lời nhắn thử lại.
 *
 * Workers không cho request này đánh thức request khác (mỗi request có ngữ cảnh I/O riêng), nên request đang chờ
 * tự hỏi lại định kỳ xem đã tới lượt chưa. Hàng đợi theo thứ tự đến trước, phục vụ trước.
 */
const { AppError } = require('./errors');

const POLL_MS = 50;
/** Lượt chạy quá lâu coi như đã chết (request bị huỷ giữa chừng mà không báo) → trả chỗ, không kẹt vĩnh viễn. */
const LEASE_MS = 5 * 60_000;

function concurrencyLimit({ max, queueMax, waitMs, message }) {
  const active = new Map(); // lượt → thời điểm bắt đầu
  const queue = [];

  const dropExpired = () => {
    const now = Date.now();
    for (const [t, at] of active) if (now - at > LEASE_MS) active.delete(t);
    // Người chờ đã biến mất (request bị huỷ) thì ngừng cập nhật → bỏ khỏi hàng
    for (let i = queue.length - 1; i >= 0; i--) if (now - queue[i].seenAt > POLL_MS * 40) queue.splice(i, 1);
  };

  return async function limit(req, res, next) {
    dropExpired();
    const ticket = { seenAt: Date.now() };
    if (active.size >= max || queue.length) {
      if (queue.length >= queueMax) return next(new AppError(503, message));
      queue.push(ticket);
      const deadline = Date.now() + waitMs;
      let gone = false;
      res.once('close', () => { gone = true; });
      while (queue[0] !== ticket || active.size >= max) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        ticket.seenAt = Date.now();
        dropExpired();
        if (gone || Date.now() > deadline) {
          const i = queue.indexOf(ticket);
          if (i >= 0) queue.splice(i, 1);
          return gone ? undefined : next(new AppError(503, message));
        }
      }
      queue.shift();
    }
    active.set(ticket, Date.now());
    const release = () => active.delete(ticket);
    res.once('finish', release);
    res.once('close', release);
    return next();
  };
}

module.exports = { concurrencyLimit };

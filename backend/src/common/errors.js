'use strict';
/** Lỗi nghiệp vụ có mã HTTP rõ ràng. Lỗi không phải AppError => 500, không lộ chi tiết ra ngoài. */
class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
    this.expose = true;
  }
}

const badRequest = (msg, details) => new AppError(400, msg, details);
const unauthorized = (msg = 'Cần đăng nhập') => new AppError(401, msg);
const forbidden = (msg = 'Không đủ quyền thực hiện thao tác này') => new AppError(403, msg);
const notFound = (msg = 'Không tìm thấy dữ liệu') => new AppError(404, msg);
const conflict = (msg) => new AppError(409, msg);
const tooLarge = (msg) => new AppError(413, msg);
const badGateway = (msg) => new AppError(502, msg);

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict, tooLarge, badGateway };

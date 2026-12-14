'use strict';
/** Chuẩn hoá phản hồi danh sách có phân trang: { data, meta } */
function paged(rows, total, page, limit) {
  return {
    data: rows,
    meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), hasMore: page * limit < total },
  };
}
const offsetOf = (page, limit) => (page - 1) * limit;

module.exports = { paged, offsetOf };

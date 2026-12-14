// Chống ngắt dòng vô nghĩa cho tiếng Việt.
// Tiếng Việt viết cách từng âm tiết, nên trình duyệt có thể ngắt giữa một từ ghép ("thăng / tiến").
// Các cụm/từ ghép dưới đây được nối bằng khoảng trắng không ngắt (U+00A0) để luôn đi liền nhau.
const NBSP = ' ';

const PHRASES = [
  'Mùa “săn” Gấu', 'Gấu Vàng MISA', 'Gấu vàng MISA', 'Gấu Vàng', 'Gấu vàng', 'Lễ trao giải', 'Tập đoàn MISA', 'Văn phòng MISA',
  'Huy chương sáng tạo', 'Ấn kiếm Ngọc', 'Ấn kiếm vàng', 'Bút nghiên vàng', 'Tinh kỳ vàng', 'Thanh kiếm vàng',
  'Mũi tên vàng', 'Chiến binh vàng', 'Sản phẩm vàng', 'Cây kèn vàng', 'Bàn tay vàng',
  'Quan hệ cộng đồng', 'Tổng công ty', 'Phó phòng', 'Trưởng phòng', 'Giám đốc', 'Văn phòng', 'Trung tâm',
  'giải thưởng', 'thường niên', 'tôn vinh', 'động viên', 'tinh thần', 'làm việc', 'sáng tạo', 'cá nhân', 'xuất sắc',
  'lĩnh vực', 'đóng góp', 'phát triển', 'bền vững', 'ý nghĩa', 'vinh dự', 'tự hào', 'đồng nghiệp', 'tiêu chuẩn',
  'quan trọng', 'thăng tiến', 'nghề nghiệp', 'mùa giải', 'câu chuyện', 'danh hiệu', 'tin tức', 'tin bài', 'sự kiện',
  'vinh danh', 'khởi động', 'chính thức', 'hành trình', 'tìm kiếm', 'cập nhật', 'hạng mục', 'văn nghệ', 'hình ảnh',
  'khoảnh khắc', 'sân khấu', 'ánh đèn', 'liên hệ', 'thông tin', 'góp ý', 'hòm thư', 'nỗ lực', 'ghi nhận', 'lan toả',
  'người thân', 'gia đình', 'hậu phương', 'tri ân', 'đồng hành', 'tiết mục', 'dàn dựng', 'biểu diễn', 'nhân viên',
  'lập trình viên', 'kinh doanh', 'quản lý', 'toàn quốc', 'đến nay', 'phía sau', 'đáng nhớ', 'người được',
  'được vinh danh', 'cảm hứng', 'truyền cảm hứng', 'tiếp sức', 'lời cảm ơn', 'niềm vui', 'đồng đội', 'đầu mối',
  'Ban tổ chức', 'công bố', 'thời gian', 'địa điểm', 'chương trình', 'chuyên mục', 'theo dõi', 'bỏ lỡ', 'mới nhất',
  'thập kỷ', 'biểu tượng', 'tận tâm', 'dám nghĩ dám làm', 'nhìn lại', 'gương mặt', 'sản xuất', 'tư vấn', 'hỗ trợ',
  'khách hàng', 'bền bỉ', 'nhìn thấy', 'lặng lẽ', 'những người', 'chân dung', 'danh sách',
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Cụm dài khớp trước; chỉ khớp trọn từ (không dính chữ cái liền trước/sau)
const PHRASE_RE = new RegExp(
  `(?<![\\p{L}])(${[...PHRASES].sort((a, b) => b.length - a.length).map((p) => esc(p).replace(/ /g, '\\s+')).join('|')})(?![\\p{L}])`,
  'giu',
);

export function keep(text) {
  if (!text) return '';
  let out = String(text).replace(PHRASE_RE, (m) => m.replace(/\s+/g, NBSP));
  out = out.replace(/(\p{L}+)\s+(\d{4})(?!\d)/gu, `$1${NBSP}$2`); // "Gấu Vàng 2026", "năm 2025"
  out = out.replace(/(?<![\d.])(\d{1,3}(?:[.,]\d{3})*\+?)\s+(?=\p{L})/gu, `$1${NBSP}`); // "21 mùa giải", "720 lượt" (không áp cho năm)
  // Không để 1 âm tiết "mồ côi" ở cuối dòng cuối
  out = out.replace(/\s+(\S{1,7})$/u, `${NBSP}$1`);
  return out;
}

/** Họ tên không bao giờ bị ngắt giữa chừng */
export const nameKeep = (name) => String(name || '').trim().replace(/\s+/g, NBSP);

export function formatDate(d, withTime = false) {
  if (!d) return '';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

export function initials(name) {
  const parts = String(name || '').replace(/\s*[–-].*$/, '').trim().split(/\s+/);
  if (!parts.length) return '';
  const last = parts[parts.length - 1];
  const first = parts.length > 1 ? parts[parts.length - 2] : '';
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

export const fileSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`);

/** Tên giải trong ô hẹp: ≤3 âm tiết đi liền; dài hơn thì chỉ được xuống dòng giữa 2 cụm (vd "Huy chương / sáng tạo") */
export function awardLabel(name) {
  const w = String(name || '').trim().split(/\s+/);
  if (w.length <= 3) return w.join(NBSP);
  const pairs = [];
  for (let i = 0; i < w.length; i += 2) pairs.push(w.slice(i, i + 2).join(NBSP));
  return pairs.join(' ');
}

'use strict';
/**
 * Import tài khoản quản trị từ file Excel (.xlsx) theo file mẫu.
 * Luồng: xem trước (kiểm tra từng dòng, không ghi gì) → người quản trị xác nhận → tạo các dòng hợp lệ.
 * Tài khoản đã có (trùng email) được bỏ qua, không sửa — muốn đổi thì sửa từng tài khoản trên CMS.
 */
const { hashPassword } = require('./auth.service');
const users = require('../repositories/user.repo');
const { buildXlsx, readFirstSheet } = require('../common/xlsx');
const { userCreate } = require('../validators/user');
const { badRequest } = require('../common/errors');
const log = require('../common/logger');

const MAX_ROWS = 200; // mỗi file — băm mật khẩu tốn ~0,3 giây/tài khoản
const ROLE_LABEL = { admin: 'Quản trị viên', editor: 'Biên tập viên' };

/** Bỏ dấu + chữ thường để so tên cột / vai trò linh hoạt ("Vai trò" = "vai tro" = "VAI TRÒ") */
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

const COLUMNS = [
  { key: 'email', label: 'Email', aliases: ['email', 'e-mail', 'thu dien tu'] },
  { key: 'displayName', label: 'Tên hiển thị', aliases: ['ten hien thi', 'ho ten', 'ho va ten', 'ten'] },
  { key: 'role', label: 'Vai trò', aliases: ['vai tro', 'quyen', 'role'] },
  { key: 'password', label: 'Mật khẩu', aliases: ['mat khau', 'password'] },
];
const ROLE_ALIASES = {
  'quan tri vien': 'admin', 'quan tri': 'admin', admin: 'admin',
  'bien tap vien': 'editor', 'bien tap': 'editor', editor: 'editor',
};

/** File Excel mẫu: sheet "Danh sách" (tiêu đề + 2 dòng ví dụ, ô Vai trò chọn từ danh sách) và sheet "Hướng dẫn" */
function template() {
  const roles = Object.values(ROLE_LABEL);
  return buildXlsx([
    {
      name: 'Danh sách',
      freezeHeader: true,
      columns: [{ width: 34, style: 'text' }, { width: 30, style: 'text' }, { width: 18, style: 'text' }, { width: 24, style: 'text' }],
      rows: [
        COLUMNS.map((c) => ({ v: c.label, style: 'head' })),
        ['nguyenvana@misa.com.vn', 'Nguyễn Văn A', 'Biên tập viên', 'MatKhau@2026'],
        ['tranthib@misa.com.vn', 'Trần Thị B', 'Quản trị viên', 'DoiMatKhau#123'],
      ],
      validations: [{ sqref: `C2:C${MAX_ROWS + 1}`, list: roles }],
    },
    {
      name: 'Hướng dẫn',
      columns: [{ width: 20 }, { width: 90, style: 'wrap' }],
      rows: [
        [{ v: 'Cột', style: 'head' }, { v: 'Cách điền', style: 'head' }],
        [{ v: 'Email', style: 'bold' }, { v: 'Bắt buộc. Dùng để đăng nhập, không trùng với tài khoản đã có (trùng thì dòng đó được bỏ qua).', style: 'wrap' }],
        [{ v: 'Tên hiển thị', style: 'bold' }, { v: 'Bắt buộc, tối đa 120 ký tự.', style: 'wrap' }],
        [{ v: 'Vai trò', style: 'bold' }, { v: 'Chọn trong danh sách: "Biên tập viên" (quản lý nội dung) hoặc "Quản trị viên" (toàn quyền, gồm cả quản lý tài khoản). Để trống = Biên tập viên.', style: 'wrap' }],
        [{ v: 'Mật khẩu', style: 'bold' }, { v: 'Bắt buộc, tối thiểu 10 ký tự. Người dùng nên tự đổi mật khẩu sau lần đăng nhập đầu.', style: 'wrap' }],
        [''],
        [{ v: 'Lưu ý', style: 'bold' }, { v: `Điền từ dòng 2 của sheet "Danh sách", xoá 2 dòng ví dụ. Tối đa ${MAX_ROWS} tài khoản mỗi file. Giữ nguyên dòng tiêu đề.`, style: 'wrap' }],
        [{ v: 'Bảo mật', style: 'bold' }, { v: 'File có chứa mật khẩu: không gửi qua kênh công khai, xoá file sau khi import xong.', style: 'wrap' }],
      ],
    },
  ]);
}

/** Đọc file → danh sách dòng { row, email, displayName, role, password } (theo tên cột, không phụ thuộc thứ tự cột) */
function parseRows(buffer) {
  const rows = readFirstSheet(buffer, { maxRows: MAX_ROWS + 50 });
  const headerIdx = rows.findIndex((r) => r.some((c) => COLUMNS[0].aliases.includes(norm(c))));
  if (headerIdx < 0) throw badRequest('Không thấy dòng tiêu đề (Email, Tên hiển thị, Vai trò, Mật khẩu) — hãy dùng file mẫu');
  const header = rows[headerIdx].map(norm);
  const pos = {};
  for (const c of COLUMNS) {
    const i = header.findIndex((h) => c.aliases.includes(h));
    if (i < 0 && c.key !== 'role') throw badRequest(`File thiếu cột "${c.label}" — hãy dùng file mẫu`);
    pos[c.key] = i;
  }
  const data = rows.slice(headerIdx + 1)
    .map((r) => ({
      row: r.rowNumber,
      email: String(r[pos.email] || '').trim(),
      displayName: String(r[pos.displayName] || '').trim(),
      role: pos.role >= 0 ? String(r[pos.role] || '').trim() : '',
      password: String(r[pos.password] ?? ''),
    }))
    .filter((r) => r.email || r.displayName || r.password); // bỏ dòng trống
  if (!data.length) throw badRequest('File chưa có dòng tài khoản nào bên dưới dòng tiêu đề');
  if (data.length > MAX_ROWS) throw badRequest(`Mỗi file tối đa ${MAX_ROWS} tài khoản (file đang có ${data.length}) — hãy chia thành nhiều file`);
  return data;
}

/** Kiểm tra từng dòng; trả kết quả không kèm mật khẩu */
async function check(buffer) {
  const data = parseRows(buffer);
  const emails = data.map((r) => r.email.toLowerCase()).filter(Boolean);
  const existing = new Set((await users.existingEmails(emails)).map((e) => e.toLowerCase()));
  const seen = new Map();
  return data.map((r) => {
    const out = { row: r.row, email: r.email, displayName: r.displayName, role: null, status: 'ok', message: '' };
    const roleKey = r.role ? ROLE_ALIASES[norm(r.role)] : 'editor';
    if (!roleKey) return { ...out, status: 'error', message: `Vai trò "${r.role}" không hợp lệ (chọn Biên tập viên hoặc Quản trị viên)` };
    const parsed = userCreate.safeParse({ email: r.email, displayName: r.displayName, role: roleKey, password: r.password });
    if (!parsed.success) return { ...out, role: roleKey, status: 'error', message: parsed.error.issues.map((i) => i.message).join('; ') };
    const email = parsed.data.email.toLowerCase();
    if (seen.has(email)) return { ...out, role: roleKey, status: 'error', message: `Trùng email với dòng ${seen.get(email)} trong file` };
    seen.set(email, r.row);
    if (existing.has(email)) return { ...out, role: roleKey, status: 'exists', message: 'Email đã có tài khoản — bỏ qua' };
    return { ...out, email, role: roleKey, _input: { ...parsed.data, email } };
  });
}

const summary = (rows) => ({
  total: rows.length,
  ok: rows.filter((r) => r.status === 'ok').length,
  created: rows.filter((r) => r.status === 'created').length,
  exists: rows.filter((r) => r.status === 'exists').length,
  errors: rows.filter((r) => r.status === 'error').length,
});
const strip = (rows) => rows.map(({ _input, ...r }) => r);

/** Xem trước: không ghi gì vào DB */
async function preview(buffer) {
  const rows = await check(buffer);
  return { ...summary(rows), rows: strip(rows) };
}

/** Tạo các dòng hợp lệ (kiểm tra lại từ đầu — không tin kết quả xem trước phía trình duyệt) */
async function run(buffer) {
  const rows = await check(buffer);
  for (const r of rows) {
    if (r.status !== 'ok') continue;
    try {
      const { email, password, displayName, role } = r._input;
      await users.create({ email, passwordHash: await hashPassword(password), displayName, role });
      r.status = 'created';
      r.message = 'Đã tạo';
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') { r.status = 'exists'; r.message = 'Email đã có tài khoản — bỏ qua'; continue; }
      log.warn('import tài khoản lỗi', { row: r.row, error: e.message });
      r.status = 'error';
      r.message = 'Lỗi khi tạo tài khoản';
    }
  }
  return { ...summary(rows), rows: strip(rows) };
}

module.exports = { template, preview, run, MAX_ROWS, ROLE_LABEL };

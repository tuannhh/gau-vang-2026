'use strict';
/**
 * Lấy file từ Google Drive qua link chia sẻ.
 * - File lẻ chia sẻ "Bất kỳ ai có link": tải trực tiếp, KHÔNG cần khoá API.
 * - Thư mục: cần GOOGLE_API_KEY để liệt kê file (Drive API v3, chỉ đọc thư mục công khai).
 * Chống SSRF: chỉ trích ID từ link người dùng, URL gọi ra ngoài do server tự dựng với host Google cố định.
 */
const config = require('../config');
const { badRequest, badGateway, tooLarge } = require('../common/errors');

const ID_RE = /^[A-Za-z0-9_-]{20,100}$/;
const DRIVE_HOSTS = new Set(['drive.google.com', 'docs.google.com', 'drive.usercontent.google.com']);

function parseDriveUrl(input) {
  const raw = String(input || '').trim();
  if (ID_RE.test(raw)) return { kind: 'file', id: raw };
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || !DRIVE_HOSTS.has(u.hostname)) return null;
  const folder = u.pathname.match(/\/folders\/([A-Za-z0-9_-]{20,100})/);
  if (folder) return { kind: 'folder', id: folder[1] };
  const file = u.pathname.match(/\/(?:file\/)?d\/([A-Za-z0-9_-]{20,100})/);
  if (file) return { kind: 'file', id: file[1] };
  const q = u.searchParams.get('id');
  if (q && ID_RE.test(q)) return { kind: 'file', id: q };
  return null;
}

async function readLimited(res, maxBytes) {
  const len = Number(res.headers.get('content-length') || 0);
  if (len && len > maxBytes) throw tooLarge(`File Drive vượt quá ${config.storage.maxUploadMb}MB`);
  const chunks = [];
  let total = 0;
  for await (const chunk of res.body) {
    total += chunk.length;
    if (total > maxBytes) throw tooLarge(`File Drive vượt quá ${config.storage.maxUploadMb}MB`);
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function fileNameFrom(res, id) {
  const cd = res.headers.get('content-disposition') || '';
  const star = cd.match(/filename\*=UTF-8''([^;]+)/i);
  if (star) { try { return decodeURIComponent(star[1]); } catch { /* bỏ qua */ } }
  const plain = cd.match(/filename="?([^";]+)"?/i);
  return plain ? plain[1] : `drive-${id}`;
}

async function downloadFile(id) {
  if (!ID_RE.test(id)) throw badRequest('ID file Drive không hợp lệ');
  const url = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`;
  let res;
  try {
    res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(60000) });
  } catch {
    throw badGateway('Không kết nối được Google Drive');
  }
  const finalHost = new URL(res.url).hostname;
  if (!finalHost.endsWith('google.com') && !finalHost.endsWith('googleusercontent.com')) throw badGateway('Phản hồi Drive không hợp lệ');
  const type = res.headers.get('content-type') || '';
  if (!res.ok || type.includes('text/html')) {
    throw badRequest('Không tải được file: hãy chia sẻ file ở chế độ "Bất kỳ ai có đường liên kết" (Người xem)');
  }
  const buffer = await readLimited(res, config.storage.maxUploadMb * 1024 * 1024);
  return { buffer, name: fileNameFrom(res, id) };
}

// Cùng nhóm định dạng mà upload trực tiếp chấp nhận (media.service.detectType kiểm tra lại nội dung khi lưu).
const SUPPORTED_MIME = /^(image\/(jpeg|png|gif|webp)|application\/pdf|video\/mp4|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation))$/;

function unsupportedReason(mimeType) {
  if (mimeType === 'application/vnd.google-apps.folder') return 'Thư mục con: dán link thư mục đó để nhập riêng';
  if (mimeType.startsWith('application/vnd.google-apps.')) return 'File Google Docs/Sheets/Slides: tải về dạng Office/PDF rồi upload';
  return 'Định dạng không được hỗ trợ';
}

/** Liệt kê file trong thư mục công khai. Trả { files: file nhập được, unsupported: [{name, reason}] }. */
async function listFolder(folderId) {
  if (!config.google.apiKey) {
    throw badRequest('Nhập cả thư mục cần cấu hình GOOGLE_API_KEY. Bạn vẫn có thể dán link từng file.');
  }
  const files = [];
  const unsupported = [];
  let pageToken = '';
  do {
    const params = new URLSearchParams({
      q: `'${folderId}' in parents and trashed = false`,
      key: config.google.apiKey,
      fields: 'nextPageToken, files(id, name, mimeType, size)',
      pageSize: '100',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, { signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (!res) throw badGateway('Không kết nối được Google Drive API');
    if (!res.ok) throw badRequest('Không đọc được thư mục: kiểm tra thư mục đã chia sẻ công khai và GOOGLE_API_KEY hợp lệ');
    const body = await res.json();
    for (const f of body.files || []) {
      if (SUPPORTED_MIME.test(f.mimeType)) files.push(f);
      else unsupported.push({ name: f.name, reason: unsupportedReason(f.mimeType) });
    }
    pageToken = body.nextPageToken || '';
  } while (pageToken && files.length < config.google.driveFolderImportLimit);
  return { files: files.slice(0, config.google.driveFolderImportLimit), unsupported };
}

module.exports = { parseDriveUrl, downloadFile, listFolder };

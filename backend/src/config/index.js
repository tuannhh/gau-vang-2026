'use strict';
/**
 * Module DUY NHẤT đọc biến môi trường. Fail-fast: thiếu cấu hình bắt buộc thì dừng khởi động.
 * Trên Cloudflare: biến thường khai trong wrangler.jsonc ("vars"), biến nhạy cảm (JWT_SECRET, INTERNAL_API_TOKEN,
 * GOOGLE_API_KEY) đặt bằng `wrangler secret put`. Khi chạy trên máy: file .dev.vars.
 */

function readEnv(name, { required = false, fallback } = {}) {
  const raw = process.env[name];
  const value = raw === undefined || raw === '' ? fallback : raw;
  if (required && (value === undefined || value === '')) {
    throw new Error(`Thiếu biến môi trường bắt buộc: ${name}`);
  }
  return value;
}

function readInt(name, fallback) {
  const v = readEnv(name, { fallback: String(fallback) });
  const n = Number.parseInt(v, 10);
  if (Number.isNaN(n)) throw new Error(`Biến môi trường ${name} phải là số nguyên`);
  return n;
}

function readList(name, fallback = '') {
  return String(readEnv(name, { fallback }))
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

const env = readEnv('NODE_ENV', { fallback: 'development' });
const isProd = env === 'production';

const config = Object.freeze({
  env,
  isProd,
  /** URL công khai của BE (dùng để dựng link ảnh trả về cho FE) */
  publicBaseUrl: String(readEnv('PUBLIC_BASE_URL', { fallback: 'http://localhost:8080' })).replace(/\/+$/, ''),
  /** Origin FE được phép gọi API public (CORS) */
  corsOrigins: readList('CORS_ORIGINS', 'http://localhost:3000'),
  /** worker.mjs đặt X-Forwarded-For = IP thật do Cloudflare xác nhận (1 giá trị) → tin đúng 1 lớp */
  trustProxy: readInt('TRUST_PROXY', 1),
  /**
   * Mã dùng chung giữa FE (server Next.js) và BE. FE gọi API từ máy chủ nên mọi khách xem đều chung 1 IP;
   * có mã này BE mới phân biệt được: lượt render trang không tính giới hạn, lượt qua proxy tính theo IP thật.
   * Để trống = tắt (mọi request tính giới hạn theo IP như cũ).
   */
  internalApiToken: readEnv('INTERNAL_API_TOKEN', { fallback: '' }),
  auth: {
    jwtSecret: readEnv('JWT_SECRET', { required: true }),
    tokenTtlHours: readInt('AUTH_TOKEN_TTL_HOURS', 12),
    cookieName: 'gv_admin',
  },
  storage: {
    /** URL công khai của kho R2 khi gắn tên miền riêng cho bucket. Để trống = Worker tự phục vụ ở <PUBLIC_BASE_URL>/media */
    publicBaseUrl: String(readEnv('MEDIA_PUBLIC_BASE_URL', { fallback: '' })).replace(/\/+$/, ''),
    maxUploadMb: readInt('MAX_UPLOAD_MB', 25),
    // Mỗi tiến trình Worker chỉ có 128MB RAM (dùng chung giữa các request) → mặc định xử lý lần lượt từng request upload
    uploadConcurrency: readInt('UPLOAD_CONCURRENCY', 1),
    uploadQueueMax: readInt('UPLOAD_QUEUE_MAX', 20),
  },
  google: {
    /** Chỉ cần khi nhập cả THƯ MỤC Drive (liệt kê file qua Drive API). File lẻ công khai không cần. */
    apiKey: readEnv('GOOGLE_API_KEY', { fallback: '' }),
    driveFolderImportLimit: readInt('DRIVE_FOLDER_IMPORT_LIMIT', 60),
  },
});

if (config.isProd && config.auth.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET phải dài tối thiểu 32 ký tự ở môi trường production');
}
if (config.internalApiToken && config.internalApiToken.length < 32) {
  throw new Error('INTERNAL_API_TOKEN phải dài tối thiểu 32 ký tự');
}

module.exports = config;

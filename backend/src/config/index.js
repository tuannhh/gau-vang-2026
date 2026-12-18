'use strict';
/**
 * Module DUY NHẤT đọc biến môi trường. Fail-fast: thiếu cấu hình bắt buộc thì dừng khởi động.
 * Tầng cấu hình nhạy cảm (DB_PASSWORD, JWT_SECRET, GOOGLE_API_KEY...) chỉ nạp từ env/secret manager.
 */
const path = require('path');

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
  port: readInt('PORT', 8080),
  /** URL công khai của BE (dùng để dựng link ảnh trả về cho FE) */
  publicBaseUrl: String(readEnv('PUBLIC_BASE_URL', { fallback: 'http://localhost:8080' })).replace(/\/+$/, ''),
  /** Origin FE được phép gọi API public (CORS) */
  corsOrigins: readList('CORS_ORIGINS', 'http://localhost:3000'),
  trustProxy: readInt('TRUST_PROXY', 1),
  /**
   * Mã dùng chung giữa FE (server Next.js) và BE. FE gọi API từ máy chủ nên mọi khách xem đều chung 1 IP;
   * có mã này BE mới phân biệt được: lượt render trang không tính giới hạn, lượt qua proxy tính theo IP thật.
   * Để trống = tắt (mọi request tính giới hạn theo IP như cũ).
   */
  internalApiToken: readEnv('INTERNAL_API_TOKEN', { fallback: '' }),
  db: {
    host: readEnv('DB_HOST', { fallback: '127.0.0.1' }),
    port: readInt('DB_PORT', 3306),
    socketPath: readEnv('DB_SOCKET_PATH', { fallback: undefined }), // Cloud SQL unix socket
    user: readEnv('DB_USER', { required: true }),
    password: readEnv('DB_PASSWORD', { required: true }),
    database: readEnv('DB_NAME', { fallback: 'gauvang' }),
    connectionLimit: readInt('DB_POOL_SIZE', 10),
  },
  auth: {
    jwtSecret: readEnv('JWT_SECRET', { required: true }),
    tokenTtlHours: readInt('AUTH_TOKEN_TTL_HOURS', 12),
    cookieName: 'gv_admin',
  },
  storage: {
    driver: readEnv('STORAGE_DRIVER', { fallback: 'local' }), // local | gcs
    localDir: path.resolve(readEnv('STORAGE_DIR', { fallback: path.join(__dirname, '..', '..', 'storage') })),
    gcsBucket: readEnv('GCS_BUCKET', { fallback: '' }),
    gcsPublicBaseUrl: readEnv('GCS_PUBLIC_BASE_URL', { fallback: '' }),
    maxUploadMb: readInt('MAX_UPLOAD_MB', 25),
    // Số request upload/nhập Drive xử lý cùng lúc mỗi instance (đo: ~125MB RSS/request 23MB) và hàng đợi tối đa
    uploadConcurrency: readInt('UPLOAD_CONCURRENCY', 2),
    uploadQueueMax: readInt('UPLOAD_QUEUE_MAX', 20),
  },
  google: {
    /** Chỉ cần khi nhập cả THƯ MỤC Drive (liệt kê file qua Drive API). File lẻ công khai không cần. */
    apiKey: readEnv('GOOGLE_API_KEY', { fallback: '' }),
    driveFolderImportLimit: readInt('DRIVE_FOLDER_IMPORT_LIMIT', 60),
  },
  seed: {
    adminEmail: readEnv('ADMIN_EMAIL', { fallback: '' }),
    adminPassword: readEnv('ADMIN_PASSWORD', { fallback: '' }),
  },
});

if (config.isProd && config.auth.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET phải dài tối thiểu 32 ký tự ở môi trường production');
}
if (config.internalApiToken && config.internalApiToken.length < 32) {
  throw new Error('INTERNAL_API_TOKEN phải dài tối thiểu 32 ký tự');
}
if (!['local', 'gcs'].includes(config.storage.driver)) {
  throw new Error('STORAGE_DRIVER chỉ nhận local | gcs');
}
if (config.storage.driver === 'gcs' && !config.storage.gcsBucket) {
  throw new Error('STORAGE_DRIVER=gcs cần GCS_BUCKET');
}

module.exports = config;

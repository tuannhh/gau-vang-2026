// Phần đầu chung của link ảnh tải lên, đúng như BE trả về (MEDIA_PUBLIC_BASE_URL, hoặc <PUBLIC_BASE_URL>/media).
// Chốt lúc build (.env.production). Dùng chung cho next.config.mjs và lib/img.js để hai nơi không lệch nhau.
export const MEDIA_BASE_URL = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL || 'http://localhost:8787/media').replace(/\/+$/, '');

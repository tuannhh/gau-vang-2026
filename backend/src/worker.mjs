/**
 * Điểm vào trên Cloudflare Workers: API + CMS.
 *   /admin/*  → file tĩnh (Workers Static Assets, không chạy tới đây)
 *   /media/*  → file công khai trong R2
 *   còn lại   → ứng dụng Express (src/app.js)
 */
import { env, waitUntil } from 'cloudflare:workers';
import { handleAsNodeRequest } from 'cloudflare:node';
import platform from './platform.js';
import { createApp } from './app.js';
import { serveMedia } from './storage/serve.js';

const PORT = 8080; // chỉ là khoá định tuyến nội bộ, không mở cổng mạng

platform.init({ env, waitUntil });
createApp().listen(PORT);

export default {
  async fetch(request) {
    if (new URL(request.url).pathname.startsWith('/media/')) return serveMedia(request, env.MEDIA);
    // IP khách: chỉ tin CF-Connecting-IP (Cloudflare tự đặt, khách không giả được); bỏ X-Forwarded-For khách tự gửi.
    // Website gọi qua service binding thì không có header này → IP thật nằm ở X-Client-IP kèm mã nội bộ.
    const headers = new Headers(request.headers);
    headers.set('x-forwarded-for', request.headers.get('cf-connecting-ip') || '0.0.0.0');
    return handleAsNodeRequest(PORT, new Request(request, { headers }));
  },
};

'use strict';
/**
 * Nhận diện link video YouTube / Vimeo và lấy thông tin công khai (tiêu đề, ảnh thumbnail) qua oEmbed.
 * Chỉ gọi tới 2 host cố định (youtube.com, vimeo.com) — không gọi URL do người dùng nhập, tránh SSRF.
 */

/** Trả { provider, id } hoặc null nếu không phải link YouTube/Vimeo hợp lệ. */
function parseVideoUrl(url) {
  let u;
  try { u = new URL(String(url || '').trim()); } catch { return null; }
  if (!['http:', 'https:'].includes(u.protocol)) return null;
  const host = u.hostname.replace(/^(www\.|m\.)/, '');
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1).split('/')[0];
    return /^[\w-]{11}$/.test(id) ? { provider: 'youtube', id } : null;
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const parts = u.pathname.split('/').filter(Boolean);
    const id = u.searchParams.get('v') || (['embed', 'shorts', 'live', 'v'].includes(parts[0]) ? parts[1] : null);
    return id && /^[\w-]{11}$/.test(id) ? { provider: 'youtube', id } : null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = u.pathname.match(/(?:^|\/)(\d{6,12})(?:\/|$)/);
    return m ? { provider: 'vimeo', id: m[1] } : null;
  }
  return null;
}

function embedUrl({ provider, id }) {
  return provider === 'youtube'
    ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`
    : `https://player.vimeo.com/video/${id}?autoplay=1`;
}

function watchUrl({ provider, id }) {
  return provider === 'youtube' ? `https://www.youtube.com/watch?v=${id}` : `https://vimeo.com/${id}`;
}

/** Lấy tiêu đề + thumbnail qua oEmbed; lỗi mạng thì trả giá trị dự phòng (không chặn việc lưu). */
async function fetchVideoInfo(v) {
  const fallbackThumb = v.provider === 'youtube' ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : null;
  const endpoint = v.provider === 'youtube'
    ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(v))}`
    : `https://vimeo.com/api/oembed.json?width=1280&url=${encodeURIComponent(watchUrl(v))}`;
  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(6000), redirect: 'error' });
    if (!res.ok) return { title: null, thumbUrl: fallbackThumb };
    const j = await res.json();
    // YouTube: hqdefault luôn tồn tại (4:3 có viền đen trên/dưới — FE cắt 16:9 bằng object-fit nên viền biến mất)
    const thumb = v.provider === 'youtube' ? fallbackThumb
      : (typeof j.thumbnail_url === 'string' && /^https:\/\//.test(j.thumbnail_url) ? j.thumbnail_url : null);
    return { title: typeof j.title === 'string' ? j.title.slice(0, 255) : null, thumbUrl: thumb };
  } catch {
    return { title: null, thumbUrl: fallbackThumb };
  }
}

module.exports = { parseVideoUrl, embedUrl, watchUrl, fetchVideoInfo };

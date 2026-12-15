'use strict';
/** Nghiệp vụ: địa điểm lễ trao giải (slide banner + đếm ngược) và tiết mục văn nghệ. */
const { locations, performances } = require('../repositories/event.repo');
const mediaRepo = require('../repositories/media.repo');
const storage = require('../storage');
const { parseVideoUrl, embedUrl, watchUrl, fetchVideoInfo } = require('../common/video');
const { notFound, badRequest } = require('../common/errors');

async function ensureImage(mediaId, label) {
  if (!mediaId) return;
  const m = await mediaRepo.findById(mediaId);
  if (!m || !m.mimeType.startsWith('image/')) throw badRequest(`${label} không hợp lệ`);
}

function locationDto(l) {
  return {
    id: l.id,
    name: l.name,
    venue: l.venue,
    address: l.address,
    eventAt: l.eventAt instanceof Date ? l.eventAt.toISOString() : l.eventAt,
    sortOrder: l.sortOrder,
    isVisible: !!l.isVisible,
    bannerMediaId: l.bannerMediaId,
    bannerUrl: l.bannerKey ? storage.publicUrl(l.bannerKey) : null,
  };
}

function performanceDto(p) {
  const v = { provider: p.provider, id: p.videoId };
  return {
    id: p.id,
    title: p.title,
    videoUrl: p.videoUrl,
    provider: p.provider,
    videoId: p.videoId,
    year: p.year,
    sortOrder: p.sortOrder,
    isVisible: !!p.isVisible,
    thumbnailMediaId: p.thumbnailMediaId,
    thumbnailUrl: p.thumbKey ? storage.publicUrl(p.thumbKey) : p.providerThumbUrl,
    embedUrl: embedUrl(v),
    watchUrl: watchUrl(v),
  };
}

module.exports = {
  // ---- Địa điểm ----
  async listLocations(opts) {
    return (await locations.list(opts)).map(locationDto);
  },
  async saveLocation(id, input) {
    await ensureImage(input.bannerMediaId, 'Ảnh banner');
    const eventAt = new Date(input.eventAt);
    if (Number.isNaN(eventAt.getTime())) throw badRequest('Thời gian tổ chức không hợp lệ');
    eventAt.setMilliseconds(0);
    const data = { ...input, eventAt };
    if (id) {
      if (!(await locations.findById(id))) throw notFound('Không tìm thấy địa điểm');
      await locations.update(id, data);
      return { id };
    }
    return { id: await locations.create(data) };
  },
  async removeLocation(id) {
    if (!(await locations.findById(id))) throw notFound('Không tìm thấy địa điểm');
    await locations.remove(id);
  },

  // ---- Văn nghệ ----
  async listPerformances(opts) {
    return (await performances.list(opts)).map(performanceDto);
  },
  async savePerformance(id, input) {
    const v = parseVideoUrl(input.videoUrl);
    if (!v) throw badRequest('Link video chỉ hỗ trợ YouTube hoặc Vimeo');
    await ensureImage(input.thumbnailMediaId, 'Ảnh thumbnail');
    const old = id ? await performances.findById(id) : null;
    if (id && !old) throw notFound('Không tìm thấy tiết mục');

    // Chỉ gọi oEmbed khi cần: video mới/đổi link, hoặc còn thiếu tiêu đề / thumbnail
    let info = { title: null, thumbUrl: old?.providerThumbUrl || null };
    const linkChanged = !old || old.videoUrl !== input.videoUrl;
    if (linkChanged || !input.title || (!input.thumbnailMediaId && !info.thumbUrl)) info = await fetchVideoInfo(v);
    const title = input.title || info.title;
    if (!title) throw badRequest('Không lấy được tên tiết mục từ video — vui lòng nhập tên tiết mục');

    const data = { ...input, title, provider: v.provider, videoId: v.id, providerThumbUrl: info.thumbUrl };
    if (id) {
      await performances.update(id, data);
      return { id };
    }
    return { id: await performances.create(data) };
  },
  async removePerformance(id) {
    if (!(await performances.findById(id))) throw notFound('Không tìm thấy tiết mục');
    await performances.remove(id);
  },
};

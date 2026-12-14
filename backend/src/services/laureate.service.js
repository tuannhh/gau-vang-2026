'use strict';
const laureates = require('../repositories/laureate.repo');
const awards = require('../repositories/award.repo');
const mediaRepo = require('../repositories/media.repo');
const storage = require('../storage');
const { paged, offsetOf } = require('../common/pagination');
const { notFound, badRequest } = require('../common/errors');

function toDto(l) {
  return {
    id: l.id,
    year: l.year,
    fullName: l.fullName,
    position: l.position,
    unit: l.unit,
    quote: l.quote,
    sortOrder: l.sortOrder,
    photoMediaId: l.photoMediaId,
    photoUrl: l.photoKey ? storage.publicUrl(l.photoKey) : null,
    award: { id: l.awardId, name: l.awardName, slug: l.awardSlug, iconUrl: l.awardIconKey ? storage.publicUrl(l.awardIconKey) : null },
  };
}

async function validate(input) {
  if (!(await awards.findById(input.awardId))) throw badRequest('Giải thưởng không tồn tại');
  if (input.photoMediaId) {
    const m = await mediaRepo.findById(input.photoMediaId);
    if (!m || !m.mimeType.startsWith('image/')) throw badRequest('Ảnh chân dung không hợp lệ');
  }
}

module.exports = {
  toDto,
  async list({ year, awardSlug, awardId, q, page, limit }) {
    let aid = awardId;
    if (awardSlug) {
      const a = await awards.findBySlug(awardSlug);
      if (!a) return paged([], 0, page, limit);
      aid = a.id;
    }
    const { rows, total } = await laureates.list({ year, awardId: aid, q }, { limit, offset: offsetOf(page, limit) });
    return paged(rows.map(toDto), total, page, limit);
  },
  years: () => laureates.years(),
  stats: () => laureates.stats(),
  randomNames: (limit) => laureates.randomNames(limit),
  async create(input) {
    await validate(input);
    return toDto(await laureates.findById(await laureates.create(input)));
  },
  async update(id, input) {
    if (!(await laureates.findById(id))) throw notFound('Không tìm thấy người đạt giải');
    await validate(input);
    await laureates.update(id, input);
    return toDto(await laureates.findById(id));
  },
  async remove(id) {
    if (!(await laureates.findById(id))) throw notFound('Không tìm thấy người đạt giải');
    await laureates.remove(id);
  },
};

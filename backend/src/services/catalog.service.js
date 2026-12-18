'use strict';
/** Chuyên mục, hạng mục giải thưởng, thư viện ảnh, cài đặt site. */
const db = require('../repositories/db');
const categories = require('../repositories/category.repo');
const awards = require('../repositories/award.repo');
const mediaRepo = require('../repositories/media.repo');
const { gallery, settings } = require('../repositories/misc.repo');
const storage = require('../storage');
const { slugify } = require('../common/text');
const { notFound, conflict, badRequest } = require('../common/errors');

/** Danh sách khoá cài đặt hợp lệ + giá trị mặc định (allowlist — không nhận khoá tuỳ ý). */
const SETTING_DEFAULTS = {
  event_date: '2027-01-14', // theo key visual: Hà Nội, ngày 14 tháng 01 năm 2027
  event_venue: 'Hà Nội',
  honor_total: '', // để trống = tự đếm từ danh sách người đạt giải
  honor_since: '2011',
  news_intro: 'Cập nhật mới nhất về mùa giải 2026 và những câu chuyện phía sau danh hiệu.',
  wall_intro: '{total} Gấu vàng xuất sắc MISA được vinh danh từ năm {since}. Mỗi cái tên là một câu chuyện.',
  gallery_intro: 'Mỗi mùa giải là một album. Bấm vào album để xem trình chiếu.',
  laureates_title: 'Danh sách Gấu vàng qua các năm',
  laureates_intro: 'Chọn năm, rê chuột hoặc chạm vào từng cá nhân để xem chức danh và đơn vị.',
  laureates_empty: 'Dữ liệu đang cập nhật.',
  perf_title: 'Văn nghệ Gấu vàng',
  perf_intro:
    'Không chỉ là nơi tôn vinh những cá nhân xuất sắc, Gấu vàng còn là sân khấu hội tụ tài năng, sự sáng tạo và tinh thần chiến binh, chiến tướng của người MISA. Qua mỗi mùa giải, các tiết mục văn nghệ được đầu tư công phu, dàn dựng sáng tạo và biểu diễn bởi chính những thành viên MISA đã mang đến những sắc màu độc đáo, những khoảnh khắc thăng hoa và cảm xúc đáng nhớ. Mỗi tiết mục không chỉ thể hiện tài năng, cá tính của các tập thể mà còn là minh chứng cho tinh thần đoàn kết, sự gắn kết và sức trẻ của MISA.\n\nCùng nhìn lại những màn trình diễn ấn tượng, những khoảnh khắc bùng nổ và cảm xúc khó quên trên sân khấu Gấu vàng qua các mùa!',
  about_text:
    'Gấu vàng MISA là giải thưởng lớn thường niên của Tập đoàn MISA, nhằm tôn vinh và động viên tinh thần làm việc sáng tạo của các cá nhân xuất sắc nhất trong nhiều lĩnh vực, đóng góp vào sự phát triển bền vững của MISA. Giải thưởng mang ý nghĩa vinh dự, là niềm tự hào đối với đồng nghiệp và là một trong những tiêu chuẩn quan trọng để thăng tiến nghề nghiệp.',
  contact_name: 'Nguyễn Thị Ngà',
  contact_title: 'Phó phòng Quan hệ cộng đồng - Văn phòng Tổng công ty',
  contact_email: '',
  contact_phone: '',
  contact_note: 'Mọi thông tin góp ý về giải thưởng Gấu vàng, vui lòng gửi về hòm thư bên dưới.',
};

/** Đoạn đường dẫn đã dùng cho trang cố định của FE/BE */
const RESERVED_SLUGS = new Set(['gau-vang', 'api', 'admin', 'media', 'kv', 'brand', 'van-nghe', 'hinh-anh', 'lien-he', 've-giai-thuong', 'tim-kiem', '_next']);

function iconUrl(key) {
  return key ? storage.publicUrl(key) : null;
}

async function ensureImage(mediaId, label) {
  if (!mediaId) return;
  const m = await mediaRepo.findById(mediaId);
  if (!m || !m.mimeType.startsWith('image/')) throw badRequest(`${label} không hợp lệ`);
}

module.exports = {
  SETTING_DEFAULTS,

  // ---- Chuyên mục ----
  listCategories: (opts) => categories.list(opts),
  async saveCategory(id, input) {
    const slug = slugify(input.slug || input.name);
    if (!slug) throw badRequest('Tên chuyên mục không hợp lệ');
    // Chuyên mục là đoạn đầu đường dẫn bài viết (/<chuyên mục>/<bài>) nên không được trùng trang cố định của website
    if (RESERVED_SLUGS.has(slug)) throw conflict(`Slug "${slug}" trùng với trang có sẵn của website — hãy đặt slug khác`);
    if (input.parentId && input.parentId === id) throw badRequest('Chuyên mục cha không thể là chính nó');
    // Kiểm tra cấu trúc cây và ghi trong 1 transaction giữ khoá tên: 2 thao tác cùng lúc (chuyển A xuống C
    // + tạo B dưới A) phải chạy lần lượt, nếu không cả hai cùng qua kiểm tra và tạo ra cấp 3.
    return db.withLockedTransaction('gv-category-tree', async (tx) => {
      const dup = await categories.findBySlug(slug, tx);
      if (dup && dup.id !== id) throw conflict('Slug chuyên mục đã tồn tại');
      if (id && !(await categories.findById(id, tx))) throw notFound('Không tìm thấy chuyên mục');
      if (input.parentId) {
        const parent = await categories.findById(input.parentId, tx);
        if (!parent) throw badRequest('Chuyên mục cha không tồn tại');
        if (parent.parentId) throw badRequest('Chỉ hỗ trợ 2 cấp chuyên mục');
        // Chuyên mục đang có con mà đưa vào dưới chuyên mục khác → con của nó thành cấp 3 (website không hiển thị)
        if (id && (await categories.countChildren(id, tx)) > 0) {
          throw badRequest('Chỉ hỗ trợ 2 cấp chuyên mục: chuyên mục này đang có chuyên mục con, hãy chuyển các chuyên mục con ra trước');
        }
      }
      const data = { ...input, slug };
      if (id) {
        await categories.update(id, data, tx);
        return categories.findById(id, tx);
      }
      return categories.findById(await categories.create(data, tx), tx);
    });
  },
  async removeCategory(id) {
    if (!(await categories.findById(id))) throw notFound('Không tìm thấy chuyên mục');
    if ((await categories.countPosts(id)) > 0) throw conflict('Chuyên mục còn bài viết — chuyển hoặc xoá bài viết trước');
    await categories.remove(id);
  },

  // ---- Giải thưởng ----
  async listAwards() {
    return (await awards.list()).map((a) => ({ ...a, iconUrl: iconUrl(a.iconKey) }));
  },
  async saveAward(id, input) {
    const slug = slugify(input.slug || input.name);
    if (!slug) throw badRequest('Tên giải cần có chữ hoặc số (để tạo đường dẫn)');
    const dup = await awards.findBySlug(slug);
    if (dup && dup.id !== id) throw conflict('Giải thưởng đã tồn tại');
    await ensureImage(input.iconMediaId, 'Biểu tượng');
    const data = { ...input, slug };
    if (id) {
      if (!(await awards.findById(id))) throw notFound('Không tìm thấy giải thưởng');
      await awards.update(id, data);
    } else {
      id = await awards.create(data);
    }
    const a = await awards.findById(id);
    return { ...a, iconUrl: iconUrl(a.iconKey) };
  },
  async removeAward(id) {
    if (!(await awards.findById(id))) throw notFound('Không tìm thấy giải thưởng');
    if ((await awards.countLaureates(id)) > 0) throw conflict('Giải thưởng đã có người đạt giải — không thể xoá');
    await awards.remove(id);
  },

  // ---- Thư viện ảnh ----
  async listGallery(opts) {
    return (await gallery.list(opts)).map((g) => ({ ...g, isVisible: !!g.isVisible, url: storage.publicUrl(g.storageKey) }));
  },
  async saveGallery(id, input) {
    await ensureImage(input.mediaId, 'Ảnh');
    if (id) {
      if (!(await gallery.findById(id))) throw notFound('Không tìm thấy ảnh');
      await gallery.update(id, input);
      return { id };
    }
    return { id: await gallery.create(input) };
  },
  async addGalleryBatch(year, items) {
    for (const it of items) await ensureImage(it.mediaId, `Ảnh #${it.mediaId}`);
    // Cả lô cùng commit hoặc cùng rollback; 2 lô cùng năm chạy lần lượt (khoá tên theo năm, nhả sau commit)
    // để số thứ tự nối tiếp ảnh cuối cùng (MAX, không phải COUNT — album có thể đã xoá ảnh ở giữa) và không trùng.
    return db.withLockedTransaction(`gv-gallery-order-${year ?? 'none'}`, async (tx) => {
      let order = (await gallery.maxOrderByYear(year, tx)) + 1;
      const ids = [];
      for (const it of items) ids.push(await gallery.create({ year, mediaId: it.mediaId, caption: it.caption || null, sortOrder: order++, isVisible: true }, tx));
      return { ids };
    });
  },
  async removeGallery(id) {
    if (!(await gallery.findById(id))) throw notFound('Không tìm thấy ảnh');
    await gallery.remove(id);
  },

  // ---- Cài đặt ----
  async getSettings() {
    // Chỉ trả khoá còn trong allowlist (khoá cũ đã bỏ vẫn có thể còn trong DB)
    const saved = Object.entries(await settings.all()).filter(([k]) => k in SETTING_DEFAULTS);
    return { ...SETTING_DEFAULTS, ...Object.fromEntries(saved) };
  },
  async saveSettings(input) {
    const entries = Object.entries(input).filter(([k]) => k in SETTING_DEFAULTS);
    if (!entries.length) throw badRequest('Không có cài đặt hợp lệ để lưu');
    await settings.upsertMany(entries.map(([k, v]) => [k, v == null ? '' : String(v)]));
    return this.getSettings();
  },
};

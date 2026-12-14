'use strict';
/**
 * Bài viết MẪU để dựng giao diện — nội dung trung tính, không bịa số liệu/sự kiện cụ thể.
 * Ban truyền thông thay bằng bài thật trong CMS (có thể xoá toàn bộ bài mẫu).
 */
module.exports.build = ({ awardNames }) => [
  {
    category: 'su-kien-2026',
    featured: true,
    cover: 'news-ceremony.jpg',
    title: 'Mùa “săn” Gấu 2026 chính thức khởi động',
    excerpt: 'Giải thưởng Gấu vàng MISA bước sang mùa thứ 21 — hành trình tìm kiếm và tôn vinh những cá nhân xuất sắc nhất của năm chính thức bắt đầu.',
    html: `<p class="lead">Giải thưởng Gấu vàng MISA bước sang mùa thứ 21. Hành trình tìm kiếm và tôn vinh những cá nhân xuất sắc nhất của năm chính thức bắt đầu.</p>
<p>Gấu vàng là giải thưởng lớn thường niên của Tập đoàn MISA, ghi nhận tinh thần làm việc sáng tạo và những đóng góp nổi bật cho sự phát triển bền vững của công ty. Mỗi mùa giải là dịp để mọi người cùng nhìn lại một năm làm việc, cùng nhau gọi tên những gương mặt đã truyền cảm hứng cho đồng đội.</p>
<h2>Lễ trao giải Gấu Vàng 2026</h2>
<p>Thông tin chi tiết về thời gian, địa điểm và chương trình Lễ trao giải sẽ được Ban tổ chức cập nhật liên tục trên trang này. Hãy theo dõi chuyên mục <strong>Sự kiện 2026</strong> để không bỏ lỡ tin tức mới nhất.</p>
<blockquote>Gấu vàng không chỉ là một danh hiệu — đó là niềm tự hào của mỗi người MISA.</blockquote>`,
  },
  {
    category: 'tin-tuc',
    cover: 'news-trophy-hands.jpg',
    title: `Điểm danh ${awardNames.length} hạng mục giải thưởng Gấu vàng`,
    excerpt: 'Từ Ấn kiếm Ngọc, Ấn kiếm vàng đến Chiến binh vàng, Bàn tay vàng — mỗi hạng mục là một cách MISA ghi nhận đóng góp khác nhau.',
    html: `<p class="lead">Mỗi hạng mục Gấu vàng là một cách MISA ghi nhận những đóng góp khác nhau — từ quản lý, kinh doanh, sản phẩm đến hậu phương vững chắc phía sau mỗi người.</p>
<p>Hệ thống giải thưởng hiện gồm ${awardNames.length} hạng mục:</p>
<ul>${awardNames.map((n) => `<li><strong>${n}</strong></li>`).join('')}</ul>
<p>Danh sách người đạt giải theo từng năm được cập nhật tại mục <strong>Gấu vàng MISA</strong> trên trang chủ.</p>`,
  },
  {
    category: 'cau-chuyen-gau-vang',
    cover: 'news-team-celebrate.jpg',
    title: '21 mùa Gấu vàng: hành trình tôn vinh những người truyền lửa',
    excerpt: 'Hơn hai thập kỷ, Gấu vàng đã trở thành biểu tượng của sự tận tâm và tinh thần dám nghĩ dám làm tại MISA.',
    html: `<p class="lead">Hơn hai thập kỷ, Gấu vàng đã trở thành biểu tượng của sự tận tâm và tinh thần dám nghĩ dám làm tại MISA.</p>
<p>Qua từng mùa giải, danh sách Gấu vàng ngày càng dài thêm với những gương mặt đến từ mọi khối: sản xuất, kinh doanh, tư vấn hỗ trợ khách hàng, văn phòng và các trung tâm trên toàn quốc.</p>
<h2>Giải thưởng gắn với con đường sự nghiệp</h2>
<p>Không chỉ là niềm vinh dự trước đồng nghiệp, Gấu vàng còn là một trong những tiêu chuẩn quan trọng để thăng tiến nghề nghiệp tại MISA.</p>`,
  },
  {
    category: 'tin-tuc',
    cover: 'news-office.jpg',
    title: 'Gấu vàng 2025: những gương mặt từ khắp các khối',
    excerpt: 'Danh sách Gấu vàng 2025 trải dài từ lập trình viên, nhân viên tư vấn đến quản lý kinh doanh tại các văn phòng trên toàn quốc.',
    html: `<p class="lead">Danh sách Gấu vàng 2025 trải dài từ lập trình viên, nhân viên tư vấn đến quản lý kinh doanh tại các văn phòng trên toàn quốc.</p>
<p>Xem đầy đủ danh sách cùng ảnh chân dung tại mục <strong>Gấu vàng MISA → 2025</strong> trên trang chủ.</p>`,
  },
  {
    category: 'cau-chuyen-gau-vang',
    cover: 'news-red-carpet.jpg',
    title: 'Bàn tay vàng — lời tri ân gửi tới hậu phương',
    excerpt: 'Phía sau mỗi Gấu vàng là gia đình luôn đồng hành. Bàn tay vàng là cách MISA nói lời cảm ơn tới những người thân ấy.',
    html: `<p class="lead">Phía sau mỗi Gấu vàng là gia đình luôn đồng hành. Bàn tay vàng là cách MISA nói lời cảm ơn tới những người thân ấy.</p>
<p>Trong danh sách Gấu vàng qua các năm, hạng mục Bàn tay vàng thường được trao cho cha mẹ, vợ chồng, anh chị em của những người đạt giải — những người đã lặng lẽ tiếp sức cho hành trình của họ.</p>`,
  },
  {
    category: 'van-nghe-gau-vang',
    cover: 'news-performance.jpg',
    title: 'Văn nghệ Gấu vàng: sân khấu của những tài năng',
    excerpt: 'Bên cạnh phần vinh danh, đêm Gấu vàng luôn có những tiết mục văn nghệ do chính người MISA dàn dựng và biểu diễn.',
    html: `<p class="lead">Bên cạnh phần vinh danh, đêm Gấu vàng luôn có những tiết mục văn nghệ do chính người MISA dàn dựng và biểu diễn.</p>
<p>Video các tiết mục sẽ được cập nhật trong chuyên mục <strong>Văn nghệ Gấu vàng</strong>.</p>`,
  },
  {
    category: 'van-nghe-gau-vang',
    cover: 'hero-stage.jpg',
    title: 'Hậu trường sân khấu trước giờ vinh danh',
    excerpt: 'Ánh đèn, âm thanh và những buổi tập muộn — một góc hậu trường để đêm Gấu vàng trọn vẹn.',
    html: `<p class="lead">Ánh đèn, âm thanh và những buổi tập muộn — một góc hậu trường để đêm Gấu vàng trọn vẹn.</p>`,
  },
];

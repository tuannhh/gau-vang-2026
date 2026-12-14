import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="page-hero" style={{ minHeight: '70vh', display: 'grid', alignItems: 'center' }}>
      <div className="container">
        <h1>Không tìm thấy trang</h1>
        <p>Đường dẫn có thể đã thay đổi hoặc bài viết đã được gỡ.</p>
        <p style={{ marginTop: 24 }}><Link className="btn btn-gold" href="/">Về trang chủ</Link></p>
      </div>
    </section>
  );
}

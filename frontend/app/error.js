'use client';
// Trang lỗi tạm thời (BE gián đoạn, mạng chậm...): khác trang 404 — nội dung vẫn còn, chỉ chưa tải được.
// Next 16: error boundary nhận { error, retry } (xem node_modules/next/dist/docs/.../error.md).
import { useEffect } from 'react';
import Link from 'next/link';

export default function ErrorPage({ error, retry }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="page-hero" style={{ minHeight: '70vh', display: 'grid', alignItems: 'center' }}>
      <div className="container">
        <h1>Trang tạm thời chưa tải được</h1>
        <p>Máy chủ nội dung đang bận hoặc gián đoạn trong giây lát. Nội dung vẫn còn nguyên, bạn thử tải lại nhé.</p>
        <p style={{ marginTop: 24, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-gold" onClick={() => retry()}>Tải lại</button>
          <Link className="btn" href="/">Về trang chủ</Link>
        </p>
      </div>
    </section>
  );
}

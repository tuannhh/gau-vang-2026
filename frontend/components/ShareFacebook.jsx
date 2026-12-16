'use client';
// Nút chia sẻ bài lên Facebook: dùng trang sharer chính thức (không nhúng SDK/script của Facebook).
// Facebook đọc ảnh, tiêu đề, mô tả từ thẻ og:* của bài (ảnh thumbnail 1200×630).
export default function ShareFacebook({ url, className = '' }) {
  const href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  const open = (e) => {
    const w = 640, h = 560;
    const left = window.screenX + Math.max(0, (window.outerWidth - w) / 2);
    const top = window.screenY + Math.max(0, (window.outerHeight - h) / 2);
    const win = window.open(href, 'fb-share', `width=${w},height=${h},left=${left},top=${top},noopener`);
    if (win) e.preventDefault(); // trình duyệt chặn popup → để link mở tab mới như bình thường
  };
  return (
    <a className={`share-fb ${className}`} href={href} target="_blank" rel="noopener noreferrer" onClick={open}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.4H8v3h2.6V21h2.9Z" /></svg>
      Chia sẻ lên Facebook
    </a>
  );
}

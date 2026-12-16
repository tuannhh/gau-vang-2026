/* CMS Gấu Vàng — trang quản trị (JS thuần). Mọi nội dung động được gắn bằng textContent/thuộc tính, không ghép HTML thô. */
(() => {
  'use strict';
  const API = '/api/v1';
  const $ = (s, el = document) => el.querySelector(s);
  const view = $('#view');
  let me = null;
  let categoriesCache = null;
  let awardsCache = null;

  // ---------- Tiện ích DOM ----------
  /** Thay nội dung phần tử, bỏ qua null/false (replaceChildren gốc in chúng thành chữ "null") */
  function fill(el, ...kids) {
    el.replaceChildren(...kids.flat().filter((c) => c != null && c !== false));
  }
  function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  const fmtDate = (d) => (d ? new Date(d).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—');
  const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`);
  function toast(msg, err = false) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = `toast show${err ? ' err' : ''}`;
    clearTimeout(t._t);
    t._t = setTimeout(() => { t.className = 'toast'; }, 3200);
  }
  function formData(form) {
    const out = {};
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') out[el.name] = el.checked;
      else out[el.name] = el.value;
    }
    return out;
  }
  async function busy(btn, fn) {
    if (btn) btn.disabled = true;
    try { return await fn(); } catch (e) { toast(e.message, true); return undefined; } finally { if (btn) btn.disabled = false; }
  }

  // ---------- Gọi API ----------
  async function api(path, { method = 'GET', body, form } = {}) {
    const headers = { 'X-Requested-With': 'gauvang-admin' };
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(API + path, { method, headers, body: payload, credentials: 'same-origin' });
    if (res.status === 204) return null;
    const json = await res.json().catch(() => ({ error: { message: 'Phản hồi không hợp lệ từ máy chủ' } }));
    if (res.status === 401 && path !== '/auth/login') { showLogin(); throw new Error(json.error?.message || 'Cần đăng nhập lại'); }
    if (!res.ok) throw new Error(json.error?.message || `Lỗi ${res.status}`);
    return json;
  }
  const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null)).toString();

  // ---------- Modal ----------
  // Modal xếp chồng: mở hộp chọn ảnh / cắt ảnh từ trong 1 form sẽ quay lại đúng form đó (giữ nguyên dữ liệu đang nhập)
  const modalStack = [];
  function openModal(content) {
    const body = $('#modalBody');
    if (!$('#modal').classList.contains('hidden') && body.firstChild) modalStack.push(body.firstChild);
    body.replaceChildren(content);
    $('#modal').classList.remove('hidden');
  }
  function closeModal() {
    const prev = modalStack.pop();
    if (prev) { $('#modalBody').replaceChildren(prev); return; }
    $('#modal').classList.add('hidden'); $('#modalBody').replaceChildren();
  }
  function closeAllModals() { modalStack.length = 0; closeModal(); }
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
  const confirmBox = (msg) => window.confirm(msg);

  // ---------- Đăng nhập ----------
  function showLogin() {
    $('#shell').classList.add('hidden');
    $('#login').classList.remove('hidden');
  }
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#loginError').textContent = '';
    const btn = e.submitter;
    btn.disabled = true;
    try {
      const { data } = await api('/auth/login', { method: 'POST', body: formData(e.target) });
      me = data;
      start();
    } catch (err) {
      $('#loginError').textContent = err.message;
    } finally { btn.disabled = false; }
  });
  $('#logoutBtn').addEventListener('click', async () => { await api('/auth/logout', { method: 'POST' }).catch(() => {}); me = null; showLogin(); });

  async function loadCategories(force) {
    if (!categoriesCache || force) categoriesCache = (await api('/admin/categories')).data;
    return categoriesCache;
  }
  async function loadAwards(force) {
    if (!awardsCache || force) awardsCache = (await api('/admin/awards')).data;
    return awardsCache;
  }

  // ---------- Chọn file từ thư viện (dùng chung) ----------
  function mediaPicker({ multiple = false, imagesOnly = true, onPick }) {
    const selected = new Map();
    const grid = h('div', { class: 'media-grid' });
    const search = h('input', { placeholder: 'Tìm theo tên file…' });
    let page = 1;
    async function load() {
      const res = await api(`/admin/media?${qs({ page, limit: 30, q: search.value, type: imagesOnly ? 'image' : '' })}`);
      grid.replaceChildren(...res.data.map((m) => {
        const item = h('div', { class: 'media-item selectable' }, mediaThumb(m), h('div', { class: 'meta', title: m.originalName }, m.originalName));
        item.addEventListener('click', () => {
          if (!multiple) { closeModal(); onPick([m]); return; }
          if (selected.has(m.id)) { selected.delete(m.id); item.classList.remove('selected'); } else { selected.set(m.id, m); item.classList.add('selected'); }
        });
        return item;
      }));
      if (!res.data.length) grid.append(h('p', { class: 'muted' }, 'Chưa có file. Hãy tải lên hoặc nhập từ Google Drive ở bên trên.'));
    }
    search.addEventListener('input', () => { clearTimeout(search._t); search._t = setTimeout(() => { page = 1; load(); }, 300); });
    const uploader = uploadPanel(() => load());
    openModal(h('div', {},
      h('h2', {}, imagesOnly ? 'Chọn ảnh' : 'Chọn file'),
      uploader,
      h('div', { class: 'toolbar', style: 'margin-top:14px' }, search),
      grid,
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn', onclick: closeModal }, 'Đóng'),
        multiple ? h('button', { class: 'btn btn-primary', onclick: () => { const picked = [...selected.values()]; closeModal(); onPick(picked); } }, 'Chọn các file đã đánh dấu') : null)));
    load();
  }
  function mediaThumb(m) {
    return m.mimeType.startsWith('image/')
      ? h('img', { src: m.url, alt: m.altText || m.originalName, loading: 'lazy' })
      : h('div', { class: 'file-icon' }, (m.originalName.split('.').pop() || 'FILE').toUpperCase());
  }


  // ---------- Cắt / xoay ảnh đúng tỉ lệ hiển thị trên website ----------
  const RATIOS = {
    portrait: { aspect: 3 / 4, w: 600, h: 800, label: 'Ảnh chân dung tỉ lệ 3:4 — xuất 600×800 px' },
    share: { aspect: 1200 / 630, w: 1200, h: 630, label: 'Tỉ lệ 1.91:1 (1200×630 px, chuẩn ảnh chia sẻ Facebook). Hiện ở danh sách tin và khi chia sẻ bài lên Facebook' },
    free: { aspect: NaN, maxW: 1600, label: 'Tỉ lệ tuỳ ý, hiện trên cùng trong bài, vừa chiều ngang nội dung. Bỏ trống cho bài thoáng' },
    video: { aspect: 16 / 9, w: 1280, h: 720, label: 'Thumbnail video tỉ lệ 16:9 — xuất 1280×720 px' },
  };

  async function uploadBlob(blob, name) {
    const fd = new FormData();
    fd.append('files', blob, name);
    return (await api('/admin/media', { method: 'POST', form: fd })).data[0];
  }

  /** Mở công cụ cắt ảnh; trả về media mới (đã cắt) hoặc null nếu huỷ. */
  function cropImage(media, preset) {
    return new Promise((resolve) => {
      const img = h('img', { alt: '' });
      const stage = h('div', { class: 'crop-stage' }, img);
      let cropper = null;
      const tool = (label, title, fn) => h('button', { class: 'btn btn-sm', type: 'button', title, onclick: () => cropper && fn() }, label);
      const save = h('button', { class: 'btn btn-primary', type: 'button', disabled: true }, 'Cắt và dùng ảnh này');
      const cancel = () => { cropper?.destroy(); closeModal(); resolve(null); };
      openModal(h('div', { class: 'crop-modal' },
        h('h2', {}, 'Cắt ảnh'),
        h('p', { class: 'muted' }, `${preset.label}. Kéo khung hoặc các góc để chọn vùng; kéo ảnh để di chuyển; lăn chuột để phóng to, thu nhỏ.`),
        stage,
        h('div', { class: 'toolbar crop-tools' },
          tool('⟲ 90°', 'Xoay trái 90°', () => cropper.rotate(-90)), tool('⟳ 90°', 'Xoay phải 90°', () => cropper.rotate(90)),
          tool('−5°', 'Xoay trái 5°', () => cropper.rotate(-5)), tool('+5°', 'Xoay phải 5°', () => cropper.rotate(5)),
          tool('＋ Phóng to', 'Phóng to', () => cropper.zoom(0.1)), tool('－ Thu nhỏ', 'Thu nhỏ', () => cropper.zoom(-0.1)),
          tool('⇋ Lật ngang', 'Lật ngang', () => cropper.scaleX(-(cropper.getData().scaleX || 1))),
          tool('Đặt lại', 'Về ban đầu', () => cropper.reset())),
        h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: cancel }, 'Huỷ'), save)));
      img.addEventListener('load', () => {
        cropper = new window.Cropper(img, { aspectRatio: preset.aspect, viewMode: 1, dragMode: 'move', autoCropArea: preset.w ? 0.92 : 1, responsive: true, toggleDragModeOnDblclick: false });
        save.disabled = false;
      }, { once: true });
      img.addEventListener('error', () => toast('Không tải được ảnh để cắt', true), { once: true });
      // Đọc ảnh qua API cùng domain: ảnh trên Cloud Storage (khác domain) sẽ chặn xuất canvas
      img.src = `${API}/admin/media/${media.id}/file`;
      save.addEventListener('click', () => busy(save, async () => {
        // Tỉ lệ cố định: xuất đúng kích thước; tỉ lệ tuỳ ý: giữ nguyên vùng cắt, chỉ giới hạn bề rộng
        const size = preset.w ? { width: preset.w, height: preset.h } : { maxWidth: preset.maxW || 1600, maxHeight: 4000 };
        const canvas = cropper.getCroppedCanvas({ ...size, fillColor: '#ffffff', imageSmoothingQuality: 'high' });
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
        const base = String(media.originalName || 'anh').replace(/\.[^.]+$/, '').slice(0, 80);
        const out = await uploadBlob(blob, `${base}-${canvas.width}x${canvas.height}.jpg`);
        cropper.destroy(); closeModal(); toast('Đã cắt và lưu ảnh'); resolve(out);
      }));
    });
  }

  /** Chọn ảnh (tải lên / thư viện / Google Drive) rồi cắt theo tỉ lệ. */
  function pickAndCrop(preset, onDone) {
    mediaPicker({ onPick: async ([m]) => { const c = await cropImage(m, preset); if (c) onDone(c); } });
  }

  /** Khối chọn ảnh có nút Cắt lại — dùng cho ảnh chân dung, ảnh đại diện, thumbnail. */
  function imageField({ get, set, preset, emptyText, previewStyle }) {
    const box = h('div', { class: 'picker-preview' });
    const render = () => {
      const cur = get();
      fill(box,
        cur ? h('img', { src: cur.url, alt: '', style: previewStyle || '' }) : h('span', { class: 'muted' }, emptyText),
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => pickAndCrop(preset, (m) => { set(m); render(); }) }, cur ? 'Đổi ảnh' : 'Chọn ảnh'),
        cur && cur.id ? h('button', { class: 'btn btn-sm', type: 'button', onclick: async () => { const c = await cropImage(cur, preset); if (c) { set(c); render(); } } }, 'Cắt / xoay lại') : null,
        cur ? h('button', { class: 'btn btn-sm btn-danger', type: 'button', onclick: () => { set(null); render(); } }, 'Bỏ') : null);
    };
    render();
    return h('div', {}, box, h('span', { class: 'hint' }, preset.label));
  }

  // ---------- Dán nội dung từ Word / web: ảnh tự tải lên máy chủ ----------
  function dataUriToBlob(uri) {
    const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(uri);
    if (!m) return null;
    const raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Blob([bytes], { type: m[1] });
  }

  /** Word đặt ảnh dạng file:/// (trình duyệt không đọc được) trong HTML, còn dữ liệu ảnh thật nằm trong bản RTF (\pngblip / \jpegblip). */
  function rtfImages(rtf) {
    const out = [];
    let i = 0;
    while ((i = rtf.indexOf('{\\pict', i)) !== -1) {
      let depth = 0;
      let j = i;
      for (; j < rtf.length; j++) {
        const ch = rtf[j];
        if (ch === '\\') { j++; continue; }
        if (ch === '{') depth++;
        else if (ch === '}' && --depth === 0) break;
      }
      const group = rtf.slice(i, j + 1);
      i = j + 1;
      const type = /\\pngblip/.test(group) ? 'image/png' : /\\jpegblip/.test(group) ? 'image/jpeg' : null;
      if (!type) continue; // bản WMF dự phòng (\nonshppict) — bỏ qua
      let body = group.slice(1, -1);
      while (/\{[^{}]*\}/.test(body)) body = body.replace(/\{[^{}]*\}/g, '');
      const hex = body.replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[^0-9a-f]/gi, '');
      if (hex.length < 200) continue;
      const bytes = new Uint8Array(hex.length >> 1);
      for (let k = 0; k < bytes.length; k++) bytes[k] = parseInt(hex.substr(k * 2, 2), 16);
      out.push(new Blob([bytes], { type }));
    }
    return out;
  }

  /* ---------- Bộ soạn thảo bài viết (Quill) ---------- */
  /** Font chọn được — khớp FONT_CLASSES (backend/src/common/text.js) và CSS .prose .ql-font-* ở website */
  const EDITOR_FONTS = [['montserrat', 'Montserrat'], ['barlow', 'Barlow'], ['google-sans', 'Google Sans'], ['be-vietnam-pro', 'Be Vietnam Pro']];
  const svg = (body) => `<svg viewBox="0 0 24 24">${body}</svg>`;
  const st = (d) => `<path class="ql-stroke" d="${d}"/>`;
  const EDITOR_ICONS = {
    bold: svg(st('M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z')),
    italic: svg(st('M14 5h-4M14 19h-4M14.5 5l-5 14')),
    underline: svg(st('M7 4v7a5 5 0 0 0 10 0V4M5 20h14')),
    strike: svg(st('M5 12h14M16.5 7.5C16 5.8 14.3 5 12 5c-2.6 0-4.3 1.2-4.3 3 0 1.4 1 2.3 2.6 3M8 16.5c.5 1.7 2.2 2.5 4.2 2.5 2.7 0 4.3-1.2 4.3-3 0-.7-.2-1.3-.6-1.8')),
    list: {
      ordered: svg(st('M10 6h10M10 12h10M10 18h10') + st('M4 5l1.2-.8V9M3.8 9h2.6M3.8 14.2c.3-.6.9-.9 1.5-.8.8.1 1.2.8.9 1.5L3.8 19h2.8')),
      bullet: svg(st('M10 6h10M10 12h10M10 18h10') + '<circle class="ql-fill" cx="5" cy="6" r="1.4"/><circle class="ql-fill" cx="5" cy="12" r="1.4"/><circle class="ql-fill" cx="5" cy="18" r="1.4"/>'),
    },
    blockquote: svg('<path class="ql-fill" d="M5 17.5 7.4 13H5V7h6v6l-2.4 4.5zm8 0 2.4-4.5H13V7h6v6l-2.4 4.5z"/>'),
    align: {
      '': svg(st('M4 6h16M4 10h10M4 14h16M4 18h10')),
      center: svg(st('M4 6h16M7 10h10M4 14h16M7 18h10')),
      right: svg(st('M4 6h16M10 10h10M4 14h16M10 18h10')),
      justify: svg(st('M4 6h16M4 10h16M4 14h16M4 18h16')),
    },
    indent: {
      '+1': svg(st('M11 6h9M11 10h9M11 14h9M4 18h16M4 8l3 3-3 3')),
      '-1': svg(st('M11 6h9M11 10h9M11 14h9M4 18h16M7 8l-3 3 3 3')),
    },
    color: svg(st('M7 15 12 4l5 11M8.8 11h6.4') + '<rect class="ql-color-label ql-fill" x="4" y="18" width="16" height="3" rx="1"/>'),
    link: svg(st('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1')),
    image: svg(st('M4 5h16v14H4zM4 16l4.5-4.5 4 4 2.5-2.5L20 18') + '<circle class="ql-fill" cx="15.5" cy="9" r="1.6"/>'),
    video: svg(st('M4 6h16v12H4zM8 6v12M16 6v12M4 10h4M4 14h4M16 10h4M16 14h4') + '<path class="ql-fill" d="M10.5 9.5v5l4-2.5z"/>'),
    tablemenu: svg(st('M4 5h16v14H4zM4 10h16M4 14.5h16M9.5 10v9M14.5 10v9')),
    file: svg(st('M3.5 7V5.5a1 1 0 0 1 1-1h4.8l2 2h8.2a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM12 10.5v6M9 13.5h6')),
    undo: svg(st('M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11')),
    redo: svg(st('M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13')),
    clean: svg(st('M6 5h12M12 5l-3.5 14M15 14l5 5M20 14l-5 5')),
  };
  const EDITOR_TITLES = {
    header: 'Kiểu đoạn', font: 'Font chữ', size: 'Cỡ chữ', color: 'Màu chữ', bold: 'Đậm (Ctrl+B)', italic: 'Nghiêng (Ctrl+I)',
    underline: 'Gạch chân (Ctrl+U)', strike: 'Gạch ngang', blockquote: 'Trích dẫn', align: 'Căn lề', link: 'Chèn link (Ctrl+K)',
    image: 'Chèn ảnh từ thư viện', video: 'Nhúng video YouTube / Vimeo', tablemenu: 'Bảng', file: 'Chèn link file từ thư viện',
    undo: 'Hoàn tác (Ctrl+Z)', redo: 'Làm lại (Ctrl+Y)', clean: 'Xoá định dạng',
  };
  const EDITOR_TOOLBAR = [
    [{ header: [false, 2, 3] }, { font: [false, ...EDITOR_FONTS.map(([k]) => k)] }],
    [{ size: ['small', false, 'large', 'huge'] }, { color: [] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ list: 'ordered' }, { list: 'bullet' }, 'blockquote'],
    [{ align: [] }, { indent: '+1' }, { indent: '-1' }],
    ['link', 'image', 'video', 'tablemenu', 'file'],
    ['undo', 'redo', 'clean'],
  ];
  let editorReady = false;
  /** Đăng ký 1 lần: danh sách font + bộ icon (Quill đọc icon lúc dựng thanh công cụ) */
  function setupEditor() {
    if (editorReady) return;
    editorReady = true;
    const Font = window.Quill.import('formats/font');
    Font.whitelist = EDITOR_FONTS.map(([k]) => k);
    window.Quill.register(Font, true);
    const icons = window.Quill.import('ui/icons');
    for (const [k, v] of Object.entries(EDITOR_ICONS)) icons[k] = typeof v === 'object' ? { ...icons[k], ...v } : v;
  }

  /** Menu "Bảng": lưới chọn số dòng × cột để chèn, và các thao tác thêm/xoá khi con trỏ đang trong bảng */
  function openTableMenu(quill, button) {
    const old = document.querySelector('.tbl-pop');
    if (old) { old.remove(); if (old.dataset.owner === 'open') return; }
    const table = quill.getModule('table');
    const inTable = !!table.getTable(quill.getSelection(true))[0];
    const close = () => { pop.remove(); document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', onKey, true); };
    const outside = (e) => { if (!pop.contains(e.target) && !button.contains(e.target)) close(); };
    const onKey = (e) => { if (e.key === 'Escape') { close(); quill.focus(); } };
    const run = (fn) => { close(); quill.focus(); fn(); };
    // Chèn bảng xuống dòng mới ngay dưới đoạn đang đứng (không biến đoạn đang có chữ thành ô đầu tiên của bảng)
    const insert = (rows, cols) => {
      const [line] = quill.getLine(quill.getSelection(true).index);
      if (line && line.length() > 1) {
        const at = quill.getIndex(line) + line.length();
        quill.insertText(at, '\n', 'user');
        quill.setSelection(at, 0, 'silent');
      }
      table.insertTable(rows, cols);
    };
    const hint = h('div', { class: 'tbl-hint' }, inTable ? 'Đang ở trong bảng — không chèn bảng lồng nhau' : 'Chèn bảng');
    const N = 8;
    const cells = [];
    const grid = h('div', { class: `tbl-grid${inTable ? ' off' : ''}`, onmouseleave: () => { if (!inTable) { cells.forEach((c) => c.classList.remove('on')); hint.textContent = 'Chèn bảng'; } } });
    for (let r = 1; r <= N; r++) {
      for (let c = 1; c <= N; c++) {
        const cell = h('button', {
          type: 'button', 'aria-label': `Chèn bảng ${r} dòng, ${c} cột`, disabled: inTable,
          onmouseenter: () => { cells.forEach((x) => x.classList.toggle('on', x.r <= r && x.c <= c)); hint.textContent = `${r} dòng × ${c} cột`; },
          onfocus: () => { cells.forEach((x) => x.classList.toggle('on', x.r <= r && x.c <= c)); hint.textContent = `${r} dòng × ${c} cột`; },
          onclick: () => run(() => insert(r, c)),
        });
        cell.r = r; cell.c = c;
        cells.push(cell);
        grid.append(cell);
      }
    }
    const ACTIONS = [['Thêm dòng phía trên', 'insertRowAbove'], ['Thêm dòng phía dưới', 'insertRowBelow'], ['Thêm cột bên trái', 'insertColumnLeft'],
      ['Thêm cột bên phải', 'insertColumnRight'], ['Xoá dòng', 'deleteRow'], ['Xoá cột', 'deleteColumn'], ['Xoá bảng', 'deleteTable']];
    const pop = h('div', { class: 'tbl-pop', role: 'menu', onmousedown: (e) => e.preventDefault() },
      hint, grid,
      h('div', { class: 'tbl-actions' }, ...ACTIONS.map(([label, fn]) => h('button', {
        type: 'button', class: fn.startsWith('delete') ? 'danger' : '', disabled: !inTable,
        title: inTable ? '' : 'Đặt con trỏ vào một ô của bảng trước', onclick: () => run(() => table[fn]()),
      }, label))));
    pop.dataset.owner = 'open';
    const bar = button.closest('.ql-toolbar');
    bar.append(pop);
    pop.style.left = `${Math.max(0, Math.min(button.offsetLeft, bar.clientWidth - pop.offsetWidth - 4))}px`;
    pop.style.top = `${button.offsetTop + button.offsetHeight + 6}px`;
    document.addEventListener('mousedown', outside, true);
    document.addEventListener('keydown', onKey, true);
  }

  /** Dựng bộ soạn thảo bài viết với thanh công cụ đầy đủ */
  /** Dựng bộ soạn thảo bài viết với thanh công cụ đầy đủ */
  function createPostEditor(editorEl) {
    setupEditor();
    const quill = new window.Quill(editorEl, {
      theme: 'snow',
      placeholder: 'Nội dung bài viết…',
      modules: {
        table: true,
        history: { delay: 600, maxStack: 200, userOnly: true },
        toolbar: {
          container: EDITOR_TOOLBAR,
          handlers: {
            image: () => mediaPicker({ onPick: ([m]) => { const r = quill.getSelection(true); quill.insertEmbed(r.index, 'image', m.url, 'user'); quill.setSelection(r.index + 1, 0, 'user'); } }),
            file: () => mediaPicker({
              imagesOnly: false,
              onPick: ([m]) => {
                const r = quill.getSelection(true);
                if (r.length) { quill.formatText(r.index, r.length, 'link', m.url, 'user'); return; } // đang bôi đen chữ → gắn link vào chữ đó
                const label = m.originalName || 'Tải file';
                quill.insertText(r.index, label, { link: m.url }, 'user');
                quill.setSelection(r.index + label.length, 0, 'user');
              },
            }),
            tablemenu() { openTableMenu(quill, this.container.querySelector('button.ql-tablemenu')); },
            undo: () => quill.history.undo(),
            redo: () => quill.history.redo(),
          },
        },
      },
    });
    const bar = quill.getModule('toolbar').container;
    // Tooltip tiếng Việt cho nút và menu thả xuống (cũng là tên đọc cho trình đọc màn hình)
    for (const el of bar.querySelectorAll('button, .ql-picker')) {
      const key = [...el.classList].find((c) => c.startsWith('ql-') && !['ql-picker', 'ql-color-picker', 'ql-icon-picker', 'ql-active', 'ql-expanded'].includes(c))?.slice(3);
      let title = EDITOR_TITLES[key];
      if (key === 'list') title = el.value === 'ordered' ? 'Danh sách đánh số' : 'Danh sách gạch đầu dòng';
      if (key === 'indent') title = el.value === '+1' ? 'Tăng thụt lề' : 'Giảm thụt lề';
      if (title) { el.title = title; if (el.tagName === 'BUTTON') el.setAttribute('aria-label', title); else el.querySelector('.ql-picker-label')?.setAttribute('aria-label', title); }
    }
    bar.querySelector('button.ql-tablemenu')?.setAttribute('aria-haspopup', 'menu');
    // Hoàn tác / làm lại mờ đi khi không còn bước nào
    const undoBtn = bar.querySelector('button.ql-undo');
    const redoBtn = bar.querySelector('button.ql-redo');
    const syncHistory = () => { undoBtn.disabled = !quill.history.stack.undo.length; redoBtn.disabled = !quill.history.stack.redo.length; };
    quill.on('text-change', () => setTimeout(syncHistory));
    return { quill, syncHistory };
  }

  function attachSmartPaste(quill) {
    quill.root.addEventListener('paste', async (e) => {
      const cd = e.clipboardData;
      if (!cd) return;
      const html = cd.getData('text/html');
      const files = [...cd.files].filter((f) => f.type.startsWith('image/'));
      const needsUpload = /<img[^>]+src\s*=\s*["']?(file:|data:)/i.test(html);
      if (!needsUpload && !(files.length && !html)) return; // nội dung thường: để Quill tự xử lý, giữ định dạng
      e.preventDefault();
      e.stopImmediatePropagation();
      const range = quill.getSelection(true);
      toast('Đang tải ảnh trong nội dung dán lên máy chủ…');
      try {
        if (!html) { // dán ảnh chụp màn hình
          let idx = range.index;
          for (const f of files) { const m = await uploadBlob(f, f.name || 'anh-dan.png'); quill.insertEmbed(idx++, 'image', m.url, 'user'); }
          quill.setSelection(idx, 0, 'user');
          toast(`Đã chèn ${files.length} ảnh`);
          return;
        }
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const rtf = rtfImages(cd.getData('text/rtf') || '');
        let r = 0; let up = 0; let lost = 0;
        for (const img of doc.querySelectorAll('img')) {
          const src = img.getAttribute('src') || '';
          let blob = null;
          if (src.startsWith('data:')) blob = dataUriToBlob(src);
          else if (src.startsWith('file:')) blob = rtf[r++] || null;
          else continue; // ảnh đã có link http(s): giữ nguyên
          if (!blob) { img.remove(); lost++; continue; }
          const ext = blob.type === 'image/jpeg' ? '.jpg' : blob.type === 'image/gif' ? '.gif' : blob.type === 'image/webp' ? '.webp' : '.png';
          const m = await uploadBlob(blob, `anh-dan-${Date.now()}-${up}${ext}`);
          img.setAttribute('src', m.url);
          img.removeAttribute('width'); img.removeAttribute('height'); img.removeAttribute('style');
          up++;
        }
        quill.clipboard.dangerouslyPasteHTML(range.index, doc.body.innerHTML, 'user');
        toast(lost ? `Đã dán nội dung, tải lên ${up} ảnh; ${lost} ảnh không đọc được — hãy chèn lại thủ công` : `Đã dán nội dung và tải lên ${up} ảnh`, !!lost);
      } catch (err) {
        toast(err.message, true);
      }
    }, true);
  }

  /**
   * Tải file lên thư viện theo lô: ≤10 file (giới hạn API) và ≤24MB mỗi lô (Cloud Run nhận tối đa ~32MB/request).
   * Ngoại lệ: 1 file lớn hơn 24MB (tối đa 25MB/file) đi riêng 1 lô — vẫn dưới giới hạn ~32MB của Cloud Run.
   * Mỗi lô là nguyên tử ở máy chủ. Lỗi ở 1 lô: các lô trước đã lưu → gắn vào err.uploaded để nơi gọi vẫn dùng được.
   */
  async function uploadInBatches(files) {
    const MAX_FILES = 10;
    const MAX_BYTES = 24 * 1024 * 1024;
    const batches = [];
    let cur = [];
    let size = 0;
    for (const f of files) {
      if (cur.length && (cur.length >= MAX_FILES || size + f.size > MAX_BYTES)) { batches.push(cur); cur = []; size = 0; }
      cur.push(f);
      size += f.size;
    }
    if (cur.length) batches.push(cur);
    const uploaded = [];
    for (const batch of batches) {
      const fd = new FormData();
      for (const f of batch) fd.append('files', f);
      try {
        uploaded.push(...(await api('/admin/media', { method: 'POST', form: fd })).data);
      } catch (err) {
        err.uploaded = uploaded;
        throw err;
      }
    }
    return uploaded;
  }

  /**
   * Gửi danh sách theo nhóm ≤size, lần lượt; dừng ở nhóm lỗi đầu tiên.
   * Trả { saved: phần tử đã lưu, rest: phần tử chưa lưu (kể cả nhóm lỗi), error }.
   */
  async function saveInChunks(items, size, send) {
    let i = 0;
    while (i < items.length) {
      const part = items.slice(i, i + size);
      try { await send(part); } catch (error) { return { saved: items.slice(0, i), rest: items.slice(i), error }; }
      i += part.length;
    }
    return { saved: items, rest: [], error: null };
  }

  /** Khối tải lên: kéo-thả/chọn file + dán link Google Drive */
  function uploadPanel(onDone) {
    const fileInput = h('input', { type: 'file', multiple: true, class: 'hidden', accept: 'image/*,.pdf,.mp4,.docx,.xlsx,.pptx' });
    const zone = h('div', { class: 'dropzone' },
      h('p', {}, 'Kéo thả file vào đây hoặc ', h('button', { class: 'btn btn-sm', type: 'button', onclick: () => fileInput.click() }, 'Chọn file từ máy')),
      h('p', { class: 'muted' }, 'Ảnh JPG/PNG/WEBP/GIF, PDF, MP4, DOCX/XLSX/PPTX — tối đa 25MB/file. Ảnh được tự động nén (WebP, tối đa 2560px) khi lưu.'));
    async function send(files) {
      if (!files.length) return;
      zone.classList.add('drag');
      try {
        const data = await uploadInBatches(files);
        toast(`Đã tải lên ${data.length} file`);
        onDone(data);
      } catch (e) {
        if (e.uploaded?.length) {
          onDone(e.uploaded);
          toast(`Đã tải lên ${e.uploaded.length}/${files.length} file. Phần còn lại lỗi: ${e.message}`, true);
        } else toast(e.message, true);
      } finally { zone.classList.remove('drag'); }
    }
    fileInput.addEventListener('change', () => send([...fileInput.files]));
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('drag'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag'));
    zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('drag'); send([...e.dataTransfer.files]); });

    const driveInput = h('input', { placeholder: 'Dán link file hoặc thư mục Google Drive (chia sẻ "Bất kỳ ai có đường liên kết")' });
    const driveBtn = h('button', { class: 'btn', type: 'button' }, 'Lấy từ Google Drive');
    const skippedNote = h('div', { class: 'muted', style: 'font-size:13px' });
    driveBtn.addEventListener('click', () => busy(driveBtn, async () => {
      skippedNote.replaceChildren();
      const r = await api('/admin/media/import-drive', { method: 'POST', body: { url: driveInput.value } });
      const { imported, skipped } = r.data;
      toast(`Đã nhập ${imported.length} file từ Drive${skipped.length ? `, bỏ qua ${skipped.length}` : ''}`);
      if (skipped.length) {
        skippedNote.replaceChildren(
          h('div', {}, `Không nhập được ${skipped.length} file:`),
          ...skipped.map((s) => h('div', {}, `• ${s.name} — ${s.reason}`)),
        );
      }
      driveInput.value = '';
      onDone(imported);
    }));
    return h('div', { class: 'grid' }, zone, fileInput, h('div', { class: 'toolbar' }, h('div', { style: 'flex:1' }, driveInput), driveBtn), skippedNote);
  }

  // ================== Trang ==================
  const routes = {
    async ''() {
      const { data } = await api('/admin/dashboard');
      view.replaceChildren(
        h('h1', {}, `Xin chào, ${me.displayName}`),
        h('div', { class: 'grid grid-4' },
          h('div', { class: 'card' }, h('div', { class: 'muted' }, 'Bài viết'), h('div', { class: 'stat' }, data.postTotal)),
          h('div', { class: 'card' }, h('div', { class: 'muted' }, 'Chuyên mục'), h('div', { class: 'stat' }, data.categoryTotal)),
          h('div', { class: 'card' }, h('div', { class: 'muted' }, 'Gấu vàng xuất sắc'), h('div', { class: 'stat' }, data.laureates.total)),
          h('div', { class: 'card' }, h('div', { class: 'muted' }, 'Số năm có dữ liệu'), h('div', { class: 'stat' }, data.laureates.seasons))),
        h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(320px,1fr));margin-top:16px' },
          h('div', { class: 'card' }, h('h3', {}, 'Bài viết cập nhật gần đây'),
            ...data.recentPosts.map((p) => h('p', {}, h('a', { href: `#/posts/${p.id}` }, p.title), ' ', h('span', { class: `badge ${p.status === 'published' ? 'ok' : ''}` }, p.status === 'published' ? 'Đã xuất bản' : 'Nháp')))),
          h('div', { class: 'card' }, h('h3', {}, 'Hoạt động gần đây'),
            ...(data.recentActivity.length ? data.recentActivity.map((a) => h('p', { class: 'muted' }, `${fmtDate(a.createdAt)} · ${a.userName || 'Hệ thống'} · ${a.action} ${a.entity} #${a.entityId || ''}`)) : [h('p', { class: 'muted' }, 'Chưa có hoạt động')]))),
      );
    },

    // ---------- Bài viết ----------
    async posts(arg) {
      if (arg) return postEditor(arg === 'new' ? null : Number(arg));
      const cats = await loadCategories();
      const state = { page: 1, q: '', status: '', categoryId: '' };
      const table = h('div');
      const q = h('input', { placeholder: 'Tìm tiêu đề…', style: 'width:220px' });
      const st = h('select', {}, h('option', { value: '' }, 'Mọi trạng thái'), h('option', { value: 'published' }, 'Đã xuất bản'), h('option', { value: 'draft' }, 'Nháp'));
      const cat = h('select', {}, h('option', { value: '' }, 'Mọi chuyên mục'), ...cats.map((c) => h('option', { value: c.id }, c.name)));
      async function load() {
        const res = await api(`/admin/posts?${qs(state)}`);
        table.replaceChildren(
          h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Tiêu đề'), h('th', {}, 'Chuyên mục'), h('th', {}, 'Trạng thái'), h('th', {}, 'Cập nhật'), h('th', {}, ''))),
            h('tbody', {}, ...res.data.map((p) => h('tr', {},
              h('td', {}, p.thumbnail ? h('img', { class: 'thumb', src: p.thumbnail.url, alt: '' }) : h('div', { class: 'thumb' })),
              h('td', {}, h('a', { href: `#/posts/${p.id}` }, p.title), p.isFeatured ? h('span', { class: 'badge gold', style: 'margin-left:6px' }, 'Nổi bật') : null),
              h('td', {}, p.category?.name || '—'),
              h('td', {}, h('span', { class: `badge ${p.status === 'published' ? 'ok' : ''}` }, p.status === 'published' ? 'Đã xuất bản' : 'Nháp')),
              h('td', {}, fmtDate(p.updatedAt)),
              h('td', { class: 'actions' }, h('button', { class: 'btn btn-sm btn-danger', onclick: async () => {
                if (!confirmBox(`Xoá bài "${p.title}"?`)) return;
                await busy(null, async () => { await api(`/admin/posts/${p.id}`, { method: 'DELETE' }); toast('Đã xoá'); load(); });
              } }, 'Xoá')))))),
          pager(res.meta, (pg) => { state.page = pg; load(); }));
      }
      q.addEventListener('input', () => { clearTimeout(q._t); q._t = setTimeout(() => { state.q = q.value; state.page = 1; load(); }, 300); });
      st.addEventListener('change', () => { state.status = st.value; state.page = 1; load(); });
      cat.addEventListener('change', () => { state.categoryId = cat.value; state.page = 1; load(); });
      view.replaceChildren(h('div', { class: 'toolbar' }, h('h1', {}, 'Bài viết'), h('a', { class: 'btn btn-primary', href: '#/posts/new' }, '+ Viết bài mới')),
        h('div', { class: 'toolbar' }, h('div', { class: 'filters' }, q, st, cat)), table);
      load();
    },

    // ---------- Chuyên mục ----------
    async categories() {
      const cats = await loadCategories(true);
      const nameOf = (id) => cats.find((c) => c.id === id)?.name || '—';
      view.replaceChildren(
        h('div', { class: 'toolbar' }, h('h1', {}, 'Chuyên mục'), h('button', { class: 'btn btn-primary', onclick: () => categoryForm() }, '+ Thêm chuyên mục')),
        h('p', { class: 'muted' }, 'Chuyên mục hiển thị trên trang chủ theo thứ tự. Slug chuyên mục là phần đầu đường dẫn bài viết: /<slug chuyên mục>/<slug bài>. "Câu chuyện" hiển thị dạng tạp chí; video văn nghệ quản lý ở mục Văn nghệ.'),
        h('table', {}, h('thead', {}, h('tr', {}, ...['Tên', 'Slug', 'Chuyên mục cha', 'Kiểu', 'Bài', 'Hiển thị', 'Thứ tự', ''].map((t) => h('th', {}, t)))),
          h('tbody', {}, ...cats.map((c) => h('tr', {},
            h('td', {}, h('strong', {}, c.name)), h('td', {}, c.slug), h('td', {}, c.parentId ? nameOf(c.parentId) : '—'),
            h('td', {}, { news: 'Tin tức', video: 'Video', story: 'Câu chuyện' }[c.layout]), h('td', {}, c.postCount),
            h('td', {}, c.isVisible ? h('span', { class: 'badge ok' }, 'Hiện') : h('span', { class: 'badge' }, 'Ẩn'), c.showOnHome ? h('span', { class: 'badge gold', style: 'margin-left:4px' }, 'Trang chủ') : null),
            h('td', {}, c.sortOrder),
            h('td', { class: 'actions' },
              h('button', { class: 'btn btn-sm', onclick: () => categoryForm(c) }, 'Sửa'), ' ',
              h('button', { class: 'btn btn-sm btn-danger', onclick: async () => {
                if (!confirmBox(`Xoá chuyên mục "${c.name}"?`)) return;
                await busy(null, async () => { await api(`/admin/categories/${c.id}`, { method: 'DELETE' }); toast('Đã xoá'); routes.categories(); });
              } }, 'Xoá')))))));
      function categoryForm(c = {}) {
        const form = h('form', { class: 'form' },
          h('h2', {}, c.id ? 'Sửa chuyên mục' : 'Thêm chuyên mục'),
          h('div', { class: 'form-row' },
            h('label', {}, 'Tên chuyên mục', h('input', { name: 'name', value: c.name || '', required: true, maxlength: 120 })),
            h('label', {}, 'Slug', h('span', { class: 'hint' }, 'Để trống sẽ tự tạo từ tên'), h('input', { name: 'slug', value: c.slug || '' }))),
          h('label', {}, 'Mô tả', h('input', { name: 'description', value: c.description || '', maxlength: 500 })),
          h('div', { class: 'form-row' },
            h('label', {}, 'Chuyên mục cha', h('select', { name: 'parentId' }, h('option', { value: '' }, '— Không —'),
              ...cats.filter((x) => x.id !== c.id && !x.parentId).map((x) => h('option', { value: x.id, selected: x.id === c.parentId }, x.name)))),
            h('label', {}, 'Kiểu hiển thị', h('select', { name: 'layout' }, ...[['news', 'Tin tức'], ['video', 'Video / Văn nghệ'], ['story', 'Câu chuyện']].map(([v, t]) => h('option', { value: v, selected: v === (c.layout || 'news') }, t)))),
            h('label', {}, 'Thứ tự', h('input', { name: 'sortOrder', type: 'number', value: c.sortOrder ?? cats.length + 1 }))),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'isVisible', checked: c.id ? c.isVisible : true }), 'Hiển thị trên website'),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'showOnHome', checked: c.id ? c.showOnHome : true }), 'Hiện khối chuyên mục trên trang chủ'),
          h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: closeModal }, 'Huỷ'), h('button', { class: 'btn btn-primary', type: 'submit' }, 'Lưu')));
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          busy(e.submitter, async () => {
            const body = formData(form);
            body.parentId = body.parentId ? Number(body.parentId) : null;
            await api(c.id ? `/admin/categories/${c.id}` : '/admin/categories', { method: c.id ? 'PUT' : 'POST', body });
            closeModal(); toast('Đã lưu chuyên mục'); routes.categories();
          });
        });
        openModal(form);
      }
    },

    // ---------- Thư viện file ----------
    async media() {
      const grid = h('div', { class: 'media-grid' });
      const state = { page: 1, q: '', type: '' };
      const q = h('input', { placeholder: 'Tìm theo tên…', style: 'width:220px' });
      const type = h('select', {}, h('option', { value: '' }, 'Tất cả'), h('option', { value: 'image' }, 'Ảnh'), h('option', { value: 'file' }, 'Tài liệu / video'));
      const pagerBox = h('div');
      async function load() {
        const res = await api(`/admin/media?${qs({ ...state, limit: 36 })}`);
        grid.replaceChildren(...res.data.map((m) => h('div', { class: 'media-item' },
          h('a', { href: m.url, target: '_blank', rel: 'noopener' }, mediaThumb(m)),
          h('div', { class: 'meta', title: m.originalName }, m.originalName),
          h('div', { class: 'meta muted' }, `${fmtSize(m.sizeBytes)}${m.width ? ` · ${m.width}×${m.height}` : ''}${m.source === 'gdrive' ? ' · Drive' : ''}`),
          h('div', { class: 'meta' },
            h('button', { class: 'btn btn-sm', onclick: () => { navigator.clipboard?.writeText(m.url); toast('Đã sao chép link'); } }, 'Copy link'), ' ',
            h('button', { class: 'btn btn-sm btn-danger', onclick: async () => {
              if (!confirmBox(`Xoá file "${m.originalName}"?`)) return;
              await busy(null, async () => { await api(`/admin/media/${m.id}`, { method: 'DELETE' }); toast('Đã xoá'); load(); });
            } }, 'Xoá')))));
        pagerBox.replaceChildren(pager(res.meta, (pg) => { state.page = pg; load(); }));
      }
      q.addEventListener('input', () => { clearTimeout(q._t); q._t = setTimeout(() => { state.q = q.value; state.page = 1; load(); }, 300); });
      type.addEventListener('change', () => { state.type = type.value; state.page = 1; load(); });
      view.replaceChildren(h('h1', {}, 'Thư viện file'), uploadPanel(() => load()),
        h('div', { class: 'toolbar', style: 'margin-top:16px' }, h('div', { class: 'filters' }, q, type)), grid, pagerBox);
      load();
    },

    // ---------- Người đạt giải ----------
    async laureates() {
      const [awards, years] = await Promise.all([loadAwards(true), api('/admin/laureates/years')]);
      const state = { page: 1, year: '', awardId: '', q: '' };
      const yearSel = h('select', {}, h('option', { value: '' }, 'Mọi năm'), ...years.data.map((y) => h('option', { value: y.year }, `${y.year} (${y.total})`)));
      const awardSel = h('select', {}, h('option', { value: '' }, 'Mọi giải'), ...awards.map((a) => h('option', { value: a.id }, a.name)));
      const q = h('input', { placeholder: 'Tìm tên, đơn vị…', style: 'width:220px' });
      const box = h('div');
      async function load() {
        const res = await api(`/admin/laureates?${qs(state)}`);
        box.replaceChildren(
          h('table', {}, h('thead', {}, h('tr', {}, ...['Ảnh', 'Năm', 'Họ tên', 'Giải', 'Chức danh / Đơn vị', ''].map((t) => h('th', {}, t)))),
            h('tbody', {}, ...res.data.map((l) => h('tr', {},
              h('td', {}, l.photoUrl ? h('img', { class: 'thumb thumb-sq', src: l.photoUrl, alt: '' }) : h('span', { class: 'muted' }, '—')),
              h('td', {}, l.year), h('td', {}, h('strong', {}, l.fullName)), h('td', {}, h('span', { class: 'badge gold' }, l.award.name)),
              h('td', {}, [l.position, l.unit].filter(Boolean).join(' · ')),
              h('td', { class: 'actions' }, h('button', { class: 'btn btn-sm', onclick: () => laureateForm(l) }, 'Sửa'), ' ',
                h('button', { class: 'btn btn-sm btn-danger', onclick: async () => {
                  if (!confirmBox(`Xoá "${l.fullName}" khỏi danh sách ${l.year}?`)) return;
                  await busy(null, async () => { await api(`/admin/laureates/${l.id}`, { method: 'DELETE' }); toast('Đã xoá'); load(); });
                } }, 'Xoá')))))),
          pager(res.meta, (pg) => { state.page = pg; load(); }));
      }
      yearSel.addEventListener('change', () => { state.year = yearSel.value; state.page = 1; load(); });
      awardSel.addEventListener('change', () => { state.awardId = awardSel.value; state.page = 1; load(); });
      q.addEventListener('input', () => { clearTimeout(q._t); q._t = setTimeout(() => { state.q = q.value; state.page = 1; load(); }, 300); });
      function laureateForm(l = {}) {
        let photo = l.photoMediaId ? { id: l.photoMediaId, url: l.photoUrl, originalName: l.fullName } : null;
        const preview = imageField({ get: () => photo, set: (m) => { photo = m; }, preset: RATIOS.portrait, emptyText: 'Chưa có ảnh', previewStyle: 'width:120px;max-height:none;aspect-ratio:3/4' });
        const form = h('form', { class: 'form' },
          h('h2', {}, l.id ? 'Sửa người đạt giải' : 'Thêm người đạt giải'),
          h('div', { class: 'form-row' },
            h('label', {}, 'Năm', h('input', { name: 'year', type: 'number', min: 2000, max: 2100, value: l.year || new Date().getFullYear(), required: true })),
            h('label', {}, 'Giải thưởng', h('select', { name: 'awardId', required: true }, ...awards.map((a) => h('option', { value: a.id, selected: a.id === l.award?.id }, a.name)))),
            h('label', {}, 'Thứ tự', h('input', { name: 'sortOrder', type: 'number', value: l.sortOrder ?? 0 }))),
          h('label', {}, 'Họ và tên', h('input', { name: 'fullName', value: l.fullName || '', required: true, maxlength: 160 })),
          h('div', { class: 'form-row' },
            h('label', {}, 'Chức danh', h('input', { name: 'position', value: l.position || '', maxlength: 300 })),
            h('label', {}, 'Đơn vị công tác', h('input', { name: 'unit', value: l.unit || '', maxlength: 300 }))),
          h('label', {}, 'Câu nói / cảm nghĩ (không bắt buộc)', h('textarea', { name: 'quote', rows: 2, maxlength: 500 }, l.quote || '')),
          h('label', {}, 'Ảnh chân dung', preview),
          h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: closeModal }, 'Huỷ'), h('button', { class: 'btn btn-primary', type: 'submit' }, 'Lưu')));
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          busy(e.submitter, async () => {
            const body = { ...formData(form), photoMediaId: photo ? photo.id : null };
            await api(l.id ? `/admin/laureates/${l.id}` : '/admin/laureates', { method: l.id ? 'PUT' : 'POST', body });
            closeModal(); toast('Đã lưu'); load();
          });
        });
        openModal(form);
      }
      view.replaceChildren(h('div', { class: 'toolbar' }, h('h1', {}, 'Người đạt giải'), h('button', { class: 'btn btn-primary', onclick: () => laureateForm() }, '+ Thêm người đạt giải')),
        h('div', { class: 'toolbar' }, h('div', { class: 'filters' }, yearSel, awardSel, q)), box);
      load();
    },

    // ---------- Hạng mục giải ----------
    async awards() {
      const awards = await loadAwards(true);
      function awardForm(a = {}) {
        let icon = a.iconMediaId ? { id: a.iconMediaId, url: a.iconUrl } : null;
        const preview = h('div', { class: 'picker-preview' });
        const render = () => preview.replaceChildren(icon ? h('img', { src: icon.url, alt: '', style: 'max-width:90px' }) : h('span', { class: 'muted' }, 'Chưa có'),
          h('button', { class: 'btn btn-sm', type: 'button', onclick: () => mediaPicker({ onPick: ([m]) => { icon = m; render(); } }) }, 'Chọn biểu tượng'));
        render();
        const form = h('form', { class: 'form' }, h('h2', {}, a.id ? 'Sửa hạng mục' : 'Thêm hạng mục'),
          h('div', { class: 'form-row' }, h('label', {}, 'Tên giải', h('input', { name: 'name', value: a.name || '', required: true })), h('label', {}, 'Thứ tự', h('input', { name: 'sortOrder', type: 'number', value: a.sortOrder ?? awards.length + 1 }))),
          h('label', {}, 'Mô tả ý nghĩa', h('textarea', { name: 'description', rows: 3, maxlength: 600 }, a.description || '')),
          h('label', {}, 'Biểu tượng', preview),
          h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: closeModal }, 'Huỷ'), h('button', { class: 'btn btn-primary', type: 'submit' }, 'Lưu')));
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          busy(e.submitter, async () => {
            await api(a.id ? `/admin/awards/${a.id}` : '/admin/awards', { method: a.id ? 'PUT' : 'POST', body: { ...formData(form), slug: a.slug || '', iconMediaId: icon ? icon.id : null } });
            closeModal(); toast('Đã lưu'); routes.awards();
          });
        });
        openModal(form);
      }
      view.replaceChildren(h('div', { class: 'toolbar' }, h('h1', {}, 'Hạng mục giải thưởng'), h('button', { class: 'btn btn-primary', onclick: () => awardForm() }, '+ Thêm hạng mục')),
        h('table', {}, h('thead', {}, h('tr', {}, ...['', 'Tên giải', 'Mô tả', 'Gấu vàng xuất sắc', 'Thứ tự', ''].map((t) => h('th', {}, t)))),
          h('tbody', {}, ...awards.map((a) => h('tr', {},
            h('td', {}, a.iconUrl ? h('img', { class: 'thumb thumb-sq', src: a.iconUrl, alt: '' }) : ''),
            h('td', {}, h('strong', {}, a.name)), h('td', { class: 'muted' }, a.description || '—'), h('td', {}, a.laureateCount), h('td', {}, a.sortOrder),
            h('td', { class: 'actions' }, h('button', { class: 'btn btn-sm', onclick: () => awardForm(a) }, 'Sửa'), ' ',
              h('button', { class: 'btn btn-sm btn-danger', onclick: async () => {
                if (!confirmBox(`Xoá hạng mục "${a.name}"?`)) return;
                await busy(null, async () => { await api(`/admin/awards/${a.id}`, { method: 'DELETE' }); toast('Đã xoá'); routes.awards(); });
              } }, 'Xoá')))))));
    },

    // ---------- Album ảnh theo năm ----------
    async gallery() {
      const { data } = await api('/admin/gallery');
      const years = [...new Set(data.map((g) => g.year).filter(Boolean))].sort((a, b) => b - a);
      const noYear = data.filter((g) => !g.year);

      /** Bước 2: nhập chú thích cho từng ảnh rồi lưu vào album */
      function captionStep(year, items) {
        const ALBUM_BATCH = 100; // API nhận tối đa 100 ảnh/lần; mỗi lần là nguyên tử
        let rows = items.map((m) => ({ m, input: h('input', { placeholder: 'Chú thích (không bắt buộc)', maxlength: 300, value: m.altText || '' }) }));
        const total = rows.length;
        let savedTotal = 0;
        const save = h('button', { class: 'btn btn-primary', type: 'button' }, `Lưu ${total} ảnh vào album ${year}`);
        save.addEventListener('click', () => busy(save, async () => {
          const { saved, rest, error } = await saveInChunks(rows, ALBUM_BATCH, (part) => api('/admin/gallery/batch', {
            method: 'POST', body: { year, items: part.map((r) => ({ mediaId: r.m.id, caption: r.input.value.trim() || null })) },
          }));
          saved.forEach((r) => r.input.closest('.cap-row')?.remove());
          savedTotal += saved.length;
          rows = rest; // nhóm đã lưu bỏ khỏi danh sách → bấm lưu lại không bị trùng ảnh
          if (error) {
            save.textContent = `Lưu tiếp ${rows.length} ảnh còn lại`;
            toast(savedTotal ? `Đã lưu ${savedTotal}/${total} ảnh vào album. Phần còn lại lỗi: ${error.message}` : error.message, true);
            return;
          }
          closeAllModals(); toast(`Đã thêm ${savedTotal} ảnh vào album ${year}`); routes.gallery();
        }));
        openModal(h('div', {}, h('h2', {}, `Album ${year} — chú thích ảnh`),
          h('p', { class: 'muted' }, 'Chú thích hiện trên lớp nền xanh navy, chữ trắng nghiêng khi xem ảnh trên website. Có thể để trống.'),
          h('div', { class: 'cap-list' }, ...rows.map((r) => h('div', { class: 'cap-row' }, h('img', { src: r.m.url, alt: '' }), r.input))),
          h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: closeModal }, 'Huỷ'), save)));
      }

      /** Bước 1: tải ảnh lên (hoặc chọn trong thư viện) cho album của 1 năm */
      function addToAlbum(presetYear) {
        const yearInput = h('input', { type: 'number', min: 2000, max: 2100, value: presetYear || new Date().getFullYear(), style: 'width:120px' });
        const getYear = () => { const y = Number(yearInput.value); if (!(y >= 2000 && y <= 2100)) { toast('Năm không hợp lệ', true); return null; } return y; };
        const fileInput = h('input', { type: 'file', multiple: true, accept: 'image/*', class: 'hidden' });
        const zone = h('div', { class: 'dropzone' }, h('p', {}, 'Kéo thả ảnh vào đây hoặc ', h('button', { class: 'btn btn-sm', type: 'button', onclick: () => fileInput.click() }, 'Chọn ảnh từ máy')),
          h('p', { class: 'muted' }, 'JPG/PNG/WEBP, tối đa 25MB/ảnh, chọn bao nhiêu ảnh cũng được (hệ thống tự chia lô)'));
        async function send(files) {
          const y = getYear(); if (!y || !files.length) return;
          zone.classList.add('drag');
          try {
            const uploaded = await uploadInBatches(files);
            captionStep(y, uploaded.filter((m) => m.mimeType.startsWith('image/')));
          } catch (e) {
            // Lô sau lỗi: vẫn cho dùng các ảnh đã tải xong (không phải tải lại), báo rõ số lượng
            const ok = (e.uploaded || []).filter((m) => m.mimeType.startsWith('image/'));
            if (ok.length) {
              toast(`Đã tải lên ${ok.length}/${files.length} ảnh. Phần còn lại lỗi: ${e.message}. Có thể lưu phần đã tải rồi chọn lại ảnh lỗi.`, true);
              captionStep(y, ok);
            } else toast(e.message, true);
          } finally { zone.classList.remove('drag'); }
        }
        fileInput.addEventListener('change', () => send([...fileInput.files]));
        zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('drag'); });
        zone.addEventListener('dragleave', () => zone.classList.remove('drag'));
        zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('drag'); send([...e.dataTransfer.files]); });
        openModal(h('div', {}, h('h2', {}, 'Thêm ảnh vào album'),
          h('label', {}, 'Năm của album ', yearInput), h('div', { style: 'height:10px' }), zone, fileInput,
          h('div', { class: 'modal-actions' },
            h('button', { class: 'btn', type: 'button', onclick: () => { const y = getYear(); if (y) mediaPicker({ multiple: true, onPick: (items) => items.length && captionStep(y, items) }); } }, 'Chọn ảnh có sẵn trong thư viện'),
            h('button', { class: 'btn', type: 'button', onclick: closeModal }, 'Đóng'))));
      }

      function editItem(g) {
        const form = h('form', { class: 'form' }, h('h2', {}, 'Sửa ảnh'), h('img', { src: g.url, alt: '', style: 'max-height:240px;object-fit:contain;width:100%' }),
          h('div', { class: 'form-row' }, h('label', {}, 'Năm (album)', h('input', { name: 'year', type: 'number', value: g.year || '' })), h('label', {}, 'Thứ tự trong album', h('input', { name: 'sortOrder', type: 'number', value: g.sortOrder }))),
          h('label', {}, 'Chú thích', h('span', { class: 'hint' }, 'Hiện trên lớp nền navy, chữ trắng nghiêng'), h('input', { name: 'caption', value: g.caption || '', maxlength: 300 })),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'isVisible', checked: g.isVisible }), 'Hiển thị trên website'),
          h('div', { class: 'modal-actions' },
            h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => { if (!confirmBox('Gỡ ảnh khỏi album? (file vẫn còn trong Thư viện file)')) return; await api(`/admin/gallery/${g.id}`, { method: 'DELETE' }); closeModal(); routes.gallery(); } }, 'Gỡ khỏi album'),
            h('button', { class: 'btn', type: 'button', onclick: closeModal }, 'Huỷ'), h('button', { class: 'btn btn-primary', type: 'submit' }, 'Lưu')));
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          busy(e.submitter, async () => {
            const b = formData(form);
            await api(`/admin/gallery/${g.id}`, { method: 'PUT', body: { ...b, year: b.year ? Number(b.year) : null, mediaId: g.mediaId } });
            closeModal(); toast('Đã lưu'); routes.gallery();
          });
        });
        openModal(form);
      }

      const album = (title, year, items) => h('section', { class: 'album' },
        h('div', { class: 'album-head' }, h('h3', {}, title), h('span', { class: 'muted' }, `${items.length} ảnh`), h('span', { style: 'flex:1' }),
          year ? h('button', { class: 'btn btn-sm', onclick: () => addToAlbum(year) }, '+ Thêm ảnh vào album này') : null),
        h('div', { class: 'media-grid' }, ...items.map((g) => h('div', { class: 'media-item selectable', onclick: () => editItem(g) },
          h('img', { src: g.url, alt: '' }), h('div', { class: 'meta', title: g.caption || '' }, g.caption || h('span', { class: 'muted' }, 'Chưa có chú thích')),
          g.isVisible ? null : h('div', { class: 'meta muted' }, 'Đang ẩn')))));

      fill(view,
        h('div', { class: 'toolbar' }, h('h1', {}, 'Album ảnh Gấu vàng theo năm'), h('button', { class: 'btn btn-primary', onclick: () => addToAlbum() }, '+ Tạo / thêm ảnh vào album')),
        h('p', { class: 'muted' }, 'Mỗi năm là một album. Trên website, bấm vào album sẽ mở trình chiếu ảnh (phóng to, thu nhỏ, chuyển ảnh, tự chạy).'),
        ...years.map((y) => album(`Album ${y}`, y, data.filter((g) => g.year === y))),
        noYear.length ? album('Ảnh chưa gán năm (không hiện trên website)', null, noYear) : null,
        data.length ? null : h('p', { class: 'muted' }, 'Chưa có album nào.'));
    },

    // ---------- Địa điểm tổ chức & banner ----------
    async locations() {
      const { data } = await api('/admin/locations');
      const toLocal = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
      function locationForm(l = {}) {
        let banner = l.bannerMediaId ? { id: l.bannerMediaId, url: l.bannerUrl } : null;
        const preview = h('div', { class: 'picker-preview' });
        const render = () => fill(preview, banner ? h('img', { src: banner.url, alt: '', style: 'max-width:260px' }) : h('span', { class: 'muted' }, 'Dùng nền sân khấu key visual chung'),
          h('button', { class: 'btn btn-sm', type: 'button', onclick: () => mediaPicker({ onPick: ([m]) => { banner = m; render(); } }) }, banner ? 'Đổi ảnh' : 'Chọn ảnh nền riêng'),
          banner ? h('button', { class: 'btn btn-sm btn-danger', type: 'button', onclick: () => { banner = null; render(); } }, 'Bỏ') : null);
        render();
        const form = h('form', { class: 'form' }, h('h2', {}, l.id ? 'Sửa địa điểm' : 'Thêm địa điểm'),
          h('div', { class: 'form-row' },
            h('label', {}, 'Tên địa điểm (hiện trên banner)', h('input', { name: 'name', value: l.name || '', required: true, maxlength: 120, placeholder: 'Hà Nội' })),
            h('label', {}, 'Ngày giờ tổ chức', h('span', { class: 'hint' }, 'Đồng hồ đếm ngược chạy tới thời điểm này'), h('input', { name: 'eventAt', type: 'datetime-local', value: l.eventAt ? toLocal(l.eventAt) : '', required: true }))),
          h('div', { class: 'form-row' },
            h('label', {}, 'Nơi tổ chức', h('span', { class: 'hint' }, 'Tên hội trường, nhà hát…'), h('input', { name: 'venue', value: l.venue || '', maxlength: 255, placeholder: 'Nhà hát Quân đội' })),
            h('label', {}, 'Địa chỉ tổ chức', h('span', { class: 'hint' }, 'Hiện dưới tên địa điểm ở thanh đếm ngược'), h('input', { name: 'address', value: l.address || '', maxlength: 255, placeholder: '130 đường Hồ Tùng Mậu, Phú Diễn, Hà Nội' }))),
          h('label', {}, 'Thứ tự slide', h('input', { name: 'sortOrder', type: 'number', value: l.sortOrder ?? data.length + 1, style: 'max-width:140px' })),
          h('label', {}, 'Ảnh nền banner', h('span', { class: 'hint' }, 'Không bắt buộc. Nên dùng ảnh ngang 2560×1589 px (tỉ lệ key visual). Chữ, khiên và slogan vẫn giữ nguyên trên mọi slide.'), preview),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'isVisible', checked: l.id ? l.isVisible : true }), 'Hiện slide này trên website'),
          h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: closeModal }, 'Huỷ'), h('button', { class: 'btn btn-primary', type: 'submit' }, 'Lưu')));
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          busy(e.submitter, async () => {
            const b = formData(form);
            await api(l.id ? `/admin/locations/${l.id}` : '/admin/locations', { method: l.id ? 'PUT' : 'POST', body: { ...b, eventAt: new Date(b.eventAt).toISOString(), bannerMediaId: banner ? banner.id : null } });
            closeModal(); toast('Đã lưu — website cập nhật sau tối đa 1 phút'); routes.locations();
          });
        });
        openModal(form);
      }
      view.replaceChildren(
        h('div', { class: 'toolbar' }, h('h1', {}, 'Địa điểm tổ chức & banner'), h('button', { class: 'btn btn-primary', onclick: () => locationForm() }, '+ Thêm địa điểm')),
        h('p', { class: 'muted' }, 'Mỗi địa điểm là một slide của banner chính trang chủ. Các slide giống hệt nhau, chỉ khác địa điểm, ngày tổ chức và đồng hồ đếm ngược.'),
        h('table', {}, h('thead', {}, h('tr', {}, ...['Ảnh nền', 'Địa điểm', 'Ngày giờ tổ chức', 'Thứ tự', 'Hiển thị', ''].map((t) => h('th', {}, t)))),
          h('tbody', {}, ...data.map((l) => h('tr', { class: 'loc-row' },
            h('td', {}, l.bannerUrl ? h('img', { src: l.bannerUrl, alt: '' }) : h('span', { class: 'muted' }, 'Nền chung')),
            h('td', {}, h('strong', {}, l.name), l.venue || l.address ? h('div', { class: 'muted' }, [l.venue, l.address].filter(Boolean).join(' – ')) : null),
            h('td', {}, fmtDate(l.eventAt)), h('td', {}, l.sortOrder),
            h('td', {}, l.isVisible ? h('span', { class: 'badge ok' }, 'Hiện') : h('span', { class: 'badge' }, 'Ẩn')),
            h('td', { class: 'actions' }, h('button', { class: 'btn btn-sm', onclick: () => locationForm(l) }, 'Sửa'), ' ',
              h('button', { class: 'btn btn-sm btn-danger', onclick: async () => {
                if (!confirmBox(`Xoá địa điểm "${l.name}"?`)) return;
                await busy(null, async () => { await api(`/admin/locations/${l.id}`, { method: 'DELETE' }); toast('Đã xoá'); routes.locations(); });
              } }, 'Xoá')))))));
    },

    // ---------- Văn nghệ ----------
    async performances() {
      const { data } = await api('/admin/performances');
      function perfForm(v = {}) {
        let thumb = v.thumbnailMediaId ? { id: v.thumbnailMediaId, url: v.thumbnailUrl, originalName: v.title } : null;
        const thumbField = imageField({ get: () => thumb, set: (m) => { thumb = m; }, preset: RATIOS.video, emptyText: v.id && v.thumbnailUrl ? 'Đang dùng ảnh của YouTube/Vimeo' : 'Để trống = tự lấy ảnh từ YouTube/Vimeo', previewStyle: 'aspect-ratio:16/9;max-height:none;max-width:260px' });
        const form = h('form', { class: 'form' }, h('h2', {}, v.id ? 'Sửa tiết mục' : 'Thêm tiết mục văn nghệ'),
          h('label', {}, 'Link video', h('span', { class: 'hint' }, 'YouTube hoặc Vimeo, ví dụ https://youtu.be/… hoặc https://vimeo.com/…'), h('input', { name: 'videoUrl', value: v.videoUrl || '', required: true, maxlength: 500 })),
          h('label', {}, 'Tên tiết mục', h('span', { class: 'hint' }, 'Để trống sẽ lấy tên video'), h('input', { name: 'title', value: v.title || '', maxlength: 255 })),
          h('div', { class: 'form-row' },
            h('label', {}, 'Năm (không bắt buộc)', h('input', { name: 'year', type: 'number', min: 2000, max: 2100, value: v.year || '' })),
            h('label', {}, 'Thứ tự', h('input', { name: 'sortOrder', type: 'number', value: v.sortOrder ?? data.length + 1 }))),
          h('label', {}, 'Ảnh thumbnail', thumbField),
          v.id && !v.thumbnailMediaId && v.thumbnailUrl ? h('img', { src: v.thumbnailUrl, alt: '', style: 'width:220px;aspect-ratio:16/9;object-fit:cover;border-radius:8px' }) : null,
          h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'isVisible', checked: v.id ? v.isVisible : true }), 'Hiển thị trên website'),
          h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: closeModal }, 'Huỷ'), h('button', { class: 'btn btn-primary', type: 'submit' }, 'Lưu')));
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          busy(e.submitter, async () => {
            const b = formData(form);
            await api(v.id ? `/admin/performances/${v.id}` : '/admin/performances', { method: v.id ? 'PUT' : 'POST', body: { ...b, thumbnailMediaId: thumb ? thumb.id : null } });
            closeModal(); toast('Đã lưu tiết mục'); routes.performances();
          });
        });
        openModal(form);
      }
      view.replaceChildren(
        h('div', { class: 'toolbar' }, h('h1', {}, 'Văn nghệ Gấu vàng'), h('button', { class: 'btn btn-primary', onclick: () => perfForm() }, '+ Thêm tiết mục')),
        h('p', { class: 'muted' }, 'Phần chữ giới thiệu bên trái sửa ở Cài đặt website → Văn nghệ.'),
        h('table', {}, h('thead', {}, h('tr', {}, ...['Ảnh', 'Tiết mục', 'Nguồn', 'Năm', 'Thứ tự', 'Hiển thị', ''].map((t) => h('th', {}, t)))),
          h('tbody', {}, ...data.map((v) => h('tr', { class: 'loc-row' },
            h('td', {}, v.thumbnailUrl ? h('img', { src: v.thumbnailUrl, alt: '' }) : ''),
            h('td', {}, h('a', { href: v.watchUrl, target: '_blank', rel: 'noopener' }, v.title)),
            h('td', {}, v.provider === 'youtube' ? 'YouTube' : 'Vimeo'), h('td', {}, v.year || '—'), h('td', {}, v.sortOrder),
            h('td', {}, v.isVisible ? h('span', { class: 'badge ok' }, 'Hiện') : h('span', { class: 'badge' }, 'Ẩn')),
            h('td', { class: 'actions' }, h('button', { class: 'btn btn-sm', onclick: () => perfForm(v) }, 'Sửa'), ' ',
              h('button', { class: 'btn btn-sm btn-danger', onclick: async () => {
                if (!confirmBox(`Xoá tiết mục "${v.title}"?`)) return;
                await busy(null, async () => { await api(`/admin/performances/${v.id}`, { method: 'DELETE' }); toast('Đã xoá'); routes.performances(); });
              } }, 'Xoá')))))));
    },

    // ---------- Cài đặt ----------
    async settings() {
      const { data } = await api('/admin/settings');
      const field = (name, label, hint, type = 'input') => h('label', {}, label, hint ? h('span', { class: 'hint' }, hint) : null,
        type === 'textarea' ? h('textarea', { name, rows: 4 }, data[name] || '') : h('input', { name, value: data[name] || '', type: type === 'datetime' ? 'datetime-local' : 'text' }));
      const isAdmin = me.role === 'admin';
      const form = h('form', { class: 'form card' },
        h('h3', {}, 'Head banner'),
        h('p', { class: 'muted' }, 'Địa điểm, ngày giờ tổ chức và đồng hồ đếm ngược của từng slide sửa ở mục ', h('a', { href: '#/locations' }, 'Địa điểm & banner'), '.'),
        h('h3', {}, 'Về giải thưởng'),
        field('about_text', 'Giới thiệu', null, 'textarea'),
        h('div', { class: 'form-row' },
          field('honor_total', 'Tổng số Gấu vàng xuất sắc', 'Để trống = tự đếm theo danh sách người đạt giải'),
          field('honor_since', 'Vinh danh từ năm')),
        h('h3', {}, 'Dòng mô tả dưới tiêu đề các khối'),
        field('news_intro', 'Tin tức Gấu vàng'),
        field('wall_intro', 'Bức tường vinh danh', '{total} = tổng số Gấu vàng, {since} = năm bắt đầu (lấy từ mục Về giải thưởng)'),
        field('gallery_intro', 'Hình ảnh Gấu vàng qua các năm'),
        h('h3', {}, 'Danh sách Gấu vàng qua các năm'),
        field('laureates_title', 'Tiêu đề khối'),
        field('laureates_intro', 'Dòng mô tả dưới tiêu đề'),
        field('laureates_empty', 'Thông báo khi năm chưa có dữ liệu', 'Hiện khi bấm vào năm chưa có danh sách (VD: 2011, 2015)'),
        h('h3', {}, 'Văn nghệ'),
        field('perf_title', 'Tiêu đề khối'),
        field('perf_intro', 'Đoạn giới thiệu', 'Xuống dòng 2 lần để tách đoạn', 'textarea'),
        h('h3', {}, 'Liên hệ'),
        h('div', { class: 'form-row' }, field('contact_name', 'Người liên hệ'), field('contact_title', 'Chức danh')),
        h('div', { class: 'form-row' }, field('contact_email', 'Hòm thư góp ý'), field('contact_phone', 'Điện thoại')),
        field('contact_note', 'Lời nhắn'),
        isAdmin ? h('div', {}, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Lưu cài đặt')) : h('p', { class: 'muted' }, 'Chỉ quản trị viên được sửa cài đặt.'));
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        busy(e.submitter, async () => {
          const body = formData(form);
          await api('/admin/settings', { method: 'PUT', body });
          toast('Đã lưu cài đặt — website cập nhật sau tối đa 1 phút');
        });
      });
      view.replaceChildren(h('h1', {}, 'Cài đặt website'), form);
    },

    // ---------- Tài khoản ----------
    async users() {
      const { data } = await api('/admin/users');
      function userForm(u = {}) {
        const form = h('form', { class: 'form' }, h('h2', {}, u.id ? 'Sửa tài khoản' : 'Thêm tài khoản'),
          u.id ? h('p', { class: 'muted' }, u.email) : h('label', {}, 'Email', h('input', { name: 'email', type: 'email', required: true })),
          h('label', {}, 'Tên hiển thị', h('input', { name: 'displayName', value: u.displayName || '', required: true })),
          h('label', {}, 'Vai trò', h('select', { name: 'role' }, h('option', { value: 'editor', selected: u.role !== 'admin' }, 'Biên tập viên — quản lý nội dung'), h('option', { value: 'admin', selected: u.role === 'admin' }, 'Quản trị viên — toàn quyền'))),
          h('label', {}, u.id ? 'Mật khẩu mới (để trống nếu không đổi)' : 'Mật khẩu', h('input', { name: 'password', type: 'password', minlength: 10, required: !u.id, autocomplete: 'new-password' })),
          u.id ? h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'isActive', checked: u.isActive }), 'Đang hoạt động') : null,
          h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: closeModal }, 'Huỷ'), h('button', { class: 'btn btn-primary', type: 'submit' }, 'Lưu')));
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          busy(e.submitter, async () => {
            await api(u.id ? `/admin/users/${u.id}` : '/admin/users', { method: u.id ? 'PUT' : 'POST', body: formData(form) });
            closeModal(); toast('Đã lưu tài khoản'); routes.users();
          });
        });
        openModal(form);
      }
      // Tải file mẫu: gọi API kèm header chống CSRF rồi lưu file (thẻ <a href> thường không gửi được header)
      async function downloadTemplate(btn) {
        await busy(btn, async () => {
          const res = await fetch(`${API}/admin/users/import-template`, { headers: { 'X-Requested-With': 'gauvang-admin' }, credentials: 'same-origin' });
          if (res.status === 401) { showLogin(); throw new Error('Cần đăng nhập lại'); }
          if (!res.ok) throw new Error(`Không tải được file mẫu (lỗi ${res.status})`);
          const url = URL.createObjectURL(await res.blob());
          const a = h('a', { href: url, download: 'mau-import-tai-khoan.xlsx' });
          document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
        });
      }
      function importForm() {
        let file = null;
        const STATUS = { ok: ['Sẽ tạo', 'ok'], created: ['Đã tạo', 'ok'], exists: ['Bỏ qua', 'gold'], error: ['Lỗi', 'err'] };
        const input = h('input', { type: 'file', accept: '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const result = h('div', { class: 'import-result' });
        const runBtn = h('button', { class: 'btn btn-primary', type: 'button', disabled: true }, 'Tạo tài khoản');
        const show = (d, done) => {
          const parts = done
            ? [`Đã tạo ${d.created} tài khoản`, d.exists ? `bỏ qua ${d.exists} email đã có` : '', d.errors ? `${d.errors} dòng lỗi` : '']
            : [`${d.total} dòng: ${d.ok} sẽ được tạo`, d.exists ? `${d.exists} email đã có (bỏ qua)` : '', d.errors ? `${d.errors} dòng lỗi (bỏ qua — sửa trong file rồi chọn lại)` : ''];
          fill(result,
            h('p', { class: `import-sum${d.errors ? ' has-err' : ''}` }, parts.filter(Boolean).join(' · ')),
            h('div', { class: 'import-table' }, h('table', {},
              h('thead', {}, h('tr', {}, ...['Dòng', 'Email', 'Tên hiển thị', 'Vai trò', 'Kết quả'].map((t) => h('th', {}, t)))),
              h('tbody', {}, ...d.rows.map((r) => h('tr', {},
                h('td', {}, String(r.row)), h('td', {}, r.email || '—'), h('td', {}, r.displayName || '—'),
                h('td', {}, r.role === 'admin' ? 'Quản trị viên' : r.role === 'editor' ? 'Biên tập viên' : '—'),
                h('td', {}, h('span', { class: `badge ${STATUS[r.status][1]}` }, STATUS[r.status][0]), r.message && r.status !== 'created' && r.status !== 'ok' ? h('div', { class: 'muted import-msg' }, r.message) : null)))))));
          runBtn.disabled = done || !d.ok;
          runBtn.textContent = done ? 'Đã import' : `Tạo ${d.ok} tài khoản`;
        };
        const send = (path) => { const fd = new FormData(); fd.append('file', file); return api(path, { method: 'POST', form: fd }); };
        input.addEventListener('change', () => {
          file = input.files[0] || null;
          runBtn.disabled = true; runBtn.textContent = 'Tạo tài khoản';
          if (!file) { fill(result); return; }
          fill(result, h('p', { class: 'muted' }, 'Đang kiểm tra file…'));
          busy(input, async () => {
            try { show((await send('/admin/users/import/preview')).data, false); } catch (e) { fill(result); throw e; }
          });
        });
        runBtn.addEventListener('click', () => busy(runBtn, async () => {
          if (!confirmBox(`Tạo ${runBtn.textContent.replace(/\D+/g, '')} tài khoản mới từ file "${file.name}"?`)) return;
          const { data } = await send('/admin/users/import');
          show(data, true);
          toast(`Đã tạo ${data.created} tài khoản`);
          routes.users();
        }));
        openModal(h('div', { class: 'form import-form' },
          h('h2', {}, 'Import tài khoản từ Excel'),
          h('ol', { class: 'import-steps' },
            h('li', {}, 'Tải ', h('button', { class: 'link-btn', type: 'button', onclick: (e) => downloadTemplate(e.currentTarget) }, 'file Excel mẫu'), ', điền Email, Tên hiển thị, Vai trò, Mật khẩu (tối thiểu 10 ký tự).'),
            h('li', {}, 'Chọn file đã điền — hệ thống kiểm tra từng dòng, chưa tạo gì.'),
            h('li', {}, 'Xem kết quả rồi bấm Tạo. Email đã có tài khoản sẽ được bỏ qua, không bị sửa.')),
          h('label', {}, 'File Excel (.xlsx, tối đa 200 tài khoản)', input),
          result,
          h('p', { class: 'muted import-note' }, 'File có chứa mật khẩu — xoá file sau khi import xong.'),
          h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: closeModal }, 'Đóng'), runBtn)));
      }
      view.replaceChildren(h('div', { class: 'toolbar' }, h('h1', {}, 'Tài khoản quản trị'),
        h('div', { class: 'filters' },
          h('button', { class: 'btn', onclick: (e) => downloadTemplate(e.currentTarget) }, 'Tải file mẫu'),
          h('button', { class: 'btn', onclick: () => importForm() }, 'Import từ Excel'),
          h('button', { class: 'btn btn-primary', onclick: () => userForm() }, '+ Thêm tài khoản'))),
        h('table', {}, h('thead', {}, h('tr', {}, ...['Tên', 'Email', 'Vai trò', 'Trạng thái', 'Đăng nhập gần nhất', ''].map((t) => h('th', {}, t)))),
          h('tbody', {}, ...data.map((u) => h('tr', {}, h('td', {}, u.displayName), h('td', {}, u.email), h('td', {}, u.role === 'admin' ? 'Quản trị viên' : 'Biên tập viên'),
            h('td', {}, u.isActive ? h('span', { class: 'badge ok' }, 'Hoạt động') : h('span', { class: 'badge' }, 'Đã khoá')), h('td', {}, fmtDate(u.lastLoginAt)),
            h('td', { class: 'actions' }, h('button', { class: 'btn btn-sm', onclick: () => userForm(u) }, 'Sửa')))))));
    },
  };

  function pager(meta, go) {
    if (!meta || meta.totalPages <= 1) return h('div', { class: 'pager muted' }, meta ? `${meta.total} mục` : '');
    return h('div', { class: 'pager' }, h('span', { class: 'muted' }, `${meta.total} mục · Trang ${meta.page}/${meta.totalPages}`),
      h('button', { class: 'btn btn-sm', disabled: meta.page <= 1, onclick: () => go(meta.page - 1) }, '‹ Trước'),
      h('button', { class: 'btn btn-sm', disabled: !meta.hasMore, onclick: () => go(meta.page + 1) }, 'Sau ›'));
  }

  // ---------- Tin liên quan ("Đọc tiếp") do người đăng chọn ----------
  const MAX_RELATED = 6;
  function relatedPicker(postId, initial) {
    let items = initial.map((r) => ({ ...r }));
    const list = h('ol', { class: 'rel-list' });
    const results = h('div', { class: 'rel-results' });
    const search = h('input', { type: 'search', placeholder: 'Dán link bài, hoặc gõ vài chữ trong tiêu đề để tìm…', autocomplete: 'off', 'aria-label': 'Dán link hoặc tìm bài liên quan' });
    const move = (i, d) => { const j = i + d; [items[i], items[j]] = [items[j], items[i]]; render(); };
    const render = () => list.replaceChildren(...(items.length
      ? items.map((r, i) => h('li', {},
        h('span', { class: 'rel-title' }, r.title, r.status === 'draft' ? h('span', { class: 'muted' }, ' · Nháp, chưa hiện trên web') : null),
        h('span', { class: 'rel-actions' },
          h('button', { class: 'btn btn-sm', type: 'button', title: 'Đưa lên', disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
          h('button', { class: 'btn btn-sm', type: 'button', title: 'Đưa xuống', disabled: i === items.length - 1, onclick: () => move(i, 1) }, '↓'),
          h('button', { class: 'btn btn-sm btn-danger', type: 'button', title: 'Gỡ khỏi danh sách', onclick: () => { items.splice(i, 1); render(); find(); } }, 'Gỡ'))))
      : [h('li', { class: 'rel-empty muted' }, 'Chưa chọn tin nào. Khi chưa chọn, web tự hiện 4 tin mới nhất cùng chuyên mục.')]));
    let timer = 0;
    let seq = 0;
    async function find() {
      const q = search.value.trim();
      const my = ++seq;
      if (q.length < 2) { results.replaceChildren(); return; }
      // Dán link (https://… hoặc /chuyen-muc/bai) → tìm đúng 1 bài theo link; còn lại tìm theo tiêu đề
      const isLink = /^(https?:\/\/|\/)/i.test(q) || /^[^\s]+\/[a-z0-9-]+\/?$/i.test(q);
      let found;
      if (isLink) {
        try { found = [(await api(`/admin/posts/lookup?link=${encodeURIComponent(q)}`)).data]; } catch (e) {
          if (my === seq) results.replaceChildren(h('p', { class: 'muted' }, e.message || 'Không tìm thấy bài viết theo link này'));
          return;
        }
      } else {
        found = (await api(`/admin/posts?q=${encodeURIComponent(q)}&limit=8`)).data;
      }
      if (my !== seq) return; // đã gõ tiếp, bỏ kết quả cũ
      if (isLink && found[0].id === postId) { results.replaceChildren(h('p', { class: 'muted' }, 'Đây là link của chính bài đang soạn.')); return; }
      if (isLink && items.some((y) => y.id === found[0].id)) { results.replaceChildren(h('p', { class: 'muted' }, 'Bài này đã có trong danh sách.')); return; }
      const hits = found.filter((x) => x.id !== postId && !items.some((y) => y.id === x.id));
      results.replaceChildren(...(hits.length
        ? hits.map((x) => h('button', {
          type: 'button', class: 'rel-hit',
          onclick: () => {
            if (items.length >= MAX_RELATED) return toast(`Chọn tối đa ${MAX_RELATED} tin liên quan`, true);
            items.push({ id: x.id, title: x.title, status: x.status, path: x.path });
            render(); find();
          },
        }, h('span', {}, x.title), h('span', { class: 'muted' }, x.status === 'draft' ? 'Nháp' : fmtDate(x.publishedAt)), h('b', {}, '+ Thêm')))
        : [h('p', { class: 'muted' }, 'Không tìm thấy bài phù hợp.')]));
    }
    search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => find().catch((e) => toast(e.message, true)), 250); });
    search.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); }); // không lưu bài khi bấm Enter trong ô tìm
    render();
    const el = h('div', { class: 'card form rel-card' },
      h('label', {}, `Tin liên quan – mục "Đọc tiếp" (tối đa ${MAX_RELATED} tin)`,
        h('span', { class: 'hint' }, 'Hiện ở cột bên phải bài viết, theo đúng thứ tự dưới đây. Dán link bài (copy từ thanh địa chỉ trình duyệt) hoặc tìm theo tiêu đề, rồi bấm "+ Thêm". Dùng ↑ ↓ để sắp xếp.')),
      list, search, results);
    return { el, ids: () => items.map((r) => r.id) };
  }

  // ---------- Soạn bài viết ----------
  async function postEditor(id) {
    const cats = await loadCategories();
    const p = id ? (await api(`/admin/posts/${id}`)).data : { status: 'draft', attachments: [] };
    let cover = p.cover ? { id: p.coverMediaId, url: p.cover.url, originalName: p.slug || 'anh-dau-bai' } : null;
    let thumb = p.thumbnailMediaId && p.thumbnail ? { id: p.thumbnailMediaId, url: p.thumbnail.url, originalName: p.slug || 'thumbnail' } : null;
    let attachments = [...(p.attachments || [])];
    const relatedBox = relatedPicker(id, p.relatedPosts || []);

    const title = h('input', { name: 'title', value: p.title || '', placeholder: 'Tiêu đề bài viết', required: true, maxlength: 255, style: 'font-size:22px;font-weight:700;padding:12px' });
    const excerpt = h('textarea', { name: 'excerpt', rows: 3, maxlength: 600, placeholder: 'Sa-pô: 1–2 câu tóm tắt hiển thị ở danh sách tin' }, p.excerpt || '');
    const editorEl = h('div', { id: 'editor' });
    const pasteHint = h('p', { class: 'muted', style: 'margin:0;font-size:13px' }, 'Mẹo: có thể dán thẳng nội dung từ Word — định dạng được giữ lại, ảnh trong bài tự tải lên máy chủ.');
    const thumbBox = imageField({ get: () => thumb, set: (m) => { thumb = m; }, preset: RATIOS.share, emptyText: 'Chưa có ảnh thumbnail', previewStyle: 'aspect-ratio:1200/630;object-fit:cover;max-height:none' });
    const coverBox = imageField({ get: () => cover, set: (m) => { cover = m; }, preset: RATIOS.free, emptyText: 'Không có ảnh đầu bài', previewStyle: 'max-height:none;height:auto' });
    const attachBox = h('div', { class: 'chips' });
    const renderAttach = () => attachBox.replaceChildren(...attachments.map((a) => h('span', { class: 'chip' }, a.originalName, h('button', { type: 'button', title: 'Gỡ', onclick: () => { attachments = attachments.filter((x) => x.id !== a.id); renderAttach(); } }, '×'))),
      h('button', { class: 'btn btn-sm', type: 'button', onclick: () => mediaPicker({ multiple: true, imagesOnly: false, onPick: (items) => { for (const m of items) if (!attachments.some((x) => x.id === m.id)) attachments.push(m); renderAttach(); } }) }, '+ Đính kèm file'));
    renderAttach();

    const pub = p.publishedAt ? new Date(p.publishedAt) : null;
    const pubLocal = pub ? new Date(pub.getTime() - pub.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    const side = h('aside', {},
      h('div', { class: 'card form' },
        h('label', {}, 'Trạng thái', h('select', { name: 'status' }, h('option', { value: 'draft', selected: p.status === 'draft' }, 'Nháp'), h('option', { value: 'published', selected: p.status === 'published' }, 'Xuất bản'))),
        h('label', {}, 'Thời gian xuất bản', h('span', { class: 'hint' }, 'Để trống = ngay khi xuất bản; đặt tương lai = hẹn giờ'), h('input', { name: 'publishedAt', type: 'datetime-local', value: pubLocal })),
        h('label', {}, 'Chuyên mục', h('select', { name: 'categoryId' }, h('option', { value: '' }, '— Chưa phân loại —'), ...cats.map((c) => h('option', { value: c.id, selected: c.id === p.category?.id }, c.parentId ? `— ${c.name}` : c.name)))),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'isFeatured', checked: p.isFeatured }), 'Tin nổi bật (lên đầu trang chủ)'),
        h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Lưu bài viết'),
        p.path ? h('p', { class: 'muted' }, 'Đường dẫn: ', p.path) : null,
        p.authorName ? h('p', { class: 'muted' }, 'Người viết: ', p.authorName) : null),
      h('div', { class: 'card form' },
        h('label', {}, 'Ảnh thumbnail', thumbBox),
        h('label', {}, 'Ảnh đầu bài (không bắt buộc)', coverBox)),
      h('div', { class: 'card form' },
        h('label', {}, 'Link video trong bài (YouTube / Google Drive)', h('span', { class: 'hint' }, 'Không bắt buộc — video hiện ở đầu bài'), h('input', { name: 'videoUrl', value: p.videoUrl || '', placeholder: 'https://youtu.be/…' })),
        h('label', {}, 'File đính kèm', attachBox),
        h('label', {}, 'Slug', h('input', { name: 'slug', value: p.slug || '', placeholder: 'tự tạo từ tiêu đề' }))));

    const form = h('form', { class: 'editor-layout' }, h('div', { class: 'grid' }, title, excerpt, pasteHint, h('div', { class: 'editor-wrap' }, editorEl), relatedBox.el), side);
    view.replaceChildren(h('div', { class: 'toolbar' }, h('h1', {}, id ? 'Sửa bài viết' : 'Viết bài mới'), h('a', { class: 'btn', href: '#/posts' }, '← Danh sách')), form);

    const { quill, syncHistory } = createPostEditor(editorEl);
    if (p.contentHtml) quill.clipboard.dangerouslyPasteHTML(p.contentHtml); // HTML đã được server lọc allowlist khi lưu
    syncHistory();
    attachSmartPaste(quill);
    // Dán từ trang khác: bỏ màu nền của chữ (thường là nền trắng, hiện thành dải "highlight")
    quill.clipboard.addMatcher(Node.ELEMENT_NODE, (node, delta) => {
      delta.ops.forEach((op) => { if (op.attributes) delete op.attributes.background; });
      return delta;
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      busy(e.submitter, async () => {
        const b = formData(form);
        const body = {
          title: b.title, slug: b.slug, excerpt: b.excerpt, contentHtml: quill.root.innerHTML,
          categoryId: b.categoryId ? Number(b.categoryId) : null, coverMediaId: cover ? cover.id : null, thumbnailMediaId: thumb ? thumb.id : null,
          videoUrl: b.videoUrl, status: b.status, isFeatured: b.isFeatured,
          publishedAt: b.publishedAt ? new Date(b.publishedAt).toISOString() : null,
          attachmentIds: attachments.map((a) => a.id),
          relatedIds: relatedBox.ids(),
        };
        const r = await api(id ? `/admin/posts/${id}` : '/admin/posts', { method: id ? 'PUT' : 'POST', body });
        const rep = r.data.imageReport || {};
        if (rep.localized) {
          // Ảnh trang ngoài đã được tải về máy chủ và nén → nạp lại nội dung để editor dùng link mới
          quill.setContents([]);
          quill.clipboard.dangerouslyPasteHTML(r.data.contentHtml || '');
        }
        toast(['Đã lưu bài viết',
          rep.localized ? `${rep.localized} ảnh từ trang ngoài đã được tải về máy chủ và nén` : '',
          rep.failed ? `${rep.failed} ảnh không tải về được, vẫn dùng link cũ` : ''].filter(Boolean).join('. '), !!rep.failed);
        if (!id) location.hash = `#/posts/${r.data.id}`;
      });
    });
  }

  // ---------- Router ----------
  async function route() {
    const [, name = '', arg] = location.hash.replace(/^#/, '').split('/');
    for (const a of document.querySelectorAll('#nav a')) a.classList.toggle('active', a.dataset.route === name);
    const fn = routes[name] || routes[''];
    closeAllModals();
    view.replaceChildren(h('p', { class: 'muted' }, 'Đang tải…'));
    try { await fn(arg); } catch (e) { view.replaceChildren(h('p', { class: 'form-error' }, e.message)); }
    view.focus({ preventScroll: true });
  }

  function start() {
    $('#login').classList.add('hidden');
    $('#shell').classList.remove('hidden');
    $('#meName').textContent = me.displayName;
    for (const a of document.querySelectorAll('[data-admin]')) a.classList.toggle('hidden', me.role !== 'admin');
    route();
  }
  window.addEventListener('hashchange', () => { if (me) route(); });

  api('/auth/me').then((r) => { me = r.data; start(); }).catch(showLogin);
})();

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
  function openModal(content) {
    const body = $('#modalBody');
    body.replaceChildren(content);
    $('#modal').classList.remove('hidden');
  }
  function closeModal() { $('#modal').classList.add('hidden'); $('#modalBody').replaceChildren(); }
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
          if (!multiple) { onPick([m]); closeModal(); return; }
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
        multiple ? h('button', { class: 'btn btn-primary', onclick: () => { onPick([...selected.values()]); closeModal(); } }, 'Chọn các file đã đánh dấu') : null)));
    load();
  }
  function mediaThumb(m) {
    return m.mimeType.startsWith('image/')
      ? h('img', { src: m.url, alt: m.altText || m.originalName, loading: 'lazy' })
      : h('div', { class: 'file-icon' }, (m.originalName.split('.').pop() || 'FILE').toUpperCase());
  }

  /** Khối tải lên: kéo-thả/chọn file + dán link Google Drive */
  function uploadPanel(onDone) {
    const fileInput = h('input', { type: 'file', multiple: true, class: 'hidden', accept: 'image/*,.pdf,.mp4,.docx,.xlsx,.pptx' });
    const zone = h('div', { class: 'dropzone' },
      h('p', {}, 'Kéo thả file vào đây hoặc ', h('button', { class: 'btn btn-sm', type: 'button', onclick: () => fileInput.click() }, 'Chọn file từ máy')),
      h('p', { class: 'muted' }, 'Ảnh JPG/PNG/WEBP/GIF, PDF, MP4, DOCX/XLSX/PPTX — tối đa 25MB/file'));
    async function send(files) {
      if (!files.length) return;
      const fd = new FormData();
      for (const f of files) fd.append('files', f);
      zone.classList.add('drag');
      try { const r = await api('/admin/media', { method: 'POST', form: fd }); toast(`Đã tải lên ${r.data.length} file`); onDone(r.data); } catch (e) { toast(e.message, true); } finally { zone.classList.remove('drag'); }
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
          h('div', { class: 'card' }, h('div', { class: 'muted' }, 'Lượt vinh danh'), h('div', { class: 'stat' }, data.laureates.total)),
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
              h('td', {}, p.cover ? h('img', { class: 'thumb', src: p.cover.url, alt: '' }) : h('div', { class: 'thumb' })),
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
        h('p', { class: 'muted' }, 'Chuyên mục hiển thị trên trang chủ theo thứ tự. Kiểu "Video" dùng cho Văn nghệ (ưu tiên link YouTube/Drive), "Câu chuyện" hiển thị dạng tạp chí.'),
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
        let photo = l.photoMediaId ? { id: l.photoMediaId, url: l.photoUrl } : null;
        const preview = h('div', { class: 'picker-preview' });
        const renderPhoto = () => preview.replaceChildren(photo ? h('img', { src: photo.url, alt: '', style: 'max-width:120px' }) : h('span', { class: 'muted' }, 'Chưa có ảnh'),
          h('button', { class: 'btn btn-sm', type: 'button', onclick: () => mediaPicker({ onPick: ([m]) => { photo = m; renderPhoto(); } }) }, 'Chọn ảnh'),
          photo ? h('button', { class: 'btn btn-sm btn-danger', type: 'button', onclick: () => { photo = null; renderPhoto(); } }, 'Bỏ ảnh') : null);
        renderPhoto();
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
        h('table', {}, h('thead', {}, h('tr', {}, ...['', 'Tên giải', 'Mô tả', 'Lượt trao', 'Thứ tự', ''].map((t) => h('th', {}, t)))),
          h('tbody', {}, ...awards.map((a) => h('tr', {},
            h('td', {}, a.iconUrl ? h('img', { class: 'thumb thumb-sq', src: a.iconUrl, alt: '' }) : ''),
            h('td', {}, h('strong', {}, a.name)), h('td', { class: 'muted' }, a.description || '—'), h('td', {}, a.laureateCount), h('td', {}, a.sortOrder),
            h('td', { class: 'actions' }, h('button', { class: 'btn btn-sm', onclick: () => awardForm(a) }, 'Sửa'), ' ',
              h('button', { class: 'btn btn-sm btn-danger', onclick: async () => {
                if (!confirmBox(`Xoá hạng mục "${a.name}"?`)) return;
                await busy(null, async () => { await api(`/admin/awards/${a.id}`, { method: 'DELETE' }); toast('Đã xoá'); routes.awards(); });
              } }, 'Xoá')))))));
    },

    // ---------- Ảnh qua các năm ----------
    async gallery() {
      const { data } = await api('/admin/gallery');
      function addItems() {
        mediaPicker({ multiple: true, onPick: async (items) => {
          const year = Number(prompt('Năm của các ảnh này?', String(new Date().getFullYear()))) || null;
          let order = data.length + 1;
          for (const m of items) await api('/admin/gallery', { method: 'POST', body: { mediaId: m.id, year, caption: m.altText || '', sortOrder: order++, isVisible: true } }).catch((e) => toast(e.message, true));
          toast(`Đã thêm ${items.length} ảnh`); routes.gallery();
        } });
      }
      function editItem(g) {
        const form = h('form', { class: 'form' }, h('h2', {}, 'Sửa ảnh'), h('img', { src: g.url, alt: '', style: 'max-height:220px;object-fit:contain' }),
          h('div', { class: 'form-row' }, h('label', {}, 'Năm', h('input', { name: 'year', type: 'number', value: g.year || '' })), h('label', {}, 'Thứ tự', h('input', { name: 'sortOrder', type: 'number', value: g.sortOrder }))),
          h('label', {}, 'Chú thích', h('input', { name: 'caption', value: g.caption || '', maxlength: 300 })),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'isVisible', checked: g.isVisible }), 'Hiển thị'),
          h('div', { class: 'modal-actions' },
            h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => { if (!confirmBox('Gỡ ảnh khỏi thư viện?')) return; await api(`/admin/gallery/${g.id}`, { method: 'DELETE' }); closeModal(); routes.gallery(); } }, 'Gỡ ảnh'),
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
      view.replaceChildren(h('div', { class: 'toolbar' }, h('h1', {}, 'Hình ảnh Gấu vàng qua các năm'), h('button', { class: 'btn btn-primary', onclick: addItems }, '+ Thêm ảnh')),
        h('div', { class: 'media-grid' }, ...data.map((g) => h('div', { class: 'media-item selectable', onclick: () => editItem(g) },
          h('img', { src: g.url, alt: '' }), h('div', { class: 'meta' }, `${g.year || '—'} · ${g.caption || ''}`), g.isVisible ? null : h('div', { class: 'meta muted' }, 'Đang ẩn')))));
    },

    // ---------- Cài đặt ----------
    async settings() {
      const { data } = await api('/admin/settings');
      const field = (name, label, hint, type = 'input') => h('label', {}, label, hint ? h('span', { class: 'hint' }, hint) : null,
        type === 'textarea' ? h('textarea', { name, rows: 4 }, data[name] || '') : h('input', { name, value: data[name] || '', type: type === 'datetime' ? 'datetime-local' : 'text' }));
      const isAdmin = me.role === 'admin';
      const ev = data.event_date ? new Date(data.event_date) : null;
      const evLocal = ev && !Number.isNaN(ev.getTime()) ? new Date(ev.getTime() - ev.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
      const form = h('form', { class: 'form card' },
        h('h3', {}, 'Head banner — Lễ trao giải'),
        field('event_kicker', 'Dòng mở đầu (kicker)'),
        field('event_title', 'Tiêu đề sự kiện'),
        field('event_intro', 'Mô tả ngắn', null, 'textarea'),
        h('div', { class: 'form-row' },
          h('label', {}, 'Thời gian diễn ra', h('span', { class: 'hint' }, 'Có giá trị thì trang chủ hiện đồng hồ đếm ngược'), h('input', { name: 'event_date', type: 'datetime-local', value: evLocal })),
          field('event_venue', 'Địa điểm')),
        h('div', { class: 'form-row' }, field('stat_seasons', 'Số mùa giải'), field('stat_seasons_label', 'Nhãn'), field('stat_laureates', 'Số Gấu vàng'), field('stat_laureates_label', 'Nhãn')),
        h('h3', {}, 'Về giải thưởng'),
        field('about_text', 'Giới thiệu', null, 'textarea'),
        field('photo_years', 'Các năm hiển thị kèm ảnh chân dung', 'Ngăn cách bằng dấu phẩy, ví dụ: 2025,2024'),
        h('h3', {}, 'Liên hệ'),
        h('div', { class: 'form-row' }, field('contact_name', 'Người liên hệ'), field('contact_title', 'Chức danh')),
        h('div', { class: 'form-row' }, field('contact_email', 'Hòm thư góp ý'), field('contact_phone', 'Điện thoại')),
        field('contact_note', 'Lời nhắn'),
        isAdmin ? h('div', {}, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Lưu cài đặt')) : h('p', { class: 'muted' }, 'Chỉ quản trị viên được sửa cài đặt.'));
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        busy(e.submitter, async () => {
          const body = formData(form);
          body.event_date = body.event_date ? new Date(body.event_date).toISOString() : '';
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
      view.replaceChildren(h('div', { class: 'toolbar' }, h('h1', {}, 'Tài khoản quản trị'), h('button', { class: 'btn btn-primary', onclick: () => userForm() }, '+ Thêm tài khoản')),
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

  // ---------- Soạn bài viết ----------
  async function postEditor(id) {
    const cats = await loadCategories();
    const p = id ? (await api(`/admin/posts/${id}`)).data : { status: 'draft', attachments: [] };
    let cover = p.cover ? { id: p.coverMediaId, url: p.cover.url } : null;
    let attachments = [...(p.attachments || [])];

    const title = h('input', { name: 'title', value: p.title || '', placeholder: 'Tiêu đề bài viết', required: true, maxlength: 255, style: 'font-size:22px;font-weight:700;padding:12px' });
    const excerpt = h('textarea', { name: 'excerpt', rows: 3, maxlength: 600, placeholder: 'Sa-pô: 1–2 câu tóm tắt hiển thị ở danh sách tin' }, p.excerpt || '');
    const editorEl = h('div', { id: 'editor' });
    const coverBox = h('div', { class: 'picker-preview' });
    const attachBox = h('div', { class: 'chips' });
    const renderCover = () => coverBox.replaceChildren(cover ? h('img', { src: cover.url, alt: '' }) : h('span', { class: 'muted' }, 'Chưa có ảnh bìa'),
      h('button', { class: 'btn btn-sm', type: 'button', onclick: () => mediaPicker({ onPick: ([m]) => { cover = m; renderCover(); } }) }, cover ? 'Đổi ảnh' : 'Chọn ảnh bìa'),
      cover ? h('button', { class: 'btn btn-sm btn-danger', type: 'button', onclick: () => { cover = null; renderCover(); } }, 'Bỏ') : null);
    const renderAttach = () => attachBox.replaceChildren(...attachments.map((a) => h('span', { class: 'chip' }, a.originalName, h('button', { type: 'button', title: 'Gỡ', onclick: () => { attachments = attachments.filter((x) => x.id !== a.id); renderAttach(); } }, '×'))),
      h('button', { class: 'btn btn-sm', type: 'button', onclick: () => mediaPicker({ multiple: true, imagesOnly: false, onPick: (items) => { for (const m of items) if (!attachments.some((x) => x.id === m.id)) attachments.push(m); renderAttach(); } }) }, '+ Đính kèm file'));
    renderCover(); renderAttach();

    const pub = p.publishedAt ? new Date(p.publishedAt) : null;
    const pubLocal = pub ? new Date(pub.getTime() - pub.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    const side = h('aside', {},
      h('div', { class: 'card form' },
        h('label', {}, 'Trạng thái', h('select', { name: 'status' }, h('option', { value: 'draft', selected: p.status === 'draft' }, 'Nháp'), h('option', { value: 'published', selected: p.status === 'published' }, 'Xuất bản'))),
        h('label', {}, 'Thời gian xuất bản', h('span', { class: 'hint' }, 'Để trống = ngay khi xuất bản; đặt tương lai = hẹn giờ'), h('input', { name: 'publishedAt', type: 'datetime-local', value: pubLocal })),
        h('label', {}, 'Chuyên mục', h('select', { name: 'categoryId' }, h('option', { value: '' }, '— Chưa phân loại —'), ...cats.map((c) => h('option', { value: c.id, selected: c.id === p.category?.id }, c.parentId ? `— ${c.name}` : c.name)))),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'isFeatured', checked: p.isFeatured }), 'Tin nổi bật (lên đầu trang chủ)'),
        h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Lưu bài viết'),
        p.slug && p.status === 'published' ? h('p', { class: 'muted' }, 'Đường dẫn: /tin-tuc/', p.slug) : null),
      h('div', { class: 'card form' }, h('label', {}, 'Ảnh bìa', coverBox)),
      h('div', { class: 'card form' },
        h('label', {}, 'Link video (YouTube / Google Drive)', h('span', { class: 'hint' }, 'Dùng cho bài Văn nghệ'), h('input', { name: 'videoUrl', value: p.videoUrl || '', placeholder: 'https://youtu.be/…' })),
        h('label', {}, 'File đính kèm', attachBox),
        h('label', {}, 'Slug', h('input', { name: 'slug', value: p.slug || '', placeholder: 'tự tạo từ tiêu đề' }))));

    const form = h('form', { class: 'editor-layout' }, h('div', { class: 'grid' }, title, excerpt, editorEl), side);
    view.replaceChildren(h('div', { class: 'toolbar' }, h('h1', {}, id ? 'Sửa bài viết' : 'Viết bài mới'), h('a', { class: 'btn', href: '#/posts' }, '← Danh sách')), form);

    const quill = new window.Quill(editorEl, {
      theme: 'snow',
      placeholder: 'Nội dung bài viết…',
      modules: {
        toolbar: {
          container: [[{ header: [2, 3, false] }], ['bold', 'italic', 'underline'], ['blockquote', { list: 'ordered' }, { list: 'bullet' }], [{ align: [] }], ['link', 'image', 'video'], ['clean']],
          handlers: { image: () => mediaPicker({ onPick: ([m]) => { const r = quill.getSelection(true); quill.insertEmbed(r.index, 'image', m.url, 'user'); } }) },
        },
      },
    });
    if (p.contentHtml) quill.clipboard.dangerouslyPasteHTML(p.contentHtml); // HTML đã được server lọc allowlist khi lưu

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      busy(e.submitter, async () => {
        const b = formData(form);
        const body = {
          title: b.title, slug: b.slug, excerpt: b.excerpt, contentHtml: quill.root.innerHTML,
          categoryId: b.categoryId ? Number(b.categoryId) : null, coverMediaId: cover ? cover.id : null,
          videoUrl: b.videoUrl, status: b.status, isFeatured: b.isFeatured,
          publishedAt: b.publishedAt ? new Date(b.publishedAt).toISOString() : null,
          attachmentIds: attachments.map((a) => a.id),
        };
        const r = await api(id ? `/admin/posts/${id}` : '/admin/posts', { method: id ? 'PUT' : 'POST', body });
        toast('Đã lưu bài viết');
        if (!id) location.hash = `#/posts/${r.data.id}`;
      });
    });
  }

  // ---------- Router ----------
  async function route() {
    const [, name = '', arg] = location.hash.replace(/^#/, '').split('/');
    for (const a of document.querySelectorAll('#nav a')) a.classList.toggle('active', a.dataset.route === name);
    const fn = routes[name] || routes[''];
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

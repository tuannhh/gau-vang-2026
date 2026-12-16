'use client';
// Bức tường vinh danh kiểu màn LED sân khấu:
// - Nền: TOÀN BỘ tên Gấu vàng các năm (xáo ngẫu nhiên mỗi lần mở trang) chạy thành nhiều hàng ngang ngược chiều,
//   vệt sáng vàng quét qua, tên lấp lánh ngẫu nhiên.
// - Tâm: chữ vàng 3D "GẤU VÀNG" dưới luồng đèn rọi. Cứ vài giây một cái tên trên tường bừng sáng, bay ra giữa
//   sân khấu, phóng to kèm chữ vàng tên giải và năm. Bấm vào tên bất kỳ trên tường để đưa người đó lên sân khấu.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { SecTitle } from '@/components/Sections';
import { KV, awardArt } from '@/lib/kv';

const FEATURE_MS = 4800; // mỗi lượt xướng danh
const FLY_MS = 1150;

/** Gộp các lần đạt giải theo họ tên (1 người có thể đạt nhiều năm), giải gần nhất đứng đầu. */
function groupPeople(names) {
  const map = new Map();
  for (const n of names) {
    const p = map.get(n.fullName) || { fullName: n.fullName, honors: [] };
    p.honors.push({ awardName: n.awardName, awardSlug: n.awardSlug, year: n.year });
    map.set(n.fullName, p);
  }
  const people = [...map.values()];
  people.forEach((p) => p.honors.sort((a, b) => b.year - a.year)); // giải gần nhất đứng đầu
  return people;
}

/** [{ years: [...], awards: [...] }] theo năm tăng dần; 1 giải chỉ ghi 1 lần trong cùng năm. */
function honorGroups(honors) {
  const byYear = new Map();
  for (const h of honors) {
    const g = byYear.get(h.year) || { year: h.year, awards: [] };
    if (!g.awards.some((a) => a.awardName === h.awardName)) g.awards.push(h);
    byYear.set(h.year, g);
  }
  // Các năm có cùng (các) giải thì gộp: "Thanh kiếm vàng (năm 2012, 2013, 2017)"
  const out = [];
  for (const g of [...byYear.values()].sort((a, b) => a.year - b.year)) {
    const sig = g.awards.map((x) => x.awardName).sort().join('|');
    const same = out.find((o) => o.sig === sig);
    if (same) same.years.push(g.year); else out.push({ sig, years: [g.year], awards: g.awards });
  }
  return out;
}

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Tên giải trên sân khấu: chữ vàng 3D của key visual, giải chưa có ảnh thì dùng chữ. */
function FeatAward({ honor }) {
  const art = honor.awardSlug ? awardArt(honor.awardSlug) : null;
  return art
    ? <img className="feat-art" src={art.src} width={art.w} height={art.h} alt={honor.awardName} />
    : <span className="feat-award-text">{honor.awardName}</span>;
}

export default function NameWall({ names, summary }) {
  const hall = useRef(null);
  const featName = useRef(null);
  const timers = useRef(new Set());
  const [rows, setRows] = useState(null);
  const [feat, setFeat] = useState(null);
  const featKey = useRef(0);

  const stats = { total: summary?.total || names.length, since: summary?.since || null };

  // Xáo ngẫu nhiên ở trình duyệt (mỗi lượt xem một thứ tự khác) rồi chia đều thành các hàng chạy
  useEffect(() => {
    if (!names.length) return;
    const people = shuffle(groupPeople(names));
    const small = window.innerWidth < 640;
    const count = small ? 13 : 15;
    const per = Math.ceil(people.length / count);
    const list = Array.from({ length: count }, (_, r) => {
      const items = people.slice(r * per, (r + 1) * per).map((p, k) => ({ ...p, id: r * per + k }));
      const chars = items.reduce((s, p) => s + p.fullName.length, 0);
      const px = chars * (small ? 7 : 8.6) + items.length * (small ? 30 : 46); // bề rộng ước tính 1 vòng
      const speed = (small ? 16 : 22) + (r % 4) * 4; // px/giây — đủ chậm để đọc được
      return { items, dur: Math.round(px / speed), rev: r % 2 === 1 };
    });
    setRows({ list, people: people.map((p, i) => ({ ...p, id: i })) });
    setFeat({ person: people[0], key: 0 });
  }, [names]);

  const later = useCallback((fn, ms) => {
    const t = setTimeout(() => { timers.current.delete(t); fn(); }, ms);
    timers.current.add(t);
  }, []);

  /** Chọn 1 tên trên tường (hoặc tên được bấm), cho bừng sáng rồi bay ra sân khấu. */
  const callName = useCallback((forced) => {
    const box = hall.current;
    if (!box || !rows) return;
    const hr = box.getBoundingClientRect();
    const cx = hr.left + hr.width / 2; const cy = hr.top + hr.height / 2;
    let el = forced || null;
    if (!el) {
      const all = box.querySelectorAll('.hn');
      for (let k = 0; k < 50 && !el; k++) {
        const c = all[Math.floor(Math.random() * all.length)];
        const r = c.getBoundingClientRect();
        if (r.left < hr.left + 40 || r.right > hr.right - 40 || r.top < hr.top + 10 || r.bottom > hr.bottom - 10) continue;
        const dx = (r.left + r.width / 2 - cx) / (hr.width * 0.3);
        const dy = (r.top + r.height / 2 - cy) / (hr.height * 0.32);
        if (dx * dx + dy * dy < 1.3) continue; // không lấy tên đang nằm sau khu sân khấu
        el = c;
      }
    }
    if (!el) return;
    const person = rows.people[Number(el.dataset.p)];
    if (!person) return;
    el.classList.add('pick');
    later(() => el.classList.remove('pick'), 1600);

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const show = () => { featKey.current += 1; setFeat({ person, key: featKey.current }); };
    const target = featName.current?.getBoundingClientRect();
    if (reduce || !target) { show(); return; }

    // Bản sao của tên bay từ tường tới vị trí tên trên sân khấu, phóng to dần rồi tan vào tên mới
    const r = el.getBoundingClientRect();
    const fs = parseFloat(getComputedStyle(el).fontSize);
    const fly = document.createElement('span');
    fly.className = 'hall-fly';
    fly.textContent = person.fullName;
    fly.style.left = `${r.left - hr.left}px`;
    fly.style.top = `${r.top - hr.top}px`;
    fly.style.fontSize = `${fs}px`;
    box.appendChild(fly);
    const tx = cx - (r.left + r.width / 2);
    const ty = target.top + target.height / 2 - (r.top + r.height / 2);
    const scale = parseFloat(getComputedStyle(featName.current).fontSize) / fs;
    const anim = fly.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: 0.2 },
      { transform: 'translate(0, 0) scale(1.25)', opacity: 1, offset: 0.18 },
      { transform: `translate(${tx * 0.55}px, ${ty * 0.55 - 30}px) scale(${1 + (scale - 1) * 0.55})`, opacity: 1, offset: 0.62 },
      { transform: `translate(${tx}px, ${ty}px) scale(${scale})`, opacity: 0 },
    ], { duration: FLY_MS, easing: 'cubic-bezier(.55, 0, .25, 1)' });
    anim.onfinish = () => fly.remove();
    anim.oncancel = () => fly.remove();
    later(show, FLY_MS * 0.78);
  }, [rows, later]);

  // Nhịp xướng danh + tên lấp lánh; chỉ chạy khi khối trong màn hình và tab đang mở
  useEffect(() => {
    const box = hall.current;
    if (!rows || !box) return undefined;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let featTimer = 0; let twTimer = 0; let visible = false;
    const stop = () => { clearInterval(featTimer); clearInterval(twTimer); box.classList.add('paused'); };
    const start = () => {
      stop();
      if (!visible || document.hidden) return;
      box.classList.remove('paused');
      featTimer = setInterval(() => callName(), reduce ? FEATURE_MS * 1.4 : FEATURE_MS);
      if (reduce) return;
      const all = box.querySelectorAll('.hn');
      twTimer = setInterval(() => {
        const el = all[Math.floor(Math.random() * all.length)];
        el.classList.add('tw');
        later(() => el.classList.remove('tw'), 1800);
      }, 140);
    };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }, { threshold: 0.2 });
    io.observe(box);
    document.addEventListener('visibilitychange', start);
    const pending = timers.current;
    return () => { stop(); io.disconnect(); document.removeEventListener('visibilitychange', start); pending.forEach(clearTimeout); pending.clear(); };
  }, [rows, callName, later]);

  if (!names.length) return null;
  const p = feat?.person;
  // Gom các giải theo năm: "Chiến binh vàng (năm 2013), Thanh kiếm vàng (năm 2026)" hoặc "Chiến binh vàng, Huy chương sáng tạo (năm 2025)"
  const groups = p ? honorGroups(p.honors) : [];
  return (
    <section className="section dark wall" aria-labelledby="wall-title">
      <img className="wall-bg" src={KV.stage.src} srcSet={KV.stage.srcSet} sizes="100vw" alt="" width={KV.stage.w} height={KV.stage.h} loading="lazy" aria-hidden="true" />
      <div className="container">
        <div className="sec-head" data-reveal>
          <div>
            <SecTitle id="wall-title">Bức tường vinh danh</SecTitle>
            <p style={{ marginTop: 10 }}>
              {stats.total.toLocaleString('vi-VN')}&nbsp;Gấu vàng xuất sắc MISA được vinh danh{stats.since ? <> từ năm&nbsp;{stats.since}</> : null}. Mỗi cái tên là một câu chuyện.
            </p>
          </div>
        </div>
      </div>

      <div className="hall paused" ref={hall}>
        <div className="hall-rows" aria-hidden="true">
          {rows?.list.map((row, r) => (
            <div className="hall-row" key={r}>
              <div className={`hall-track${row.rev ? ' rev' : ''}`} style={{ animationDuration: `${row.dur}s` }}>
                {[0, 1].map((copy) => row.items.map((it) => (
                  <span key={`${copy}-${it.id}`} className="hn" data-p={it.id} onClick={(e) => callName(e.currentTarget)}>{it.fullName}</span>
                )))}
              </div>
            </div>
          ))}
        </div>
        <span className="hall-sweep" aria-hidden="true" />
        <span className="hall-vignette" aria-hidden="true" />

        <div className="hall-stage">
          <span className="hall-cone" aria-hidden="true" />
          <span className="hall-title">
            <img src={KV.titleGauVang.src} width={KV.titleGauVang.w} height={KV.titleGauVang.h} alt="Gấu Vàng" />
            <span className="shine" aria-hidden="true" />
          </span>
          <div className="feat">
            <p className="feat-name" ref={featName}>
              {p ? (
                <span key={feat.key} className="feat-name-in">
                  <img className="feat-shield" src={KV.shieldIcon.src} width={KV.shieldIcon.w} height={KV.shieldIcon.h} alt="" />
                  <span className="feat-text">{p.fullName}</span>
                </span>
              ) : '\u00a0'}
            </p>
            {p ? (
              <div className="feat-meta" key={feat.key}>
                {groups.map((g) => (
                  <span className="feat-group" key={g.sig}>
                    {g.awards.map((h, j) => (
                      <Fragment key={h.awardSlug || h.awardName}>
                        {j > 0 ? <i className="feat-comma" aria-hidden="true">,</i> : null}
                        <FeatAward honor={h} />
                      </Fragment>
                    ))}
                    <span className="feat-year">Năm {g.years.join(', ')}</span>
                  </span>
                ))}
              </div>
            ) : <div className="feat-meta" />}
            {p && feat.key > 0 ? (
              <span className="feat-burst" key={`b${feat.key}`} aria-hidden="true">
                {Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--a': `${(i / 14) * 360}deg`, '--r': `${70 + (i % 3) * 26}px` }} />)}
              </span>
            ) : null}
          </div>
        </div>
      </div>
      <p className="sr-only">Bức tường hiển thị tên các cá nhân đạt giải Gấu vàng qua các năm. Xem danh sách đầy đủ ở trang Gấu vàng MISA.</p>
    </section>
  );
}

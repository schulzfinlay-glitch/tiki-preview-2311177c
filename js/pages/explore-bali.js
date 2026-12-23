// Explore Bali: the map. Marks are made from the list on the page, so the list is the only place content lives.
(() => {
  const root = document.querySelector('[data-xb]'); if (!root) return;
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const map = $('[data-map]'), svg = $('.xb-svg'), marks = $('[data-marks]'), way = $('[data-way]'), said = $('[data-said]'), all = $('[data-all]');
  const still = matchMedia('(prefers-reduced-motion:reduce)'), narrow = matchMedia('(max-width:900px)');
  const ISLAND = { x0: 35, y0: 68, x1: 1444, y1: 940 }, GAP = 34, RING = 2.2; // RING: the bearing (radians) the ring distances are written on
  const places = $$('.xb-row').map(row => ({
    row, id: row.id, x: +row.dataset.x, y: +row.dataset.y, km: row.dataset.km, home: 'home' in row.dataset, near: row.dataset.near,
    feel: row.dataset.feel.split(' '), link: row.querySelector('.xb-name'), name: row.querySelector('.xb-name').textContent, on: true,
  }));
  const title = $('#xb-list-title'), titleAll = title.textContent;
  const home = places.find(p => p.home);
  let W = 0, H = 0, cam = null, sel = null, hot = null, feel = '', raf = 0, moved = false;

  root.classList.add('is-live');
  $('[data-static]').remove(); $('[data-tools]').hidden = false; $('[data-feels]').hidden = false;

  // ---- marks
  const el = (tag, cls, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
  function mark(cls, text, act) {
    const b = el('button', 'xb-mark ' + cls, '<i></i><span></span>'); b.type = 'button'; b.lastChild.textContent = text;
    b.addEventListener('click', act); marks.append(b); return b;
  }
  const byPos = [...places].sort((a, b) => a.y - b.y);
  byPos.forEach(p => {
    p.mark = mark(p.home ? 'is-home' : '', p.home ? 'Tiki Tani' : p.name, () => pick(p, true));
    p.mark.addEventListener('pointerenter', () => glow(p)); p.mark.addEventListener('pointerleave', () => glow(null));
  });
  let groups = [];
  const kmTag = el('p', 'xb-km'); marks.append(kmTag);
  const rings = [100, 200, 400, 600].map(r => { const t = el('p', 'xb-ringtag', r / 10 + ' km'); t.setAttribute('aria-hidden', 'true'); marks.append(t); return { r, t }; });

  // ---- camera: centre in map units, k = pixels for one unit (100 metres)
  const sx = x => (x - cam.x) * cam.k + W / 2, sy = y => (y - cam.y) * cam.k + H / 2;
  function fit(pts, pad, max = 9) {
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = Math.min(max, (W - pad.l - pad.r) / Math.max(1, x1 - x0), (H - pad.t - pad.b) / Math.max(1, y1 - y0));
    return { k, x: (x0 + x1) / 2 - (pad.l - pad.r) / 2 / k, y: (y0 + y1) / 2 - (pad.t - pad.b) / 2 / k };
  }
  const pads = () => narrow.matches ? { l: 48, r: 48, t: 34, b: 84 } : { l: 110, r: 110, t: 170, b: 110 };
  function wide() {
    if (narrow.matches) return fit(places, { l: 40, r: 40, t: 30, b: 66 });
    const c = fit([{ x: ISLAND.x0, y: ISLAND.y0 }, { x: ISLAND.x1, y: ISLAND.y1 }], { l: 28, r: 28, t: 128, b: 40 });
    c.y = ISLAND.y0 - 0 + (H / 2 - 128) / c.k;       // island sits high, the title has the sea below it
    return c;
  }
  function place() {                                  // every frame
    svg.setAttribute('viewBox', `${cam.x - W / 2 / cam.k} ${cam.y - H / 2 / cam.k} ${W / cam.k} ${H / cam.k}`);
    const put = (n, x, y) => { n.style.transform = `translate(${sx(x).toFixed(1)}px,${sy(y).toFixed(1)}px)`; };
    places.forEach(p => put(p.mark, p.x, p.y)); groups.forEach(g => put(g.mark, g.x, g.y));
    rings.forEach(({ r, t }) => { put(t, home.x + r * Math.sin(RING), home.y - r * Math.cos(RING)); });
    const t = sel || hot; if (t && !t.home) put(kmTag, (home.x + t.x) / 2, (home.y + t.y) / 2);
  }
  function settle() {                                 // when the camera stops: join marks that touch, then fit the names
    groups.forEach(g => g.mark.remove()); groups = [];
    const free = byPos.filter(p => p.on && p !== sel && !p.home), used = new Set();
    places.forEach(p => { p.mark.hidden = !p.on; });
    free.forEach(p => {
      if (used.has(p)) return;
      const set = free.filter(q => !used.has(q) && Math.hypot(sx(q.x) - sx(p.x), sy(q.y) - sy(p.y)) < GAP);
      if (set.length < 2) return;
      set.forEach(q => { used.add(q); q.mark.hidden = true; });
      const g = { set, x: set.reduce((s, q) => s + q.x, 0) / set.length, y: set.reduce((s, q) => s + q.y, 0) / set.length };
      const near = [...new Set(set.map(q => q.near))], name = near.length === 1 ? near[0] : near.slice(0, 2).join(' and ');
      g.mark = mark('is-group', `${name}, ${set.length} places`, () => {   // close enough to pull the nearest two apart, no closer, so there is still a map to see
        const gaps = set.flatMap((a, n) => set.slice(n + 1).map(b => Math.hypot(a.x - b.x, a.y - b.y)));
        choose(null); go(fit(set, pads(), Math.max(2.4, GAP * 1.35 / Math.min(...gaps))), true);
      });
      groups.push(g);
    });
    place();
    // names: home and the picked place first, then the rest. A name that has no room is left off its mark (it is still in the list).
    const boxes = [], items = [...(sel ? [sel] : []), home, ...groups, ...byPos.filter(p => !p.home && p !== sel && !p.mark.hidden)];
    const hit = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    items.forEach(i => { if (!i.mark.hidden) boxes.push([sx(i.x) - 9, sy(i.y) - 9, sx(i.x) + 9, sy(i.y) + 9]); });
    const t = sel; kmTag.hidden = !t || t.home;
    if (!kmTag.hidden) { kmTag.textContent = t.km + ' km'; const x = sx((home.x + t.x) / 2), y = sy((home.y + t.y) / 2), w = kmTag.offsetWidth / 2 + 4; boxes.push([x - w, y - 16, x + w, y + 16]); }
    const m = map.getBoundingClientRect(), keep = b => boxes.push([b.left - m.left, b.top - m.top, b.right - m.left, b.bottom - m.top]);
    $$('.xb-tools,.xb-credit').forEach(n => keep(n.getBoundingClientRect()));
    if (!moved && !narrow.matches) $$('.xb-head h1,.xb-head p').forEach(n => { const r = document.createRange(); r.selectNodeContents(n); keep(r.getBoundingClientRect()); });
    function room(i, lab) {
      const w = lab.offsetWidth, h = lab.offsetHeight, x = sx(i.x), y = sy(i.y), o = i.home || i === sel ? 15 : 11;
      const spots = { e: [x + o, y - h / 2], w: [x - o - w, y - h / 2], s: [x - w / 2, y + o], n: [x - w / 2, y - o - h] };
      let ok = Object.entries(spots).find(([, [a, b]]) => a > 6 && a + w < W - 6 && b > (narrow.matches ? 2 : 112) && b + h < H - 6 && !hit([a, b, a + w, b + h]));
      if (!ok && (i === sel || i.home)) {     // these two are always named: take the side that covers least
        const over = ([, [a, b]]) => boxes.filter(o => a < o[2] && a + w > o[0] && b < o[3] && b + h > o[1]).length + (a < 4 || a + w > W - 4 ? 9 : 0);
        ok = Object.entries(spots).sort((p, q) => over(p) - over(q))[0];
      }
      return ok;
    }
    items.forEach(i => {
      if (i.mark.hidden) return;
      const lab = i.mark.lastChild; let ok = room(i, lab);
      if (!ok && i.set) { lab.textContent = `${i.set.length} places`; ok = room(i, lab); }   // short name when the long one has no room
      i.mark.dataset.side = ok ? ok[0] : 'none';
      if (ok) { const [a, b] = ok[1]; boxes.push([a, b, a + lab.offsetWidth, b + lab.offsetHeight]); }
    });
    rings.forEach(({ r, t }) => { const x = sx(home.x + r * Math.sin(RING)), y = sy(home.y - r * Math.cos(RING)); t.classList.toggle('off', x < 20 || x > W - 40 || y < 20 || y > H - 20 || r * cam.k < 60 || hit([x - 24, y - 10, x + 24, y + 10])); });
    items.forEach(i => { const x = sx(i.x), y = sy(i.y); i.mark.classList.toggle('is-out', x < 0 || x > W || y < 0 || y > H); });  // nothing to tab to off the edge
    root.classList.remove('is-moving');
  }
  function go(to, away) {
    cancelAnimationFrame(raf); moved = !!away; root.classList.toggle('is-away', moved); all.hidden = !moved;
    const from = cam;
    if (!from || still.matches || document.hidden) { cam = to; settle(); return; }
    root.classList.add('is-moving'); $$('.is-out').forEach(n => n.classList.remove('is-out')); const t0 = performance.now(), ms = 750;
    const step = now => {
      const t = Math.min(1, (now - t0) / ms), e = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      const k = from.k * (to.k / from.k) ** e, f = Math.abs(to.k - from.k) < 1e-4 ? e : (1 / from.k - 1 / k) / (1 / from.k - 1 / to.k); // keeps the travel straight on screen
      cam = { k, x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f }; place();
      if (t < 1) raf = requestAnimationFrame(step); else { cam = to; settle(); }
    };
    raf = requestAnimationFrame(step);
  }

  // ---- picking
  function line(p) {
    const t = p && !p.home ? p : home; way.setAttribute('x2', t.x); way.setAttribute('y2', t.y); way.classList.toggle('on', t !== home);
  }
  function glow(p) { hot = p; places.forEach(q => { const on = q === p; q.row.classList.toggle('is-hot', on); q.mark.classList.toggle('is-hot', on); }); line(sel || p); }
  function choose(p) {
    sel = p;
    places.forEach(q => { const on = q === p; q.row.classList.toggle('is-on', on); q.mark.classList.toggle('is-on', on); q.mark.setAttribute('aria-pressed', on); on ? q.link.setAttribute('aria-current', 'true') : q.link.removeAttribute('aria-current'); });
    line(p);
  }
  function pick(p, fromMap) {
    if (sel === p && fromMap) { reset(); return; }
    if (!p.on) filter('');
    choose(p); history.replaceState(null, '', '#' + p.id);
    go(p.home ? fit([p], pads(), narrow.matches ? .7 : 1.1) : fit([home, p], pads(), 5), true);
    if (fromMap) { p.row.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', block: narrow.matches ? 'start' : 'center' }); said.textContent = p.home ? 'Berawa Beach. You start here.' : `${p.name}, ${p.km} km from Tiki Tani as the crow flies.`; }
  }
  function reset() { choose(null); said.textContent = ''; history.replaceState(null, '', location.pathname + location.search); feel ? go(fit(places.filter(p => p.on || p.home), pads(), 5), true) : go(wide(), false); }
  function filter(f) {
    feel = f; $$('[data-feels] button').forEach(b => b.setAttribute('aria-pressed', b.dataset.feel === f));
    places.forEach(p => { p.on = p.home || !f || p.feel.includes(f); p.row.hidden = !!f && !p.feel.includes(f); });
    const n = places.filter(p => !p.row.hidden).length; title.textContent = f ? `${['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][n] || n} places, nearest first.` : titleAll; said.textContent = f ? `${n} on the map.` : '';
  }
  places.forEach(p => {
    p.link.addEventListener('click', e => { e.preventDefault(); sel === p ? reset() : pick(p, false); });
    p.row.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') glow(p); }); p.row.addEventListener('pointerleave', () => glow(null));
    p.link.addEventListener('focus', () => glow(p)); p.link.addEventListener('blur', () => glow(null));
    p.row.addEventListener('click', e => { if (!e.target.closest('a')) p.link.click(); });
  });
  $('[data-feels]').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; filter(b.dataset.feel); reset(); if (feel) said.textContent = `${places.filter(p => !p.row.hidden).length} on the map.`; });
  all.addEventListener('click', () => { filter(''); reset(); });
  $$('[data-zoom]').forEach(b => b.addEventListener('click', () => { const k = Math.min(12, Math.max(wide().k * .9, cam.k * (b.dataset.zoom > 0 ? 1.7 : 1 / 1.7))); go({ ...cam, k }, true); }));
  addEventListener('keydown', e => { if (e.key === 'Escape' && moved && root.contains(document.activeElement)) reset(); });

  // drag to move about. Up and down on a phone still scrolls the page.
  let d = null;
  map.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button,a')) return; d = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, go: false }; });
  addEventListener('pointermove', e => {
    if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.go) { if (Math.hypot(dx, dy) < 6) return; d.go = true; cancelAnimationFrame(raf); moved = true; root.classList.add('is-away', 'is-moving', 'is-drag'); $$('.is-out').forEach(n => n.classList.remove('is-out')); all.hidden = false; }
    cam = { k: cam.k, x: Math.min(1500, Math.max(0, d.cx - dx / cam.k)), y: Math.min(1050, Math.max(0, d.cy - dy / cam.k)) }; place();
  });
  const drop = () => { if (d && d.go) { root.classList.remove('is-drag'); settle(); } d = null; };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

  addEventListener('hashchange', () => { const p = places.find(q => '#' + q.id === location.hash); if (p && p !== sel) pick(p, true); });

  let first = true;
  new ResizeObserver(() => {
    const w = map.clientWidth, h = map.clientHeight; if (w < 240 || h < 160 || (w === W && Math.abs(h - H) < 2)) return;
    W = w; H = h; cancelAnimationFrame(raf);
    cam = sel ? (sel.home ? fit([sel], pads(), 1) : fit([home, sel], pads(), 5)) : wide(); if (!sel) { moved = false; root.classList.remove('is-away'); all.hidden = true; } settle();
    if (first) { first = false; const p = places.find(q => '#' + q.id === location.hash); if (p) pick(p, true); }
  }).observe(map);
  if (document.fonts) document.fonts.ready.then(() => cam && settle());
})();

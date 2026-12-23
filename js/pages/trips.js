// Surf trips: the way across draws as you scroll. Tap an island and it draws to there. Without this file the chart is simply finished.
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)], still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  // dated trips drop off the day after they end, even if nobody rebuilds the page
  const today = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10), rows = $$('[data-tr-until]');
  rows.forEach(r => { if (r.dataset.trUntil < today) r.remove(); });
  if (rows.length && !$$('[data-tr-until]').length) { $$('[data-tr-none]').forEach(e => { e.hidden = false; }); $$('[data-tr-after]').forEach(e => e.remove()); }

  const box = document.querySelector('.tr-chart'), stops = box.dataset.stops.split(',').map(Number), leave = box.dataset.spurs.split(',').map(Number);
  const ENDS = { bali: stops[1], lombok: stops[2], sumbawa: 1 }, STARTS = { bali: 0, lombok: stops[1], sumbawa: stops[2] };
  const draws = $$('[data-tr-draw]').map(el => {
    const ink = el.querySelector('.tr-ink:not(.tr-ink-spur)'), spurs = $$('.tr-ink-spur', el), board = el.querySelector('.tr-board');
    const o = { el, ink, spurs, board, from: +el.dataset.from, to: +el.dataset.to, p: 0, goal: 0, len: 0, held: false, big: !!el.closest('.tr-chart') };
    return o;
  });
  const legs = Object.fromEntries($$('[data-tr-leg]').map(a => [a.dataset.trLeg, a]));
  function mark(name) {
    $$('.tr-chart [data-isle]').forEach(i => i.classList.toggle('is-on', i.dataset.isle === name));
    $$('[data-tr-go]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.trGo === name)));
    Object.entries(legs).forEach(([k, a]) => a.classList.toggle('is-on', k === name));
  }
  function paint(o) {
    const p = o.p;
    o.ink.style.strokeDashoffset = 1 - p;
    o.spurs.forEach((s, i) => { s.style.strokeDashoffset = 1 - Math.max(0, Math.min(1, (p - leave[i] - .05) / .1)); }); // a side road fills in just after the board passes its turn-off
    if (!o.len) o.len = o.ink.getTotalLength();
    const on = p > .002 && p < .999 && Math.abs(o.goal - p) > .0008;
    if (on) {
      const a = o.ink.getPointAtLength(o.len * Math.max(0, p - .004)), b = o.ink.getPointAtLength(o.len * p);
      o.board.setAttribute('transform', `translate(${b.x} ${b.y}) rotate(${Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + 90}) scale(${o.el.classList.contains('tr-draw-s') ? 1.7 : .8})`);
    }
    o.board.toggleAttribute('hidden', !on);
  }
  let raf = 0, then = 0;
  function tick(t) {
    const dt = Math.min(48, t - then || 16); then = t; raf = 0; let more = false;
    draws.forEach(o => {
      const gap = o.goal - o.p; if (!gap) return;
      const max = dt * (o.to - o.from) / 2600, step = Math.sign(gap) * Math.min(Math.abs(gap), max); // whole way in 2.6 seconds at most
      o.p = Math.abs(gap) < 1e-4 ? o.goal : o.p + step; paint(o); if (o.p !== o.goal) more = true;
    });
    if (more) raf = requestAnimationFrame(tick);
  }
  const go = () => { if (!raf) { then = performance.now(); raf = requestAnimationFrame(tick); } };
  function onScroll() {
    draws.forEach(o => {
      if (o.held) return;
      const r = o.el.getBoundingClientRect(); if (!r.width) return;
      const f = Math.max(0, Math.min(1, (innerHeight * .82 - r.top) / (innerHeight * .34 + r.height * .5))); // done while the whole drawing is in view
      o.goal = Math.max(o.goal, o.from + (o.to - o.from) * f);
    });
    go();
  }
  if (!still) {
    draws.forEach(o => { o.p = o.goal = o.from; paint(o); });
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); onScroll();
  }
  const main = draws.find(o => o.big);
  function choose(name) {
    mark(name);
    if (!still) { main.held = true; main.p = STARTS[name]; main.goal = ENDS[name]; paint(main); go(); }
    // bring its words into view under the chart, only if they are off the screen
    const a = legs[name], r = a.getBoundingClientRect(), room = innerHeight - 24;
    if (r.top + Math.min(r.height, 260) > room) scrollBy({ top: Math.min(r.top + Math.min(r.height, 260) - room, main.el.getBoundingClientRect().top - 72), behavior: still ? 'auto' : 'smooth' });
  }
  $$('[data-tr-go]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => choose(b.dataset.trGo)); });
  $$('.tr-chart [data-isle]').forEach(i => i.addEventListener('click', () => choose(i.dataset.isle)));
  // point at a wave in the words, and its mark lights on the chart
  $$('[data-tr-spot]').forEach(d => {
    const set = on => $$(`[data-spot="${d.dataset.trSpot}"]`).forEach(e => e.classList.toggle('is-lit', on));
    d.addEventListener('pointerenter', () => set(true)); d.addEventListener('pointerleave', () => set(false));
  });
})();

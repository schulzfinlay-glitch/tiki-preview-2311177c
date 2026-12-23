// Tiki Tani: the bar as the site menu. Takes the colour of
// whatever sits under it after the first screen, and runs the phone menu sheet.
(() => {
  const bar = document.getElementById('bar');
  if (!bar) return;
  const toggle = document.getElementById('barToggle'), panel = document.getElementById('barMenu');
  const links = [];  // every link goes to a page of its own; build.mjs marks the current one
  const small = matchMedia('(max-width:959.98px)');
  const token = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const clear = bg => !bg || bg === 'transparent' || /,\s*0\)$/.test(bg);

  // ---------- colour and current link ----------
  let last = {}, ticking = false;
  function update() {
    ticking = false;
    const y = scrollY, PAD = 77, mid = bar.offsetHeight / 2; // PAD: just past html scroll-padding-top (76px), so a jump lands inside its section
    // sections can arrive late or be missing: look them up each time
    const secs = [...document.querySelectorAll('main section')];
    const themed = [...secs, ...document.querySelectorAll('footer[data-theme]')];

    // current link: the last landmark (a linked target or any named section) whose top has passed the bar
    const marks = new Map();
    secs.forEach(s => { if (s.id) marks.set(s, null); });
    links.forEach(a => { const el = document.getElementById(a.hash.slice(1)); if (el) marks.set(el, a); });
    let cur = null, best = -Infinity;
    marks.forEach((a, el) => { const top = el.getBoundingClientRect().top; if (top <= PAD && top >= best) { best = top; cur = a; } });
    if (cur !== last.cur) { last.cur = cur; links.forEach(a => a === cur ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')); }

    // colour: follow whatever sits under the middle of the bar
    let under = null;
    for (const el of themed) { const r = el.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) under = el; }
    const lastSec = secs[secs.length - 1];
    const theme = under ? under.dataset.theme || '' : (lastSec && lastSec.getBoundingClientRect().bottom <= mid ? 'night' : '');
    const first = secs[0];
    const backed = y > Math.min(24, first ? first.getBoundingClientRect().bottom + y - PAD : 0); // early enough that the bar never sits bare on text
    if (theme !== last.theme || under !== last.under) {
      last.theme = theme; last.under = under;
      bar.classList.toggle('is-dark', !!theme);
      let bg = '';
      for (let el = under; el && el !== document.body && clear(bg); el = el.parentElement) bg = getComputedStyle(el).backgroundColor;
      if (clear(bg)) bg = token(theme === 'night' ? '--tt-night' : theme === 'dark' ? '--tt-dark' : '--tt-haze');
      bar.style.setProperty('--bar-bg', bg);
    }
    if (backed !== last.backed) bar.classList.toggle('is-backed', last.backed = backed);
  }
  const ask = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  update();
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  addEventListener('load', ask);
  if ('ResizeObserver' in window) new ResizeObserver(ask).observe(document.body);

  // ---------- phone menu ----------
  if (!toggle || !panel) return;
  const root = document.documentElement;
  let open = false;
  const focusables = () => [...bar.querySelectorAll('a[href],button:not([disabled])')].filter(el => el.getClientRects().length);
  function set(on, refocus) {
    if (on === open) return;
    open = on;
    bar.classList.toggle('is-open', on);
    toggle.setAttribute('aria-expanded', String(on));
    toggle.textContent = on ? 'Close' : 'Menu';
    root.style.overflow = on ? 'hidden' : '';
    if (on) { panel.scrollTop = 0; const f = bar.querySelector('.bar-nav a'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30); }
    else if (refocus) toggle.focus({ preventScroll: true });
  }
  toggle.addEventListener('click', () => set(!open, true));
  // a link, the logo or Book closes the sheet and then does its own job
  bar.addEventListener('click', e => { if (open && e.target.closest('a,[data-book]')) set(false, false); });
  document.addEventListener('keydown', e => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); set(false, true); return; }
    if (e.key !== 'Tab') return;
    const f = focusables(), a = f[0], z = f[f.length - 1];
    if (!bar.contains(document.activeElement)) { e.preventDefault(); a.focus(); }
    else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });
  const onSize = () => { if (!small.matches) set(false, false); };
  small.addEventListener ? small.addEventListener('change', onSize) : small.addListener(onSize);
})();

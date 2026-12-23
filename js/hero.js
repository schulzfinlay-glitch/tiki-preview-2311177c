// Tiki Tani hero: the name hangs back while the beach comes up, until it has set behind the palms. The two booking
// buttons ride down with it, so they never slide across the letters, and stop above the walkers' heads.
// Transform only, off under reduced motion. Fractions are of the uncropped photo (--full in css/0-hero.css).
(() => {
  const hero = document.querySelector('.hero'), word = hero && hero.querySelector('.hero-word');
  if (!word) return;
  const cta = hero.querySelector('.hero-cta'), photo = hero.querySelector('.hero-photo img'), cut = hero.querySelector('.hero-people img');
  const still = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 760px)');
  let height = 1, travel = 0, ride = 0, rate = 0, queued = false;

  function draw() {
    queued = false;
    if (still.matches) { word.style.transform = cta.style.transform = ''; return; }
    const d = Math.max(0, Math.min(scrollY, height)) * rate;
    word.style.transform = `translate3d(0,${Math.min(d, travel).toFixed(1)}px,0)`;
    cta.style.transform = `translate3d(0,${Math.min(d, ride).toFixed(1)}px,0)`;
  }
  function measure() {
    word.style.transform = cta.style.transform = '';
    const m = narrow.matches, h = hero.getBoundingClientRect(), w = word.getBoundingClientRect(), c = cta.getBoundingClientRect(), p = photo.getBoundingClientRect();
    const [from, to] = m ? [.14, .88] : [.10, .90], full = p.height / (to - from), zero = p.top - h.top - from * full, at = f => zero + f * full;
    height = h.height;
    rate = m ? .62 : 1;
    const land = cut && cut.naturalWidth;
    travel = land ? Math.max(0, at(m ? .655 : .495) - (w.top - h.top + w.height / 2)) : 0;
    ride = land ? Math.max(0, Math.min(travel, at(.54) - (c.bottom - h.top))) : 0;
    draw();
  }
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  if (cut && !cut.complete) cut.addEventListener('load', measure, { once: true });
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', measure);
  addEventListener('load', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  still.addEventListener('change', measure);
  measure();
})();

// The 3D board is the heaviest thing on the page, so it waits until the beach photo is on screen and the browser has a quiet moment.
(() => {
  const here = new URL(document.currentScript.src), photo = document.querySelector('.hero-photo img');
  const flat = () => { // no connection for it: the still pictures of the board stand in
    document.documentElement.classList.add('no-webgl');
    document.querySelectorAll('.slot img[data-poster]').forEach(img => { img.src = new URL('../assets/board-poster.png', here).href; });
  };
  const load = () => import(new URL('board/main.js', here).href + here.search).catch(flat);
  const soon = () => requestAnimationFrame(() => ('requestIdleCallback' in window ? requestIdleCallback(load, { timeout: 1500 }) : setTimeout(load, 200)));
  if (!photo || photo.complete) soon();
  else ['load', 'error'].forEach(e => photo.addEventListener(e, soon, { once: true }));
})();

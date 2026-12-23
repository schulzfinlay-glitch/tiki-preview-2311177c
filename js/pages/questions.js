// Questions: search as you type, arrow keys through the matches, and links to a question by #id.
(() => {
  const form = document.querySelector('[data-qs-search]');
  if (!form) return;
  const input = form.querySelector('input'), clear = form.querySelector('[data-qs-clear]');
  const list = document.getElementById('qsList'), count = document.getElementById('qsCount'), none = list.querySelector('[data-qs-none]'), noneAsk = list.querySelector('[data-qs-none-ask]');
  const groups = [...list.querySelectorAll('.qs-group')], items = [...list.querySelectorAll('.qs-item')];
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const norm = s => s.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const index = items.map(el => ({ el, q: ' ' + norm(el.querySelector('h3').textContent), also: ' ' + norm(el.dataset.also), a: ' ' + norm([...el.querySelectorAll('.qs-a p')].map(p => p.textContent).join(' ')), group: ' ' + norm(el.closest('.qs-group').querySelector('.qs-name').textContent) }));
  const SKIP = new Set('a an the is are do does i im you your we my me to of for in on at it and or can what how when where which will be with from if need there have get any'.split(' '));
  const full = count.textContent;
  let shown = items;
  form.hidden = false;

  function stems(raw) {
    const w = norm(raw).split(' ').filter(Boolean), keep = w.filter(x => !SKIP.has(x));
    // "lessons" finds "lesson", "surfing" finds "surf"
    return (keep.length ? keep : w).map(x => x.length > 5 ? x.replace(/(ing|ies|es|s)$/, '') : x.length > 3 ? x.replace(/s$/, '') : x);
  }
  function run() {
    const raw = input.value.trim(), words = stems(raw), on = words.length > 0;
    const hit = (t, w) => t.includes(' ' + w);
    // the question and its "also" words first; the answers are only searched when those find nothing
    const near = r => w => hit(r.q, w) || hit(r.also, w) || hit(r.group, w);
    let rows = index.filter(r => words.every(near(r)));
    if (!rows.length) rows = index.filter(r => words.every(w => near(r)(w) || (w.length > 2 && hit(r.a, w))));
    shown = on ? rows.map(r => r.el) : items;
    items.forEach(el => { el.hidden = !shown.includes(el); });
    groups.forEach(g => { g.hidden = !g.querySelector('.qs-item:not([hidden])'); });
    list.classList.toggle('is-searching', on);
    clear.hidden = !input.value;
    none.hidden = shown.length > 0;
    noneAsk.dataset.askNote = raw;
    count.textContent = !on ? full : !shown.length ? `Nothing here for “${raw}”.` : shown.length === 1 ? 'One answer.' : `${shown.length} questions about that.`;
  }
  const head = el => el.querySelector('summary');
  const show = (el, how) => el.scrollIntoView({ block: how || 'start', behavior: calm.matches ? 'auto' : 'smooth' });
  function reset() { input.value = ''; run(); }

  input.addEventListener('input', () => {
    run();
    // on a phone the keyboard covers half the screen: bring the line up under the bar so the matches show
    if (innerWidth < 821 && input.getBoundingClientRect().top > 150) form.scrollIntoView({ block: 'start', behavior: 'instant' });
  });
  form.addEventListener('submit', e => { e.preventDefault(); if (input.value.trim() && shown[0]) { shown[0].open = true; head(shown[0]).focus({ preventScroll: true }); show(shown[0]); } });
  clear.addEventListener('click', () => { reset(); input.focus(); });
  form.addEventListener('click', e => { const b = e.target.closest('[data-qs-try]'); if (!b) return; input.value = b.dataset.qsTry; run(); show(list); });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape' && input.value) { e.preventDefault(); reset(); }
    if (e.key === 'ArrowDown' && shown[0]) { e.preventDefault(); head(shown[0]).focus(); }
  });
  list.addEventListener('keydown', e => {
    const at = shown.indexOf(e.target.closest('summary')?.parentElement);
    if (at < 0) return;
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: shown.length - 1 }[e.key];
    if (e.key === 'Escape') { reset(); input.focus(); return; }
    if (to === undefined) return;
    e.preventDefault();
    if (to < 0) input.focus(); else if (shown[to]) head(shown[to]).focus();
  });

  // links: opening a question puts it in the address, so it can be copied; a link to one opens it
  items.forEach(el => head(el).addEventListener('click', () => { history.replaceState(null, '', el.open ? location.pathname + location.search : '#' + el.id); }));
  function fromHash() {
    let el; try { el = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { return; }
    if (!el || !items.includes(el)) return;
    if (el.hidden) reset();
    el.open = true;
    el.scrollIntoView({ block: 'start', behavior: 'instant' });
    head(el).focus({ preventScroll: true });
  }
  addEventListener('hashchange', fromHash);
  if (location.hash) { fromHash(); addEventListener('load', () => setTimeout(fromHash, 60)); }
})();

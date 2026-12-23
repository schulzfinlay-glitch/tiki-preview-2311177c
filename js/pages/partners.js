// The signpost preview: what an owner types is painted on the plank and carried into the message.
// Text only goes in through textContent and setAttribute, and nothing is stored.
(() => {
  const $ = id => document.getElementById(id);
  const form = $('ptForm');
  if (!form) return;
  const inName = $('ptInName'), inKind = $('ptInKind'), inOther = $('ptInOther'), inArea = $('ptInArea');
  const other = $('ptOther'), plank = $('ptPlank'), name = $('ptName'), line = $('ptLine'), send = $('ptSend'), say = $('ptSay');
  const blank = { name: name.textContent, line: line.textContent };
  const clean = el => el.value.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, el.maxLength > 0 ? el.maxLength : 32);

  // letters as big as the plank allows; a long name drops to two lines before it gets too small to read
  function fit(el) {
    el.style.fontSize = ''; el.style.whiteSpace = 'nowrap';
    const max = parseFloat(getComputedStyle(el).fontSize), room = el.clientWidth, need = el.scrollWidth;
    if (need <= room) return;
    const size = Math.floor(max * room / need), min = max * .66;
    if (size < min) el.style.whiteSpace = 'normal';
    el.style.fontSize = Math.max(size, min) + 'px';
  }
  const fitAll = () => document.querySelectorAll('.pt-plank-name').forEach(fit);

  let timer;
  function paint() {
    const n = clean(inName), k = inKind.value === 'other' ? clean(inOther) : inKind.value, a = clean(inArea);
    other.hidden = inKind.value !== 'other';
    name.textContent = n || blank.name;
    line.textContent = [k, a].filter(Boolean).join(', ') || blank.line;
    plank.classList.toggle('is-painted', !!n);
    fit(name);
    const note = [n, k, a].filter(Boolean).join(', ');
    // the ask panel takes these over as answers, so it never asks for them again (ask/ask.js)
    send.setAttribute('data-ask-fields', JSON.stringify({ ...(n && { name: n }), ...(k && { kind: k }), ...(a && { area: a }) }));
    clearTimeout(timer);
    timer = setTimeout(() => { say.textContent = note ? 'The signpost now reads: ' + note : ''; }, 900);
  }
  form.addEventListener('input', paint);
  form.addEventListener('change', paint);
  form.addEventListener('submit', e => e.preventDefault());
  // Enter walks to the next field, then to the button
  form.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.isComposing) return;
    e.preventDefault();
    const stops = [...form.querySelectorAll('input,select,button')].filter(el => el.offsetParent);
    stops[stops.indexOf(e.target) + 1]?.focus();
  });
  paint(); fitAll();
  document.fonts?.ready.then(fitAll);
  addEventListener('resize', fitAll);
})();

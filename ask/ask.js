// Tiki Tani ask panel. Anything with [data-ask="<topic>"] opens it; data-ask-note adds a line;
// data-ask-fields='{"name":"..."}' fills answers in, keyed by question id (see handOver).
// It writes a WhatsApp message from a few answers. Nothing is sent or stored: the visitor sees the
// message, opens WhatsApp with it and presses send there. Wording lives in ask.topics.js.
// Shares the booking panel's look (book/book.css). window.TikiAsk.open(topic, note, fields) opens it from code.

import { TOPICS, GREETING, NOTE, WHATSAPP, WHATSAPP_NICE } from './ask.topics.js';
import { baliDate, addDays } from '../book/book.rules.js';

const sheet = (path) => {
  const href = new URL(path, import.meta.url).href;
  if ([...document.querySelectorAll('link[rel~="stylesheet"]')].some((l) => l.href.split('?')[0] === href)) return;
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: href + new URL(import.meta.url).search }));
};
sheet('../book/book.css'); sheet('./ask.css');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LONG = 600, LINE = 120, MOST = 20;
// The message grows as it is written: keep the field being typed in from sliding under it.
const grow = new ResizeObserver(() => { const f = document.activeElement; if (f && f.closest('.ask-qs .bk-field')) f.scrollIntoView({ block: 'nearest' }); });
let dlg, form, opener = null, topic = 'hello', note = '', downOn = null, openedAt = 0;
const kept = {}; // answers per topic, in memory only: closing the panel by mistake loses nothing
const given = {}; // what the page itself filled in per topic, so a changed or cleared field on the page wins next time
let folded = []; // ids of filled-in answers shown as a summary instead of as questions
const answers = () => (kept[topic] ||= {});
const T = () => TOPICS[topic];

/* ---------- words ---------- */

// Whole characters only: a length limit can cut an emoji in half, and half of one breaks the link.
const clean = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
  .replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const fmt = (d, opt) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opt }).format(new Date(d + 'T00:00:00Z'));
const dayWords = (d) => fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', '');
/** Puts an answer in a sentence without doubling its full stop. */
const put = (tpl, a) => tpl.replace(/\{\}(\.?)/, (m, dot) => a + (dot && /[.!?…]$/.test(a) ? '' : dot));

const today = () => baliDate(Date.now());
function dateFault(d, after) {
  if (!d) return '';
  if (d < today()) return 'That day has passed in Bali. Pick a later one.';
  if (after && d <= after) return 'Pick a day after you arrive.';
  if (d > addDays(today(), 730)) return 'Check the year on that one.';
  return '';
}

function monthsAhead() {
  const [y, m] = today().split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7));
}
function monthWords(picked) {
  const years = {};
  [...picked].sort().forEach((k) => (years[k.slice(0, 4)] ||= []).push(fmt(k + '-01', { month: 'long' })));
  return Object.entries(years).map(([y, m]) => `${list(m)} ${y}`).join(', and ');
}

const answered = (q) => { const v = answers()[q.id]; return Array.isArray(v) ? v.length > 0 : q.kind === 'stay' ? !!(v && v.from) : typeof v === 'number' ? true : !!clean(v); };

function sentence(q, we) {
  const v = answers()[q.id];
  if (!answered(q)) return '';
  if (q.kind === 'one') { const o = q.options.find((x) => x.label === v); return o ? (we && o.we) || o.say : ''; }
  if (q.kind === 'some') return put(q.say, list(q.options.filter((o) => v.includes(o.label)).map((o) => o.say)));
  if (q.kind === 'count') return v === 1 ? q.one : put(q.many, v >= MOST ? `${MOST} or more` : String(v));
  if (q.kind === 'date') return dateFault(v) ? '' : put(q.say, dayWords(v));
  if (q.kind === 'months') { const m = v.filter((k) => monthsAhead().includes(k)); return m.length ? put(q.say, monthWords(m)) : ''; }
  if (q.kind === 'stay') {
    if (dateFault(v.from)) return '';
    return v.to && !dateFault(v.to, v.from) ? put(q.sayBoth.replace('{to}', () => dayWords(v.to)), dayWords(v.from)) : put(q.say, dayWords(v.from));
  }
  return put(q.say, clean(v));
}

function message() {
  const t = T(), n = answers().count, we = typeof n === 'number' && n > 1;
  const near = [t.opens, note && put(NOTE, note)], own = [];
  t.questions.forEach((q) => (q.ownLine || q.kind === 'long' ? own : near).push(sentence(q, we)));
  const ends = (we && t.endsWe) || t.ends, head = GREETING + near.filter(Boolean).join(' ');
  return [head.trim(), ...own, ends].filter(Boolean).join('\n\n');
}
const link = () => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message())}`;

/* ---------- the panel ---------- */

function build() {
  dlg = document.createElement('dialog');
  dlg.className = 'bk-panel ask-panel';
  dlg.setAttribute('aria-labelledby', 'ask-h');
  dlg.innerHTML = `<div class="bk-sheet">
    <header class="bk-head"><p class="bk-brand">Ask Tiki Tani</p>
      <button type="button" class="bk-close" data-do="close" aria-label="Close this panel">Close</button></header>
    <form class="ask-form" novalidate></form></div>`;
  document.body.append(dlg);
  form = dlg.querySelector('form');
  dlg.addEventListener('pointerdown', (e) => { downOn = e.target; });
  dlg.addEventListener('click', onClick);
  dlg.addEventListener('close', () => { if (opener && opener.isConnected) opener.focus(); });
  form.addEventListener('input', onInput);
  form.addEventListener('focusout', onLeave);
  form.addEventListener('submit', (e) => e.preventDefault()); // Enter in a field must never send or leave
}

const msgId = (q) => `ask-${q.id}-msg`;
const under = (q) => `<p class="bk-msg" id="${msgId(q)}"${q.hint ? '' : ' hidden'}>${esc(q.hint || '')}</p>`;
const mark = (q) => (q.required ? '' : ' <span class="ask-opt">optional</span>');

function question(q) {
  const v = answers()[q.id], id = 'ask-' + q.id, by = `aria-describedby="${msgId(q)}"`;
  if (q.kind === 'text' || q.kind === 'long') {
    const attrs = `id="${id}" name="${q.id}" ${by}${q.required ? ' required' : ''}`;
    return `<div class="bk-field"><label for="${id}">${esc(q.label)}${mark(q)}</label>${q.kind === 'text'
      ? `<input type="text" ${attrs} maxlength="${LINE}" autocomplete="${q.id === 'name' ? 'organization' : 'off'}" value="${esc(v)}">`
      : `<textarea ${attrs} rows="4" maxlength="${LONG}">${esc(v)}</textarea>`}${under(q)}</div>`;
  }
  const max = addDays(today(), 730);
  if (q.kind === 'date') return `<div class="bk-field"><label for="${id}">${esc(q.label)}${mark(q)}</label>
    <input type="date" id="${id}" name="${q.id}" ${by} min="${today()}" max="${max}" value="${esc(v)}">${under(q)}</div>`;
  let inner = '';
  if (q.kind === 'one' || q.kind === 'some') {
    const on = (o) => (q.kind === 'one' ? v === o.label : (v || []).includes(o.label));
    // Even counts sit two by two, three short ones side by side, anything else is one full-width list, so no box is left alone on a row.
    inner = `<div class="ask-picks${q.options.length % 2 === 0 ? ' ask-two' : q.options.length === 3 && q.options.every((o) => o.label.length < 13) ? ' ask-three' : ''}">${q.options.map((o) => `<label class="ask-pick"><input type="${q.kind === 'one' ? 'radio' : 'checkbox'}" name="${q.id}" value="${esc(o.label)}"${on(o) ? ' checked' : ''}${q.required ? ' required' : ''}><span>${esc(o.label)}</span></label>`).join('')}</div>`
      + (q.options.some((o) => o.hintBook) ? `<div class="ask-aside" data-aside="${q.id}" role="status"></div>` : '');
  }
  if (q.kind === 'months') inner = `<div class="ask-picks ask-months">${monthsAhead().map((k) => `<label class="ask-pick"><input type="checkbox" name="${q.id}" value="${k}" aria-label="${fmt(k + '-01', { month: 'long', year: 'numeric' })}"${(v || []).includes(k) ? ' checked' : ''}><span>${fmt(k + '-01', { month: 'short' }).slice(0, 3)}<small>${k.slice(0, 4)}</small></span></label>`).join('')}</div>`;
  if (q.kind === 'stay') inner = `<div class="ask-dates">${[['from', 'Arrive', today()], ['to', 'Leave', addDays((v && v.from) || today(), 1)]].map(([k, l, min]) => `<div><label for="${id}-${k}">${l}${k === 'to' ? ' <span class="ask-opt">optional</span>' : ''}</label><input type="date" id="${id}-${k}" name="${q.id}.${k}" ${by} min="${min}" max="${max}" value="${esc(v && v[k])}"${k === 'from' ? ' required' : ''}></div>`).join('')}</div>`;
  if (q.kind === 'count') inner = `<div class="bk-stepper">
      <button type="button" class="bk-pm" data-do="less" data-q="${q.id}" aria-label="One fewer" ${by}>&minus;</button>
      <output class="bk-qty" id="${id}" aria-live="polite"></output>
      <button type="button" class="bk-pm" data-do="more" data-q="${q.id}" aria-label="One more" ${by}>+</button></div>`;
  return `<fieldset class="bk-field ask-set ask-set-${q.kind}" id="${id}-set" ${by}><legend>${esc(q.label)}${q.kind === 'stay' ? '' : mark(q)}</legend>${inner}${under(q)}</fieldset>`;
}

/** One answer as a few words, for the summary of what the page already knows. */
function inWords(q) {
  const v = answers()[q.id];
  if (q.kind === 'date') return dayWords(v);
  if (q.kind === 'stay') return [v.from, v.to].filter(Boolean).map(dayWords).join(' to ');
  if (q.kind === 'months') return monthWords(v);
  return Array.isArray(v) ? list(v) : String(v);
}

function summary() {
  const rows = T().questions.filter((q) => folded.includes(q.id));
  return rows.length ? `<div class="ask-got" id="ask-got"><dl class="bk-sofar">${rows.map((q) => `<div><dt>${esc(q.label)}</dt><dd>${esc(inWords(q))}</dd></div>`).join('')}</dl>
    <button type="button" class="ask-link" data-do="change">Change these</button></div>` : '';
}

function unfold() {
  const first = folded[0];
  folded = []; render();
  (form.querySelector(`[name="${first}"], [name^="${first}."]`) || form.querySelector(`[data-do="more"][data-q="${first}"]`)).focus();
}

function render() {
  const t = T(), shown = t.questions.filter((q) => !folded.includes(q.id));
  form.innerHTML = `<div class="ask-qs"><p class="bk-step">${esc(t.label)}</p><h2 id="ask-h" tabindex="-1">${esc(t.title)}</h2>
      <p class="ask-intro">${esc(t.intro)}</p>${summary()}${shown.map(question).join('')}</div>
    <section class="ask-foot" aria-labelledby="ask-foot-h">
      <h3 id="ask-foot-h">Your message</h3>
      <div class="ask-note" id="ask-note" tabindex="0" role="group" aria-label="The message as it will read"></div>
      <a class="bk-btn bk-btn-main" id="ask-go" target="_blank" rel="noopener" data-do="go">Open WhatsApp<span class="ask-sr"> in a new tab</span></a>
      <p class="ask-plain">Nothing is sent until you press send in WhatsApp. We don't store what you write here.</p>
      <button type="button" class="ask-link" data-do="copy">No WhatsApp? Copy the message</button>
      <p class="ask-status" role="status"></p>
    </section>`;
  shown.filter((q) => q.kind === 'count').forEach(paintCount);
  shown.forEach(paintAside);
  grow.disconnect(); grow.observe(form.querySelector('.ask-foot'));
  update();
}

function paintCount(q) {
  const n = answers()[q.id], out = form.querySelector('#ask-' + q.id);
  out.textContent = n == null ? 'Not sure yet' : n >= MOST ? `${MOST} or more` : n === 1 ? (q.id === 'count' && q.label.includes('surfers') ? '1 surfer' : 'Just me') : String(n);
  out.classList.toggle('ask-unset', n == null);
  const off = (what, is) => form.querySelector(`[data-do="${what}"][data-q="${q.id}"]`).setAttribute('aria-disabled', String(is));
  off('less', n == null); off('more', n >= MOST);
}

function paintAside(q) {
  const box = form.querySelector(`[data-aside="${q.id}"]`);
  if (!box) return;
  const o = q.options.find((x) => x.label === answers()[q.id]), h = o && o.hintBook;
  box.innerHTML = h && window.TikiBook ? `<p>${esc(h.text)}</p><button type="button" class="ask-link" data-book="${esc(h.service)}">${esc(h.button)}</button>` : '';
}

function update() {
  form.querySelector('#ask-note').replaceChildren(...message().split('\n\n').map((x) => Object.assign(document.createElement('p'), { textContent: x })));
  form.querySelector('#ask-go').href = link();
  form.querySelector('.ask-status').textContent = '';
}

/* ---------- checking ---------- */

function fault(q) {
  const v = answers()[q.id];
  if (q.kind === 'date') { const f = dateFault(v); if (f) return f; }
  if (q.kind === 'stay' && v) { const f = dateFault(v.from) || dateFault(v.to, v.from); if (f) return f; }
  return q.required && !answered(q) ? q.need : '';
}
const fieldsOf = (q) => [...form.querySelectorAll(`[name="${q.id}"], [name^="${q.id}."]`)];

function say(q, bad) {
  const p = form.querySelector('#' + msgId(q)), text = bad || q.hint || '';
  p.textContent = text; p.hidden = !text; p.classList.toggle('bk-msg-bad', !!bad);
  const v = answers()[q.id];
  fieldsOf(q).forEach((el) => {
    // of the two dates, only the wrong one is marked
    const mine = q.kind !== 'stay' ? bad : bad && (el.name.endsWith('.to') ? !!(v && v.from && !dateFault(v.from)) : !(v && v.from && !dateFault(v.from)));
    if (mine) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
  });
  const set = form.querySelector(`#ask-${q.id}-set`);
  if (set) set.classList.toggle('ask-bad', !!bad);
}

/** True when the message is ready. Otherwise says what is missing and goes to the first gap. */
function ready() {
  const t = T();
  let first = null;
  if (t.questions.some((q) => folded.includes(q.id) && fault(q))) { folded = []; render(); }
  t.questions.filter((q) => !folded.includes(q.id)).forEach((q) => { const f = fault(q); say(q, f); if (f && !first) first = q; });
  if (!first && t.needsOne && !t.questions.some((q) => t.needsOne.includes(q.id) && answered(q))) {
    first = t.questions.find((q) => q.id === t.needsOne[0]); say(first, t.needsOneText);
  }
  if (!first) return true;
  const el = fieldsOf(first).find((x) => x.getAttribute('aria-invalid')) || form.querySelector(`[data-do="more"][data-q="${first.id}"]`);
  el.focus();
  (el.closest('.bk-field') || el).scrollIntoView({ block: 'nearest' });
  return false;
}

/* ---------- events ---------- */

function onInput(e) {
  const [id, part] = e.target.name.split('.'), q = T().questions.find((x) => x.id === id), a = answers();
  if (!q) return;
  if (q.kind === 'one') a[id] = e.target.value;
  else if (q.kind === 'some' || q.kind === 'months') a[id] = fieldsOf(q).filter((x) => x.checked).map((x) => x.value);
  else if (q.kind === 'stay') {
    a[id] = { ...a[id], [part]: e.target.value };
    if (part === 'from' && e.target.value && !dateFault(e.target.value)) form.querySelector(`[name="${id}.to"]`).min = addDays(e.target.value, 1);
  } else a[id] = e.target.value;
  // Clear a complaint once it is fixed. New ones wait until the field is left, so nobody is told off mid-word.
  if (!fault(q)) say(q, '');
  if (T().needsOne) T().questions.filter((x) => T().needsOne.includes(x.id)).forEach((x) => say(x, ''));
  paintAside(q);
  update();
}

function onLeave(e) {
  if (e.target.type !== 'date' || !e.target.value) return;
  const q = T().questions.find((x) => x.id === e.target.name.split('.')[0]), f = q && fault(q);
  if (f) say(q, f);
}

function status(text) { form.querySelector('.ask-status').textContent = text; }

async function copy() {
  if (!ready()) return;
  try {
    await navigator.clipboard.writeText(message());
    status(`Copied. Paste it in a message to ${WHATSAPP_NICE}.`);
  } catch {
    const box = form.querySelector('#ask-note'), r = document.createRange();
    r.selectNodeContents(box);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    box.focus();
    status(`Your browser would not copy it. The message is selected, so copy it yourself and send it to ${WHATSAPP_NICE}.`);
  }
}

function onClick(e) {
  // The dimmed page behind closes the panel, but not when a drag to select text ends out there.
  // Nor does the second half of a double click on the button that opened it.
  if (e.target === dlg) { if (downOn === dlg && (e.detail < 2 || performance.now() - openedAt > 600)) dlg.close(); return; }
  if (e.target.closest('[data-book]')) return dlg.close(); // booking opens next, from the same click
  const t = e.target.closest('[data-do]');
  if (!t) return;
  const act = t.dataset.do;
  if (act === 'close') return dlg.close();
  if (act === 'copy') return copy();
  if (act === 'change') return unfold();
  if (act === 'go') {
    if (!ready()) return e.preventDefault();
    return status('WhatsApp opens in a new tab with this message. Press send there and it reaches us.');
  }
  if (t.getAttribute('aria-disabled') === 'true') return;
  const q = T().questions.find((x) => x.id === t.dataset.q), a = answers(), n = a[q.id];
  if (act === 'more') a[q.id] = Math.min(MOST, (n || 0) + 1);
  else if (n <= 1) delete a[q.id]; else a[q.id] = n - 1;
  paintCount(q); say(q, ''); update();
}

/** Only answers that make sense for the question get in: right kind, real option, right length. Else undefined. */
function fits(q, v) {
  const option = (x) => q.options.find((o) => typeof x === 'string' && o.label.toLowerCase() === clean(x).toLowerCase())?.label;
  if (q.kind === 'text' || q.kind === 'long') return (typeof v === 'string' && clean(clean(q.kind === 'text' ? v.replace(/\s+/g, ' ') : v).slice(0, q.kind === 'text' ? LINE : LONG))) || undefined;
  if (q.kind === 'one') return option(v);
  if (q.kind === 'count') return Number.isInteger(+v) && +v >= 1 ? Math.min(MOST, +v) : undefined;
  const isDay = (d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(new Date(d + 'T00:00:00Z')) && !dateFault(d);
  if (q.kind === 'date') return isDay(v) ? v : undefined;
  if (q.kind === 'stay') return v && isDay(v.from) ? { from: v.from, ...(isDay(v.to) && v.to > v.from ? { to: v.to } : {}) } : undefined;
  const some = (Array.isArray(v) ? v : []).map((x) => (q.kind === 'some' ? option(x) : monthsAhead().find((k) => k === x))).filter(Boolean);
  return some.length ? [...new Set(some)] : undefined;
}

/**
 * Takes answers over from the page. What the page says now replaces what it said last time, but an
 * answer the visitor has since changed in the panel stays theirs until the page says something new.
 */
function handOver(fields) {
  const a = answers(), before = given[topic] || {}, same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  T().questions.forEach(({ id }) => {
    if (id in fields) { if (!same(fields[id], before[id])) a[id] = fields[id]; } else if (id in before && same(a[id], before[id])) delete a[id];
  });
  given[topic] = fields;
}

function open(name, about, extra) {
  if (!dlg) build();
  topic = Object.hasOwn(TOPICS, name) ? name : 'hello';
  note = clean(about).replace(/\n+/g, ' ').slice(0, 160);
  let raw = extra;
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { raw = null; } }
  const fields = {};
  if (raw && typeof raw === 'object') T().questions.forEach((q) => { const v = Object.hasOwn(raw, q.id) ? fits(q, raw[q.id]) : undefined; if (v !== undefined) fields[q.id] = v; });
  const known = Object.keys(fields);
  // A note that is one of the answers ("Uluwatu") picks that answer; on "hello" it starts the message.
  const into = note && (T().questions.find((q) => q.id === T().noteInto) || T().questions.find((q) => q.kind === 'one' && fits(q, note)));
  if (into) { fields[into.id] ??= fits(into, note); note = ''; }
  handOver(fields);
  folded = known.filter((id) => answered(T().questions.find((q) => q.id === id)));
  render();
  if (!dlg.open) { opener = document.activeElement; openedAt = performance.now(); dlg.showModal(); }
  form.scrollTop = 0; form.querySelector('.ask-qs').scrollTop = 0;
  // Part filled in already: go to the first thing still to answer. Otherwise start at the heading.
  const gap = folded.length && T().questions.find((q) => !answered(q));
  (gap && (fieldsOf(gap)[0] || form.querySelector(`[data-do="more"][data-q="${gap.id}"]`)) || form.querySelector('h2')).focus();
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-ask]');
  if (!t) return;
  e.preventDefault();
  open(t.getAttribute('data-ask'), t.getAttribute('data-ask-note'), t.getAttribute('data-ask-fields'));
});

window.TikiAsk = { open, topics: Object.keys(TOPICS) };
export { open };

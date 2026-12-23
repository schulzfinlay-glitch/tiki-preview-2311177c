// Tiki Tani booking panel.
// Load with <script type="module" src="book/book.js"></script>. Anything with [data-book]
// opens it; data-book="lesson" | "board" | "bbq" picks the service first. A button can also answer a
// question in advance: data-book-area="uluwatu", data-book-coach="<id>", data-book-date="2027-01-31".
// A reservation exists only once its deposit is paid: the panel holds a place for a few
// minutes, sends the visitor to the hosted payment page, and shows the ticket on return
// (the page comes back as ?booking=<reference>).

import { backend } from './book.backend.js';
import { buildConfig, money, slotEpoch, baliDate, baliClock, unitsFor, amounts, coachesFor, LEVEL_IDS, LEVEL_NAMES, phoneOk, weekday } from './book.rules.js';

const css = new URL('./book.css', import.meta.url).href;
if (![...document.querySelectorAll('link[rel~="stylesheet"]')].some((l) => l.href.split('?')[0] === css)) {
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: css }));
}

const DRAFT = 'tt-book-draft', LAST = 'tt-book-last';
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ERRORS = {
  offline: 'You look offline. Nothing was booked and nothing was charged. Check your connection and try again.',
  timeout: 'That took too long. Nothing was charged. Try again in a moment.',
  server: 'That did not go through. Nothing was charged. Try again in a moment.',
  full: 'Someone just took that time. Pick another one.',
  'too-late': 'That time is too close now. Pick a later one.',
  'bad-time': 'That time is not on the board any more. Pick another one.',
  'bad-date': 'That day cannot be booked. Pick another one.',
  closed: 'That is not on that day. Pick another one.',
  'bad-level': 'Tell us how much you have surfed, then carry on.',
  'bad-area': 'Pick where you want to surf.',
  'bad-coach': 'That coach is not free for this any more. Pick another one.',
  'bad-qty': 'That is more than one booking can take. Message us on WhatsApp for a bigger crew.',
  'too-many': 'You already have places on hold. Finish paying for those, or wait a few minutes.',
  'not-set-up': 'Online booking for this is not open yet. Message us on WhatsApp.',
  'pay-down': 'The payment page did not open. Your place is still held. Try again.',
};

let cfg = null, cfgAt = 0, payments = '', clockSkew = 0;
let dlg, body, opener = null, tick = 0, reqNo = 0, downOn = null, leaving = 0, openedAt = 0;
const st = fresh();

function fresh() {
  return { step: 'what', service: '', level: '', area: '', coach: '', date: '', time: '', qty: 0, name: '', phone: '', email: '', slots: null, days: null,
    was: {}, fromWhat: false, detailsOk: false, pending: null, error: '', fieldErrors: {}, busy: false, token: '', tokenFor: '', noteAt: '', returnTo: '', paying: '', booking: null, view: 'steps' };
}
const nowMs = () => Date.now() + clockSkew;
const svc = () => cfg.services[st.service];
const hasSample = (...keys) => keys.some((k) => cfg.samples.includes(k));
const tag = (...keys) => (hasSample(...keys) ? ' <span class="bk-sample">sample amount</span>' : '');
const dur = (m) => (m % 60 === 0 ? `${m / 60} ${m === 60 ? 'hour' : 'hours'}` : `${m} minutes`);
const niceDate = (d, long) => new Intl.DateTimeFormat('en-AU', { weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short', timeZone: 'UTC' })
  .format(new Date(d + 'T00:00:00Z'));
/** 08:00 -> 8am, 14:30 -> 2.30pm */
const clock = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? '.' + String(m).padStart(2, '0') : ''}${h % 24 < 12 ? 'am' : 'pm'}`; };
const span = (t, minutes) => { const [h, m] = t.split(':').map(Number), e = h * 60 + m + minutes; return `${clock(t)} to ${clock(Math.floor(e / 60) % 24 + ':' + (e % 60))}`; };
function qtyWords(s, qty) {
  if (s.unit === 'table') { const t = unitsFor(s, qty); return `${qty} ${qty === 1 ? 'person' : 'people'}, ${t} ${t === 1 ? 'table' : 'tables'}`; }
  if (s.unit === 'board') return `${qty} ${qty === 1 ? 'board' : 'boards'}`;
  return `${qty} ${qty === 1 ? 'person' : 'people'}`;
}
const waLink = (text) => `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(text)}`;

/* ---------- shell ---------- */

function build() {
  dlg = document.createElement('dialog');
  dlg.className = 'bk-panel';
  dlg.setAttribute('aria-labelledby', 'bk-title');
  dlg.innerHTML = `
    <div class="bk-sheet">
      <header class="bk-head">
        <p class="bk-brand" id="bk-title">Book at Tiki Tani</p>
        <button type="button" class="bk-close" data-bk="close" aria-label="Close booking">Close</button>
      </header>
      <div class="bk-body" id="bk-body"></div>
    </div>`;
  document.body.append(dlg);
  body = dlg.querySelector('#bk-body');
  dlg.addEventListener('pointerdown', (e) => { downOn = e.target; });
  dlg.addEventListener('click', onClick);
  dlg.addEventListener('keydown', onKey);
  dlg.addEventListener('input', onInput);
  dlg.addEventListener('submit', (e) => { e.preventDefault(); next(); });
  dlg.addEventListener('close', onClose);
  dlg.addEventListener('cancel', (e) => { if (st.busy) e.preventDefault(); });
}

/** Settings and coaches are read again when they are over a minute old, so a change in the Sheet reaches an open page. */
async function ensureConfig() {
  if (cfg && Date.now() - cfgAt < 60000) return true;
  const r = await backend.config();
  if (!r.ok) return !!cfg;
  cfg = buildConfig(r.settings, r.coaches); cfgAt = Date.now();
  payments = r.payments || '';
  clockSkew = (r.now || Date.now()) - Date.now();
  return true;
}

function show() {
  if (!dlg) build();
  if (!dlg.open) { opener = document.activeElement; openedAt = performance.now(); dlg.showModal(); }
}

function pickService(raw) {
  const t = String(raw || '').toLowerCase();
  return /lesson/.test(t) ? 'lesson' : /board/.test(t) ? 'board' : /bbq|table|grill/.test(t) ? 'bbq' : '';
}

/** want: { area, coach, date } answers a button already gives. */
async function open(service, want = {}) {
  show();
  Object.assign(st, fresh());
  // The phone's back button goes back one question instead of leaving the site.
  const u = new URL(location.href);
  u.searchParams.delete('booking'); u.searchParams.delete('pay');
  if (Date.now() - leaving < 1500) { /* the popstate handler adds it */ } else if (history.state && history.state.ttBook) history.replaceState({ ttBook: 1 }, '', u);
  else { history.replaceState(history.state, '', u); history.pushState({ ttBook: 1 }, '', u); }
  loading('Opening the book');
  const mine = ++reqNo, ready = await ensureConfig();
  if (mine !== reqNo) return;
  if (!ready) return fail('offline', () => open(service, want));
  // Contact details are kept. Earlier choices are only marked, so every question is still asked.
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT)) || {};
    st.name = d.name || ''; st.phone = d.phone || ''; st.email = d.email || '';
    st.was = d; st.service = '';
  } catch { /* no draft */ }
  st.service = pickService(service);
  st.fromWhat = !st.service;
  if (st.was.service !== st.service) st.was = { service: st.was.service };
  const area = String(want.area || '').toLowerCase(), coach = cfg.coaches.find((c) => c.id === want.coach);
  if (cfg.areas[area]) st.area = area;
  if (coach) { st.coach = coach.id; if (coach.areas.length === 1) st.area = coach.areas[0]; else if (!coach.areas.includes(st.area)) st.area = ''; }
  if (/^\d{4}-\d\d-\d\d$/.test(want.date || '') && want.date >= baliDate(nowMs()) && st.service && svc().days.includes(weekday(want.date))) st.date = want.date;
  // A place still on hold from an earlier try? Offer to finish paying for it.
  await findHold();
  if (mine !== reqNo) return;
  st.noteAt = st.service ? steps().find((x) => !answered[x]()) : 'what';
  if (st.service) forward(); else go('what');
}

async function findHold() {
  let last = '';
  try { last = localStorage.getItem(LAST); } catch { /* private mode */ }
  st.pending = null;
  if (!last) return;
  const r = await backend.status(last);
  if (r.ok && r.booking.status === 'held' && r.booking.holdExpires > r.booking.now) st.pending = r.booking;
  else if (r.ok) localStorage.removeItem(LAST);
}

function onClose() {
  clearInterval(tick); reqNo++;
  const u = new URL(location.href);
  if (u.searchParams.has('booking')) { u.searchParams.delete('booking'); u.searchParams.delete('pay'); history.replaceState(history.state, '', u); }
  if (history.state && history.state.ttBook) { leaving = Date.now(); history.back(); }
  if (opener && opener.focus) opener.focus();
}
addEventListener('popstate', () => {
  // Our own step back after closing. If the panel was opened again meanwhile, give it its step back.
  if (Date.now() - leaving < 1500) { leaving = 0; if (dlg.open) history.pushState({ ttBook: 1 }, ''); return; }
  if (!dlg || !dlg.open || (history.state && history.state.ttBook)) return;
  if (st.busy) return history.pushState({ ttBook: 1 }, '');
  if (st.view === 'steps' && back()) return history.pushState({ ttBook: 1 }, '');
  dlg.close();
});

function saveDraft() {
  const { service, level, area, coach, qty, name, phone, email } = st;
  try { sessionStorage.setItem(DRAFT, JSON.stringify({ service, level, area, coach, qty, name, phone, email })); } catch { /* private mode */ }
}

/* ---------- rendering ---------- */

function paint(html, focusSel) {
  body.innerHTML = (backend.mode === 'demo' ? '<p class="bk-demo">Demo mode. No money moves and nothing is really booked.</p>'
    : payments === 'test' ? '<p class="bk-demo">Test payments are on. No real money moves.</p>' : '') + html;
  const f = (focusSel && body.querySelector(focusSel)) || body.querySelector('[data-bk-focus]') || body.querySelector('h2');
  if (f) f.focus({ preventScroll: false });
  body.scrollTop = 0;
}

function loading(text) { paint(`<p class="bk-wait" role="status" tabindex="-1" data-bk-focus>${esc(text)}…</p>`); }

function fail(code, retry) {
  st.retry = retry;
  paint(`<h2 tabindex="-1">That did not work</h2>
    <p class="bk-alert" role="alert">${esc(ERRORS[code] || ERRORS.server)}</p>
    <div class="bk-actions"><button type="button" class="bk-btn bk-btn-main" data-bk="retry">Try again</button>
    <a class="bk-btn" href="${cfg ? esc(waLink('Hi Tiki Tani, I would like to book.')) : 'https://wa.me/6281237044501'}" target="_blank" rel="noopener">Message us on WhatsApp</a></div>`);
}

/** A place still on hold from an earlier try: shown on the first question, whichever button opened the panel. */
const holdNote = () => (st.pending && (st.step === st.noteAt || st.error === 'too-many') ? `<div class="bk-note"><p>You have a place on hold: ${esc(cfg.services[st.pending.service].name)}, ${esc(niceDate(st.pending.date))} at ${clock(st.pending.time)}. It is yours until ${baliClock(st.pending.holdExpires)} Bali time.</p>
    <button type="button" class="bk-btn" data-bk="resume">Finish paying</button></div>` : '');
const alertBox = () => (st.error ? `<p class="bk-alert" role="alert" id="bk-alert">${esc(ERRORS[st.error] || ERRORS.server)}</p>` : '') + holdNote();
const nav = (label) => `<div class="bk-actions">
  <button type="submit" class="bk-btn bk-btn-main"${st.busy ? ' aria-disabled="true"' : ''}>${esc(label)}</button>${backBtn()}</div>`;

/* ---------- the funnel ----------
   One question a screen. Tapping an answer moves on, so there is nothing to miss. Only answers that
   work with the ones before are shown, and changing one drops whatever no longer fits. */

const answered = {
  level: () => !!st.level, area: () => !!st.area, many: () => st.qty > 0, coach: () => !!st.coach,
  day: () => !!st.date, time: () => !!st.time, you: () => st.detailsOk, review: () => false,
};
const steps = () => (st.service === 'lesson' ? ['area', 'coach', 'many', 'day', 'time', 'level', 'you', 'review'] : ['many', 'day', 'time', 'you', 'review']);
const forward = () => go(steps().find((x) => !answered[x]()));
const query = () => ({ service: st.service, qty: st.qty || 1, level: st.level, area: st.area, coach: st.coach });
const pressed = (key, value) => (st[key] ? st[key] === value : st.was[key] === value);
const coachName = (id) => (id === 'any' ? 'Whoever is free' : (cfg.coaches.find((c) => c.id === id) || {}).name || '');
const sampleTag = (yes, words) => (yes ? ` <span class="bk-sample">${words}</span>` : '');
const unitWord = (s) => (s.unit === 'board' ? 'boards' : 'people');

/** Stores an answer and clears any later one it rules out. */
function answer(key, value) {
  st.error = ''; st.returnTo = '';
  if (st[key] === value) return forward();
  st[key] = value;
  if (key !== 'level' && key !== 'time') st.time = ''; // the day stays: the time screen says if it no longer works
  // a coach stays only if they teach in the area now chosen
  if (key === 'area' && st.coach && st.coach !== 'any' && !coachesFor(cfg, value).some((c) => c.id === st.coach)) st.coach = '';
  st.slots = null; st.days = null;
  saveDraft();
  forward();
}

const progress = () => {
  const all = steps(), n = all.indexOf(st.step) + 1;
  return `<p class="bk-step">Question ${n} of ${all.length}</p><div class="bk-bar" aria-hidden="true"><i style="width:${Math.round((n / all.length) * 100)}%"></i></div>`;
};
const stepHead = (title, hint = '') => `${st.step === 'what' ? '' : progress()}<h2 tabindex="-1">${esc(title)}</h2>${hint ? `<p class="bk-hint">${hint}</p>` : ''}${alertBox()}`;
const backBtn = () => (st.returnTo || st.fromWhat || steps().indexOf(st.step) > 0 ? '<button type="button" class="bk-btn" data-bk="back">Back</button>' : '');
const card = ({ act, value, name, lines = [], on, off, extra = '' }) => `<li><button type="button" class="bk-choice" data-bk="${act}" data-value="${esc(value)}"${extra} aria-pressed="${!!on}"${off ? ' aria-disabled="true"' : ''}>
  <span class="bk-choice-name">${esc(name)}</span>${lines.filter(Boolean).map((l) => `<span class="bk-choice-sub">${l}</span>`).join('')}</button></li>`;

/** Everything answered so far, each with its own Change button. */
function soFar(all) {
  const s = svc(), q = steps(), at = all ? q.length : q.indexOf(st.step);
  const rows = [
    ['area', 'Where', st.area && cfg.areas[st.area].name], ['coach', 'Coach', coachName(st.coach)],
    ['many', s.unit === 'board' ? 'Boards' : 'People', st.qty ? qtyWords(s, st.qty) : ''],
    ['day', 'Day', st.date && niceDate(st.date, true)], ['time', 'Time', st.time && span(st.time, s.minutes)], ['level', 'Surfed before', LEVEL_NAMES[st.level]],
  ].filter(([id, , v]) => v && q.includes(id) && (q.indexOf(id) < at || answered[id]()) && id !== st.step);
  return rows.length ? `<section class="bk-sofar" aria-label="Your answers"><h3>${esc(s.name)}</h3><dl>${rows.map(([id, k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd>
    <dd class="bk-change"><button type="button" class="bk-textlink" data-bk="change" data-step="${id}" aria-label="Change ${k.toLowerCase()}">Change</button></dd></div>`).join('')}</dl></section>` : '';
}
const foot = () => { const b = backBtn(); return `${b && `<div class="bk-actions">${b}</div>`}${soFar()}`; };

function go(step) {
  st.step = step; st.view = 'steps';
  clearInterval(tick);
  ({ what: stepWhat, level: stepLevel, area: stepArea, many: stepMany, coach: stepCoach, day: stepDay, time: stepTime, you: stepYou, review: stepReview })[step]();
}

function stepWhat() {
  const items = cfg.order.map((id) => {
    const s = cfg.services[id];
    return card({ act: 'service', value: id, name: s.name, on: st.service === id, extra: ` data-id="${id}"`, lines: [
      `${dur(s.minutes)}${s.price ? ` · ${money(s.price)} a ${s.unit}` : ''}`,
      `Deposit ${money(s.deposit)} a ${s.unit}${tag(id + '.minutes', id + '.price', id + '.deposit').replace('sample amount', 'sample amounts')}`] });
  }).join('');
  paint(`${stepHead('What are you booking?')}<ul class="bk-list">${items}</ul>
    <p class="bk-fine">A booking is confirmed once its deposit is paid online. The rest is paid at the beach.</p>
    ${askLine()}`);
}

/** Guiding, groups and trips have no deposit yet, so they go to the ask panel (ask/ask.js) when the page has it. */
function askLine() {
  if (!window.TikiAsk) return '';
  const to = (topic, words) => `<button type="button" class="bk-textlink" data-ask="${topic}">${words}</button>`;
  return `<div class="bk-other"><p>Guiding, groups and trips are arranged on WhatsApp.</p>
    <p class="bk-other-links">${to('guiding', 'Surf guiding')}${to('group', 'Group surf')}${to('trip', 'Surf trips')}</p></div>`;
}

const LEVELS = { new: ['Never', 'This is my first go.'], some: ['A few times', 'I can stand up, some of the time.'], surfer: ['Yes, I surf', 'I paddle out and catch my own waves.'] };
function stepLevel() {
  paint(`${stepHead('Have you surfed before?', 'So your coach knows. Any answer is fine. If there are a few of you, answer for whoever has surfed the least.')}
    <ul class="bk-list">${LEVEL_IDS.map((id) => card({ act: 'level', value: id, name: LEVELS[id][0], lines: [LEVELS[id][1]], on: pressed('level', id) })).join('')}</ul>${foot()}`);
}

function stepArea() {
  const open = cfg.areaOrder.filter((id) => coachesFor(cfg, id).length);
  if (!open.length) return paint(`${stepHead('No coach online yet')}<p>Message us and we will tell you who can take you out.</p>
    <div class="bk-actions"><a class="bk-btn bk-btn-main" href="${esc(waLink('Hi Tiki Tani, I would like a surf lesson.'))}" target="_blank" rel="noopener">Message us on WhatsApp</a>${backBtn()}</div>`);
  paint(`${stepHead('Where do you want to surf?', 'You will only see coaches who teach there.')}
    <ul class="bk-list">${open.map((id) => card({ act: 'area', value: id, name: cfg.areas[id].name, on: pressed('area', id), lines: [esc(cfg.areas[id].line)] })).join('')}</ul>${foot()}`);
}

function stepMany() {
  const s = svc(), max = Math.max(1, Math.min(s.maxQty, s.capacity * (s.unit === 'table' ? s.seats : 1)));
  const nums = Array.from({ length: max }, (_, i) => i + 1);
  paint(`${stepHead(s.unit === 'board' ? 'How many boards?' : 'How many of you?', s.unit === 'table' ? `One table seats ${s.seats}${tag('bbq.seats').replace('sample amount', 'sample number')}. We work out the tables.` : st.service === 'lesson' ? `Count everyone getting in the water. A coach takes up to ${s.capacity}${tag('lesson.capacity').replace('sample amount', 'sample number')}, so others may join you.` : '')}
    <div class="bk-nums" role="group" aria-label="${s.unit === 'board' ? 'Number of boards' : 'Number of people'}">${nums.map((n) => `<button type="button" class="bk-num" data-bk="many" data-value="${n}" aria-pressed="${pressed('qty', n)}" aria-label="${esc(n + ' ' + (n === 1 ? unitWord(s).replace('people', 'person').replace('boards', 'board') : unitWord(s)))}">${n}</button>`).join('')}</div>
    <p class="bk-fine">Deposit ${money(s.deposit)} a ${s.unit}${tag(st.service + '.deposit')}. More than ${max}? <a href="${esc(waLink(`Hi Tiki Tani, I would like to book ${s.name.toLowerCase()} for more than ${max} ${unitWord(s)}.`))}" target="_blank" rel="noopener">Message us on WhatsApp</a>.</p>${foot()}`);
}

function stepCoach() {
  const list = coachesFor(cfg, st.area), where = cfg.areas[st.area].name;
  if (!list.length) { st.area = ''; return go('area'); }
  const cards = list.map((c) => card({ act: 'coach', value: c.id, name: c.name, on: pressed('coach', c.id),
    lines: [[c.teaches && 'Best at ' + c.teaches.charAt(0).toLowerCase() + c.teaches.slice(1), c.languages && `Speaks ${c.languages}`].filter(Boolean).map(esc).join('. ') + sampleTag(c.sample, 'sample coach'), esc(c.line)] }));
  if (list.length > 1) cards.unshift(card({ act: 'coach', value: 'any', name: 'Whoever is free', on: pressed('coach', 'any'), lines: ['Gives you the most times to pick from.'] }));
  paint(`${stepHead(`Pick your ${where} coach`, `Everyone here teaches in ${esc(where)}, at every level.`)}<ul class="bk-list">${cards.join('')}</ul>${foot()}`);
}

/* the last request wins: a slow answer to an old question is dropped */
async function load(step, ask, use) {
  const mine = ++reqNo, r = await ask();
  if (mine !== reqNo || st.step !== step || st.view !== 'steps' || !dlg.open) return;
  if (!r.ok) return fail(r.error, () => go(step));
  clockSkew = (r.now || nowMs()) - Date.now();
  use(r);
}
const waiting = (title, words) => paint(`${stepHead(title)}<p class="bk-wait" role="status">${words}…</p>`);

/** " The BBQ table is on Fridays." when a service does not run every day. */
function onDays() {
  const s = svc(), names = { sun: 'Sundays', mon: 'Mondays', tue: 'Tuesdays', wed: 'Wednesdays', thu: 'Thursdays', fri: 'Fridays', sat: 'Saturdays' };
  return s.days.length && s.days.length < 7 ? ` The ${esc(s.name.replace(/ table$/, ''))} is on ${s.days.map((d) => names[d]).join(', ').replace(/, ([^,]*)$/, ' and $1')}.${sampleTag(hasSample(s.id + '.days'), 'to confirm')}` : '';
}
function stepDay() {
  const title = 'Which day?';
  if (!st.days) { waiting(title, 'Checking which days are free'); return load('day', () => backend.days(query()), (r) => { st.days = r.days; stepDay(); }); }
  const free = st.days.filter((d) => d.open);
  if (!free.length) return paint(`${stepHead('No free days right now')}<p>${st.service === 'lesson' && st.coach !== 'any' ? 'That coach has nothing left. Try someone else.' : 'Everything is taken. Message us and we will see what we can do.'}</p>
    <div class="bk-actions">${st.service === 'lesson' && st.coach !== 'any' ? '<button type="button" class="bk-btn bk-btn-main" data-bk="change" data-step="coach">Pick another coach</button>' : ''}
    <a class="bk-btn" href="${esc(waLink(`Hi Tiki Tani, I would like to book ${svc().name.toLowerCase()} but every day looks full.`))}" target="_blank" rel="noopener">Message us on WhatsApp</a>${backBtn()}</div>`);
  const first = new Date(st.days[0].date + 'T00:00:00Z'), lead = (first.getUTCDay() + 6) % 7;
  const rove = (free.find((d) => d.date === st.date) || free[0]).date;
  const month = (d) => new Intl.DateTimeFormat('en-AU', { month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
  const cells = st.days.map((d, i) => `<button type="button" class="bk-day" data-bk="day" data-date="${d.date}" aria-pressed="${d.date === st.date}" tabindex="${d.date === rove ? 0 : -1}"${i ? '' : ` style="grid-column-start:${lead + 1}"`}${d.open ? '' : ' aria-disabled="true"'} aria-label="${esc((i ? '' : 'Today, ') + niceDate(d.date, true) + (d.open ? '' : ', nothing free'))}">
      <b>${+d.date.slice(8)}</b><span>${i === 0 ? 'Today' : i === 1 || d.date.endsWith('-01') ? month(d.date) : ''}</span></button>`).join('');
  paint(`${stepHead(title, `Crossed out days have nothing free.${onDays()}`)}
    <div class="bk-week" aria-hidden="true">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<span>${d}</span>`).join('')}</div>
    <div class="bk-days" role="group" aria-label="Day" data-bk-rove="7">${cells}</div>${foot()}`);
}

function stepTime() {
  const title = 'What time?', s = svc();
  if (!st.slots) { waiting(title, 'Checking which times are free'); return load('time', () => backend.availability(query(), st.date), (r) => { st.slots = r.slots; stepTime(); }); }
  const free = st.slots.filter((x) => x.state === 'open');
  if (!free.length) return paint(`${stepHead('Nothing free that day')}<p>${esc(niceDate(st.date, true))} is taken${st.service === 'lesson' && st.coach !== 'any' ? ' or your coach is off' : ''}.</p>
    <div class="bk-actions"><button type="button" class="bk-btn bk-btn-main" data-bk="newday">Pick another day</button>${backBtn()}</div>`);
  paint(`${stepHead(title, `${esc(niceDate(st.date, true))}, Bali time.${tag(st.service + '.minutes', st.service + '.firstStart', st.service + '.lastStart', st.service + '.capacity').replace('sample amount', 'sample times')}`)}
    <div class="bk-slots" role="group" aria-label="Free times">${free.map((x) => `<button type="button" class="bk-slot" data-bk="time" data-value="${x.time}" aria-pressed="${st.time === x.time}">
      <span class="bk-slot-time">${span(x.time, s.minutes)}</span></button>`).join('')}</div>${foot()}`);
}

function field(id, label, type, value, extra, hint) {
  const err = st.fieldErrors[id];
  return `<div class="bk-field"><label for="bk-${id}">${label}</label>
    <input id="bk-${id}" name="${id}" type="${type}" value="${esc(value)}" ${extra} required aria-describedby="bk-${id}-msg"${err ? ' aria-invalid="true"' : ''}>
    <p class="bk-msg${err ? ' bk-msg-bad' : ''}" id="bk-${id}-msg">${esc(err || hint)}</p></div>`;
}

function stepYou(focusSel) {
  paint(`<form novalidate>${stepHead('Who is it for?')}
    ${field('name', 'Name', 'text', st.name, 'autocomplete="name" maxlength="80"', 'The name we call out at the beach.')}
    ${field('phone', 'WhatsApp number', 'tel', st.phone, 'autocomplete="tel" inputmode="tel" maxlength="24" placeholder="+61 412 345 678"', 'With the country code. We only message you about this booking.')}
    ${field('email', 'Email', 'email', st.email, 'autocomplete="email" maxlength="120"', 'Your payment receipt and booking go here.')}
    <div class="bk-hp" aria-hidden="true"><label>Company <input name="company" tabindex="-1" autocomplete="off"></label></div>
    ${nav('Continue')}${soFar()}</form>`, focusSel);
}

function slipRows(s, b, paid) {
  const a = { deposit: b.deposit, total: b.total, balance: b.balance }, id = s.id;
  const area = cfg.areas[b.area], c = cfg.coaches.find((x) => x.id === b.coach);
  return `<dl class="bk-lines">
    <div><dt>${esc(s.name)}</dt><dd>${esc(qtyWords(s, b.qty))}</dd></div>
    <div><dt>${esc(niceDate(b.date, true))}</dt><dd>${span(b.time, s.minutes)}</dd></div>
    ${area ? `<div><dt>${esc(area.name)}</dt><dd>${esc(b.coachName)}${sampleTag(c && c.sample, 'sample coach')}</dd></div>` : ''}
    ${a.total ? `<div><dt>Price</dt><dd>${money(a.total)}${tag(id + '.price')}</dd></div>` : ''}
    <div class="bk-line-strong"><dt>${paid ? 'Deposit paid' : 'Deposit to pay now'}</dt><dd>${money(a.deposit)}${tag(id + '.deposit')}</dd></div>
    <div><dt>To pay at the beach</dt><dd>${a.total ? money(a.balance) + tag(id + '.price', id + '.deposit') : 'What you order, less your deposit'}</dd></div>
  </dl>`;
}

function stepReview() {
  const s = svc(), a = amounts(s, st.qty), id = s.id;
  paint(`<form novalidate>${stepHead('Check it, then pay')}${soFar(true)}
    <dl class="bk-lines">
      ${a.total ? `<div><dt>Price</dt><dd>${money(a.total)}${tag(id + '.price')}</dd></div>` : ''}
      <div class="bk-line-strong"><dt>Deposit to pay now</dt><dd>${money(a.deposit)}${tag(id + '.deposit')}</dd></div>
      <div><dt>To pay at the beach</dt><dd>${a.total ? money(a.balance) : 'What you order, less your deposit'}</dd></div></dl>
    <dl class="bk-lines bk-lines-plain"><div><dt>Name</dt><dd>${esc(st.name)}</dd></div><div><dt>WhatsApp</dt><dd>${esc(st.phone)}</dd></div><div><dt>Email</dt><dd>${esc(st.email)}</dd></div></dl>
    <p><button type="button" class="bk-textlink" data-bk="change" data-step="you">Change your details</button></p>
    <p class="bk-fine">Paying the deposit is what makes the booking. We hold your place for ${cfg.holdMinutes} minutes while you pay on the secure payment page. Your card details never touch this site.</p>
    <p class="bk-fine">${esc(cfg.policy || 'Need to change or cancel? Message us on WhatsApp.')}</p>
    ${nav(st.busy ? 'Holding your place…' : `Pay deposit ${money(a.deposit)}`)}</form>`);
}

/* ---------- moving between steps ---------- */

/** What is wrong with the contact details, by field. */
function detailErrors() {
  const e = {};
  if (st.name.trim().length < 2) e.name = 'Enter your name.';
  if (!phoneOk(st.phone)) e.phone = 'Enter your WhatsApp number with the country code, like +61 412 345 678.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(st.email.trim())) e.email = 'Enter an email address, like sam@example.com.';
  return e;
}
function validateYou() {
  const f = new FormData(body.querySelector('form'));
  st.name = String(f.get('name') || '').trim(); st.phone = String(f.get('phone') || '').trim(); st.email = String(f.get('email') || '').trim();
  st.company = String(f.get('company') || '');
  st.fieldErrors = detailErrors();
  return Object.keys(st.fieldErrors);
}
/** Back to the details with the wrong field pointed out. */
function fixDetails(errors) {
  st.fieldErrors = errors; st.detailsOk = false; st.step = 'you'; st.view = 'steps';
  stepYou('#bk-' + Object.keys(errors)[0]);
}

function next() {
  if (st.busy || st.view !== 'steps') return;
  st.error = '';
  if (st.step === 'you') {
    const bad = validateYou();
    st.detailsOk = !bad.length;
    saveDraft();
    if (bad.length) return stepYou('#bk-' + bad[0]);
    st.returnTo = '';
    return forward();
  }
  if (st.step === 'review') return reserve();
}

/** One question back. False when there is nothing before this one. */
function back() {
  if (st.busy) return true;
  st.error = '';
  if (st.returnTo) { const to = st.returnTo; st.returnTo = ''; revisit(to === 'review' && !st.detailsOk ? 'you' : to); return true; }
  const q = steps(), i = q.indexOf(st.step);
  if (i > 0) { revisit(q[i - 1]); return true; }
  if (i === 0 && st.fromWhat) { go('what'); return true; }
  return false;
}
/** Days and times are looked up again, because they may have gone since. */
function revisit(step) {
  if (step === 'day') st.days = null;
  if (step === 'time') st.slots = null;
  go(step);
}

/** Review → hold the place → open the hosted payment page. */
async function reserve() {
  const wrong = detailErrors();
  if (Object.keys(wrong).length) return fixDetails(wrong);
  const shown = amounts(svc(), st.qty).deposit;
  st.busy = true; stepReview();
  // One reference per attempt at these exact answers, so a double tap can never book twice.
  const same = JSON.stringify([query(), st.date, st.time, st.phone]);
  if (st.tokenFor !== same) { st.tokenFor = same; st.token = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now(); }
  const held = await backend.hold({ ...query(), date: st.date, time: st.time, name: st.name, phone: st.phone, email: st.email, token: st.token, company: st.company || '' });
  st.busy = false;
  if (!held.ok) {
    st.error = held.error;
    const e = held.error;
    if (/^bad-(name|phone|email)$/.test(e)) { st.error = ''; const k = e.slice(4); return fixDetails({ [k]: { name: 'Enter your name.', phone: 'Check your WhatsApp number, with the country code.', email: 'Check your email address.' }[k] }); }
    if (/^bad-(coach|area|qty|time|date)$/.test(e)) { cfgAt = 0; await ensureConfig(); } // the Sheet changed since this page loaded
    if (e === 'too-many') await findHold();
    if (['full', 'too-late', 'bad-time'].includes(e)) { st.time = ''; st.slots = null; return go('time'); }
    if (['bad-date', 'closed'].includes(e)) { st.date = st.time = ''; st.days = null; return go('day'); }
    if (e === 'bad-coach') { st.coach = st.date = st.time = ''; return go('coach'); }
    if (e === 'bad-area' || e === 'bad-level') { if (e === 'bad-level') st.level = ''; else st.area = st.coach = st.date = st.time = ''; return go(e === 'bad-level' ? 'level' : 'area'); }
    if (e === 'bad-qty') { st.qty = 0; st.date = st.time = ''; return go('many'); }
    return stepReview();
  }
  try { localStorage.setItem(LAST, held.booking.id); } catch { /* private mode */ }
  if (held.booking.deposit !== shown) { cfgAt = 0; await ensureConfig(); return showStatus(held.booking, 'price'); } // never charge more than was shown without saying so
  await payFor(held.booking);
}

async function payFor(b) {
  st.busy = true;
  loading('Opening the secure payment page');
  const r = await backend.pay(b.id, location.origin + location.pathname);
  st.busy = false;
  if (r.ok && r.url) { st.paying = b.id; location.assign(r.url); return; }
  if (r.booking) return showStatus(r.booking, '');
  showStatus(b, r.error === 'offline' ? 'offline' : 'pay-down');
}

/* ---------- after payment ---------- */

async function openStatus(id, hint) {
  show();
  const mine = ++reqNo, gone = () => mine !== reqNo || !dlg.open; // closed, or something newer opened
  st.view = 'status';
  loading('Finding your booking');
  const ready = await ensureConfig();
  if (gone()) return;
  if (!ready) return fail('offline', () => openStatus(id, hint));
  let r = await backend.status(id);
  // The payment provider tells the server a moment after the visitor lands back here.
  for (let i = 0; i < 5 && r.ok && r.booking.status === 'held' && !hint; i++) {
    loading('Checking your payment');
    await new Promise((res) => setTimeout(res, 2000));
    if (gone()) return;
    r = await backend.status(id);
  }
  if (gone()) return;
  if (!r.ok) {
    if (r.error === 'not-found') return paint(`<h2 tabindex="-1">We cannot find that booking</h2><p>Check the link, or message us on WhatsApp with your name and the day you booked.</p>
      <div class="bk-actions"><a class="bk-btn bk-btn-main" href="${esc(waLink('Hi Tiki Tani, I am looking for my booking.'))}" target="_blank" rel="noopener">Message us on WhatsApp</a><button type="button" class="bk-btn" data-bk="restart">Make a booking</button></div>`);
    return fail(r.error, () => openStatus(id, hint));
  }
  showStatus(r.booking, hint);
}

const meetAt = (b) => (cfg.areas[b.area] ? cfg.areas[b.area].meet : 'Tiki Tani, Berawa Beach, Canggu');
function ics(b, s) {
  const z = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const start = slotEpoch(b.date, b.time);
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tiki Tani//Booking//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${b.id}@tikitani`, `DTSTAMP:${z(Date.now())}`, `DTSTART:${z(start)}`, `DTEND:${z(start + s.minutes * 60000)}`,
    `SUMMARY:${s.name} at Tiki Tani`, `LOCATION:${(meetAt(b) || cfg.areas[b.area].name).replace(/,/g, '\\,')}\\, Bali`,
    `DESCRIPTION:Booking ${b.id}.${b.coachName ? ` Coach: ${b.coachName.replace(/,/g, '\\,')}.` : ''} ${qtyWords(s, b.qty).replace(/,/g, '\\,')}. Deposit paid ${money(b.deposit)}. WhatsApp +${cfg.whatsapp}.`,
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
}

function showStatus(b, hint) {
  st.view = 'status'; st.booking = b; st.busy = false;
  clearInterval(tick);
  clockSkew = (b.now || nowMs()) - Date.now();
  const s = cfg.services[b.service];
  const line = `${s.name}, ${niceDate(b.date)} at ${clock(b.time)}, ${qtyWords(s, b.qty)}${b.coachName ? `, ${cfg.areas[b.area].name} with ${b.coachName}` : ''}`;
  const wa = (t) => `<a class="bk-btn" href="${esc(waLink(t))}" target="_blank" rel="noopener">Message us on WhatsApp</a>`;
  const ref = `<p class="bk-ref"><span>Reference</span> <b>${esc(b.id)}</b></p>`;

  if (b.status === 'paid' || b.status === 'arrived') {
    try { localStorage.removeItem(LAST); sessionStorage.removeItem(DRAFT); } catch { /* fine */ }
    return paint(`<div class="bk-ticket"><p class="bk-stamp">Deposit paid</p>
      <h2 tabindex="-1">You are booked${b.firstName ? ', ' + esc(b.firstName) : ''}</h2>${ref}${slipRows(s, b, true)}</div>
      <p class="bk-meet"><b>Where to meet:</b> ${meetAt(b) ? `${esc(meetAt(b))}. Show this reference when you arrive.` : `${esc(cfg.areas[b.area].name)}. Message us on WhatsApp to agree the exact spot.${sampleTag(hasSample(`area.${b.area}.meet`), 'to confirm')}`}</p>
      ${cfg.policy ? `<p class="bk-fine">${esc(cfg.policy)}</p>` : ''}
      <div class="bk-actions">
        <a class="bk-btn bk-btn-main" href="${ics(b, s)}" download="tiki-tani-${esc(b.id)}.ics">Add to calendar</a>
        ${wa(`Hi Tiki Tani, I have booked ${line}. Reference ${b.id}.`)}
        <button type="button" class="bk-btn" data-bk="close">Done</button></div>`);
  }

  if (b.status === 'held' && b.holdExpires > nowMs()) {
    const failed = hint === 'failed' || b.lastPayment === 'failed';
    const head = hint === 'offline' ? 'You look offline' : hint === 'pay-down' ? 'The payment page did not open' : hint === 'price' ? 'The deposit has changed' : failed ? 'The payment did not go through' : 'Not paid yet';
    const why = hint === 'offline' ? 'Nothing was charged. Your place is held, so get back online and try again.'
      : hint === 'pay-down' ? 'Nothing was charged. Your place is still held.'
      : hint === 'price' ? `It is now ${money(b.deposit)}. Nothing was charged. Your place is held while you decide.`
      : failed ? 'Nothing was charged. Your place is still held, so you can try again or use another card.'
      : 'Your place is held, but it is only booked once the deposit is paid.';
    paint(`<h2 tabindex="-1">${head}</h2><p class="bk-alert" role="alert">${why}</p>${ref}${slipRows(s, b)}
      <p class="bk-hold" role="status">Held until ${baliClock(b.holdExpires)} Bali time. <span id="bk-left"></span></p>
      <div class="bk-actions"><button type="button" class="bk-btn bk-btn-main" data-bk="payagain">${failed ? 'Try the payment again' : `Pay deposit ${money(b.deposit)}`}</button>
      <button type="button" class="bk-btn" data-bk="again">Change the booking</button>
      ${wa(`Hi Tiki Tani, I am having trouble paying for ${line}. Reference ${b.id}.`)}</div>`);
    const left = () => {
      const ms = b.holdExpires - nowMs(), el = body.querySelector('#bk-left');
      if (ms <= 0) { clearInterval(tick); openStatus(b.id, 'lapsed'); } else if (el) { const m = Math.ceil(ms / 60000); el.textContent = `About ${m} ${m === 1 ? 'minute' : 'minutes'} left.`; }
    };
    left(); tick = setInterval(left, 5000);
    return;
  }

  try { localStorage.removeItem(LAST); } catch { /* fine */ }
  if (b.status === 'refund-due') {
    return paint(`<h2 tabindex="-1">Your payment came in too late</h2>
      <p class="bk-alert" role="alert">The hold had run out and the place went to someone else before your payment landed. We will refund your deposit of ${money(b.deposit)}. Message us and we will sort it out, or find you another time.</p>${ref}
      <div class="bk-actions">${wa(`Hi Tiki Tani, my payment for ${line} came in after the hold ran out. Reference ${b.id}. Can you refund it or find me another time?`).replace('bk-btn"', 'bk-btn bk-btn-main"')}
      <button type="button" class="bk-btn" data-bk="again">Pick another time</button></div>`);
  }
  if (b.status === 'cancelled') {
    return paint(`<h2 tabindex="-1">This booking was cancelled</h2><p>${esc(line)}.</p>${ref}
      <div class="bk-actions"><button type="button" class="bk-btn bk-btn-main" data-bk="again">Make a new booking</button>${wa(`Hi Tiki Tani, a question about my cancelled booking ${b.id}.`)}</div>`);
  }
  // held but out of time, or already marked expired
  paint(`<h2 tabindex="-1">That hold ran out</h2>
    <p class="bk-alert" role="alert">The deposit was not paid in time, so the place went back on the board. If you did pay, message us with this reference and we will sort it out.</p>
    <p>${esc(line)}.</p>${ref}
    <div class="bk-actions"><button type="button" class="bk-btn bk-btn-main" data-bk="again">Book it again</button>${wa(`Hi Tiki Tani, I would like to book ${line}.`)}</div>`);
}

/* ---------- events ---------- */

function onClick(e) {
  // The dimmed page behind closes the panel, but not when a drag to select text ends out there.
  if (e.target === dlg) { if (downOn === dlg && !st.busy && (e.detail < 2 || performance.now() - openedAt > 600)) dlg.close(); return; }
  if (e.target.closest('[data-ask]')) return dlg.close(); // the ask panel opens next, from the same click
  const t = e.target.closest('[data-bk]');
  if (!t || t.getAttribute('aria-disabled') === 'true') return;
  const act = t.dataset.bk;
  if (act === 'close') { if (!st.busy) dlg.close(); return; }
  if (act === 'retry') return st.retry && st.retry();
  if (act === 'back') return void back();
  if (act === 'change') { st.returnTo = st.returnTo || st.step; return revisit(t.dataset.step); }
  if (act === 'newday') { st.date = ''; st.returnTo = ''; return revisit('day'); }
  if (act === 'restart') { sessionStorage.removeItem(DRAFT); return open(''); }
  if (act === 'again') { const b = st.booking; return open(b ? b.service : ''); }
  if (act === 'resume') return payFor(st.pending);
  if (act === 'payagain') { if (!st.busy) payFor(st.booking); return; }
  if (act === 'service') { const id = t.dataset.id; if (st.service !== id) Object.assign(st, { service: id, level: '', area: '', coach: '', date: '', time: '', qty: 0, days: null, slots: null }); saveDraft(); return go(steps()[0]); }
  if (act === 'day') return answer('date', t.dataset.date);
  if (act === 'many') return answer('qty', Number(t.dataset.value));
  if (['level', 'area', 'coach', 'time'].includes(act)) return answer(act, t.dataset.value);
}

// Arrow keys walk the calendar, up and down by a week; Tab leaves it.
function onKey(e) {
  const group = e.target.closest('[data-bk-rove]');
  if (!group || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
  const items = [...group.querySelectorAll('button:not([aria-disabled="true"])')];
  let i = items.indexOf(e.target);
  if (i < 0) return;
  e.preventDefault();
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const days = (n) => Date.parse(items[n].dataset.date) / 86400000, dir = e.key === 'ArrowDown' ? 1 : -1, from = days(i);
    while (items[i + dir] && Math.abs(days(i) - from) < 7) i += dir;
  } else i = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
  items.forEach((x, n) => { x.tabIndex = n === i ? 0 : -1; });
  items[i].focus();
}

function onInput(e) {
  if (e.target.name && e.target.name in st) { st[e.target.name] = e.target.value; st.detailsOk = false; }
  if (e.target.getAttribute('aria-invalid')) {
    e.target.removeAttribute('aria-invalid');
    const m = body.querySelector('#' + e.target.id + '-msg');
    if (m) m.classList.remove('bk-msg-bad');
  }
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-book]');
  if (!t || (dlg && dlg.contains(t))) return;
  e.preventDefault();
  open(t.getAttribute('data-book'), { area: t.dataset.bookArea, coach: t.dataset.bookCoach, date: t.dataset.bookDate });
});

// The browser's back button from the payment page can bring this page back exactly as it was left.
addEventListener('pageshow', (e) => { if (e.persisted && dlg && dlg.open && st.paying) { const id = st.paying; st.paying = ''; openStatus(id, 'left'); } });

// Back from the payment page?
const params = new URLSearchParams(location.search);
// Back button from the payment page, page loaded afresh: offer the place that is still on hold.
if (!params.get('booking') && history.state && history.state.ttBook) findHold().then(() => { if (st.pending && !(dlg && dlg.open)) openStatus(st.pending.id, 'left'); });
if (params.get('booking')) {
  const start = () => openStatus(params.get('booking').slice(0, 20), params.get('pay') || '');
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
}

/** Every value the active backend still marks as a sample: [{ key, value }]. */
async function samples() {
  const r = await backend.config();
  return r.ok ? Object.keys(r.settings).filter((k) => r.settings[k].sample).map((key) => ({ key, value: r.settings[key].value, note: r.settings[key].note || '' })) : [];
}

/** For the page: "Deposit Rp 100.000", with " (sample)" while the amount is a stand-in. '' until loaded. */
function depositLabel(service) {
  const s = cfg && cfg.services[pickService(service) || service];
  if (!s || !(s.deposit > 0)) return '';
  return `Deposit ${money(s.deposit)}${s.unit === 'person' ? ' each' : ' a ' + s.unit}${cfg.samples.includes(s.id + '.deposit') ? ' (sample)' : ''}`;
}

const TikiBook = { open, setting: (k) => { const [id, f] = k.split('.'); return cfg && cfg.services[id] ? cfg.services[id][f] : undefined; }, coaches: () => (cfg ? cfg.coaches : []), status: openStatus, samples, depositLabel, mode: backend.mode, ready: false };
window.TikiBook = TikiBook;
ensureConfig().then((ok) => { TikiBook.ready = ok; window.dispatchEvent(new Event('tikibook:ready')); });
export { open, openStatus, samples, depositLabel };
export default TikiBook;

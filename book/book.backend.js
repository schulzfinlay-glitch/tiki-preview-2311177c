// Two backends behind one interface.
//   live: the Apps Script web app in book.config.js `endpoint` (tools/booking.gs).
//   demo: used whenever `endpoint` is blank. The same rules run in this browser, bookings
//         are kept in localStorage, and payment goes to book/pay-demo.html. No money moves.
// Every call resolves to { ok: true, ... } or { ok: false, error: '<code>' } and never throws.

import { endpoint as configuredEndpoint, settings as fileSettings, coaches as fileCoaches } from './book.config.js';
import { buildConfig, slotsFor, daysFor, stillFits, checkRequest, publicView, cleanPhone, newId, baliDate, addDays } from './book.rules.js';

const STORE = 'tt-book-demo-v1';
const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

// On a developer's machine only, tests may point the panel at a stand-in server and move
// the demo clock. Neither does anything on a real domain.
const testEndpoint = local ? localStorage.getItem('tt-book-test-endpoint') || '' : '';
const endpoint = testEndpoint || configuredEndpoint;
const now = () => Date.now() + (local ? Number(localStorage.getItem('tt-book-test-clock')) || 0 : 0);

/* ---------- live ---------- */

async function call(action, data) {
  if (navigator.onLine === false) return { ok: false, error: 'offline' };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25000);
  try {
    // text/plain keeps this a "simple" request, which is the only kind Apps Script answers.
    const res = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...data }), redirect: 'follow', signal: ctl.signal,
    });
    if (!res.ok) return { ok: false, error: 'server' };
    const out = await res.json();
    return out && typeof out.ok === 'boolean' ? out : { ok: false, error: 'server' };
  } catch (err) {
    return { ok: false, error: err && err.name === 'AbortError' ? 'timeout' : 'offline' };
  } finally { clearTimeout(timer); }
}

const live = {
  mode: 'live',
  config: () => call('config', {}),
  availability: (q, date) => call('availability', { ...q, date }),
  days: (q) => call('days', q),
  hold: (req) => call('hold', req),
  pay: (id, returnUrl) => call('pay', { id, returnUrl }),
  status: (id) => call('status', { id }),
  deskList: (pin, from, days) => call('deskList', { pin, from, days }),
  deskCancel: (pin, id) => call('deskCancel', { pin, id }),
  deskArrive: (pin, id) => call('deskArrive', { pin, id }),
};

/* ---------- demo ---------- */

const read = () => { try { return JSON.parse(localStorage.getItem(STORE)) || { bookings: [] }; } catch { return { bookings: [] }; } };
const write = (db) => localStorage.setItem(STORE, JSON.stringify(db));
const cfg = () => buildConfig(fileSettings, fileCoaches);

/** One tab at a time may read, decide and write, so two tabs cannot take the same last place. */
function locked(fn) {
  const run = () => { const db = read(); sweep(db); const out = fn(db); write(db); return out; };
  if (navigator.locks) return navigator.locks.request('tt-book-demo', run);
  return Promise.resolve().then(run);
}

/** Holds that ran out unpaid go back on the board. */
function sweep(db) {
  const t = now();
  for (const b of db.bookings) if (b.status === 'held' && b.holdExpires <= t) { b.status = 'expired'; b.note = 'hold ran out unpaid'; }
}

const safe = (fn) => async (...a) => {
  if (navigator.onLine === false) return { ok: false, error: 'offline' };
  try { return await fn(...a); } catch (err) { console.error(err); return { ok: false, error: 'server' }; }
};

const demo = {
  mode: 'demo',

  config: safe(async () => ({ ok: true, settings: fileSettings, coaches: fileCoaches, now: now(), payments: 'demo' })),

  days: safe((q) => locked((db) => {
    const c = cfg();
    if (!c.services[q.service]) return { ok: false, error: 'bad-service' };
    return { ok: true, days: daysFor(c, q.service, db.bookings, now(), q), now: now() };
  })),

  availability: safe((q, date) => locked((db) => {
    const c = cfg();
    if (!c.services[q.service]) return { ok: false, error: 'bad-service' };
    return { ok: true, service: q.service, date, slots: slotsFor(c, q.service, date, db.bookings, now(), q), now: now() };
  })),

  hold: safe((req) => locked((db) => {
    if (req.company) return { ok: false, error: 'server' }; // honeypot
    const c = cfg(), t = now();
    // The same tap sent twice gets the same booking back, not a second one.
    const again = db.bookings.find((b) => b.token && b.token === req.token);
    if (again) return { ok: true, booking: publicView(again, t) };
    const phone = cleanPhone(req.phone);
    if (db.bookings.filter((b) => b.status === 'held' && b.phone === phone).length >= 3) return { ok: false, error: 'too-many' };
    const check = checkRequest(c, req, db.bookings, t);
    if (!check.ok) return check;
    const b = {
      id: newId(), created: t, service: req.service, date: req.date, time: req.time, qty: Number(req.qty), units: check.units,
      name: String(req.name).trim().slice(0, 80), phone, email: String(req.email).trim().slice(0, 120),
      status: 'held', holdExpires: t + c.holdMinutes * 60000, paymentId: '', deposit: check.deposit, total: check.total,
      balance: check.balance, paidAt: 0, note: '', token: String(req.token || ''), lastPayment: '',
      level: check.level, area: check.area, coach: check.coach, coachName: check.coachName,
    };
    db.bookings.push(b);
    return { ok: true, booking: publicView(b, t) };
  })),

  pay: safe((id, returnUrl) => locked((db) => {
    const t = now(), b = db.bookings.find((x) => x.id === id);
    if (!b) return { ok: false, error: 'not-found' };
    if (b.status !== 'held') return { ok: false, error: b.status === 'expired' ? 'expired' : 'not-payable', booking: publicView(b, t) };
    b.paymentId = 'demo-' + newId();
    const url = new URL('./pay-demo.html', import.meta.url);
    url.searchParams.set('p', b.paymentId);
    url.searchParams.set('booking', b.id);
    url.searchParams.set('return', returnUrl);
    return { ok: true, url: url.href, booking: publicView(b, t) };
  })),

  status: safe((id) => locked((db) => {
    const b = db.bookings.find((x) => x.id === id);
    return b ? { ok: true, booking: publicView(b, now()) } : { ok: false, error: 'not-found' };
  })),

  /** What the payment provider's webhook does on the live server. Called by pay-demo.html. */
  hook: safe((paymentId, outcome) => locked((db) => {
    const t = now(), b = db.bookings.find((x) => x.paymentId && x.paymentId === paymentId);
    if (!b) return { ok: false, error: 'not-found' };
    if (outcome !== 'PAID') { if (b.status === 'held') b.lastPayment = 'failed'; return { ok: true, booking: publicView(b, t) }; }
    if (b.status === 'paid' || b.status === 'arrived') return { ok: true, booking: publicView(b, t) };
    // Money that lands after the hold ran out only confirms if the place is still free.
    const fits = b.status === 'held' || (b.status === 'expired' && stillFits(cfg(), b, db.bookings, t));
    b.status = fits ? 'paid' : 'refund-due';
    b.paidAt = t; b.lastPayment = 'paid';
    b.note = fits ? '' : 'paid after the place was gone: refund the deposit';
    return { ok: true, booking: publicView(b, t) };
  })),

  deskList: safe((pin, from, days) => locked((db) => {
    const start = from || baliDate(now()), end = addDays(start, (days || 7) - 1);
    const rows = db.bookings.filter((b) => b.date >= start && b.date <= end)
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time) || a.created - b.created);
    return { ok: true, from: start, days: days || 7, bookings: rows.map((b) => ({ ...b, token: undefined })), now: now() };
  })),

  deskCancel: safe((pin, id) => locked((db) => {
    const b = db.bookings.find((x) => x.id === id);
    if (!b) return { ok: false, error: 'not-found' };
    if (b.status === 'paid' || b.status === 'arrived') b.note = 'cancelled at the desk after the deposit was paid: refund if owed';
    else b.note = 'cancelled at the desk';
    b.status = 'cancelled';
    return { ok: true };
  })),

  deskArrive: safe((pin, id) => locked((db) => {
    const b = db.bookings.find((x) => x.id === id);
    if (!b) return { ok: false, error: 'not-found' };
    if (b.status !== 'paid') return { ok: false, error: 'not-paid' };
    b.status = 'arrived'; b.arrivedAt = now();
    return { ok: true };
  })),
};

export const backend = endpoint ? live : demo;
export { demo, now };

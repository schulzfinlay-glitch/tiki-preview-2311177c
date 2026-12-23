// The booking rules, used by the browser (demo mode and the panel) and by the server.
// The block between the two marker lines is copied, character for character, into
// tools/booking.gs. lab/book-test.mjs fails if the two copies ever differ, so change it
// here, then paste it there.

// >>> SHARED RULES
var BALI_MS = 8 * 3600000; // Bali is UTC+8 all year
var SERVICE_IDS = ['lesson', 'board', 'bbq'];
var NUMERIC = /\.(minutes|capacity|maxQty|price|deposit|seats|leadMinutes|maxDaysAhead|travelMinutes)$/;

// A lesson is a match of two things: where, and a coach who teaches there. How much someone has
// surfed is passed on to the coach and never limits what can be booked.
var LEVEL_NAMES = { 'new': 'Never surfed', some: 'Surfed a few times', surfer: 'Already surfs' };
var LEVEL_IDS = ['new', 'some', 'surfer'];
var AREA_IDS = ['canggu', 'uluwatu'];
var DAY_IDS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function toMin(t) { var p = String(t).split(':'); return (+p[0]) * 60 + (+p[1]); }
function fromMin(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }
function isTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t)); }
function isDate(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d))) return false;
  var p = d.split('-');
  var x = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  return x.toISOString().slice(0, 10) === d;
}
/** The instant (ms) a Bali wall-clock date and time happens. */
function slotEpoch(date, time) {
  var p = date.split('-');
  return Date.UTC(+p[0], +p[1] - 1, +p[2], 0, toMin(time)) - BALI_MS;
}
function baliDate(nowMs) { return new Date(nowMs + BALI_MS).toISOString().slice(0, 10); }
function baliClock(ms) { return new Date(ms + BALI_MS).toISOString().slice(11, 16); }
function addDays(date, n) {
  var p = date.split('-');
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10);
}

/** "8:00", "08.00" or "08:00" -> "08:00". '' when it is not a time. */
function readTime(v) {
  var m = /^(\d{1,2})[:.](\d{2})$/.exec(String(v == null ? '' : v).trim()), t = m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '';
  return isTime(t) ? t : '';
}
function listText(v) { return String(Array.isArray(v) ? v.join(', ') : v == null ? '' : v).toLowerCase().replace(/\band\b/g, ',').trim(); }
/** "to", "until" and dashes between two things all mean a range. */
function ranges(t) { return t.replace(/\s*(?:[-\u2013\u2014~]|\bto\b|\buntil\b|\btill\b)\s*/g, '~'); }

/** "Mon, Tuesday", "Mon to Fri", "weekends", "every day" -> ['mon', ...]. Blank means every day. null when any word is not understood. */
function readDays(v) {
  var t = listText(v), on = {};
  if (!t || /^(every ?day|all|all days|all week|daily|any ?day)$/.test(t)) return DAY_IDS.slice();
  var words = ranges(t.replace(/\bweek ?days?\b/g, 'mon-fri').replace(/\bweek ?ends?\b/g, 'sat,sun')).split(/[\s,;&\/+.]+/).filter(Boolean);
  for (var i = 0; i < words.length; i++) {
    var ends = words[i].split('~').map(function (w) {
      return /^(sun(day)?|mon(day)?|tue(s|sday)?|wed(s|nesday)?|thu(r|rs|rsday)?|fri(day)?|sat(urday)?)s?$/.test(w) ? DAY_IDS.indexOf(w.slice(0, 3)) : -1;
    });
    if (ends.length > 2 || ends.indexOf(-1) >= 0) return null;
    for (var d = ends[0]; ; d = (d + 1) % 7) { on[DAY_IDS[d]] = true; if (d === ends[ends.length - 1]) break; }
  }
  return DAY_IDS.filter(function (k) { return on[k]; });
}

/** Dates as 2027-03-08, 8/3/2027 (day first) or 8 March 2027, alone or as "a to b". Words in brackets are notes. { dates, ok } */
function readDates(v) {
  var months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], found = [], out = [], ok = true;
  var two = function (n) { return ('0' + n).slice(-2); };
  var t = listText(v).replace(/\([^)]*\)/g, ' ')
    .replace(/(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})|(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?,?\s+(\d{4})/g,
      function (all, y, m, d, d2, m2, y2, d3, m3, y3) {
        found.push(y ? y + '-' + two(m) + '-' + two(d) : y2 ? y2 + '-' + two(m2) + '-' + two(d2) : y3 + '-' + two(months.indexOf(m3.slice(0, 3)) + 1) + '-' + two(d3));
        return ' @ ';
      });
  ranges(t).split(/[\s,;&]+/).filter(Boolean).forEach(function (w) {
    if (w !== '@' && w !== '@~@') { ok = false; return; }
    var a = found.shift(), b = w === '@' ? a : found.shift();
    if (!isDate(a) || !isDate(b) || b < a || addDays(a, 366) < b) { ok = false; return; }
    for (; a <= b; a = addDays(a, 1)) out.push(a);
  });
  return { dates: out, ok: ok };
}

/** ['canggu'] or "Canggu and Uluwatu" or "both". null when blank or when any word is not an area. */
function readAreas(v) {
  var words = listText(v).split(/[\s,;&\/+]+/).filter(Boolean);
  if (words.join(' ') === 'both') return AREA_IDS.slice();
  if (!words.length || words.some(function (w) { return AREA_IDS.indexOf(w) < 0; })) return null;
  return AREA_IDS.filter(function (k) { return words.indexOf(k) >= 0; });
}

function coachId(name) {
  name = String(name || '').trim();
  var id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!id && name) id = 'c' + name.split('').map(function (ch) { return ch.charCodeAt(0).toString(16); }).join(''); // a name with no Latin letters
  return id === 'any' ? 'any-coach' : id;
}

/** Why a coach cannot be booked, in words for the owner. '' when all is well. */
function coachProblem(c) {
  if (!coachId(c && c.name)) return 'the name is blank';
  if (!readAreas(c.areas)) return 'the areas cell should say Canggu, Uluwatu or both';
  if (!readDays(c.days)) return 'the days cell has a word that is not a day. Use days like "Mon, Tue" or "Mon to Fri", or leave it blank for every day';
  if (!readDates(c.off).ok) return 'the off dates cell has something that is not a date. Use dates like 2027-03-08, or "2027-03-08 to 2027-03-12"';
  return '';
}

/** One coach, read from coaches.data.js or a row of the Sheet's Coaches tab. null when any cell cannot be
 *  understood: better to take no bookings than wrong ones. The owner is emailed what to fix. */
function readCoach(c) {
  if (coachProblem(c)) return null;
  return {
    id: coachId(c.name), name: String(c.name).trim(), areas: readAreas(c.areas), days: readDays(c.days), off: readDates(c.off).dates,
    teaches: String(Array.isArray(c.specialties) ? c.specialties.join(', ') : c.specialties || ''),
    languages: String(Array.isArray(c.languages) ? c.languages.join(', ') : c.languages || ''),
    photo: String(c.photo || ''), line: String(c.line || ''), sample: !!c.sample,
  };
}

/** Turns the flat settings ({ key: { value, sample } }) into the config the rules use. */
function buildConfig(flat, coaches) {
  function g(k) { return flat[k] ? flat[k].value : undefined; }
  function n(k) { var x = Number(g(k)); return isFinite(x) ? x : 0; }
  var cfg = { samples: [], services: {}, order: SERVICE_IDS, areas: {}, areaOrder: AREA_IDS, coaches: [] };
  for (var k in flat) if (flat[k] && flat[k].sample) cfg.samples.push(k);
  cfg.siteName = String(g('site.name') || 'Tiki Tani');
  cfg.whatsapp = String(g('site.whatsapp') || '').replace(/\D/g, '');
  cfg.siteUrl = String(g('site.url') || '');
  cfg.open = readTime(g('hours.open')) || '08:00';
  cfg.close = /^(24[:.]00|0?0[:.]00)$/.test(String(g('hours.close')).trim()) ? '24:00' : readTime(g('hours.close')) || '22:00';
  cfg.closedDates = readDates(g('closed.dates')).dates;
  cfg.holdMinutes = n('hold.minutes') || 15;
  cfg.leadMinutes = n('book.leadMinutes');
  cfg.travelMinutes = n('lesson.travelMinutes');
  cfg.maxDaysAhead = n('book.maxDaysAhead') || 30;
  cfg.policy = String(g('policy.cancel') || '');
  SERVICE_IDS.forEach(function (id) {
    cfg.services[id] = {
      id: id, name: String(g(id + '.name') || id), unit: String(g(id + '.unit') || 'person'),
      minutes: n(id + '.minutes'), firstStart: readTime(g(id + '.firstStart')), lastStart: readTime(g(id + '.lastStart')),
      capacity: n(id + '.capacity'), maxQty: n(id + '.maxQty') || 1, price: n(id + '.price'),
      deposit: n(id + '.deposit'), seats: n(id + '.seats') || 1,
      days: readDays(g(id + '.days')) || [], // a word that is not a day closes it, and the owner is told
    };
  });
  AREA_IDS.forEach(function (id) {
    cfg.areas[id] = {
      id: id, name: String(g('area.' + id + '.name') || id), line: String(g('area.' + id + '.line') || ''),
      meet: String(g('area.' + id + '.meet') || ''),
    };
  });
  var seen = {};
  (coaches || []).forEach(function (raw) {
    var c = readCoach(raw);
    if (c && !seen['c-' + c.id]) { seen['c-' + c.id] = true; cfg.coaches.push(c); }
  });
  return cfg;
}

/** The only coaches who can be booked in this area. */
function coachesFor(cfg, area) {
  return cfg.coaches.filter(function (c) { return c.areas.indexOf(area) >= 0; });
}
function matchingCoaches(cfg, q) {
  return coachesFor(cfg, q.area).filter(function (c) { return q.coach === 'any' || c.id === q.coach; });
}

/** Do two starts of the same service run into each other? gap is extra minutes needed between them. */
function clash(svc, a, b, gap) { return Math.abs(toMin(a) - toMin(b)) < svc.minutes + (gap || 0); }

function weekday(date) { var p = date.split('-'); return DAY_IDS[new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()]; }

/** Places left with one coach. None if they are busy at an overlapping time, or in the other area without time to get here. */
function coachLeft(cfg, svc, coach, q, date, time, bookings, nowMs, exceptId) {
  if (coach.days.indexOf(weekday(date)) < 0 || coach.off.indexOf(date) >= 0) return 0;
  var left = svc.capacity;
  for (var i = 0; i < bookings.length; i++) {
    var b = bookings[i];
    if (b.service !== 'lesson' || b.coach !== coach.id || b.date !== date || b.id === exceptId || !holdsPlace(b, nowMs)) continue;
    if (!clash(svc, b.time, time, b.area !== q.area ? cfg.travelMinutes : 0)) continue;
    if (b.area !== q.area || b.time !== time) return 0;
    left -= Number(b.units) || 0;
  }
  return Math.max(0, left);
}

/** { left, coach }: places left at one time, and for a lesson the coach who has them. */
function placesLeft(cfg, serviceId, q, date, time, bookings, nowMs, exceptId) {
  var svc = cfg.services[serviceId];
  if (serviceId !== 'lesson') return { left: Math.max(0, svc.capacity - taken(bookings, svc, date, time, nowMs, exceptId)), coach: null };
  var need = unitsFor(svc, Number(q.qty) || 1), best = { left: 0, coach: null }, list = matchingCoaches(cfg, q);
  for (var i = 0; i < list.length; i++) {
    var left = coachLeft(cfg, svc, list[i], q, date, time, bookings, nowMs, exceptId);
    if (left >= need) return { left: left, coach: list[i] };
    if (left > best.left) best = { left: left, coach: list[i] };
  }
  return best;
}

/** Could this booking still have its place? Used when money lands after the hold ran out. */
function stillFits(cfg, b, bookings, nowMs) {
  return placesLeft(cfg, b.service, b, b.date, b.time, bookings, nowMs, b.id).left >= Number(b.units);
}

/** A booking of `qty` takes this many places (a table seats several people). */
function unitsFor(svc, qty) { return svc.unit === 'table' ? Math.ceil(qty / svc.seats) : qty; }

/** The server works these out itself. A figure sent by a browser is never used. */
function amounts(svc, qty) {
  var units = unitsFor(svc, qty);
  var total = svc.price ? svc.price * units : 0;
  var deposit = svc.deposit * units;
  return { units: units, deposit: deposit, total: total, balance: total ? Math.max(0, total - deposit) : 0 };
}

/** A place is taken by a paid or arrived booking, or by a hold that has not run out. */
function holdsPlace(b, nowMs) {
  return b.status === 'paid' || b.status === 'arrived' || (b.status === 'held' && Number(b.holdExpires) > nowMs);
}
function taken(bookings, svc, date, time, nowMs, exceptId) {
  var sum = 0;
  for (var i = 0; i < bookings.length; i++) {
    var b = bookings[i];
    if (b.service === svc.id && b.date === date && clash(svc, b.time, time) && b.id !== exceptId && holdsPlace(b, nowMs)) sum += Number(b.units) || 0;
  }
  return sum;
}

/** Whether a day can be booked at all: '' or the reason it cannot. */
function dayProblem(cfg, date, nowMs) {
  if (!isDate(date)) return 'bad-date';
  var today = baliDate(nowMs);
  if (date < today || date > addDays(today, cfg.maxDaysAhead)) return 'bad-date';
  if (cfg.closedDates.indexOf(date) >= 0) return 'closed';
  return '';
}

/** q is { qty } and, for a lesson, { area, coach }. Every time on a day: [{ time, end, capacity, left, state: open | full | past | closed }]. */
function slotsFor(cfg, serviceId, date, bookings, nowMs, q) {
  var svc = cfg.services[serviceId], out = [];
  q = q || {};
  if (!svc || !(svc.minutes > 0) || !(svc.capacity > 0) || !isTime(svc.firstStart) || !isTime(svc.lastStart)) return out;
  var need = unitsFor(svc, Number(q.qty) || 1);
  var closed = dayProblem(cfg, date, nowMs) || (svc.days.indexOf(weekday(date)) < 0 ? 'closed' : '');
  var from = Math.max(toMin(svc.firstStart), toMin(cfg.open));
  var last = Math.min(toMin(svc.lastStart), toMin(cfg.close) - svc.minutes);
  for (var m = from; m <= last; m += svc.minutes) {
    var time = fromMin(m);
    var left = closed ? 0 : placesLeft(cfg, serviceId, q, date, time, bookings, nowMs).left;
    var state = closed ? 'closed' : slotEpoch(date, time) - nowMs < cfg.leadMinutes * 60000 ? 'past' : left < need ? 'full' : 'open';
    out.push({ time: time, end: fromMin(m + svc.minutes), capacity: svc.capacity, left: left, state: state });
  }
  return out;
}

/** Every bookable day from today: [{ date, open }]. open means at least one time still fits this request. */
function daysFor(cfg, serviceId, bookings, nowMs, q) {
  var out = [], today = baliDate(nowMs);
  for (var i = 0; i <= cfg.maxDaysAhead; i++) {
    var date = addDays(today, i);
    out.push({ date: date, open: slotsFor(cfg, serviceId, date, bookings, nowMs, q).some(function (x) { return x.state === 'open'; }) });
  }
  return out;
}

/** "+61 (0)400 000 001", "0061 400..." and "61400..." all become +61400000001. */
function cleanPhone(p) {
  var d = String(p || '').replace(/\(0\)/g, '').replace(/\D/g, '').replace(/^00/, '');
  return d ? '+' + d.replace(/^(61|62|64|44|49|33|31|27)0/, '$1') : ''; // the 0 people leave in after the country code
}
/** A WhatsApp number needs its country code, so it can never start with 0. */
function phoneOk(p) { return /^\+[1-9]\d{7,14}$/.test(cleanPhone(p)); }

/** Checks a booking request against the rules. Returns { ok, error } or { ok, units, deposit, total, balance }. */
function checkRequest(cfg, r, bookings, nowMs) {
  var svc = cfg.services[r.service];
  if (!svc) return { ok: false, error: 'bad-service' };
  if (!(svc.deposit > 0)) return { ok: false, error: 'not-set-up' }; // no deposit, no reservation
  var qty = Number(r.qty);
  if (!(qty >= 1) || qty !== Math.floor(qty) || qty > svc.maxQty) return { ok: false, error: 'bad-qty' };
  if (r.service === 'lesson') { // the coach must teach in that area
    if (LEVEL_IDS.indexOf(r.level) < 0) return { ok: false, error: 'bad-level' };
    if (AREA_IDS.indexOf(r.area) < 0) return { ok: false, error: 'bad-area' };
    if (!matchingCoaches(cfg, r).length) return { ok: false, error: 'bad-coach' };
  }
  var day = dayProblem(cfg, r.date, nowMs) || (svc.days.indexOf(weekday(r.date)) < 0 ? 'closed' : '');
  if (day) return { ok: false, error: day };
  var slots = slotsFor(cfg, r.service, r.date, bookings, nowMs, r), slot = null;
  for (var i = 0; i < slots.length; i++) if (slots[i].time === r.time) slot = slots[i];
  if (!slot) return { ok: false, error: 'bad-time' };
  if (slot.state === 'past') return { ok: false, error: 'too-late' };
  if (String(r.name || '').trim().length < 2) return { ok: false, error: 'bad-name' };
  if (!phoneOk(r.phone)) return { ok: false, error: 'bad-phone' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r.email || '').trim())) return { ok: false, error: 'bad-email' };
  var a = amounts(svc, qty);
  if (a.units > slot.left) return { ok: false, error: 'full', left: slot.left };
  var got = placesLeft(cfg, r.service, r, r.date, r.time, bookings, nowMs).coach;
  a.level = got ? r.level : ''; a.area = got ? r.area : ''; a.coach = got ? got.id : ''; a.coachName = got ? got.name : '';
  a.ok = true;
  return a;
}

/** What anyone holding the reference may see: no phone, no email, first name only. */
function publicView(b, nowMs) {
  return {
    id: b.id, service: b.service, date: b.date, time: b.time, qty: Number(b.qty), units: Number(b.units),
    firstName: String(b.name || '').trim().split(/\s+/)[0], status: b.status, holdExpires: Number(b.holdExpires) || 0,
    deposit: Number(b.deposit), total: Number(b.total), balance: Number(b.balance),
    level: b.level || '', area: b.area || '', coach: b.coach || '', coachName: b.coachName || '',
    lastPayment: b.lastPayment || '', now: nowMs,
  };
}
// <<< SHARED RULES

/** Rp 100.000 */
function money(n) { return 'Rp ' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newId() {
  const r = crypto.getRandomValues(new Uint8Array(8));
  let s = '';
  for (let i = 0; i < 8; i++) s += ID_CHARS[r[i] % ID_CHARS.length];
  return 'TT-' + s.slice(0, 4) + '-' + s.slice(4);
}

export {
  SERVICE_IDS, toMin, fromMin, isDate, isTime, slotEpoch, baliDate, baliClock, addDays, buildConfig, unitsFor, amounts,
  holdsPlace, taken, dayProblem, slotsFor, daysFor, coachesFor, coachProblem, readDates, readTime, placesLeft, stillFits, readCoach, LEVEL_IDS, LEVEL_NAMES, AREA_IDS, cleanPhone, phoneOk, weekday, checkRequest, publicView, money, newId,
};

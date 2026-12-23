// Community page: the events board. The build (src/pages/community.mjs) and the browser run this same file,
// so the page is complete without JavaScript and drops finished events at the moment someone looks at it.
(root => {
  const DAY = 864e5, BALI = 8 * 36e5; // Bali is UTC+8 all year
  const KINDS = { meetup: 'Surf meetup', sunset: 'Sunset gathering', bbq: 'BBQ night', cleanup: 'Beach cleanup', other: 'Get-together' };
  const HOME = 'Tiki Tani, Berawa Beach';
  const D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const at = (date, time) => Date.parse(`${date}T${time}:00+08:00`);
  const bali = ms => new Date(ms + BALI); // read with getUTC*
  const isoDay = ms => bali(ms).toISOString().slice(0, 10);

  function check(e, i) {
    const bad = m => { throw new Error(`data/events.mjs, event ${i + 1} (${e.title || 'no title'}): ${m}`); };
    const day = (v, k) => { if (!/^\d{4}-\d\d-\d\d$/.test(v || '') || isNaN(at(v, '12:00')) || isoDay(at(v, '12:00')) !== v) bad(`${k} must be a real date like '2027-01-17'`); };
    const time = (v, k) => { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v || '')) bad(`${k} must be a 24 hour time like '17:30'`); };
    if (!e.title) bad('title is missing');
    if (!KINDS[e.kind]) bad(`kind must be one of ${Object.keys(KINDS).join(', ')}`);
    day(e.date, 'date'); time(e.start, 'start');
    if (e.end != null) time(e.end, 'end');
    if (e.repeats != null && e.repeats !== 'weekly') bad("repeats can only be 'weekly'");
    if (!e.repeats && (e.until || e.skip)) bad("until and skip need repeats: 'weekly'");
    if (e.until) { day(e.until, 'until'); if (e.until < e.date) bad('until is before date'); }
    (e.skip || []).forEach(d => day(d, 'skip'));
    if (!['free', 'ask'].includes(e.price)) bad("price must be 'free' or 'ask'");
    return e;
  }

  // the next time this event is on, or null when it is over. `ends` is when it comes off the board.
  function next(e, now) {
    const len = e.end ? (at(e.date, e.end) - at(e.date, e.start) + DAY) % DAY || DAY : 0;
    let s = at(e.date, e.start);
    const off = x => len ? x + len : at(isoDay(x), '00:00') + DAY;
    if (e.repeats) {
      if (off(s) <= now) s += Math.floor((now - off(s)) / (7 * DAY) + 1) * 7 * DAY;
      while ((e.skip || []).includes(isoDay(s))) s += 7 * DAY;
      if (e.until && isoDay(s) > e.until) return null;
    }
    return off(s) > now ? { ...e, from: s, to: len ? s + len : null, ends: off(s) } : null;
  }
  const upcoming = (list, now) => list.map(e => next(e, now)).filter(Boolean).sort((a, b) => a.from - b.from);

  const clock = ms => { const d = bali(ms), h = d.getUTCHours(), m = d.getUTCMinutes(); return `${h % 12 || 12}${m ? '.' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`; };
  const stamp = ms => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');
  const isoBali = ms => bali(ms).toISOString().slice(0, 19) + '+08:00';
  const where = e => e.place || HOME;

  function ics(e, now = Date.now()) {
    const t = s => String(s).replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
    // calendar files allow 75 bytes a line; longer lines continue after a space
    const fold = l => { let out = '', n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > 74) { out += '\r\n '; n = 1; } out += c; n += b; } return out; };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tiki Tani//Events//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      `UID:${e.date}-${e.start.replace(':', '')}-${slug(e)}@tikitani`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(e.from)}`, e.to && `DTEND:${stamp(e.to)}`,
      e.repeats && `RRULE:FREQ=WEEKLY${e.until ? ';UNTIL=' + stamp(at(e.until, e.start)) : ''}`,
      ...(e.skip || []).map(d => at(d, e.start)).filter(d => d > e.from).map(d => `EXDATE:${stamp(d)}`),
      `SUMMARY:${t(e.title)}`, `LOCATION:${t(where(e))}, Canggu\\, Bali`.replace(', Canggu', '\\, Canggu'), e.note && `DESCRIPTION:${t(e.note)}`,
      'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).map(fold).join('\r\n') + '\r\n';
  }
  const slug = e => e.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event';

  function notice(e, now) {
    const d = bali(e.from), dd = `${D[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${M[d.getUTCMonth()]}`;
    const year = d.getUTCFullYear() !== bali(now).getUTCFullYear() ? ` ${d.getUTCFullYear()}` : '';
    const time = clock(e.from) + (e.to ? ` to ${clock(e.to)}` : '');
    return `<li class="cm-date cm-k-${e.kind}">
  <p class="cm-day"><time datetime="${isoBali(e.from)}"><span>${D[d.getUTCDay()]}</span> <b>${d.getUTCDate()}</b> <span>${M[d.getUTCMonth()]}${year}</span></time></p>
  <div class="cm-what">
    <h3>${esc(e.title)}</h3>
    <p class="cm-when">${e.repeats ? `Every ${D[d.getUTCDay()]}, ` : ''}${time}. ${esc(where(e))}. ${e.price === 'free' ? 'Free.' : 'Ask us the price.'}</p>
    ${e.note ? `<p>${esc(e.note)}</p>` : ''}
  </div>
  <div class="cm-do">
    <button type="button" class="btn" data-ask="community" data-ask-note="${esc(`${e.title}, ${dd}`)}" aria-label="${esc(`Ask about it: ${e.title}`)}">Ask about it</button>
    <a class="btn" download="${slug(e)}.ics" href="data:text/calendar;charset=utf-8,${encodeURIComponent(ics(e, now))}" aria-label="${esc(`Add to calendar: ${e.title}`)}">Add to calendar</a>
  </div>
</li>`;
  }

  // the top of the board: dates when there are some, the plan when there are none
  function board(list, now) {
    const up = upcoming(list, now);
    if (!up.length) return `<div class="cm-head"><h2 id="cm-board-t">No dates up yet</h2>
<p>These are the get-togethers we want to run. Tick what you&rsquo;d turn up for and we&rsquo;ll message you when there&rsquo;s a date.</p></div>`;
    return `<div class="cm-head"><h2 id="cm-board-t">Coming up</h2>
<p>Soonest first, in Bali time. Everyone&rsquo;s invited.</p></div>
<ol class="cm-dates">
${up.map(e => notice(e, now)).join('\n')}
</ol>
<h2 class="cm-more">What we want to run next</h2>`;
  }

  // search data, for events still to come on the day the site is built
  const jsonld = (list, now, site) => upcoming(list, now).map(e => ({
    '@type': 'Event', name: e.title, startDate: isoBali(e.from), ...(e.to && { endDate: isoBali(e.to) }),
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    ...(e.note && { description: e.note }), ...(e.price === 'free' && { isAccessibleForFree: true }),
    ...(e.repeats && { eventSchedule: { '@type': 'Schedule', repeatFrequency: 'P1W', byDay: 'https://schema.org/' + D[bali(e.from).getUTCDay()], startDate: isoDay(e.from), ...(e.until && { endDate: e.until }), startTime: e.start, ...(e.end && { endTime: e.end }), ...(e.skip && { exceptDate: e.skip }), scheduleTimezone: 'Asia/Makassar' } }),
    location: { '@type': 'Place', name: where(e), address: e.place ? { '@type': 'PostalAddress', addressRegion: 'Bali', addressCountry: 'ID' } : { '@type': 'PostalAddress', streetAddress: site.street, addressLocality: 'Canggu', addressRegion: 'Bali', addressCountry: 'ID' } },
    organizer: { '@id': site.url + '/#business' }, url: site.url + '/community/',
  }));

  root.TikiEvents = { KINDS, check, next, upcoming, ics, board, jsonld };
  if (typeof document === 'undefined') return;

  // ---------- on the page ----------
  const $ = s => document.querySelector(s), box = $('#cm-now'), data = $('#cm-data');
  if (box && data) {
    const list = JSON.parse(data.textContent);
    let shown = null;
    const draw = () => {
      const now = Date.now(), key = JSON.stringify(upcoming(list, now).map(e => [e.title, e.from, bali(now).getUTCFullYear()]));
      if (key === shown) return;
      shown = key; box.innerHTML = board(list, now);
    };
    draw();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });
  }

  // tick what you'd come to: it goes into the message
  const form = $('#cm-ticks'), said = $('#cm-said'), tell = $('#cm-tell');
  if (form && said && tell) {
    const start = said.textContent;
    const sync = () => {
      const names = [...form.querySelectorAll('input:checked')].map(i => i.value);
      const text = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0] || '';
      said.textContent = text ? `You're in for ${text}.` : start;
      if (text) tell.dataset.askNote = `I'd come to ${text}`; else delete tell.dataset.askNote;
    };
    form.addEventListener('submit', e => e.preventDefault()); // Enter on a tick box must not reload the page
    form.addEventListener('change', sync); sync();
  }
  const idea = $('#cm-idea'), pitch = $('#cm-pitch');
  if (idea && pitch) {
    const sync = () => { const v = idea.value.trim(); pitch.dataset.askNote = v ? `My idea: ${v}` : 'I have an idea for a get-together'; };
    idea.addEventListener('input', sync); sync();
    idea.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pitch.click(); } });
  }
})(globalThis);

// Bar and grill: when the sun goes down at Berawa, for today and the six days after it.
// TikiSun is plain arithmetic (NOAA's solar equations) with no page in it, so tools/sun-test.mjs can check it.
(() => {
  const LAT = -8.665, LNG = 115.137, UTC_OFFSET = 8; // Bali has no daylight saving
  const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;

  /** Minutes after midnight, Bali time, when the sun drops to `altitude` degrees in the afternoon of 'YYYY-MM-DD'.
   *  -0.833 is sunset: the top edge of the sun on a flat horizon, bent by the air as usual. */
  function sunAt(date, altitude = -0.833) {
    const [y, m, d] = date.split('-').map(Number);
    const midnight = Date.UTC(y, m - 1, d) / 86400000 + 2440587.5 - UTC_OFFSET / 24; // Julian day of local midnight
    let mins = 18 * 60;
    for (let i = 0; i < 3; i++) { // the sun moves a little during the day, so work it out again at the time found
      const T = (midnight + mins / 1440 - 2451545) / 36525;
      const L = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
      const M = rad(357.52911 + T * (35999.05029 - 0.0001537 * T));
      const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
      const C = Math.sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M) * (0.019993 - 0.000101 * T) + Math.sin(3 * M) * 0.000289;
      const node = rad(125.04 - 1934.136 * T);
      const lon = rad(L + C - 0.00569 - 0.00478 * Math.sin(node));
      const tilt = rad(23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(node));
      const dec = Math.asin(Math.sin(tilt) * Math.sin(lon));
      const v = Math.tan(tilt / 2) ** 2, l2 = rad(2 * L);
      const eot = 4 * deg(v * Math.sin(l2) - 2 * e * Math.sin(M) + 4 * e * v * Math.sin(M) * Math.cos(l2) - 0.5 * v * v * Math.sin(2 * l2) - 1.25 * e * e * Math.sin(2 * M));
      const hour = deg(Math.acos((Math.sin(rad(altitude)) - Math.sin(rad(LAT)) * Math.sin(dec)) / (Math.cos(rad(LAT)) * Math.cos(dec))));
      mins = 720 - 4 * LNG + 60 * UTC_OFFSET - eot + 4 * hour;
    }
    return mins;
  }
  /** 1116.4 -> { h: 6, m: '36', text: '6.36pm' } */
  function clock(mins) {
    const t = Math.round(mins), h = Math.floor(t / 60), m = String(t % 60).padStart(2, '0');
    return { h: h % 12 || 12, m, text: `${h % 12 || 12}.${m}${h < 12 ? 'am' : 'pm'}` };
  }
  const baliNow = (ms = Date.now()) => new Date(ms + UTC_OFFSET * 3600000).toISOString();
  function week(from) {
    const t = Date.parse(from + 'T00:00:00Z');
    return Array.from({ length: 7 }, (_, i) => new Date(t + i * 86400000).toISOString().slice(0, 10));
  }
  globalThis.TikiSun = { sunAt, clock, baliNow, week };
  if (typeof document === 'undefined') return;

  const root = document.querySelector('[data-sunset]');
  if (!root) return;
  const $ = s => root.querySelector(s);
  const row = $('.gr-days'), say = $('.gr-say'), hour = $('.gr-h'), min = $('.gr-m'), book = $('[data-book]');
  const name = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(new Date(d + 'T00:00:00Z'));
  let picked = '', days = [];

  function pick(date) {
    picked = date;
    const set = sunAt(date), t = clock(set), now = baliNow(), nowMin = +now.slice(11, 13) * 60 + +now.slice(14, 16);
    const today = date === now.slice(0, 10), gone = today && nowMin >= Math.round(set);
    hour.textContent = t.h; min.textContent = t.m;
    const when = today ? 'Today' : `On ${name(date, { weekday: 'long' })}`;
    say.innerHTML = `<strong>${when} the sun ${gone ? 'went' : 'goes'} down at ${t.text}.</strong> ` + (gone
      ? 'Missed it. There is another one tomorrow.'
      : `The light turns low and gold from about ${clock(sunAt(date, 6)).text}, and the last of the colour hangs on until about ${clock(sunAt(date, -6)).text}. Clouds permitting.`);
    row.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.date === date)));
  }
  function fill() {
    const now = baliNow(), today = now.slice(0, 10);
    if (days[0] === today) return;
    days = week(today);
    row.innerHTML = days.map((d, i) => `<button type="button" data-date="${d}" aria-label="${i ? '' : 'Today, '}${name(d, { weekday: 'long', day: 'numeric', month: 'long' })}"><span>${i ? name(d, { weekday: 'short' }) : 'Today'}</span><b>${+d.slice(8)}</b></button>`).join('');
    const nowMin = +now.slice(11, 13) * 60 + +now.slice(14, 16);
    pick(days.includes(picked) ? picked : nowMin < sunAt(today) ? today : days[1]);
  }
  row.addEventListener('click', e => { const b = e.target.closest('button'); if (b) pick(b.dataset.date); });
  // the BBQ button opens the booking with this day already picked
  const carry = () => { book.dataset.bookDate = picked; };
  book.addEventListener('click', carry, true);
  fill();
  row.hidden = false;
  root.classList.add('is-on');
  document.addEventListener('visibilitychange', () => { if (!document.hidden) fill(); }); // a tab left open past midnight
})();

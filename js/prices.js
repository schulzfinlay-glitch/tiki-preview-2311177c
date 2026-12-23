// Once bookings are live, prices and times on the page follow the owner's Sheet. Until then the built page is already right.
(function () {
  var rp = function (n) { return 'Rp\u00a0' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  var clock = function (t) { var p = String(t).split(':').map(Number); return (p[0] % 12 || 12) + (p[1] ? '.' + String(p[1]).padStart(2, '0') : '') + (p[0] < 12 ? 'am' : 'pm'); };
  var hours = function (v) { return v % 60 ? v + ' minutes' : v == 60 ? '1 hour' : v / 60 + ' hours'; };
  var NAMES = { sun: 'Sundays', mon: 'Mondays', tue: 'Tuesdays', wed: 'Wednesdays', thu: 'Thursdays', fri: 'Fridays', sat: 'Saturdays' };
  var days = function (v) { return v.length > 6 ? 'Every day' : v.map(function (d) { return NAMES[d]; }).join(', '); }; // the booking's own list: ['fri']
  function fill() {
    if (!window.TikiBook || TikiBook.mode !== 'live' || !TikiBook.setting) return;
    document.querySelectorAll('[data-set]').forEach(function (e) {
      var v = TikiBook.setting(e.dataset.set), h = e.dataset.how; if (v == null || v === '') return;
      e.textContent = h === 'days' ? days(v) : h === 'rp' ? rp(+v) : h === 'clock' ? clock(v) : h === 'hours' ? hours(+v) : String(v);
    });
    Promise.resolve(TikiBook.samples()).then(function (l) { var sample = {}; l.forEach(function (s) { sample[s.key] = 1; });
      document.querySelectorAll('[data-sample]').forEach(function (e) { e.hidden = !e.dataset.sample.split(' ').some(function (k) { return sample[k]; }); }); });
  }
  if (window.TikiBook && TikiBook.ready) fill(); else addEventListener('tikibook:ready', fill);
})();

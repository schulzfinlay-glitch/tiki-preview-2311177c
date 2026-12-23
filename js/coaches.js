// Tiki Tani: draws the coaches from coaches.data.js (window.TIKI_COACHES).
// If that file is missing or broken, the rows already in the HTML stay as they are.
(function () {
  // the site's root folder, worked out from this file's own address, so photo paths work on a page in any folder
  var root = new URL('../', document.currentScript.src);
  var list = document.querySelector('[data-coaches]'), data = window.TIKI_COACHES;
  if (!list || !Array.isArray(data)) return;
  // once bookings are live, the booking Sheet's own list replaces the file, so the page and the booking always agree
  var live = function () { if (window.TikiBook && TikiBook.mode === 'live' && TikiBook.coaches().length) draw(TikiBook.coaches()); };
  draw(data);
  if (window.TikiBook && TikiBook.ready) live(); else addEventListener('tikibook:ready', live);

  function draw(data) {
  var note = document.querySelector('[data-coaches-note]');
  var text = function (v) { return String(v == null ? '' : v).trim(); };
  var arr = function (v) { return (Array.isArray(v) ? v : [v]).map(text).filter(Boolean); };
  var el = function (tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
  // the same id the booking gives a coach (coachId in book/book.rules.js)
  var slug = function (v) { v = text(v); var id = v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); if (!id && v) id = 'c' + v.split('').map(function (ch) { return ch.charCodeAt(0).toString(16); }).join(''); return id === 'any' ? 'any-coach' : id; };
  var seen = {};
  var cap = function (v) { return v.charAt(0).toUpperCase() + v.slice(1); };
  var coaches = data.map(function (c) { return c && c.teaches != null ? Object.assign({}, c, { specialties: c.teaches }) : c; }).filter(function (c) { return c && arr(c.specialties).length && (c.sample || text(c.name)); })
    .filter(function (c) { var id = 'c-' + slug(c.name); if (seen[id]) return false; return seen[id] = true; }); // two coaches need two names

  if (!coaches.length) {
    var box = el('div', 'coaches-empty'), b = el('button', 'btn', 'Book your surf lesson');
    b.type = 'button'; b.dataset.book = 'lesson';
    box.append(b); list.replaceWith(box); list = box;
    if (note) note.hidden = true;
    return;
  }
  list.replaceChildren.apply(list, coaches.map(function (c) {
    var li = el('li', 'coach'); li.dataset.areas = arr(c.areas).join(' ').toLowerCase(); var name = text(c.name), photo = text(c.photo), langs = arr(c.languages);
    var best = arr(c.specialties).join(', ');
    li.append(el('h3', 'coach-teaches', name || best));
    var areas = arr(c.areas).map(cap).join(' and ');
    var about = [(areas || 'Bali') + (name ? '. Best at ' + best.charAt(0).toLowerCase() + best.slice(1) : '') + '.', text(c.line), langs.length ? 'Speaks ' + langs.join(', ') + '.' : ''].filter(Boolean).join(' ');
    li.append(el('p', 'coach-who', about));
    var go = el('button', 'coach-book', 'Book');
    go.type = 'button'; go.dataset.book = 'lesson'; go.dataset.bookCoach = slug(c.name);
    go.setAttribute('aria-label', name ? 'Book ' + name : 'Book this coach: ' + arr(c.specialties).join(', ') + (areas ? ', ' + areas : ''));
    li.append(go);
    if (photo) {
      var f = el('figure', 'coach-photo'), im = el('img');
      im.src = new URL(photo, root).href; im.width = 88; im.height = 110; im.loading = 'lazy';
      im.alt = text(c.alt) || (name ? name + ', surf coach at Tiki Tani.' : 'Surf coach at Tiki Tani.');
      f.append(im); li.append(f);
    }
    return li;
  }));
  if (note) note.hidden = !coaches.some(function (c) { return c.sample; });
  }
})();

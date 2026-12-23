// Tiki Tani: shared page behaviour. The 3D board lives in js/board/, bookings in book/, the bar in js/bar.js.
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
  $$('.reveal').forEach(el => io.observe(el));
  // deposits shown on the page come from the booking config, so the page never states a figure of its own
  function fillDeposits() {
    const api = window.TikiBook;
    $$('[data-deposit]').forEach(el => { const d = api && api.depositLabel ? api.depositLabel(el.dataset.deposit) : null; el.textContent = d || 'Deposit to reserve'; });
  }
  fillDeposits(); addEventListener('tikibook:ready', fillDeposits);
})();

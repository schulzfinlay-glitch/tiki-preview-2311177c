// Contact: Google's map loads only when asked for. Until then the drawn chart shows and nothing is fetched from Google.
(() => {
  const sec = document.querySelector('[data-ct]');
  if (!sec) return;
  const btn = sec.querySelector('[data-ct-show]'), live = sec.querySelector('[data-ct-live]'), land = sec.querySelector('.ct-land');
  btn.addEventListener('click', () => {
    const on = !sec.classList.contains('is-live');
    if (on) {
      const f = document.createElement('iframe');
      f.title = 'Google Maps: Tiki Tani Bar & Grill, Berawa, Canggu';
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.allowFullscreen = true;
      f.src = btn.dataset.src;
      live.replaceChildren(f);
    } else live.replaceChildren();
    live.hidden = !on;
    land.inert = on;
    sec.classList.toggle('is-live', on);
    btn.setAttribute('aria-expanded', String(on));
    btn.textContent = on ? 'Back to the drawing' : 'Show the live map';
  });
})();

// About us: a crop opens its whole photograph. Escape, Close or a tap outside shuts it; arrows or Back and Next step through.
(() => {
  const view = document.getElementById('abView'), links = [...document.querySelectorAll('a[data-whole]')];
  if (!view || !view.showModal || !links.length) return;
  const img = view.querySelector('img'), say = view.querySelector('figcaption'), root = document.documentElement;
  let at = 0;
  function show(i) {
    at = (i + links.length) % links.length;
    const a = links[at];
    img.removeAttribute('src'); // never the last picture under the new words
    img.width = a.dataset.w; img.height = a.dataset.h; img.alt = a.querySelector('img').alt;
    img.style.setProperty('--r', a.dataset.w / a.dataset.h); img.style.setProperty('--w', a.dataset.w * 1.15 + 'px');
    img.src = a.href; say.textContent = a.dataset.say;
  }
  links.forEach((a, i) => {
    a.setAttribute('aria-haspopup', 'dialog');
    a.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); show(i); view.showModal(); root.style.overflow = 'hidden';
      view.querySelector('[data-shut]').focus({ preventScroll: true });
    });
  });
  view.addEventListener('click', e => {
    const step = e.target.closest('[data-step]');
    if (step) show(at + +step.dataset.step);
    else if (e.target !== img && !e.target.closest('figcaption')) view.close();
  });
  view.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') show(at + 1); else if (e.key === 'ArrowLeft') show(at - 1);
  });
  // focus goes to the crop of the last picture looked at, so you land where you stopped
  view.addEventListener('close', () => { root.style.overflow = ''; links[at].focus(); });
})();

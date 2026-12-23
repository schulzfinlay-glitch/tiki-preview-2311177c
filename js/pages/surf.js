// Surf page: picking a coast swaps what's described and goes into every message sent from this page.
// surf/#uluwatu and surf/#canggu open with that coast picked.
(() => {
  const stage = document.querySelector('.sf-coast-stage');
  if (!stage) return;
  const radios = [...stage.querySelectorAll('input[name="coast"]')];
  function pick(coast) {
    stage.dataset.coast = coast;
    radios.forEach(r => { r.checked = r.value === coast; });
    document.querySelectorAll('[data-coast-note]').forEach(b => { b.dataset.askNote = coast; });
    document.querySelectorAll('[data-coast-name]').forEach(e => { e.textContent = coast; });
  }
  stage.classList.add('is-live');
  radios.forEach(r => r.addEventListener('change', () => pick(r.value)));
  const fromHash = () => {
    const r = radios.find(x => '#' + x.value.toLowerCase() === location.hash.toLowerCase());
    if (r) { pick(r.value); document.getElementById('coast').scrollIntoView(); }
    return r;
  };
  addEventListener('hashchange', fromHash);
  if (!fromHash()) pick((radios.find(r => r.checked) || radios[0]).value);
})();

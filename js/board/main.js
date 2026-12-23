// Tiki Tani: the surfboard that stays with the visitor down the page.
//
// ============================== PAGE CONTRACT ==============================
// In <head>:
//   <script type="importmap">{"imports":{"three":"./vendor/three/three.slim.js"}}</script>
//   js/hero.js imports this file once the first photo is on screen. three.slim.js holds only the parts of three.js
//   used here: after using a new one, run  node tools/three-slim.mjs
// In <body>:
//   <canvas id="stage" aria-hidden="true"></canvas>
//       CSS (the page's): position:fixed; inset:0; width:100%; height:100%; pointer-events:none; behind the content.
//       The canvas is transparent, so photos behind it show around the board.
//   <div id="grab" tabindex="0" role="img" aria-label="..."></div>
//       CSS (the page's): position:fixed; top:0; left:0; touch-action:pan-y; cursor:grab (.is-grabbing while held).
//       This script sizes and moves it over the board every frame (transform, width, height, visibility).
//       Drag turns the board about its own length, with inertia; left and right arrow keys turn it in steps.
//       It sits above whatever is under the board, so give links there a higher z-index if they must stay clickable.
//   <div class="slot" data-pose='{...}' data-pose-m='{...}'> ... </div>   any number, inside sections.
//       The board's centre follows the centre of the slot's box on screen. A slot with no size is ignored.
//       Optional inside a slot: <img data-poster alt="..."> which gets assets/board-poster.png when WebGL is missing.
//
// Pose fields (JSON; data-pose-m is used instead under 760px wide, if present):
//   size   board length as a fraction of the viewport height (default 0.8)
//   yaw    radians, turn about the board's own length. 0 = deck to camera, 3.14 = bottom and fins to camera
//   pitch  radians, tip the nose toward (+) or away from (-) the camera
//   roll   radians, turn in the plane of the screen. 0 = nose up, -1.57 = nose right, 1.57 = nose left
//   sway   0..1 idle drift and bob (default 1)
//   tone   0..1, 1 = near-black silhouette with a thin warm rim light (default 0)
//   fx, fy optional offsets of the centre, as fractions of the viewport width and height (default 0)
// Between sections the two slots nearest the middle of the viewport are blended, and the board eases to the
// result with exponential damping. Scroll is never touched.
//
// Classes on <html>: board-ready (drawing), no-webgl (posters shown instead), board-turned (after the first drag or key).
// API: window.TikiBoard.setFinish('sunset' | 'mint' | 'sand')  recolours the resin with a quick sweep.
//      window.TikiBoard.finish  current name.   window.TikiBoard.ready  promise of true/false.
//      Event on window: 'tikiboard:ready' (detail.ok).
// Reduced motion: poses are kept; sway, pointer parallax, inertia and the colour sweep are removed.
// The loop stops when the tab is hidden and draws nothing while the board is off screen or no slot is laid out.
// ===========================================================================
import { Stage } from './stage.js';

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = matchMedia('(max-width: 759.98px)');
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const POSTER = new URL('../../assets/board-poster.png', import.meta.url).href;

const canvas = $('#stage');
const stage = canvas ? new Stage(canvas, { reduced, grab: $('#grab') }) : null;

const parse = (s, el) => { try { return JSON.parse(s); } catch (e) { console.warn('TikiBoard: bad pose JSON on', el); return {}; } };
let slots = [];
const readSlots = () => { slots = $$('.slot[data-pose]').map(el => ({ el, pose: parse(el.dataset.pose, el), poseM: el.dataset.poseM ? parse(el.dataset.poseM, el) : null })); };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const GK = ['cx', 'cy', 'h', 'yaw', 'pitch', 'roll', 'sway', 'tone'];
function poseAt(s) {
  const p = narrow.matches && s.poseM ? s.poseM : s.pose, r = s.r;
  return { cx: r.left + r.width / 2 + (p.fx || 0) * innerWidth, cy: r.top + r.height / 2 + (p.fy || 0) * innerHeight, h: (p.size ?? 0.8) * innerHeight,
    yaw: p.yaw || 0, pitch: p.pitch || 0, roll: p.roll || 0, sway: p.sway ?? 1, tone: p.tone || 0 };
}
function follow() {
  const ref = innerHeight * 0.5;
  let a = null, b = null;
  for (const s of slots) {
    const r = s.el.getBoundingClientRect(); if (!r.height && !r.width) continue;
    s.r = r; s.c = r.top + r.height / 2;
    if (s.c <= ref + 0.5) a = s; else if (!b) b = s;
  }
  if (!a && !b) { stage.goal.show = 0; return; }
  let goal;
  if (a && b) { const t = sm(0.22, 0.78, (ref - a.c) / (b.c - a.c)), A = poseAt(a), B = poseAt(b); goal = {}; for (const k of GK) goal[k] = A[k] + (B[k] - A[k]) * t; }
  else goal = poseAt(a || b);
  goal.show = 1;
  Object.assign(stage.goal, goal);
}

let ok = false;
if (stage) { try { ok = stage.init(); } catch (err) { console.error(err); ok = false; } }
if (!ok) {
  root.classList.add('no-webgl');
  $$('.slot img[data-poster]').forEach(img => { if (!img.getAttribute('src')) img.src = POSTER; });
  const g = $('#grab'); if (g) g.hidden = true;
} else {
  readSlots();
  new MutationObserver(readSlots).observe(document.body, { childList: true, subtree: true });
  stage.onFrame = follow;
  follow(); stage.start();
  document.addEventListener('visibilitychange', () => { if (document.hidden) stage.stop(); else stage.start(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { const e = es[es.length - 1]; if (document.hidden) return; if (e.isIntersecting) stage.start(); else stage.stop(); }).observe(canvas);
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('board-ready')));
}

window.TikiBoard = {
  ok, stage, ready: Promise.resolve(ok),
  get finish() { return stage && ok ? stage.finish : null; },
  setFinish(name, opts) { return ok ? stage.setFinish(name, opts) : false; },
  still() { return ok ? stage.still() : null; },
};
dispatchEvent(new CustomEvent('tikiboard:ready', { detail: { ok } }));

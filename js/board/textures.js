// Tiki Tani: everything printed on or under the resin is drawn here on canvas. No image files.
// Each side of the board gets two textures laid flat over its plan:
//   map  : the colours of the fixed artwork (pinstripe, wood stringer, fin boxes)
//   mask : R = where that artwork is, G = resin tone (swirl and the darker rail lap), B = where the lettering is
// The board's own colour is not in a texture: the shader tints the resin, so a finish can change with a sweep.
import * as THREE from 'three';
import { L, halfW, FINS } from './shape.js';

export const UW = 0.56, UL = 1.90;       // metres covered by the texture, across and along
export const RAIL = 0.036;               // width of the rail lap, pinstripe on its inner edge

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function outline(ctx, toX, toY) {
  const n = 260, pts = [];
  for (let i = 0; i <= n; i++) { const t = 0.5 - 0.5 * Math.cos(Math.PI * i / n); pts.push([halfW(t), (t - 0.5) * L]); }
  ctx.beginPath();
  pts.forEach(([x, y], i) => i ? ctx.lineTo(toX(x), toY(y)) : ctx.moveTo(toX(x), toY(y)));
  for (let i = n - 1; i > 0; i--) ctx.lineTo(toX(-pts[i][0]), toY(pts[i][1]));
  ctx.closePath();
}

// a stroke that swells toward both ends: the flare of a flared serif
function flare(ctx, x1, y1, x2, y2, waist, end) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, wc = 2 * waist - end;
  ctx.beginPath(); ctx.moveTo(x1 + nx * end, y1 + ny * end); ctx.quadraticCurveTo(mx + nx * wc, my + ny * wc, x2 + nx * end, y2 + ny * end);
  ctx.lineTo(x2 - nx * end, y2 - ny * end); ctx.quadraticCurveTo(mx - nx * wc, my - ny * wc, x1 - nx * end, y1 - ny * end); ctx.closePath(); ctx.fill();
}
// the five capitals the name needs, drawn as strokes in a 1-high box (y runs down). k = thick stroke, n = thin
const GLYPH = {
  T: { adv: 0.78, s: [[0.39, 0, 0.39, 1, 'k'], [0, 0.052, 0.78, 0.052, 'n']] },
  I: { adv: 0.19, s: [[0.095, 0, 0.095, 1, 'k']] },
  K: { adv: 0.76, s: [[0.095, 0, 0.095, 1, 'k'], [0.13, 0.61, 0.69, -0.07, 'n'], [0.26, 0.41, 0.75, 1.08, 'k']] },
  A: { adv: 0.84, s: [[0.43, -0.07, 0.035, 1.08, 'n'], [0.385, -0.07, 0.80, 1.08, 'k'], [0.19, 0.67, 0.66, 0.67, 't']] },
  N: { adv: 0.78, s: [[0.07, 0, 0.07, 1, 'n'], [0.045, -0.06, 0.725, 1.06, 'k'], [0.705, 0, 0.705, 1, 'n']] },
};
const TRACK = 0.17;
const wordW = w => [...w].reduce((s, ch) => s + GLYPH[ch].adv, 0) + TRACK * (w.length - 1);
function word(ctx, w, x, y, cap) {          // x = left edge, y = top of the capitals
  for (const ch of w) {
    const g = GLYPH[ch];
    ctx.save(); ctx.translate(x, y); ctx.scale(cap, cap);
    ctx.beginPath(); ctx.rect(-0.2, 0, g.adv + 0.4, 1); ctx.clip();
    for (const [x1, y1, x2, y2, k] of g.s) k === 'k' ? flare(ctx, x1, y1, x2, y2, 0.060, 0.094) : k === 'n' ? flare(ctx, x1, y1, x2, y2, 0.027, 0.052) : flare(ctx, x1, y1, x2, y2, 0.026, 0.03);
    ctx.restore();
    x += (g.adv + TRACK) * cap;
  }
}
function spaced(ctx, text, x, y, gap) { for (const ch of text) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + gap; } return x; }
function spacedW(ctx, text, gap) { let w = 0; for (const ch of text) w += ctx.measureText(ch).width + gap; return w - gap; }

export function makeSkin(side, px, aniso = 8) {
  const Wp = px, Hp = Math.round(px * UL / UW), k = px / UW, bottom = side === 'bottom';
  const toX = x => (bottom ? -x : x) * k + Wp / 2, toY = y => Hp / 2 - y * k;      // the bottom is seen from below, so it is drawn mirrored
  const map = canvas(Wp, Hp), mask = canvas(Wp, Hp), c = map.getContext('2d'), m = mask.getContext('2d');
  const R = rng(bottom ? 77 : 31);

  // ---- resin tone (G)
  m.fillStyle = 'rgb(0,232,0)'; m.fillRect(0, 0, Wp, Hp);
  for (let i = 0; i < 90; i++) {
    const r = (40 + R() * 150) * px / 1024, light = R() > 0.5, a = 0.05 + R() * 0.11;
    m.save(); m.translate(R() * Wp, R() * Hp); m.rotate((R() - 0.5) * 0.5); m.scale(1, 2.5 + R() * 5);
    const g = m.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(0,${light ? 255 : 176},0,${a})`); g.addColorStop(1, `rgba(0,${light ? 255 : 176},0,0)`);
    m.fillStyle = g; m.beginPath(); m.arc(0, 0, r, 0, 7); m.fill(); m.restore();
  }
  // the rail lap: a second layer of tinted glass wraps the rail, so it reads a shade deeper
  // tinted resin is deeper where the foam falls away to the rail: a soft darkening toward the outline gives the colour its depth
  m.globalCompositeOperation = 'multiply'; m.lineJoin = 'round'; m.strokeStyle = 'rgb(255,247,255)';
  for (const wd of [0.06, 0.085, 0.11, 0.14, 0.17, 0.21, 0.25]) { m.lineWidth = wd * 2 * k * 0.5; outline(m, toX, toY); m.stroke(); }
  m.strokeStyle = bottom ? 'rgb(255,228,255)' : 'rgb(255,214,255)'; m.lineJoin = 'round'; m.lineWidth = 2 * RAIL * k;
  outline(m, toX, toY); m.stroke();
  m.globalCompositeOperation = 'lighter';

  // ---- fixed artwork (R) and its colours
  c.fillStyle = '#0d0d0e'; c.fillRect(0, 0, Wp, Hp);
  if (!bottom) {                                             // the pinstripe: a ring on the inner edge of the lap
    const t = canvas(Wp, Hp), x = t.getContext('2d'); x.lineJoin = 'round'; x.strokeStyle = '#f00';
    x.lineWidth = 2 * (RAIL + 0.0034) * k; outline(x, toX, toY); x.stroke();
    x.globalCompositeOperation = 'destination-out'; x.lineWidth = 2 * RAIL * k; outline(x, toX, toY); x.stroke();
    x.globalCompositeOperation = 'destination-in'; outline(x, toX, toY); x.fill();
    m.drawImage(t, 0, 0); t.width = t.height = 1;
  }
  // wood stringer
  const y0 = toY(-L / 2 + 0.006), y1 = toY(L / 2 - 0.008), sx = toX(0);
  c.strokeStyle = '#8a5a2c'; c.lineWidth = 0.0034 * k + 6; c.beginPath(); c.moveTo(sx, y0); c.lineTo(sx, y1); c.stroke();
  c.strokeStyle = '#b98b56'; c.lineWidth = 0.0011 * k; c.beginPath(); c.moveTo(sx, y0); c.lineTo(sx, y1); c.stroke();
  m.strokeStyle = '#f00'; m.lineWidth = 0.0034 * k; m.beginPath(); m.moveTo(sx, y0); m.lineTo(sx, y1); m.stroke();

  if (bottom) {
    // fin boxes, and the shaper's pencil marks beside the stringer
    for (const f of FINS) {
      for (const ctx of [c, m]) {
        ctx.save(); ctx.translate(toX(f.x), toY(f.y)); ctx.rotate(-f.side * f.toe * (bottom ? -1 : 1));
        const w = 0.017 * k, h = 0.128 * k; ctx.fillStyle = ctx === m ? '#f00' : '#141517';
        ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, w / 2); ctx.fill();
        if (ctx === c) { ctx.fillStyle = '#4a4d50'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(0, s * h * 0.36, w * 0.2, 0, 7); ctx.fill(); } }
        ctx.restore();
      }
    }
    const fs = 0.0085 * k, txt = `6'0"  x  20 1/8  x  2 7/16`;
    for (const ctx of [c, m]) {
      ctx.save(); ctx.translate(toX(0) + 0.012 * k, toY(-0.02)); ctx.rotate(-Math.PI / 2);
      ctx.font = `italic 500 ${fs}px "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive`; ctx.textBaseline = 'middle';
      if (ctx === c) { ctx.fillStyle = '#3a2b22'; ctx.fillRect(-fs, -fs, spacedW(ctx, txt, 0) + 2 * fs, 2 * fs); }
      else { ctx.fillStyle = 'rgba(255,0,0,0.72)'; ctx.fillText(txt, 0, 0); }
      ctx.restore();
    }
  } else {
    // ---- lettering (B): the name near the nose, split by the stringer; the place near the tail
    m.fillStyle = '#00f';
    const cap = 0.031 * k, gap = 0.024 * k, yN = toY(L / 2 - 0.43);
    word(m, 'TIKI', sx - gap - wordW('TIKI') * cap, yN, cap);
    word(m, 'TANI', sx + gap, yN, cap);
    const fs = 0.012 * k, sp = fs * 0.30;
    m.font = `600 ${fs}px "Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif`; m.textBaseline = 'alphabetic';
    const yT = toY(-L / 2 + 0.305);
    spaced(m, 'BERAWA', sx - 0.016 * k - spacedW(m, 'BERAWA', sp), yT, sp);
    spaced(m, 'BALI', sx + 0.016 * k, yT, sp);
    m.beginPath(); m.arc(sx - 0.0085 * k, yT - fs * 0.36, fs * 0.11, 0, 7); m.fill();          // the dot of BERAWA · BALI sits by the stringer
  }
  const mapTex = new THREE.CanvasTexture(map); mapTex.colorSpace = THREE.SRGBColorSpace; mapTex.anisotropy = aniso;
  const maskTex = new THREE.CanvasTexture(mask); maskTex.colorSpace = THREE.NoColorSpace; maskTex.anisotropy = aniso;
  return { map: mapTex, mask: maskTex };
}

// Surface relief as a tiling normal map: the glass weave everywhere, and beads of surf wax on the deck.
export function makeRelief(kind, aniso = 4) {
  const N = 512, h = new Float32Array(N * N), R = rng(kind === 'wax' ? 5 : 9);
  const P = 8;                                                // weave period in pixels
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = Math.sin(x / P * Math.PI * 2), b = Math.sin(y / P * Math.PI * 2), over = (Math.floor(x / P) + Math.floor(y / P)) % 2;
    h[y * N + x] = 0.10 * (over ? a * a : b * b);
  }
  if (kind === 'wax') {
    for (let i = 0; i < 520; i++) {
      const cx = R() * N, cy = R() * N, r = 4 + R() * R() * 15, amp = 0.5 + R() * 0.9, r2 = r * r, e = Math.ceil(r * 2.2);
      for (let dy = -e; dy <= e; dy++) for (let dx = -e; dx <= e; dx++) {
        const d = (dx * dx + dy * dy) / r2; if (d > 4.8) continue;
        const X = ((Math.round(cx) + dx) % N + N) % N, Y = ((Math.round(cy) + dy) % N + N) % N;
        h[Y * N + X] += amp * Math.exp(-d * 1.4);
      }
    }
  }
  const data = new Uint8Array(N * N * 4), s = kind === 'wax' ? 1.1 : 1.6;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const l = h[y * N + (x + N - 1) % N], r = h[y * N + (x + 1) % N], d = h[((y + N - 1) % N) * N + x], u = h[((y + 1) % N) * N + x];
    let nx = (l - r) * s, ny = (d - u) * s, nz = 1; const il = 1 / Math.hypot(nx, ny, nz); nx *= il; ny *= il; nz *= il;
    const i = (y * N + x) * 4; data[i] = nx * 127.5 + 127.5; data[i + 1] = ny * 127.5 + 127.5; data[i + 2] = nz * 127.5 + 127.5; data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = aniso; tex.repeat.set(UW / 0.085, UL / 0.085); tex.needsUpdate = true;
  return tex;
}

// Tiki Tani: the stage. One real-time surfboard on a fixed, transparent canvas over the page.
// The page says where it should be and how it should sit (goal); the stage eases there and lets the hand turn it.
import * as THREE from 'three';
import { buildBoard, FINISHES } from './board.js';
import { makeSky } from './sky.js';
import { L, W } from './shape.js';

const FOV = 24, CAM_Z = 2.4, VIEW_H = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const KEYS = ['yaw', 'pitch', 'roll', 'sway', 'tone'];
const PROBES = [[0, L / 2, 0.09], [0, -L / 2, 0.02], [-W / 2, 0.03, 0], [W / 2, 0.03, 0], [0, -0.78, -0.13], [0, 0, 0.03]].map(p => new THREE.Vector3(...p));

export class Stage {
  constructor(canvas, { reduced = false, grab = null } = {}) {
    this.canvas = canvas; this.reduced = reduced; this.grabEl = grab; this.ok = false;
    this.t = 0; this.last = 0; this.running = false; this.onFrame = null; this.slow = 0;
    this.goal = { cx: 0, cy: 0, h: 600, yaw: 0.5, pitch: 0, roll: 0, sway: 1, tone: 0, show: 1 };
    this.now = { ...this.goal };
    this.user = { yaw: 0, pitch: 0, vyaw: 0, drag: null, idle: 9 };
    this.pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    this.finish = 'sunset'; this.sweep = null; this.box = { x: 0, y: 0, w: 0, h: 0 };
  }

  init() {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); } catch (e) { return false; }
    if (!renderer.getContext()) return false;
    this.renderer = renderer;
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
    this.mobile = matchMedia('(max-width: 760px)').matches || matchMedia('(pointer: coarse)').matches;
    this.dprCap = this.mobile ? 1.5 : 2;

    const scene = this.scene = new THREE.Scene();
    scene.environment = makeSky(renderer); this.envK = 0.95; scene.environmentIntensity = this.envK;
    this.cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 20); this.cam.position.set(0, 0, CAM_Z);
    // low sun from the front left, the sky filling the shade, a warm light from behind for the rail
    this.lights = [
      [new THREE.DirectionalLight('#fff0dc', 2.3), [-2.6, 2.3, 3.2]],
      [new THREE.DirectionalLight('#ffb070', 2.2), [2.8, 1.3, -2.4]],
      [new THREE.HemisphereLight('#cfe2ff', '#e6c79d', 0.12), [0, 1, 0]],
    ].map(([l, p]) => { l.position.set(...p); scene.add(l); return { l, k: l.intensity }; });

    this.rig = new THREE.Group(); this.spin = new THREE.Group(); this.rig.add(this.spin); scene.add(this.rig);
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.board = buildBoard(this.mobile ? { px: 512, pxBottom: 512, aniso } : { px: 1024, pxBottom: 768, aniso });
    this.U = this.board.userData.U;
    this.spin.add(this.board);
    this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.stop(); });
    this.canvas.addEventListener('webglcontextrestored', () => this.start());
    this._bind();
    this.ok = true;
    return true;
  }

  // Change the colour of the resin. The new colour runs up the board from the tail behind a line of light.
  setFinish(name, { instant = false } = {}) {
    const f = FINISHES[name]; if (!f || !this.ok) return false;
    if (name === this.finish && !this.sweep) return true;
    const U = this.U;
    if (this.sweep) { U.uTintA.value.copy(U.uTintB.value); U.uInkA.value.copy(U.uInkB.value); }
    this.finish = name; U.uTintB.value.set(f.tint); U.uInkB.value.set(f.ink); U.uSweep.value = 0;
    if (instant || this.reduced) { U.uTintA.value.set(f.tint); U.uInkA.value.set(f.ink); U.uGlint.value = 0; this.sweep = null; }
    else this.sweep = { t: 0, dur: 0.75 };
    return true;
  }

  _bind() {
    addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; this.pointer.x = e.clientX / innerWidth * 2 - 1; this.pointer.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });
    const g = this.grabEl; if (!g) return;
    const say = () => { const d = ((Math.round(this.user.yaw * 180 / Math.PI) % 360) + 360) % 360; g.setAttribute('aria-valuenow', d); g.setAttribute('aria-valuetext', `turned ${d} degrees`); };
    g.addEventListener('pointerdown', e => {
      if (e.button) return;
      this.user.drag = { x: e.clientX, y: e.clientY, yaw: this.user.yaw, pitch: this.user.pitch, lastX: e.clientX, lastT: performance.now() };
      this.user.vyaw = 0; try { g.setPointerCapture(e.pointerId); } catch (_) {} g.classList.add('is-grabbing');
      document.documentElement.classList.add('board-turned');
    });
    g.addEventListener('pointermove', e => {
      const d = this.user.drag; if (!d) return;
      // a drag turns the board about its own length, whichever way it is lying on screen
      const r = this.now.roll, ax = Math.cos(r), ay = Math.sin(r), k = 5.2 / Math.max(320, innerWidth * 0.5);
      const along = (e.clientX - d.x) * ax - (e.clientY - d.y) * ay;
      this.user.yaw = d.yaw + along * k;
      const now = performance.now(), dtm = Math.max(1, now - d.lastT), step = (e.clientX - d.lastX) * ax - (e.clientY - (d.lastY ?? d.y)) * ay;
      this.user.vyaw = this.reduced ? 0 : THREE.MathUtils.clamp(step * k / Math.max(8, dtm) * 1000, -9, 9); d.lastX = e.clientX; d.lastY = e.clientY; d.lastT = now;
    });
    const end = e => { if (!this.user.drag) return; this.user.drag = null; this.user.idle = 0; say(); g.classList.remove('is-grabbing'); try { g.releasePointerCapture(e.pointerId); } catch (_) {} };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    g.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      this.user.yaw += e.key === 'ArrowLeft' ? -0.4 : 0.4; this.user.idle = 0; e.preventDefault(); say();
      document.documentElement.classList.add('board-turned');
    });
  }

  start() { if (this.running || !this.ok) return; this.running = true; this.last = performance.now(); const loop = () => { if (!this.running) return; this.frame(); this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); } // cancelled, or every trip to another tab would leave one more loop running

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, this.dprCap);
    if (this.w !== w || this.h !== h || this.dpr !== dpr) {
      this.w = w; this.h = h; this.dpr = dpr;
      this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
      this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = true;
    }
  }

  frame(force = false) {
    const tnow = performance.now(), dt = Math.min(0.05, (tnow - this.last) / 1000); this.last = tnow; this.t += dt;
    this.resize();
    if (this.onFrame) this.onFrame(this, dt);
    const g = this.goal, n = this.now, u = this.user, R = this.reduced;
    const first = !n.init; n.init = true;
    const kPos = first ? 1e3 : 13, kRot = first ? 1e3 : 4.6;
    n.cx = damp(n.cx, g.cx, kPos, dt); n.cy = damp(n.cy, g.cy, kPos, dt); n.h = damp(n.h, g.h, first ? 1e3 : 7, dt);
    for (const k of KEYS) n[k] = damp(n[k], g[k], kRot, dt);
    n.show = damp(n.show, g.show, first ? 1e3 : 8, dt);

    // the hand: inertia after a throw, then an unhurried return to the pose
    if (!u.drag) {
      u.yaw += u.vyaw * dt; u.vyaw *= Math.exp(-2.6 * dt); u.idle += dt;
      if (R) u.vyaw = 0;
      if (u.idle > 1.4 && Math.abs(u.vyaw) < 0.4) {
        const turns = Math.round(u.yaw / (Math.PI * 2)) * Math.PI * 2;
        u.yaw = damp(u.yaw, turns, 2.0, dt);
        if (Math.abs(u.yaw - turns) < 1e-3) u.yaw -= turns;
      }
    }
    this.pointer.sx = damp(this.pointer.sx, this.pointer.x, 3.5, dt); this.pointer.sy = damp(this.pointer.sy, this.pointer.y, 3.5, dt);

    // idle life: the board hangs in the air and breathes a little
    const sw = R ? 0 : n.sway, par = R ? 0 : 1;
    const idleYaw = sw * (0.17 * Math.sin(this.t * 0.50) + 0.06 * Math.sin(this.t * 1.27 + 1.0));
    const idleRoll = sw * 0.028 * Math.sin(this.t * 0.41 + 0.6), idlePitch = sw * 0.04 * Math.sin(this.t * 0.6 + 2.0);
    const bob = sw * 0.012 * Math.sin(this.t * 0.9);

    const mpp = VIEW_H / this.h, scale = Math.max(1e-4, n.h * mpp / L);
    this.rig.position.set((n.cx - this.w / 2) * mpp, -(n.cy - this.h / 2) * mpp + bob * scale, 0);
    this.rig.scale.setScalar(scale);
    this.spin.rotation.set(n.pitch + idlePitch - this.pointer.sy * 0.06 * par, n.yaw + u.yaw + idleYaw + this.pointer.sx * 0.14 * par, n.roll + idleRoll, 'ZXY');
    this.scene.environmentRotation.y = this.pointer.sx * 0.3 * par + (R ? 0 : 0.12 * Math.sin(this.t * 0.2));

    // tone: toward 1 the sun is behind the board, so it goes to a near-black shape with a warm line of light on its edge
    const tone = THREE.MathUtils.clamp(n.tone, 0, 1), lit = 1 - tone;
    this.U.uTone.value = tone; this.U.uRim.value = 0.26 + 7.5 * tone;
    this.scene.environmentIntensity = this.envK * (0.008 + 0.992 * lit * lit);
    for (const { l, k } of this.lights) l.intensity = k * lit * lit;

    // keep the strip light parallel to the board
    // (it leans toward wherever the face turned to the camera is reflecting, so the highlight stays on the board and slides as it turns)
    this.spin.updateWorldMatrix(true, false); _a.setFromMatrixColumn(this.spin.matrixWorld, 1).normalize();
    _n.setFromMatrixColumn(this.spin.matrixWorld, 2).normalize(); if (_n.z < 0) _n.negate();
    _r.copy(_n).multiplyScalar(2 * _n.z); _r.z -= 1;
    _r.lerp(STRIP, 0.38).normalize(); this.U.uStripDir.value.copy(_r);
    this.U.uStripAxis.value.crossVectors(_a, _r).normalize(); this.U.uStrip.value = lit * lit;

    if (this.sweep) {
      const s = this.sweep; s.t += dt; const p = Math.min(1, s.t / s.dur);
      this.U.uSweep.value = ease(p); this.U.uGlint.value = Math.sin(Math.PI * p);
      if (p >= 1) { this.U.uTintA.value.copy(this.U.uTintB.value); this.U.uInkA.value.copy(this.U.uInkB.value); this.U.uSweep.value = 0; this.U.uGlint.value = 0; this.sweep = null; }
    }

    // where the board is on screen: for the drag area, and to rest when it is out of sight
    this.board.updateWorldMatrix(true, false);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of PROBES) {
      const v = _v.copy(p).applyMatrix4(this.board.matrixWorld).project(this.cam), x = (v.x * 0.5 + 0.5) * this.w, y = (-v.y * 0.5 + 0.5) * this.h;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    const b = this.box; b.x = x0; b.y = y0; b.w = x1 - x0; b.h = y1 - y0;
    const hidden = n.show < 0.004 && g.show === 0, off = hidden || x1 < -20 || y1 < -20 || x0 > this.w + 20 || y0 > this.h + 20;
    const gEl = this.grabEl;
    if (gEl) {
      if (off) { if (gEl.style.visibility !== 'hidden') gEl.style.visibility = 'hidden'; }
      else {
        const px = Math.min(18, b.w * 0.08), py = Math.min(18, b.h * 0.08);
        gEl.style.visibility = ''; gEl.style.transform = `translate3d(${(x0 + px).toFixed(1)}px, ${(y0 + py).toFixed(1)}px, 0)`;
        gEl.style.width = Math.max(44, b.w - 2 * px).toFixed(1) + 'px'; gEl.style.height = Math.max(44, b.h - 2 * py).toFixed(1) + 'px';
      }
    }
    this.board.visible = !hidden;
    if (!off || !this.wasOff || this.dirty || force) this.renderer.render(this.scene, this.cam);     // one last frame clears the canvas, then nothing is drawn until the board is back
    this.wasOff = off; this.dirty = false;

    // keep it smooth on slower devices
    if (!off) { if (dt > 0.034) this.slow++; else this.slow = Math.max(0, this.slow - 0.25); }
    if (this.slow > 45 && this.dprCap > 1) { this.dprCap = Math.max(1, this.dprCap - 0.5); this.slow = 0; }
  }

  // one still as a PNG data URL (the fallback poster is made with this)
  still() { this.frame(true); return this.canvas.toDataURL('image/png'); }
}
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _n = new THREE.Vector3(), _r = new THREE.Vector3(), STRIP = new THREE.Vector3(-0.26, 0.3, 0.92).normalize();

// Tiki Tani: the surfboard itself. Foam shaped by numbers (shape.js), glassed in tinted resin, three fins and a leash plug.
import * as THREE from 'three';
import { L, skin, bottomZ, deckZ, FINS, PLUG } from './shape.js';
import { makeSkin, makeRelief, UW, UL } from './textures.js';

// sunset #E8501E, mint #A9DDB0, sand #EBDDBE. Mint and sand are entered a touch cooler and lighter than their swatch,
// because the warm afternoon light pulls pale colours toward yellow; on screen they land on the swatch.
export const FINISHES = {
  sunset: { tint: '#E8501E', ink: '#F6E8CB' },
  mint: { tint: '#9CDDBB', ink: '#1F5148' },
  sand: { tint: '#F0E5CE', ink: '#D9481B' },
};

// One set of uniforms shared by every material on the board: finish colours, the sweep between them, tone and rim light.
function makeUniforms() {
  const f = FINISHES.sunset;
  return {
    uTintA: { value: new THREE.Color(f.tint) }, uTintB: { value: new THREE.Color(f.tint) },
    uInkA: { value: new THREE.Color(f.ink) }, uInkB: { value: new THREE.Color(f.ink) },
    uSweep: { value: 0 }, uGlint: { value: 0 }, uTone: { value: 0 }, uRim: { value: 0.3 },
    uStripAxis: { value: new THREE.Vector3(1, 0, 0) }, uStripDir: { value: new THREE.Vector3(-0.26, 0.3, 0.92).normalize() }, uStrip: { value: 1 },
    uRimCol: { value: new THREE.Color('#ffb46a') }, uRimDir: { value: new THREE.Vector3(0.55, 0.62, 0).normalize() },
  };
}
function patch(mat, U, mask) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U); if (mask) sh.uniforms.uMask = { value: mask };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uTintA, uTintB, uInkA, uInkB, uRimCol, uRimDir, uStripAxis, uStripDir; uniform float uSweep, uGlint, uTone, uRim, uStrip;
        ${mask ? 'uniform sampler2D uMask;' : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float glint = 0.0;
        ${mask ? `
        vec4 mk = texture2D(uMask, vMapUv);
        float q = vMapUv.y + (vMapUv.x - 0.5) * 0.10, edge = mix(-0.16, 1.16, uSweep);
        float fresh = 1.0 - smoothstep(edge - 0.11, edge, q);
        glint = exp(-pow((q - edge + 0.03) / 0.035, 2.0)) * uGlint;
        float tone = mk.g * 1.10;
        vec3 tint = mix(uTintA, uTintB, fresh);
        vec3 resin = tint * tone * mix(vec3(1.0), tint + 0.35, (1.0 - tone) * 1.2);       // deeper where the glass is doubled
        diffuseColor.rgb = mix(resin, diffuseColor.rgb, mk.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(uInkA, uInkB, fresh), mk.b);` : ''}
        diffuseColor.rgb *= 1.0 - 0.985 * uTone;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 vd = normalize(vViewPosition);
          float fr = pow(1.0 - clamp(dot(nonPerturbedNormal, vd), 0.0, 1.0), mix(3.2, 6.0, uTone));
          float facing = smoothstep(-0.55, 0.75, dot(nonPerturbedNormal, uRimDir));
          totalEmissiveRadiance += uRimCol * fr * facing * uRim + vec3(1.0, 0.93, 0.82) * glint * 0.55;
          // the strip light: a long soft box held parallel to the board, as a photographer would, so one clean highlight runs its length
          vec3 sn = normalize(mix(nonPerturbedNormal, normal, 0.3));
          float sndv = clamp(dot(sn, vd), 0.0, 1.0);
          vec3 rr = reflect(-vd, sn);
          float across = dot(rr, uStripAxis);
          float band = exp(-pow(across / 0.045, 2.0)) + 0.07 * exp(-pow(across / 0.2, 2.0));
          float side = smoothstep(-0.85, -0.1, dot(rr, uStripDir));
          float fres = 0.05 + 0.95 * pow(1.0 - sndv, 5.0);
          totalEmissiveRadiance += vec3(1.0, 0.95, 0.86) * band * side * fres * 9.5 * uStrip;
        }`);
  };
  return mat;
}

function hull(N = 168, M = 46) {
  const per = (N + 1) * (M + 1), pos = new Float32Array(per * 2 * 3), uv = new Float32Array(per * 2 * 2), idx = [], p = { x: 0, y: 0, z: 0 };
  for (let h = 0; h < 2; h++) for (let i = 0; i <= N; i++) {
    const t = 0.5 - 0.5 * Math.cos(Math.PI * i / N);
    for (let j = 0; j <= M; j++) {
      // crowd the samples toward the rails, where the surface turns fastest
      const a0 = j / M, a = a0 - 0.026 * Math.sin(a0 * Math.PI * 4);
      skin(h, t, a, p);
      const o = h * per + i * (M + 1) + j;
      pos[o * 3] = p.x; pos[o * 3 + 1] = p.y; pos[o * 3 + 2] = p.z;
      uv[o * 2] = (h ? -p.x : p.x) / UW + 0.5; uv[o * 2 + 1] = p.y / UL + 0.5;
    }
  }
  const starts = [];
  for (let h = 0; h < 2; h++) {
    starts.push(idx.length);
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = h * per + i * (M + 1) + j, b = a + 1, c = a + (M + 1), d = c + 1;
      if (h === 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  g.addGroup(0, starts[1], 0); g.addGroup(starts[1], idx.length - starts[1], 1);
  g.computeVertexNormals();
  // the deck and the bottom meet at the rail: weld their normals there so the rail is one continuous curve
  const n = g.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i <= N; i++) for (const j of [0, M]) {
    const a = i * (M + 1) + j, b = per + a;
    v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
  }
  // the very ends collapse to a point: give them the direction the board points in
  for (let h = 0; h < 2; h++) for (let j = 0; j <= M; j++) { n.setXYZ(h * per + j, 0, -1, 0.15); n.setXYZ(h * per + N * (M + 1) + j, 0, 0.96, 0.28); }
  return g;
}

// A fin: a raked template, foiled. Side fins are flat on the inside face, as real ones are.
function finGeometry(flat, depth = 0.116, base = 0.112) {
  const HR = 30, CC = 18, ring = CC * 2, pos = [], col = [], idx = [];
  const black = new THREE.Color('#0b0c0d'), teal = new THREE.Color('#19c2c0'), c = new THREE.Color();
  for (let r = 0; r <= HR; r++) {
    const h = 1 - Math.pow(1 - r / HR, 1.6);                              // more rows toward the tip
    const chord = base * Math.pow(Math.max(0, 1 - Math.pow(h, 1.5)), 0.78), ym = -0.094 * Math.pow(h, 1.35);
    const tm = (0.0072 * Math.pow(1 - h, 0.7) + 0.0006) * (h >= 1 ? 0 : 1);
    const k = THREE.MathUtils.smoothstep(h, 0.5, 0.98); c.copy(black).lerp(teal, k * k);
    for (let j = 0; j < ring; j++) {
      const sideB = j >= CC, jj = sideB ? ring - j : j, cc = 0.5 - 0.5 * Math.cos(Math.PI * jj / CC);     // 0 leading edge, 1 trailing edge
      const f = 2.598 * Math.sqrt(cc) * (1 - cc);
      const x = flat ? (sideB ? 0 : tm * f) : (sideB ? -1 : 1) * tm * f * 0.5;
      pos.push(x, ym + chord * (0.5 - cc), -h * depth); col.push(c.r, c.g, c.b);
    }
  }
  for (let r = 0; r < HR; r++) for (let j = 0; j < ring; j++) {
    const a = r * ring + j, b = r * ring + (j + 1) % ring, d = a + ring, e = b + ring;
    idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildBoard({ px = 1024, pxBottom = 768, aniso = 8 } = {}) {
  const U = makeUniforms(), group = new THREE.Group();
  const deck = makeSkin('deck', px, aniso), bot = makeSkin('bottom', pxBottom, aniso);
  const wax = makeRelief('wax', Math.min(4, aniso)), weave = makeRelief('weave', Math.min(4, aniso));
  const glass = { roughness: 0.2, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, ior: 1.6, specularIntensity: 1, sheen: 0 };
  const deckMat = patch(new THREE.MeshPhysicalMaterial({ ...glass, map: deck.map, roughness: 0.3, normalMap: wax, normalScale: new THREE.Vector2(0.2, 0.2), clearcoatNormalMap: wax, clearcoatNormalScale: new THREE.Vector2(0.025, 0.025) }), U, deck.mask);
  const botMat = patch(new THREE.MeshPhysicalMaterial({ ...glass, map: bot.map, normalMap: weave, normalScale: new THREE.Vector2(0.10, 0.10) }), U, bot.mask);
  const body = new THREE.Mesh(hull(), [deckMat, botMat]); body.name = 'board'; group.add(body);

  // fins
  const finMat = patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide }), U, null);
  const gSide = finGeometry(true), gMid = finGeometry(false, 0.114, 0.110);
  for (const f of FINS) {
    let g = f.side ? gSide : gMid;
    const fin = new THREE.Mesh(g, finMat); fin.name = 'fin';
    if (f.side < 0) fin.scale.x = -1;                                     // flat face toward the stringer
    const holder = new THREE.Group();
    holder.position.set(f.x, f.y, bottomZ(f.x, f.t) + 0.004);
    holder.rotation.set(0, -f.side * f.cant, f.side * f.toe, 'ZYX');      // toe-in: leading edge toward the stringer; cant: tip leans out to the rail
    holder.add(fin); group.add(holder);
  }

  // leash plug, set into the deck on the stringer near the tail
  const tp = PLUG.fromTail / L, yp = (tp - 0.5) * L, zp = deckZ(0, tp), slope = Math.atan2(deckZ(0, tp + 0.01) - deckZ(0, tp - 0.01), 0.02 * L);
  const plug = new THREE.Group(); plug.position.set(0, yp, zp - 0.0006); plug.rotation.x = slope;
  const dark = patch(new THREE.MeshPhysicalMaterial({ color: '#0e0f10', roughness: 0.42, clearcoat: 0.5 }), U, null);
  const cup = patch(new THREE.MeshPhysicalMaterial({ color: '#050505', roughness: 0.8 }), U, null);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0125, 0.0026, 12, 40), dark);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.0125, 32), cup); disc.position.z = 0.0004;
  const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.0017, 0.021, 4, 10), dark); bar.rotation.z = Math.PI / 2; bar.position.z = 0.0012;
  plug.add(ring, disc, bar); group.add(plug);

  group.userData = { U, body, deckMat, botMat, finMat, textures: [deck.map, deck.mask, bot.map, bot.mask, wax, weave] };
  return group;
}

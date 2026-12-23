// Tiki Tani: the light at Berawa an hour before sunset, built from panels and a painted dome,
// so the reflections that slide along the resin are ours and nothing is downloaded.
import * as THREE from 'three';

export function makeSky(renderer) {
  const scene = new THREE.Scene();
  // dome: deep blue overhead, peach at the horizon, warm sand underneath
  const geo = new THREE.SphereGeometry(12, 48, 32), pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const zen = new THREE.Color('#2a5f9e'), mid = new THREE.Color('#8fb9dc'), hor = new THREE.Color('#ffd0a0'), sand = new THREE.Color('#c79a63'), deep = new THREE.Color('#5b4630'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 12, x = pos.getX(i) / 12;
    if (y >= 0) { const k = Math.pow(y, 0.55); c.copy(hor).multiplyScalar(1.7).lerp(mid, Math.min(1, k * 1.9)); if (k > 0.52) c.lerp(zen, (k - 0.52) / 0.48); c.multiplyScalar((1.0 + 0.6 * Math.max(0, -x) * (1 - k)) * (0.5 + 0.7 * Math.exp(-y * y / 0.012))); }   // brighter toward the sun side
    else { const k = Math.min(1, -y * 1.6); c.copy(sand).multiplyScalar(0.8).lerp(deep, k * 0.8); }
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false })));
  const panel = (w, h, p, colour, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(...p); m.lookAt(0, 0, 0); scene.add(m);
  };
  const strip = (deg, w, h, y, colour, k, r = 5.4) => { const a = deg * Math.PI / 180; panel(w, h, [Math.sin(a) * r, y, Math.cos(a) * r], colour, k); };   // degrees round from straight ahead of the board
  // soft boxes of sky and haze all the way round: whichever way the board turns, one of them slides along the resin
  strip(18, 1.9, 6.0, 0.9, '#fff1dc', 3.6);
  panel(9.5, 3.6, [0, 4.2, 4.4], '#dcebff', 1.7);          // open sky behind the viewer: its lower edge is the horizon line you see on a board lying flat
  strip(98, 1.3, 5.6, 0.5, '#ffdcb4', 3.4);
  strip(-100, 1.5, 5.6, 0.6, '#e6f0ff', 4.5);
  strip(180, 2.6, 5.0, 0.8, '#ffe6c8', 3.2);
  strip(-150, 0.5, 5.4, 0.4, '#cfe4ff', 6);
  strip(-48, 2.6, 2.6, 2.9, '#ffe3b6', 20, 6.3);         // the sun, low and to the left, in front
  strip(128, 0.6, 5.6, 0.8, '#ffb777', 12);              // glow from behind on the right: draws the rail
  panel(5.0, 0.5, [0, 4.6, 0.5], '#eaf3ff', 6);          // overhead
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0.07).texture;
  pmrem.dispose();
  scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return env;
}

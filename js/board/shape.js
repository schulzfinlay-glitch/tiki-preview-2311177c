// Tiki Tani: the board's shape, as numbers. A 6'0" shortboard: 183 cm long, 51 cm wide, 6.2 cm thick.
// Everything that needs to know where the board is (the mesh, the fins, the drawn deck art) asks here.
// Axes: +Y nose, +X right rail (seen from the deck), +Z deck. Metres.
export const L = 1.83, W = 0.51, T = 0.062;
const WIDE = 0.52;            // wide point, as a fraction from the tail
const LOW = 0.40;             // lowest point of the rocker
const Z0 = -0.036;
const clamp01 = x => Math.min(1, Math.max(0, x));

// how the plan shape closes at each end: 1 along the board, falling to 0 at the very tip
export function closure(t) {
  if (t > WIDE) { const u = (t - WIDE) / (1 - WIDE), k = clamp01((u - 0.972) / 0.028); return Math.sqrt(Math.max(0, 1 - k * k)); }
  const v = (WIDE - t) / WIDE, k = clamp01((v - 0.968) / 0.032); return Math.pow(Math.max(0, 1 - k * k * k), 1 / 3);
}
// half width of the outline at t (0 tail, 1 nose)
export function halfW(t) {
  let w;
  if (t > WIDE) { const u = (t - WIDE) / (1 - WIDE); w = 1 - Math.pow(u, 2.08); }          // drawn-in, pointed nose
  else { const v = (WIDE - t) / WIDE; w = 1 - 0.655 * Math.pow(v, 2.4); }                   // fuller hips into a rounded squash tail
  return W / 2 * w * closure(t);
}
// foil: thickest under the chest, thin at both ends
export function thick(t) {
  const c = 0.47, d = t > c ? (t - c) / (1 - c) : (c - t) / c;
  return T * (1 - (t > c ? 0.74 : 0.66) * Math.pow(d, 2.0)) * Math.sqrt(closure(t));
}
// rocker: height of the bottom at the stringer
export function rocker(t) {
  return Z0 + (t > LOW ? 0.128 * Math.pow((t - LOW) / (1 - LOW), 2.7) : 0.056 * Math.pow((LOW - t) / LOW, 2.25));
}
const APEX = 0.40;                                   // the rail's widest point sits below half thickness: a tucked rail
const pDeck = () => 2.25;
const pBot = t => 3.4 + 3.2 * clamp01((0.42 - t) / 0.42);   // the edge hardens toward the tail
const spow = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), e);

// a point on the skin. half: 0 deck, 1 bottom. a runs 0..1 from the left rail to the right rail.
export function skin(half, t, a, out) {
  const w = halfW(t), th = thick(t), zb = rocker(t), za = zb + th * APEX;
  const ang = Math.PI * a, c = -Math.cos(ang), s = Math.sin(ang);
  if (half === 0) {
    const e = 2 / pDeck();
    out.x = w * spow(c, e); out.z = za + th * (1 - APEX) * Math.pow(s, e);
  } else {
    const e = 2 / pBot(t), sx = spow(c, e);
    out.x = w * sx; out.z = za - th * APEX * Math.pow(s, e) + 0.0032 * Math.pow(1 - sx * sx, 2) * Math.sin(Math.PI * t);   // a light single concave
  }
  out.y = (t - 0.5) * L;
  return out;
}
// heights straight above or below a point of the plan (for the fins and the leash plug)
export function bottomZ(x, t) {
  const w = halfW(t), th = thick(t), s = clamp01(Math.abs(x) / w), p = pBot(t);
  return rocker(t) + th * APEX - th * APEX * Math.pow(1 - Math.pow(s, p), 1 / p) + 0.0032 * Math.pow(1 - s * s, 2) * Math.sin(Math.PI * t);
}
export function deckZ(x, t) {
  const w = halfW(t), th = thick(t), s = clamp01(Math.abs(x) / w), p = pDeck();
  return rocker(t) + th * APEX + th * (1 - APEX) * Math.pow(1 - Math.pow(s, p), 1 / p);
}
// thruster set: distance of each fin's base centre from the tail, distance in from the rail, toe-in and cant
export const FINS = [
  { side: -1, fromTail: 0.335, inset: 0.034, toe: 0.062, cant: 0.105 },
  { side: 1, fromTail: 0.335, inset: 0.034, toe: 0.062, cant: 0.105 },
  { side: 0, fromTail: 0.140, inset: 0, toe: 0, cant: 0 },
].map(f => { const t = f.fromTail / L; return { ...f, t, y: (t - 0.5) * L, x: f.side * (halfW(t) - f.inset) }; });
export const PLUG = { fromTail: 0.088 };

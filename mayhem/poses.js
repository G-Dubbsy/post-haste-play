// mayhem/poses.js — the extra things a body does here: duck, hop, throw the arms up, windmill, shake a fist, dust off,
// laugh, get up off his back or his front. Added to the same table actors/poses.js uses, so person.js blends them for us.
// c.gas is how far through he is (0..1) where a pose has a start and an end.
import { POSES, K, SIDES } from '../actors/poses.js';
import { ANKLE } from '../actors/body.js';

const { PI, sin, cos, abs, min, max } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hand = (P, s, x, y, z, o = {}) => {
  const p = o.pole || [(s === 'l' ? -1 : 1) * 0.5, -0.5, 1]; P[K[s + 'x']] = x; P[K[s + 'y']] = y; P[K[s + 'z']] = z; P[K[s + 'px']] = p[0]; P[K[s + 'py']] = p[1]; P[K[s + 'pz']] = p[2];
  if (o.bar) { P[K[s + 'bx']] = o.bar[0]; P[K[s + 'by']] = o.bar[1]; P[K[s + 'bz']] = o.bar[2]; } P[K[s + 'bw']] = o.bar ? 1 : 0; P[K[s + 'curl']] = o.curl ?? 0.4;
};
const foot = (P, s, x, y, z, pitch = 0, knee = 0) => { P[K[s + 'fx']] = x; P[K[s + 'fy']] = y; P[K[s + 'fz']] = z; P[K[s + 'fp']] = pitch; P[K[s + 'kx']] = knee; };
const set = (P, o) => { for (const k in o) P[K[k]] = o[k]; }, addTo = (P, o) => { for (const k in o) P[K[k]] += o[k]; };

/** Key moments, eased between. Each row: time, then { trunk numbers, l: [hand], r: [hand], fl: [foot], fr: [foot] }. */
function play(P, rows, u) {
  let i = 0; while (i < rows.length - 2 && u > rows[i + 1][0]) i++; const [ta, A] = rows[i], [tb, B] = rows[i + 1], t = smooth(ta, tb, u), mix = (a, b) => a + (b - a) * t;
  set(P, { hy: 0, hr: 0, sy: 0, sr: 0, cy: 0, cr: 0, ny: 0, nr: 0, shift: 0, legs: 1, wide: 0 }); for (const k of ['drop', 'back', 'hp', 'sp', 'cp', 'np', 'hr', 'cy', 'ny', 'nr']) P[K[k]] = mix(A[k] || 0, B[k] || 0);
  for (const [s, k] of SIDES) { const a = A[s], b = B[s], f = A['f' + s], g = B['f' + s]; hand(P, s, k * mix(a[0], b[0]), mix(a[1], b[1]), mix(a[2], b[2]), { curl: mix(a[3] ?? 0.4, b[3] ?? 0.4), pole: [k * 0.8, -0.4, 1] }); foot(P, s, k * mix(f[0], g[0]), mix(f[1], g[1]), mix(f[2], g[2]), mix(f[3] || 0, g[3] || 0), k * mix(f[4] || 0, g[4] || 0)); }
}
const UPRIGHT = { drop: 0.06, l: [0.74, 2.86, -0.1], r: [0.74, 2.86, -0.1], fl: [0.27, ANKLE, 0], fr: [0.27, ANKLE, 0] };
// Off his back: sits up, gets his feet under him, rocks forward onto his hands, stands.
const BACK = [
  [0, { drop: 2.55, back: 0.95, hp: -1.42, np: 0.2, l: [1.1, 3.2, 0.1], r: [1.1, 3.2, 0.1], fl: [0.34, 0.3, -1.6, -1.1], fr: [0.3, 0.3, -1.6, -1.1] }],
  [0.36, { drop: 2.5, back: 0.95, hp: -0.12, sp: 0.2, cp: 0.22, np: 0.1, l: [0.95, 2.75, 0.5], r: [0.95, 2.75, 0.5], fl: [0.42, ANKLE, -0.72, 0, 0.3], fr: [0.36, ANKLE, -0.95, 0, 0.3] }],
  [0.64, { drop: 1.72, back: 0.42, hp: 0.75, sp: 0.35, cp: 0.22, np: -0.35, l: [0.5, 2.7, -0.9], r: [0.5, 2.7, -0.9], fl: [0.36, ANKLE, -0.05, 0, 0.35], fr: [0.36, ANKLE, 0.05, 0, 0.35] }],
  [0.84, { drop: 0.62, back: 0.26, hp: 0.5, sp: 0.25, cp: 0.12, np: -0.25, l: [0.42, 3.2, -0.75, 0.8], r: [0.42, 3.2, -0.75, 0.8], fl: [0.3, ANKLE, 0], fr: [0.3, ANKLE, 0] }], [1, UPRIGHT]];
// Off his front: pushes up, hands and knees, one boot forward, stands.
const FRONT = [
  [0, { drop: 2.6, hp: 1.48, np: -0.3, l: [0.8, 4.7, -0.5], r: [0.8, 4.7, -0.5], fl: [0.3, 0.42, 2.5, 1.35], fr: [0.3, 0.42, 2.5, 1.35] }],
  [0.3, { drop: 1.62, back: 0.15, hp: 1.12, sp: 0.1, np: -0.55, l: [0.62, 3.9, -1.55], r: [0.62, 3.9, -1.55], fl: [0.32, 0.5, 1.42, 1.3], fr: [0.32, 0.5, 1.42, 1.3] }],
  [0.6, { drop: 1.35, back: 0.2, hp: 0.66, sp: 0.25, cp: 0.1, np: -0.35, l: [0.55, 2.9, -0.75], r: [0.4, 3.2, -0.95, 0.9], fl: [0.3, 0.46, 1.1, 1.05], fr: [0.34, ANKLE, -0.5] }],
  [0.82, { drop: 0.62, back: 0.12, hp: 0.46, sp: 0.2, cp: 0.1, np: -0.2, l: [0.45, 3.1, -0.7, 0.8], r: [0.42, 3.2, -0.75, 0.8], fl: [0.28, 0.42, 0.3, 0.35], fr: [0.3, ANKLE, -0.2] }], [1, UPRIGHT]];

Object.assign(POSES, {
  riseBack(P, c) { play(P, BACK, c.gas); }, riseFront(P, c) { play(P, FRONT, c.gas); },
  duck(P, c) { const q = sin(c.pt * 30) * 0.02; hand(P, 'r', 0.3, 5.72 + q, -0.1, { pole: [1, 0.2, -0.3], curl: 0.6 }); hand(P, 'l', -0.3, 5.72 + q, -0.1, { pole: [-1, 0.2, -0.3], curl: 0.6 }); addTo(P, { drop: 1.55, back: 0.25, hp: 0.42, sp: 0.42, cp: 0.4, np: 0.15, wide: 0.22 }); },
  hop(P, c) { const u = sin(PI * clamp(c.gas, 0, 1)); for (const [s, k] of SIDES) { hand(P, s, k * (0.9 + u * 0.4), 3.6 + u * 1.5, -0.4, { curl: 0.2 }); foot(P, s, k * 0.4, ANKLE + u * 1.35, -0.25 - u * 0.25, 0.5 * u, k * 0.5); } set(P, { legs: 1, drop: 0.5 * (1 - u) + 0.05, hp: 0.25 * u, sp: 0.15, np: 0.25 * u, back: 0 }); },
  brace(P, c) { const q = sin(c.pt * 26) * 0.08; hand(P, 'r', 0.85, 5.9 + q, -0.35, { pole: [1, -0.4, 0.1], curl: 0 }); hand(P, 'l', -0.85, 5.9 - q, -0.35, { pole: [-1, -0.4, 0.1], curl: 0 }); addTo(P, { hp: -0.1, cp: -0.16, np: -0.12, drop: 0.2, back: 0.1, wide: 0.12 }); },
  windmill(P, c) { const a = c.pt * 17; for (const [s, k] of SIDES) { const b = a + (k > 0 ? PI : 0); hand(P, s, k * 1.05, 4.6 + cos(b) * 1.25, 0.03 - sin(b) * 1.25, { pole: [k, 0, 0.5], curl: 0.1 }); } addTo(P, { hp: 0.18 * sin(a * 0.5), hr: 0.16 * sin(a * 0.37), sp: 0.12, sr: -0.14 * sin(a * 0.41), np: -0.15, drop: 0.18, wide: 0.1 }); },
  fist(P, c) { const q = sin(c.pt * 15); hand(P, 'r', 0.66, 5.5 + q * 0.16, -0.8 + q * 0.12, { pole: [1, -0.8, 0.2], curl: 1.9, bar: [-0.3, 1, 0] }); hand(P, 'l', -0.62, 3.15, -0.1, { pole: [-1, 0, 0.6], curl: 1.2 }); addTo(P, { cp: 0.14, hp: 0.06, np: 0.06 + q * 0.03, cy: 0.16, wide: 0.1 }); },
  dust(P, c) { const a = c.pt * 11, u = (1 - cos(a)) / 2, v = 1 - u; hand(P, 'r', 0.36 + u * 0.16, 3.0 + u * 0.95, -0.5 - u * 0.08, { pole: [1, -0.3, 0.6], curl: 0.15 }); hand(P, 'l', -0.36 - v * 0.16, 3.0 + v * 0.95, -0.5 - v * 0.08, { pole: [-1, -0.3, 0.6], curl: 0.15 }); addTo(P, { hp: 0.12, sp: 0.16, cp: 0.12, np: 0.22, sy: sin(a) * 0.08, drop: 0.08 }); },
  laugh(P, c) { const q = abs(sin(c.pt * 9)); hand(P, 'r', 0.12, 3.8, -0.52, { pole: [1, -0.4, 0.5], curl: 0.8 }); hand(P, 'l', -0.2, 3.6, -0.5, { pole: [-1, -0.4, 0.5], curl: 0.8 }); addTo(P, { sp: 0.22 + q * 0.06, cp: 0.16 + q * 0.1, hp: 0.1, np: -0.5 + q * 0.18, drop: 0.12 + q * 0.07 }); },
  grab(P, c) { const u = sin(PI * clamp(c.gas, 0, 1)); hand(P, 'r', 0.3, 3.4 - u * 0.6, -0.5 - u * 0.75, { curl: 1.2 }); hand(P, 'l', -0.45, 3.2, -0.45, { curl: 0.8 }); addTo(P, { drop: u * 1.05, back: u * 0.35, hp: u * 0.75, sp: u * 0.35, cp: u * 0.2, np: -u * 0.3, wide: 0.12 }); },
  hatOn(P, c) { const u = smooth(0, 0.5, c.gas); hand(P, 'r', 0.42, 3.4 + u * 2.35, -0.75 + u * 0.55, { pole: [1, -0.2, 0], curl: 0.9 }); addTo(P, { np: 0.12 * u }); },
  sweep(P, c) { hand(P, 'r', 0.62, 3.3, -0.35, { bar: [0, 0, -1], pole: [1, -0.3, 0.8], curl: 1.7 }); hand(P, 'l', 0.3, 3.3, -1.15, { bar: [0, 0, 1], pole: [-0.7, -0.6, 0.3], curl: 1.7 }); addTo(P, { drop: 0.4, hr: -0.08, cr: -0.12 - c.gas * 0.14, cy: -0.3, np: -0.05, ny: c.steer * 0.5, wide: 0.24 }); },
  onShoulder(P, c) { hand(P, 'r', 0.60, 4.86, -1.02, { bar: [0, 0.06, -1], pole: [0.8, -1, 0.1], curl: 1.45 }); hand(P, 'l', 0.28, 4.5, -0.98, { bar: [-0.2, 0.1, 1], pole: [-0.7, -1, 0.1], curl: 1.2 }); addTo(P, { cr: 0.05 + c.steer * 0.12, sr: 0.03 + c.steer * 0.08, sp: 0.04, nr: -0.1, ny: 0.06 + c.steer * 0.4, drop: 0.04 + abs(c.steer) * 0.1 }); },
  dizzy(P, c) { const a = c.pt * 5; hand(P, 'r', 0.9, 3.7 + sin(a) * 0.3, -0.3, { curl: 0.3 }); hand(P, 'l', -0.9, 3.7 - sin(a) * 0.3, -0.3, { curl: 0.3 }); addTo(P, { hr: 0.14 * sin(a), sr: 0.1 * sin(a + 0.6), sp: 0.08 * cos(a), nr: 0.25 * sin(a * 1.3), np: 0.12 * cos(a * 1.3), drop: 0.1, wide: 0.14 }); },
  inHole(P, c) {
    const r = clamp(c.steer || 0, -1, 1), w = sin(c.pt * 10) * 0.12;
    hand(P, 'r', 0.92 + r * 0.15, 4.95 + w + r * 0.25, -0.55, { pole: [1, -0.3, 0.4], curl: 0.35 });
    hand(P, 'l', -0.92 + r * 0.15, 4.95 - w - r * 0.25, -0.55, { pole: [-1, -0.3, 0.4], curl: 0.35 });
    for (const [s, k] of SIDES) foot(P, s, k * 0.2, ANKLE, 0, 0, 0);
    set(P, { legs: 1, drop: 0.06, hr: r * 0.24 + w * 0.35, sr: r * 0.2, cr: r * 0.18, sp: 0.16, cp: 0.14, np: -0.22, nr: -r * 0.16, back: 0, shift: r * 0.12 });
  },
  barrow(P, c) {
    const t = clamp(c.steer || 0, -1, 1), b = c.bob * 0.04, u = clamp(c.gas || 0, 0, 1);      // u: lifting the handles to tip it out (mayhem/barrow.js seat)
    hand(P, 'r', 0.86, 3.16 + b - t * 0.42 + u * 1.45, -1.18 - u * 0.4, { bar: [0, 0.14, -1], pole: [1, -0.35, 0.65], curl: 1.8 });
    hand(P, 'l', -0.86, 3.16 + b + t * 0.42 + u * 1.45, -1.18 - u * 0.4, { bar: [0, 0.14, -1], pole: [-1, -0.35, 0.65], curl: 1.8 });
    addTo(P, { hp: 0.18, sp: 0.2, cp: 0.14, np: -0.24, hr: t * 0.14, sr: t * 0.16, cr: t * 0.22, nr: -t * 0.12, drop: 0.14 + abs(t) * 0.12, wide: 0.08 });
  },
  carry2(P, c) {
    const t = clamp(c.steer || 0, -1, 1), b = c.bob * 0.04, k = c.carry;
    if (k === 'pairPipe') {
      hand(P, 'r', 0.60, 4.96 + b - t * 0.25, -0.95, { bar: [0, 0.06, -1], pole: [0.85, -1, 0.15], curl: 1.55 });
      hand(P, 'l', 0.34, 4.65 + b - t * 0.15, -0.98, { bar: [-0.2, 0.1, 1], pole: [-0.7, -1, 0.15], curl: 1.3 });
      addTo(P, { cr: 0.08 + t * 0.22, sr: 0.05 + t * 0.16, sp: 0.06, nr: -0.1 - t * 0.1, drop: 0.06 + abs(t) * 0.14 });
    } else if (k === 'gate' || k === 'pairGate') {
      hand(P, 'r', 0.92, 3.05 + b - t * 0.32, -0.22, { bar: [0, 0.05, -1], pole: [1, -0.4, 0.5], curl: 1.8 });
      hand(P, 'l', -0.88, 3.45 + b + t * 0.28, -0.35, { pole: [-1, -0.3, 0.4], curl: 0.35 });
      addTo(P, { cr: -0.12 + t * 0.22, sr: -0.08 + t * 0.16, sp: 0.08, nr: 0.08 - t * 0.1, drop: 0.12 + abs(t) * 0.14, wide: 0.08 });
    } else {
      hand(P, 'r', 0.72, 2.75 + b - t * 0.36, -0.78, { bar: [-0.2, 0.1, -1], pole: [1, -0.5, 0.5], curl: 1.75 });
      hand(P, 'l', -0.72, 2.75 + b + t * 0.36, -0.78, { bar: [0.2, 0.1, -1], pole: [-1, -0.5, 0.5], curl: 1.75 });
      addTo(P, { hp: 0.14, sp: 0.14, cp: 0.1, np: -0.1, hr: t * 0.16, cr: t * 0.24, drop: 0.2 + abs(t) * 0.16, wide: 0.1 });
    }
  },
});
void min; void max;

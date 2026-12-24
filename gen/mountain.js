// gen/mountain.js: the mountain on the horizon. By the seed: a prairie town has none and hardly a hill, some have hills, and some sit right under one. Plain data and maths, no drawing.
//
//   const T = countryOf(seed)            { kind: 'prairie' | 'hills' | 'mountain', roll }     roll: how much of the country's own hills there is (gen/land.js)
//   const M = makeMountain(seed, flat, noise)     null, or { a, d, h, x, z, peaks, tree, snow, height(x, z), rows }
import { stream } from './rand.js';

/** Everything to change is here. odds: how many towns are prairie, how many have hills only; the rest have a mountain. near: how many of those sit right under it.
 *  d: feet from the edge of the level town to the top. h: how high, feet. tree, snow: where the trees stop and the snow starts, of the height. */
export const MOUNTAIN = { odds: [0.24, 0.26], near: 0.45, under: { d: [8200, 9400], h: [4700, 6000] }, away: { d: [11000, 13500], h: [3300, 4500] }, tree: [0.36, 0.44], snow: [0.5, 0.6], roll: { prairie: 0.22, hills: 1.15, mountain: 1 } };
const { cos, sin, max, min, abs, hypot, PI, pow } = Math;

export function countryOf(seed) {
  const r = stream(seed, 'country').next(), [p, h] = MOUNTAIN.odds, kind = r < p ? 'prairie' : r < p + h ? 'hills' : 'mountain'; return { kind, roll: MOUNTAIN.roll[kind] };
}

export function makeMountain(seed, flat, N) {
  if (countryOf(seed).kind !== 'mountain') return null; const R = stream(seed, 'mountain'), near = R.chance(MOUNTAIN.near), K = near ? MOUNTAIN.under : MOUNTAIN.away;
  // On the north side, so the sun is on it all day: most often past the west end of the main street, over the farms. -x is west, -z north.
  const q = R.next(), a = (q < 0.55 ? R.range(-172, -146) : q < 0.75 ? R.range(-122, -62) : R.range(-36, -9)) * PI / 180, ux = cos(a), uz = sin(a), h = R.range(...K.h), ox = R.range(0, 500), oz = R.range(0, 500);
  const edge = min(ux < 0 ? flat.x0 / ux : flat.x1 / ux, uz < 0 ? flat.z0 / uz : 1e9), d = edge + R.range(...K.d), x = ux * d, z = uz * d;
  // The big one, two or three beside it, and the foothills in front. b: along the range, r: towards the town is less than 0.
  const peaks = [{ b: 0, r: 0, h, w: h * 1.02 }]; let s = R.pick([-1, 1]); for (let i = 0, n = R.int(3, 4), b = 0; i < n; i++) { b = (i < 2 ? 0.62 : 1.35) * h * R.range(0.88, 1.15) * s; const k = R.range(0.56, 0.78) * (i < 2 ? 1 : 0.82); peaks.push({ b, r: R.range(-0.15, 0.3) * h, h: h * k, w: h * k * 1.1 }); s = -s; }
  for (let i = 0; i < 9; i++) { const k = R.range(0.13, 0.26); peaks.push({ b: (i - 4 + R.range(-0.4, 0.4)) * h * 0.46, r: -h * R.range(0.72, 1.02), h: h * k, w: h * k * R.range(2.3, 3.2), low: true }); }
  const ridged = (p, o) => { let v = 0, A = 0.5, f = 1, was = 1; for (let i = 0; i < o; i++) { const n = 1 - abs(N.n(p[0] * f + i * 17.3, p[1] * f)) * 1.35; const k = n * n; v += A * k * was; was = min(1, max(0.25, k * 1.4)); A *= 0.52; f *= 2.07; } return v; };
  const height = (px, pz) => {
    const dx = px - x, dz = pz - z, r0 = dx * ux + dz * uz, b0 = -dx * uz + dz * ux, S = h * 0.34, wx = N.n(px / S + ox, pz / S + oz) * h * 0.1, wz = N.n(px / S + oz + 40, pz / S + ox) * h * 0.1, r = r0 + wx, b = b0 + wz; let y = 0, low = 0;
    for (const p of peaks) { const t = hypot(b - p.b, r - p.r) / p.w; if (t < 1) { const v = p.h * (p.low ? pow(1 - t * t, 1.6) : pow(1 - t, 1.12)); if (p.low) low = max(low, v); else y = max(y, v) + min(y, v) * 0.1; } }
    const k = ridged([px / (h * 0.36) + ox, pz / (h * 0.36) + oz], 5), body = y * (0.7 + 0.62 * k); return max(body, low * (0.8 + 0.35 * k)) + min(body, low) * 0.25 - 60;
  };
  let top = 0; for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) top = max(top, height(x + i * h * 0.02, z + j * h * 0.02));
  return { a, d, h: top, near, x, z, ux, uz, peaks, wide: h * 2.6, front: -h * 1.45, back: h * 0.75, tree: top * R.range(...MOUNTAIN.tree), snow: top * R.range(...MOUNTAIN.snow), height };
}

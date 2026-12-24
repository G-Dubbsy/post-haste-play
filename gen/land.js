// gen/land.js — the lie of the land, in feet. The street is laid out on straight
// (u, v) paper; place() puts that on the ground. Inside `flat` the two are the same and
// the ground is level; past it the streets bend away and the country rises into hills. Plain data and maths, no drawing.
import { stream } from './rand.js';
import { countryOf, makeMountain } from './mountain.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export { smooth };

/** Smooth value noise, about -1..1. */
export function makeNoise(R) {
  const P = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) P[i] = R.next() * 2 - 1;
  const at = (x, y) => P[((Math.imul(x, 374761) ^ Math.imul(y, 668265)) >>> 3) & 1023];
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  };
  return { n, fbm: (x, y, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * n(x * f, y * f); a *= 0.5; f *= 2.03; } return s; } };
}

/** flat = { x0, x1, z0, z1 }: everywhere the player can go and a good way past it. */
export function makeLand(seed, flat) {
  const R = stream(seed, 'land');
  const N = makeNoise(R);
  // Each end of the street curves its own way, so the view down it closes on houses.
  const right = { from: flat.x1, k: R.pick([-1, 1]) * R.range(0.00028, 0.00050) };
  const left = { from: flat.x0, k: R.pick([-1, 1]) * R.range(0.00028, 0.00050) };
  const MAXS = 0.55;                              // slope the bend straightens out at
  const bendOne = (d, k) => { const s = MAXS / (2 * Math.abs(k)); return d < s ? k * d * d : k * s * s + Math.sign(k) * MAXS * (d - s); };
  const slopeOne = (d, k) => Math.max(-MAXS, Math.min(MAXS, 2 * k * d));
  const bend = (u) => (u > right.from ? bendOne(u - right.from, right.k) : u < left.from ? bendOne(left.from - u, left.k) : 0);
  const slope = (u) => (u > right.from ? slopeOne(u - right.from, right.k) : u < left.from ? -slopeOne(left.from - u, left.k) : 0);

  // Which side has the escarpment, how high it is, and where the land dips.
  const ridgeA = R.range(0, Math.PI * 2), ridgeH = R.range(300, 520), hillH = R.range(170, 300), climb = R.range(16, 34);
  const ox = R.range(0, 900), oy = R.range(0, 900), { kind, roll: lift } = countryOf(seed), mountain = makeMountain(seed, flat, N);
  let L = null; const height = (x, z) => {
    const d = Math.hypot(Math.max(0, flat.x0 - x, x - flat.x1), Math.max(0, flat.z0 - z, z - flat.z1));
    if (d < 30) return L.hills ? L.hills.y(x, z) : 0;      // the hills of the country, once they are laid (gen/hills.js)
    const near = smooth(30, 1200, d) * climb * (0.65 + 0.9 * N.n(x / 900 + ox, z / 900 + oy));
    const far = smooth(350, 3400, d);
    const ang = Math.atan2(z, x);
    const side = Math.pow(Math.max(0, Math.cos((ang - ridgeA) * 0.5)), 4);
    const roll = (N.fbm(x / 1700 + ox, z / 1700 + oy, 4) + 0.35) * hillH;
    return (near + far * (Math.max(roll, -20) + side * ridgeH * (0.8 + 0.4 * N.n(x / 800, z / 800)))) * lift;
  };
  /** Paper (u, v) to ground. rot is how far the street has turned there. */
  const place = (u, v) => {
    const x = u, z = v + bend(u);
    return { x, y: height(x, z), z, rot: -Math.atan(slope(u)) };
  };
  L = { hills: null, flat, bend, slope, height, place, noise: N, sunYaw: R.range(-0.6, 0.6), ridgeA, kind, mountain }; return L;
}

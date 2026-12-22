// view/fxpool.js — the bits in the air, as plain numbers. No three.js, so node can check it (view/fx-check.mjs).
// A ring is a fixed list of slots. A new bit takes the oldest slot; how it flies is worked out by the graphics card from where and
// when it started (view/fx.js), so a bit costs nothing after it is thrown: no loop over them, nothing made, nothing removed.
const { random, min, max, floor, cos, sin } = Math, PI2 = Math.PI * 2;

/** N slots of W numbers. take() -> where the next one starts in data. from, fresh: which slots the card has not seen yet. */
export function makeRing(N, W) {
  const R = {
    N, W, data: new Float32Array(N * W), head: 0, total: 0, from: 0, fresh: 0, until: -1,
    take() { const o = R.head * W; if (!R.fresh) R.from = R.head; R.head = R.head + 1 === N ? 0 : R.head + 1; R.total++; if (R.fresh < N) R.fresh++; return o; },
  };
  return R;
}

const seen = new Map(), lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** '#rrggbb' -> [r, g, b] the way the shaders want it. Each colour is worked out once. */
export function hue(hex) { let c = seen.get(hex); if (!c) { const n = parseInt(hex.slice(1), 16); c = [lin((n >> 16 & 255) / 255), lin((n >> 8 & 255) / 255), lin((n & 255) / 255)]; if (seen.size < 200) seen.set(hex, c); } return c; }

export const SIZES = { lumps: 900, chips: 700, sparks: 420, smoke: 700 };

/**
 * makeAir({ clock, ground }) — clock() is the time the shaders use, ground(x, z) how high the ground is there.
 * air.much: 1 on high, less on low. Everything below takes numbers or { x, y, z }.
 */
export function makeAir({ clock, ground = () => 0, sizes = SIZES } = {}) {
  const lumps = makeRing(sizes.lumps, 16), chips = makeRing(sizes.chips, 16), spark = makeRing(sizes.sparks, 12), smoke = makeRing(sizes.smoke, 20);
  const A = { lumps, chips, spark, smoke, much: 1 }, some = (n) => { const v = n * A.much; return floor(v) + (random() < v - floor(v) ? 1 : 0); }, rnd = (a, b) => a + (b - a) * random();
  function solid(R, x, y, z, vx, vy, vz, life, size, c, g, long, gy) {
    const o = R.take(), d = R.data, k = 0.78 + random() * 0.42, t = clock(); d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life; d[o + 8] = c[0] * k; d[o + 9] = c[1] * k; d[o + 10] = c[2] * k; d[o + 11] = size; d[o + 12] = gy; d[o + 13] = g; d[o + 14] = random(); d[o + 15] = long; R.until = max(R.until, t + life);
  }
  /** One lump of dirt, or of anything else that is thrown and lies there a while. */
  A.lump = (x, y, z, vx, vy, vz, life, size, c, gy = ground(x, z)) => solid(lumps, x, y, z, vx, vy, vz, life, size, c, 30, 1, gy);
  /** One light flat bit: a shaving, a blade of grass. long: how much longer than wide. */
  A.chip = (x, y, z, vx, vy, vz, life, size, c, long = 1.6, gy = ground(x, z)) => solid(chips, x, y, z, vx, vy, vz, life, size, c, 15, long, gy);
  A.haze = (x, y, z, vx, vy, vz, life, size, c, alpha, { grow = 1.7, rise = 0, drag = 2.2, drop = 0, gy } = {}) => {
    const o = smoke.take(), d = smoke.data, k = 0.9 + random() * 0.2, t = clock(); d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life; d[o + 8] = c[0] * k; d[o + 9] = c[1] * k; d[o + 10] = c[2] * k; d[o + 11] = size; d[o + 12] = gy ?? ground(x, z); d[o + 13] = drag; d[o + 14] = random(); d[o + 15] = alpha; d[o + 16] = grow; d[o + 17] = rise; d[o + 18] = drop; smoke.until = max(smoke.until, t + life);
  };
  /** A burst of dirt: n lumps, up and out in feet a second. */
  A.clods = (p, n, up, out, color) => { const c = hue(color), gy = ground(p.x, p.z); for (let i = some(n); i > 0; i--) { const a = random() * PI2, r = rnd(0.2, 1) * out, ca = cos(a), sa = sin(a); A.lump(p.x + ca * 0.3, max(gy, p.y) + 0.1, p.z + sa * 0.3, ca * r, rnd(0.45, 1) * up, sa * r, rnd(5, 26), rnd(0.05, 0.15) * (random() < 0.15 ? 1.7 : 1), c, gy); } };
  /** A soft cloud, as fence/fx.js asks for it. */
  A.cloud = (p, n, s, color, rise = 1.2, spread = 2.4, alpha = 0.36) => { const c = hue(color); for (let i = some(n); i > 0; i--) { const a = random() * PI2, r = rnd(0.3, 1) * spread; const ca = cos(a), sa = sin(a), o = s * rnd(0.1, 0.75); A.haze(p.x + ca * o, p.y + rnd(0, 0.7) * s, p.z + sa * o, ca * r, rnd(0.2, 1.2) * rise, sa * r, rnd(0.7, 1.7), s * rnd(0.45, 1.25), c, alpha * rnd(0.55, 1.1), CLOUD); } };
  /** Steel on steel. dx, dz: which way most of it flies (0, 0: every way). */
  A.sparks = (p, n, speed = 1, dx = 0, dz = 0) => {
    const k = some(n), t = clock(), d = spark.data, gy = ground(p.x, p.z); if (!k) return;
    for (let i = k; i >= 0; i--) { const o = spark.take(), first = i === k, a = random() * PI2, r = rnd(1.5, 9) * speed, life = first ? 0.09 : rnd(0.25, 0.75); d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = t; d[o + 4] = first ? 0 : cos(a) * r + dx * 9 * speed; d[o + 5] = first ? 0 : rnd(-1, 9) * speed; d[o + 6] = first ? 0 : sin(a) * r + dz * 9 * speed; d[o + 7] = life; d[o + 8] = gy; d[o + 9] = first ? 0.35 + 0.03 * min(20, n) : rnd(0.012, 0.026); d[o + 10] = random(); d[o + 11] = first ? 1 : 0; spark.until = max(spark.until, t + life); }
  };
  /** The old call (actors/groundfx.js): { x, y, z, n, color, size, up, vx, vz, spread, life, alpha, drop }. */
  A.puff = ({ x, y = 0.2, z, n = 1, color = '#b79a72', size = 1.4, up = 1.5, vx = 0, vz = 0, spread = 1, life = 1.1, alpha = 0.4, drop = 0 }) => {
    const c = hue(color), k = drop ? n : some(n), O = drop ? SPLASH : PUFF; O.drop = drop; for (let i = 0; i < k; i++) { const a = random() * PI2, s = random() * spread; A.haze(x + cos(a) * s * 0.4, y + random() * 0.3, z + sin(a) * s * 0.4, vx + cos(a) * s, up * rnd(0.5, 1.3), vz + sin(a) * s, life * rnd(0.7, 1.3), size * rnd(0.6, 1.3), c, alpha, O); }
  };
  A.rnd = rnd; A.some = some; return A;
}
const CLOUD = { grow: 1.9, rise: 0, drag: 2.4, drop: 0 }, PUFF = { grow: 1.7, rise: 0, drag: 2.4, drop: 0 }, SPLASH = { grow: 0, rise: 0, drag: 0.4, drop: 0 };

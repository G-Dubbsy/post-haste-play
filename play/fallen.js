// play/fallen.js: a piece that comes off the truck on the way (?point=1). It bounces, a long one rattles end over end, it rolls round and comes to rest. Our own simple
// motion, not the mayhem's: it can happen anywhere in town, far outside the 260 ft the mayhem knows. No three.js, so dev/fallen-check.mjs runs it.
//
//   const p = fall('posts', { x, z, y, h, vx, vy, vz })     the middle of it, the way it points (h: as a pile in play/load.js, along its own x), how fast
//   roll(p, world, dt, hear)      one step. true: it lies still. hear(how hard) for the noise
//   reached(p, world, from)       can somebody on foot get to it from the place where the truck was?
import { stock } from '../shared/stock.js';

const { hypot, sin, cos, abs, min, max, sign, round, floor, ceil, PI } = Math, G = 32;
// R: half as thick. L: how long. round: it rolls. slow, more: what stops it rolling, and how much more the faster it goes. drag: what stops it sliding
export const PIECE = {
  posts: { R: 0.11, L: 9, round: true, slow: 2.6, more: 0.42, drag: 20 }, pipe: { R: 0.09, get L() { return stock.rail; }, round: true, slow: 2.6, more: 0.42, drag: 20 },
  mesh: { R: 0.74, L: 5, round: true, slow: 2.2, more: 0.3, drag: 24 }, concrete: { R: 0.2, L: 1.9, round: false, slow: 24, more: 0, drag: 24 },
};
/** What it never bumps into: the truck it fell off and what stands on the trailer, cars driving by (a parked one it does hit), thin lights. They move on, it stays. */
export const PAST = (s) => s.light || s.lies || /truck|trailer|auger|loader|^ex|traffic/.test(s.tag || '');

export function fall(k, o, rnd = Math.random) {
  const K = PIECE[k], r = (a) => (rnd() - 0.5) * 2 * a;
  return { k, x: o.x, y: o.y ?? 3.4, z: o.z, h: o.h, a: 0, p: r(0.12), vx: o.vx, vy: o.vy ?? 5, vz: o.vz, wh: r(K.round ? 2.6 : 5), wa: r(5), wp: r(1.6), t: 0, still: 0, rest: false };
}

export function roll(p, world, dt, hear = null) {
  if (p.rest) return true; const K = PIECE[p.k], half = K.L / 2, gyAt = (x, z) => world.y?.(x, z) || 0; p.t += dt;
  p.vy -= G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.h += p.wh * dt; p.p = max(-0.7, min(0.7, p.p + p.wp * dt));
  const gy = gyAt(p.x, p.z), lift = K.R + abs(sin(p.p)) * half, low = p.y - lift - gy, down = low < 0.03;
  if (low < 0) {
    p.y = gy + lift; const hit = -p.vy;
    if (hit > 3) { p.vy = hit * (p.k === 'concrete' ? 0.08 : p.k === 'mesh' ? 0.24 : 0.32); p.wp = -sign(p.p || 1) * min(2.6, hit * 0.8 / half); p.vx *= 0.8; p.vz *= 0.8; p.wh = p.wh * 0.7 + (Math.sin(p.t * 91) * hit * 0.05); hear?.(hit); } else { p.vy = 0; const s = sign(p.p), q = p.p; p.wp -= s * 26 / half * dt; if (abs(q) < 0.012 && abs(p.wp) < 1) p.p = p.wp = 0; else if (sign(q + p.wp * dt) !== s) { if (abs(p.wp) * half > 3) hear?.(abs(p.wp) * half); p.p = 0; p.wp *= -0.35; } }
  }
  const c = cos(p.h), s = sin(p.h);      // along itself: (c, -s). The way it rolls: (s, c)
  if (down) {
    const e = 0.7, sx = (gyAt(p.x + e, p.z) - gyAt(p.x - e, p.z)) / (2 * e), sz = (gyAt(p.x, p.z + e) - gyAt(p.x, p.z - e)) / (2 * e), tired = p.t > 6 ? 1 + (p.t - 6) * 2 : 1;      // on a hill it goes on down for a while, never for ever
    let u = p.vx * s + p.vz * c - G * (K.round ? 0.67 : 1) * (sx * s + sz * c) * dt, w = p.vx * c - p.vz * s - G * (sx * c - sz * s) * dt; const less = (v, d) => sign(v) * max(0, abs(v) - d * dt);
    u = less(u, (K.slow + K.more * abs(u)) * tired); w = less(w, K.drag * tired); p.vx = u * s + w * c; p.vz = u * c - w * s; p.wh *= max(0, 1 - 2.4 * tired * dt);
    if (K.round) p.wa = u / K.R; else { p.wa = 0; p.a += (round(p.a / PI) * PI - p.a) * min(1, dt * 14); }
  }
  p.a += p.wa * dt;
  // walls, trees, hedges, posts: it bounces off them, and swings round when only an end hits
  for (const k of K.L > 3 ? [-0.97, -0.5, 0, 0.5, 0.97] : [0]) {
    const px = p.x + c * half * k, pz = p.z - s * half * k, o = world.slide(px, pz, max(0.25, K.R * 0.8), PAST); if (!o.hit || (o.hit.top ?? 9) + gy < p.y - 0.3) continue; const nx = o.nx, nz = o.nz, d = min(0.5, o.depth), v = p.vx * nx + p.vz * nz; p.x += nx * d; p.z += nz * d;
    if (v < 0) { p.vx -= v * 1.35 * nx; p.vz -= v * 1.35 * nz; p.wh += (-nx * s - nz * c) * -v * k / max(2, half); if (v < -3) hear?.(-v); }
  }
  const slow = down && hypot(p.vx, p.vz) < 0.25 && abs(p.vy) < 0.5 && abs(p.p) < 0.02 && abs(p.wh) < 0.12; p.still = slow ? p.still + dt : 0;
  if (p.still > 0.25 || p.t > 14) { p.rest = true; p.p = 0; p.y = gyAt(p.x, p.z) + K.R; p.vx = p.vy = p.vz = 0; } return p.rest;
}

/** Everywhere a man can walk from the piece, on a 1.5 ft grid: does he come to where the truck was? Beside a hedge it still counts, behind a wall or a fence with no way round it does not. */
export function reached(p, world, from, r = 0.85) {
  const C = 1.5, R = max(60, hypot(from.x - p.x, from.z - p.z) + 40), o = ceil(R / C), W = o * 2 + 1, seen = new Uint8Array(W * W), Q = [], K = PIECE[p.k], ok = (i, j) => world.free(p.x + (i - o) * C, p.z + (j - o) * C, r, PAST);
  const push = (i, j) => { const k = j * W + i; if (i < 0 || j < 0 || i >= W || j >= W || seen[k]) return; seen[k] = 1; if (ok(i, j)) Q.push(k); };
  for (let k = -1; k <= 1; k += 0.25) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = round(cos(p.h) * K.L / 2 * k / C) + o + a, j = round(-sin(p.h) * K.L / 2 * k / C) + o + b, x = p.x + cos(p.h) * K.L / 2 * k, z = p.z - sin(p.h) * K.L / 2 * k; if (world.free((x + p.x + (i - o) * C) / 2, (z + p.z + (j - o) * C) / 2, 0.1, PAST)) push(i, j); }
  const ti = round((from.x - p.x) / C) + o, tj = round((from.z - p.z) / C) + o, tol = ok(ti, tj) ? 1 : 5;      // squeezed past a parked car: beside it will do
  for (let h = 0; h < Q.length; h++) { const k = Q[h], i = k % W, j = floor(k / W); if (abs(i - ti) <= tol && abs(j - tj) <= tol) return true; push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1); } return false;
}

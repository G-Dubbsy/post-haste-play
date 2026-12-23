// view/ruts.js — what gets left on the ground, as plain numbers. No three.js, so node can check it (view/fx-check.mjs).
// Everything is a flat strip in one ring: a stretch of rut, a drag mark, a boot print, a ring of wet concrete. When the ring is full
// the oldest goes; the drawing (view/marks.js) fades it out before that. feet: lawn that has been rutted, for whoever sends the bill.
import { makeRing, hue } from './fxpool.js';
const { hypot, floor, max, imul } = Math;

export const RUT = 0, DRAG = 1, PRINT = 2, SKID = 3, WET = 4, SPILL = 5, CLEAT = 6;      // what kind of mark. CLEAT is a rut from tracks instead of tires
export const COUNTS = 0.3;                                                                // a rut shallower than this is only bent grass: nobody pays for it

/** clock(): seconds. lawn(x, z) -> 'customer' | 'neighbour' | 'verge' | '' for a spot that isn't anybody's grass. */
export function makeRuts({ N = 3600, clock = () => 0, lawn = () => 'customer' } = {}) {
  const ring = makeRing(N, 20), d = ring.data, feet = { all: 0, customer: 0, neighbour: 0, verge: 0 }, been = new Uint8Array(1 << 14), walkers = new Map(); for (let i = 0; i < N; i++) d[i * 20 + 13] = -1e9;
  function put(x0, z0, x1, z1, ax, az, bx, bz, d0, d1, kind, y, s0, L, c, life) {
    const o = ring.take(), t = clock(); d[o] = x0; d[o + 1] = z0; d[o + 2] = x1; d[o + 3] = z1; d[o + 4] = ax; d[o + 5] = az; d[o + 6] = bx; d[o + 7] = bz; d[o + 8] = t; d[o + 9] = life; d[o + 10] = d0; d[o + 11] = d1; d[o + 12] = kind; d[o + 13] = ring.total; d[o + 14] = y; d[o + 15] = s0; d[o + 16] = c[0]; d[o + 17] = c[1]; d[o + 18] = c[2]; d[o + 19] = L; ring.until = 1e9;
  }
  /** Two-foot squares, each paid for once: driving back over your own rut, or the trailer in the truck's, adds nothing. The square a wheel is already rutting stays open to it. */
  function bill(p, x, z, L) { const h = (imul(floor(x / 2), 73856093) ^ imul(floor(z / 2), 19349663)) >>> 0, i = (h >>> 3) & 16383, b = 1 << (h & 7), key = i * 8 + (h & 7); if (been[i] & b && p.cell !== key) return; const who = lawn(x, z); if (!who) return; been[i] |= b; p.cell = key; feet.all += L / 2; feet[who] += L / 2; }      // two wheels side by side make one foot of rut a foot
  /** One tire, track, or thing being dragged. Make it once and keep it. */
  const pen = () => ({ on: false, x: 0, z: 0, ux: 0, uz: 0, nx: 0, nz: 0, a: 0, s: 0, has: false, cell: -1 });
  /** Call it as the thing moves. deep 0..1, 0 lifts the pen. Returns the feet laid just now. */
  function lay(p, x, z, w, deep, kind, color, y, life = 0) {
    if (!(deep > 0.02)) { p.on = false; return 0; } if (!p.on) { p.on = true; p.has = false; p.x = x; p.z = z; p.a = 0; return 0; }
    const dx = x - p.x, dz = z - p.z, L = hypot(dx, dz); if (L < 0.7) return 0; if (L > 8) { p.on = false; return 0; }
    const ux = dx / L, uz = dz / L, bend = p.has ? ux * p.ux + uz * p.uz : 1; if (L < 2.4 && bend > 0.997 && p.has && Math.abs(deep - p.a) < 0.2) return 0;      // long pieces when it runs straight
    const nx = -uz * w / 2, nz = ux * w / 2, turn = p.has && bend > 0.2, ax = turn ? p.nx : nx, az = turn ? p.nz : nz; put(p.x, p.z, x, z, ax, az, nx, nz, p.a, deep, kind, y, p.s % 512, L, hue(color), life);
    p.x = x; p.z = z; p.ux = ux; p.uz = uz; p.nx = nx; p.nz = nz; p.a = deep; p.s += L; p.has = true; if ((kind === RUT || kind === CLEAT) && deep >= COUNTS) for (let i = 0; i < 3; i++) bill(p, x - dx * (2.5 - i) / 3, z - dz * (2.5 - i) / 3, L / 3); return L;
  }
  /** One flat mark, len along (ux, uz), wid across. */
  const stamp = (x, z, ux, uz, len, wid, kind, deep, color, y, life = 0) => { const h = len / 2, nx = -uz * wid / 2, nz = ux * wid / 2; put(x - ux * h, z - uz * h, x + ux * h, z + uz * h, nx, nz, nx, nz, deep, deep, kind, y, 0, len, hue(color), life); };
  /** A boot came down. mud: '' or the colour of what he is standing in. He carries it about twenty steps. soft: false on pavement, where it wears off him and leaves no print. */
  function boot(who, x, z, y, mud, soft = true) {
    let w = walkers.get(who); if (!w) { if (walkers.size > 12) walkers.clear(); walkers.set(who, w = { x, z, mud: 0, color: '#6b4a2c', ux: 0, uz: -1 }); }
    const dx = x - w.x, dz = z - w.z, L = hypot(dx, dz); w.x = x; w.z = z; if (mud) { w.mud = 1; w.color = mud; } if (L > 0.4 && L < 7) { w.ux = w.ux * 0.4 + dx / L * 0.6; w.uz = w.uz * 0.4 + dz / L * 0.6; const k = hypot(w.ux, w.uz) || 1; w.ux /= k; w.uz /= k; }
    if (w.mud < 0.08) return false; if (soft) stamp(x, z, w.ux, w.uz, 1.05, 0.44, PRINT, w.mud, w.color, y); w.mud = max(0, w.mud * 0.9 - 0.008); return soft;
  }
  return { ring, feet, pen, lay, stamp, boot, walkers };
}

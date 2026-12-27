// actors/carts.js: a wheelbarrow in somebody's hands, and everybody else. It stops against whoever is in its way, they step aside, and nobody ever stands in it.
// It stops against another wheelbarrow too, and it never comes out the other side of a fence. For any number of players. No three.js, no list of its own:
// every page does this for the one who plays on it (his own place is his own business), the host for the crew as well.
//
//   stopFor(st, was, others, world)      st has just taken his step with the handles in his hands. was { x, z, h }: where he was. others: everybody else's st. true: it stopped
//   giveWay(st, others, dt, world, was)  st is on foot: out of every wheelbarrow in others. Returns how far he was moved
//   fitsAt(st, x, z, world, heading, others)              can he be moved there with what he pushes? For whoever shoves people about
//   keepFit(st, was, world, others), settle(st, world, others)      he stumbles, he sways, he gets up again: what he pushes stays on his side of the fence
//   shape(st)                            { x, z, h, hx, hz }: the box of it, for mayhem/street.js. null: he has none
import { wheeled, wheelOf, barOf } from './handles.js';
const { sin, cos, abs, min, hypot } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Along it, feet in front of the wheel and behind it, and half as wide as it is. MAN: how round a person is. SOFT: how deep into the reach of a person it may come: he is stepping aside by then. */
export const CART = { nose: 0.35, back: 3.1, half: 1.12 }, MAN = 0.75, SOFT = 0.3;
const PACE = 10, on = (st) => (st.mode === undefined || st.mode === 'walk') && !st.path && !(st.busy && st.mode === 'walk') && wheeled(st);
const legs = (st) => (st.mode === undefined || st.mode === 'walk') && !(st.up > 0.5) && !((st.fly || 0) > 1.5) && !(st.squeeze > 0);

export function shape(st) { const k = on(st); if (!k) return null; const w = wheelOf(st, k), m = (CART.nose - CART.back) / 2, r = CART.half; return { x: w.x - sin(st.heading) * m, z: w.z - cos(st.heading) * m, h: st.heading, hx: r, hz: (CART.nose + CART.back) / 2 + r * 0.6 }; }
/** The line down the middle of it: from the nose back to the grips. */
const E = [0, 0, 0, 0]; function spine(x, z, h, L, out = E) { const fx = -sin(h), fz = -cos(h); out[0] = x + fx * (L + CART.nose); out[1] = z + fz * (L + CART.nose); out[2] = x + fx * (L - CART.back); out[3] = z + fz * (L - CART.back); return out; }
const lenOf = (st, k) => { const w = wheelOf(st, k); return hypot(w.x - st.x, w.z - st.z); };
/** From a point to a line: how far, and which way out. */
const P = { d: 0, nx: 0, nz: 0, k: 0 }; function off(px, pz, s) { const ax = s[2] - s[0], az = s[3] - s[1], k = clamp(((px - s[0]) * ax + (pz - s[1]) * az) / (ax * ax + az * az || 1), 0, 1), dx = px - s[0] - ax * k, dz = pz - s[1] - az * k, d = hypot(dx, dz); P.d = d; P.k = k; P.nx = d > 1e-4 ? dx / d : 0; P.nz = d > 1e-4 ? dz / d : 0; return P; }
const side = (a, b, c, d, e, f) => (c - a) * (f - b) - (d - b) * (e - a), meets = (s, q) => side(s[0], s[1], s[2], s[3], q[0], q[1]) * side(s[0], s[1], s[2], s[3], q[2], q[3]) < 0 && side(q[0], q[1], q[2], q[3], s[0], s[1]) * side(q[0], q[1], q[2], q[3], s[2], s[3]) < 0;
const apart = (s, q) => (meets(s, q) ? 0 : min(off(s[0], s[1], q).d, off(s[2], s[3], q).d, off(q[0], q[1], s).d, off(q[2], q[3], s).d));

const MIND = new WeakMap();      // which way he is stepping aside, and for whom
const A = [0, 0, 0, 0], B = [0, 0, 0, 0], C = [0, 0, 0, 0];
/** Is it any deeper in somebody here (A) than it was there (B)? 1: a person, 2: another wheelbarrow, 0: no. */
function deeper(others, st, only = false) {
  for (const o of others) {
    if (o === st || abs(o.x - st.x) > 14 || abs(o.z - st.z) > 14) continue;
    if (!only && legs(o)) { const now = off(o.x, o.z, A).d; if (now < CART.half + MAN - SOFT && now < off(o.x, o.z, B).d - 1e-5) return 1; }
    const k = on(o); if (!k) continue; spine(o.x, o.z, o.heading, lenOf(o, k), C); const now = apart(A, C); if (now < CART.half * 2 && now < apart(B, C) - 1e-5) return 2;
  }
  return 0;
}
/** Is there a fence through it, or between him and it? */
const split = (world, x, z, s) => !!world?.cross && (world.cross(x, z, s[0], s[1]) || world.cross(s[2], s[3], s[0], s[1]));

export function stopFor(st, was, others, world = null) {
  const k = on(st); if (!k || hypot(st.x - was.x, st.z - was.z) > 3) return false; const b = barOf(st); if (b.hook) return false; const L = lenOf(st, k); spine(st.x, st.z, st.heading, L, A); spine(was.x, was.z, was.h, L, B);
  const hits = deeper(others, st), fence = !hits && split(world, st.x, st.z, A) && !split(world, was.x, was.z, B); if (!hits && !fence) return false;
  // only the turn, or only the way it rolls, may still be fine
  if (!fence && abs(st.heading - was.h) > 1e-5) { spine(was.x, was.z, was.h, L, A); const x = was.x - sin(was.h) * b.v / 60, z = was.z - cos(was.h) * b.v / 60; spine(x, z, was.h, L, A); if (b.v && !deeper(others, st) && (!world || fitsAt({ ...st, x: was.x, z: was.z, heading: was.h }, x, z, world))) { st.x = x; st.z = z; st.heading = was.h; b.w = 0; return true; } }
  st.x = was.x; st.z = was.z; st.heading = was.h; b.v = hits === 1 ? clamp(b.v, 0, 2.5) : 0; b.w = 0; st.vx = -sin(was.h) * b.v; st.vz = -cos(was.h) * b.v; st.speed = 0; return true;      // a person is out of its way in a moment: it only waits
}

/** With what he pushes: no part of it any deeper in something solid than it is now, and no fence between. */
export function fitsAt(st, x, z, world, h = st.heading, others = null) {
  const k = on(st); if (k && others) { const l = lenOf(st, k); spine(x, z, h, l, A); spine(st.x, st.z, st.heading, l, B); if (deeper(others, st, true)) return false; } if (!world) return true; if (world.crosses?.(st.x, st.z, x, z, null, true)) return false; if (!k) return true; const L = lenOf(st, k);
  for (const s of [L, L - 1.75]) if (deep(world, x, z, h, s) > deep(world, st.x, st.z, st.heading, s) + 1e-4) return false; return !split(world, x, z, spine(x, z, h, L, C));
}
const deep = (world, x, z, h, s) => { const q = world.slide(x - sin(h) * s, z - cos(h) * s, 1.12); return q.hit ? q.depth : 0; };

/** Something other than his own feet moved or turned him this step (he stumbles, he sways, he looks round at somebody): what he pushes does not go through a fence because of it. was { x, z, h } */
export function keepFit(st, was, world, others = []) {
  if (!world || !on(st) || (st.x === was.x && st.z === was.z && st.heading === was.h)) return; const x = st.x, z = st.z, h = st.heading; const L = lenOf(st, on(st)); spine(x, z, h, L, A); spine(was.x, was.z, was.h, L, B); const bumps = deeper(others, st); st.x = was.x; st.z = was.z; st.heading = was.h; if (bumps) return;
  if (fitsAt(st, x, z, world, h)) { st.x = x; st.z = z; st.heading = h; } else if (fitsAt(st, x, z, world)) { st.x = x; st.z = z; } else if (fitsAt(st, was.x, was.z, world, h)) st.heading = h;
}
/** Back on his feet with it in his hands: turned to where there is room for it, clear of the next one, a step back if that is what it takes. */
export function settle(st, world, others = []) {
  const k = on(st); if (!world || !k) return; const L2 = others.filter((o) => o !== st && abs(o.x - st.x) < 20 && abs(o.z - st.z) < 20 && on(o)).map((o) => spine(o.x, o.z, o.heading, lenOf(o, on(o)), []));
  const L = lenOf(st, k), x0 = st.x, z0 = st.z, h0 = st.heading, fine = (x, z, h) => deep(world, x, z, h, L) < 0.05 && deep(world, x, z, h, L - 1.75) < 0.05 && !split(world, x, z, spine(x, z, h, L, A)) && !L2.some((s) => apart(A, s) < CART.half * 2); if (fine(x0, z0, h0)) return;
  for (const d of [0, 1.5, 3, 5]) for (let a = 0; a < (d ? 12 : 1); a++) {
    const X = x0 + sin(a * 0.5236) * d, Z = z0 + cos(a * 0.5236) * d; if (d && (!world.free(X, Z, 0.8) || world.crosses?.(x0, z0, X, Z))) continue;
    for (let i = 1; i <= 24; i++) { const h = h0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.262; if (fine(X, Z, h)) { st.x = X; st.z = Z; st.heading = h; return; } }
  }
}

export function giveWay(st, others, dt, world = null, was = null) {
  if (!legs(st) || st.path) return 0; const x0 = st.x, z0 = st.z;
  for (const o of others) {
    if (o === st || abs(o.x - st.x) > 11 || abs(o.z - st.z) > 11) continue; const k = on(o); if (!k) continue;
    const h = o.heading, fx = -sin(h), fz = -cos(h), s = spine(o.x, o.z, h, lenOf(o, k), C), q = off(st.x, st.z, s), need = CART.half + MAN - q.d; if (need <= 0) continue;
    const roll = (o.vx || 0) * fx + (o.vz || 0) * fz || o.speed || 0, across = (st.x - s[0]) * -fz + (st.z - s[1]) * fx, go = min(need, (PACE + hypot(st.vx || 0, st.vz || 0)) * dt); const nx = q.nx, nz = q.nz, d = go;
    // right in front of it, or between it and the one who pushes, he goes to the side with room, not on ahead of it. Beside it, straight out
    const front = (q.k < 0.02 && roll > 0.3) || q.k > 0.98; const tries = front || (!nx && !nz) ? [across < 0 ? -1 : 1, across < 0 ? 1 : -1].map((k2) => [-fz * k2 + nx * 0.25, fx * k2 + nz * 0.25]).concat([[nx, nz]]) : [[nx, nz], [-fz * (across < 0 ? -1 : 1), fx * (across < 0 ? -1 : 1)], [fx, fz]];
    const mind = MIND.get(st); if (front && mind?.o === o && abs(across) < 0.4) tries.sort((a, b) => (b[0] * -fz + b[1] * fx) * mind.k - (a[0] * -fz + a[1] * fx) * mind.k);      // he does not change his mind halfway
    for (const [a, b] of tries) {
      const l = hypot(a, b); if (l < 1e-3) continue; let x = st.x + a / l * d, z = st.z + b / l * d; if (world) { const r = world.slide(x, z, 0.8); x = r.x; z = r.z; } if (hypot(x - st.x, z - st.z) < d * 0.35 || !fitsAt(st, x, z, world, st.heading, others)) continue;
      if (front) MIND.set(st, { o, k: a * -fz + b * fx < 0 ? -1 : 1 }); st.x = x; st.z = z; break;
    }
  }
  // no way out at all (a post beside him, a fence behind him): at least he walks no further into it
  if (was && (st.x !== was.x || st.z !== was.z)) { const now = within(st, others, st.x, st.z); if (now > 0.1 && now > within(st, others, was.x, was.z) + 1e-4 && !world?.crosses?.(st.x, st.z, was.x, was.z)) { st.x = was.x; st.z = was.z; st.vx = st.vz = 0; giveWay(st, others, dt, world); } }      // from there he gets out, whatever way he is walking
  return hypot(st.x - x0, st.z - z0);
}
/** How deep somebody there is in the nearest wheelbarrow. */
function within(st, others, x, z) { let m = 0; for (const o of others) { const k = o !== st && on(o); if (!k || abs(o.x - x) > 11 || abs(o.z - z) > 11) continue; const d = CART.half + MAN - off(x, z, spine(o.x, o.z, o.heading, lenOf(o, k), C)).d; if (d > m) m = d; } return m; }

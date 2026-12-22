// fence/passes/common.js — bits every pass shares. No three.js.
import { rightOf } from '../model.js';

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const near = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
export const ramp = (v, a, b) => clamp((v - a) / (b - a));

/** Smooth noise, -1..1, from a number line. Same spot, same answer. */
export function wob(seed, t) {
  const i = Math.floor(t), f = t - i, h = (n) => { let x = Math.imul((n + seed * 7919) | 0, 1597334677); x = Math.imul(x ^ (x >>> 15), 2246822519); return (((x ^ (x >>> 13)) >>> 0) / 2147483648) - 1; };
  const k = f * f * (3 - 2 * f); return h(i) * (1 - k) + h(i + 1) * k;
}

/**
 * A straight stretch to work along, in feet from where you start.
 * `rev` works it backwards. `from`/`to` limit it to a run. inR is +1 when the inside is on your right.
 * st is the side he works from, the same way round: the inside, until fence/route.js standOn() says the outside.
 */
export function lane(f, side, rev = false, from = 0, to = side.len) {
  const d = rev ? -1 : 1, s0 = rev ? to : from, ux = side.ux * d, uz = side.uz * d, [rx, rz] = rightOf(ux, uz);
  const ox = side.ax + side.ux * s0, oz = side.az + side.uz * s0;
  return {
    ox, oz, ux, uz, rx, rz, len: to - from, rev, inR: rx * side.nx + rz * side.nz > 0 ? 1 : -1, st: rx * side.nx + rz * side.nz > 0 ? 1 : -1,
    at: (s, r = 0) => [ox + ux * s + rx * r, oz + uz * s + rz * r],
    along: (p) => (p.x - ox) * ux + (p.z - oz) * uz,
    ofPost: (p) => (p.x - ox) * ux + (p.z - oz) * uz,
    path: (a, b, right, max) => ({ ax: ox + ux * a, az: oz + uz * a, bx: ox + ux * b, bz: oz + uz * b, side: right, max }),
  };
}
/** Top speed that still lets you stop dead in `d` feet. */
export const brake = (d, vmax, dec = 13) => Math.min(vmax, d <= 0 ? 0 : Math.sqrt(2 * dec * d));

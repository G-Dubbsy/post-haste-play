// play/outline.js: the outline on the ground of everything that can lie about (?point=1): how long, how wide and how high it is, how near a spot is to it, and
// how much of one thing is covered by others. play/grabs.js points with it and finds room with it. No three.js. All of it in feet.
//
//   const o = lay({ k: 'posts', n: 4 }, x, z, h)     { x, z, h, a, b, top, p }: the middle, the way it points, half its width and half its length, how high, and
//                                                   how much further the place to point at reaches than the thing itself (AIM.round)
//   { k, n }: a pile of material.  { t }: one loose thing of mayhem/world.js (up: a roll on its end).  { tool }: a big tool.  { c }: what he carries by its name in his hands
import { AIM } from '../fence/look.js';
import { stock } from '../shared/stock.js';

const { hypot, sin, cos, min, max, abs, ceil, atan2 } = Math, L = () => stock.rail / 2;
/** Measured off the models, each lying the way it is drawn at heading 0: from and to across, from and to along, how high. */
const PILE = {
  posts: (n) => [-5, n < 4 ? 3.7 + n * 0.29 : 4.86, n < 4 ? 0.44 - n * 0.215 : n < 9 ? -0.42 : -0.52, 0.42, n < 5 ? 0.2 : n < 9 ? 0.39 : 0.57],
  pipe: (n) => [-L() - 0.5, L() - 0.5 + 0.29 * (min(n, 4) - 1), n < 5 ? 0.39 - n * 0.155 : -0.38, 0.38, n < 6 ? 0.14 : 0.27],
  concrete: (n) => (n < 2 ? [-1.54, -0.26, -0.99, 0.99, 0.4] : n < 4 ? [-1.54, 1.86, -1.06, 1.31, 0.6] : n < 7 ? [-1.88, 1.86, -2.82, n < 5 ? 1.31 : 2.89, 0.78] : [-3.03, 2.93, -2.82, 2.89, 1]),
  mesh: (n) => [-2.5, 2.5, -1.25, -1.23 + 1.5 * min(n, 4), 1.47], gate: () => [-2.07, 2.23, -2.61, 2.24, 0.33], panel: () => [-3, 3, -1, 1, 0.4],
};
/** Temp fence: bases, sandbags, braces, buckets of clamps, the panels and the gate lying flat (play/tempload.js). */
const FLAT = {
  posts: (n) => [-1.25, 1.25, -0.57, -0.23 + 0.26 * (min(n, 4) - 1), 0.22 * ceil(min(n, 9) / 4)], concrete: (n) => [n < 2 ? -1.2 : -1.33, n < 2 ? 0.2 : 1.22, n < 2 ? -0.45 : -0.75, n < 2 ? 0.45 : 1.09, 0.17 + 0.37 * ceil(min(n, 9) / 2)], pipe: (n) => [-3.5, 3.5, -0.35, -0.05 + 0.18 * (min(n, 3) - 1), 0.05 + 0.16 * ceil(min(n, 9) / 3)],
  mesh: (n) => [-0.56, n < 2 ? 0.56 : 1.76, -0.56, n < 3 ? 0.56 : 1.76, 1.3], gate: () => [-6.1, 6.1, -3.2, 3.2, 0.3], panel: (n) => [-6.1, 6.1, -3.2, 3.2, 0.12 + 0.15 * min(n, 9)],
};
let KIND = PILE; export const sizeAs = (kind) => { KIND = kind === 'temp' ? FLAT : PILE; };
const THING = {
  post: () => [-0.11, 0.11, -4.5, 4.5, 0.22], pipe: () => [-0.09, 0.09, -L(), L(), 0.18], shovel: () => [-0.33, 0.33, -2.75, 2.7, 0.2], stick: () => [-0.1, 0.3, -1.2, 1.2, 0.16], sack: () => [-0.83, 0.83, -0.53, 0.53, 0.38], roll: (w) => (w.up ? [-0.76, 0.76, -0.76, 0.76, 5] : [-0.76, 0.76, -2.5, 2.5, 1.5]),
  bucket: () => [-0.42, 0.42, -0.42, 0.42, 1], gate: () => [-1.95, 1.95, -2.35, 2.35, 0.33], barrow: () => [-1.13, 1.13, -2.8, 3.15, 2.2],
};
const TOOL = { mixbarrow: [-1.15, 1.15, -0.8, 4.69, 2.9], winch: [-1.33, 1.5, -2.42, 2.42, 0.34], bandsaw: [-0.41, 0.18, -1.69, 0.17, 0.93], nailer: [-0.16, 0.16, -0.65, 0.37, 1], saw: [-0.3, 0.26, -0.97, 0.33, 0.5], drill: [-0.13, 0.49, -2.08, 0.11, 0.7], clamshell: [-0.56, 0.3, -4.42, 0.44, 0.5], pounder: [-1.51, 0.07, -0.42, 0.38, 1.7] };
const HELD = { rail: 'pipe', sticks: 'pipe', bag: 'sack', mesh: 'roll', posts: 'post' }, ODD = [-0.5, 0.5, -0.5, 0.5, 0.5];
/** A piece of the old fence (play/scrapup.js): a rail and a roll across, the middle at zero. A post away from him, its foot at zero. */
const OLD = ({ k, len, r = 0.1, ball, br = 0.4 }) => (k === 'rail' || k === 'roll' ? [-len / 2, len / 2, -r, r, r * 2] : [-(ball ? br * 0.7 : r), ball ? br * 0.7 : r, -len, ball ? br * 0.4 : 0, ball ? br * 1.6 : r * 2]);
/** Not chain link: other posts, panels, boards and brace rails under the same names. play/load.js measures the real pile then. by(k, n): the same five numbers as in PILE, or null. */
export const real = { by: null };
/** Big piles stand in layers, four at the most (the shop's, play/shopload.js): per: how many in one, up: how far the next one is above it, of: how many layers. */
export const TIER = { per: (k) => (k === 'mesh' ? 4 : 9), up: (k) => ({ mesh: 1.4, concrete: 1.1, posts: 0.6 })[k] || 0.32, of: (k, n) => max(1, min(4, ceil(n / TIER.per(k)))) };
const heap = (k, n) => { const b = KIND[k]?.(n); if (b && TIER.of(k, n) > 1) b[4] += (TIER.of(k, n) - 1) * TIER.up(k); return b; };
const boxOf = (w) => (w.scrap ? OLD(w.scrap) : w.k ? real.by?.(w.k, w.n || 1) || heap(w.k, w.n || 1) : w.tool ? TOOL[w.tool] : THING[w.t || HELD[w.c] || w.c]?.(w)) || ODD;
/** The same kind may lie on top of itself: any post is as good as the next one. */
const SAME = { post: 'posts', pipe: 'pipe', sack: 'concrete', roll: 'mesh', bag: 'concrete', rail: 'pipe', sticks: 'pipe' };
export const kindOf = (w) => (w.scrap ? `scrap:${w.scrap.ball ? 'post' : w.scrap.k}` : '') || w.k || (w.tool ? `tool:${w.tool}` : SAME[w.t || w.c] || w.t || w.c);

const put = ([x0, x1, z0, z1, top], x, z, h) => { const c = cos(h), s = sin(h), u = (x0 + x1) / 2, v = (z0 + z1) / 2; return { x: x + u * c + v * s, z: z - u * s + v * c, h, c, s, a: (x1 - x0) / 2, b: (z1 - z0) / 2, top, p: AIM.round }; };
export const lay = (w, x, z, h = 0) => put(boxOf(w), x, z, h);
/** The other way round: where to set it down so that its middle is at x, z. */
export function middle(w, x, z, h = 0) { const o = lay(w, 0, 0, h); return [x - o.x, z - o.z]; }
/** A loose thing the way it lies now. c: its place and its turn (x, y, z, then the four of a quaternion). gy: the ground there. A long one that leans keeps its slope. */
export function lying(t, c, gy = 0) {
  const [x, y, z, a, b, g, w] = c, q = a !== undefined && w !== undefined, dx = q ? 2 * (a * g + w * b) : sin(t.h || 0), dy = q ? 2 * (b * g - w * a) : 0, dz = q ? 1 - 2 * (a * a + b * b) : cos(t.h || 0), l = hypot(dx, dz), B = boxOf({ t: t.kind }), o = put(B, x, z, l > 0.25 ? atan2(dx, dz) : 0);
  if (t.K?.long || t.kind === 'roll') { if (l <= 0.25) o.b = o.a; else o.b *= l; o.up = dy / (l || 1); o.top = max(B[4] / 2, 0) + (q ? y - gy : B[4] / 2); } return o;
}
/** A place that is no thing: work on the fence, the step of a machine. */
export const spot = (x, z, r) => ({ x, z, h: 0, c: 1, s: 0, a: 0, b: 0, top: 0, p: r, spot: true });

const local = (o, x, z) => { const dx = x - o.x, dz = z - o.z; return [dx * o.c - dz * o.s, dx * o.s + dz * o.c]; };
/** How far a spot is from the thing itself: 0 is on it. */
export function far(o, x, z) { const dx = x - o.x, dz = z - o.z, u = max(0, abs(dx * o.c - dz * o.s) - o.a), v = max(0, abs(dx * o.s + dz * o.c) - o.b); return Math.sqrt(u * u + v * v); }
/** How far it is from the line down its middle, and where on that line: for a round or a square thing that is its middle. */
export function mid(o, x, z) { const [u, v] = local(o, x, z), t = max(0, o.b - o.a), s = max(0, o.a - o.b), k = max(-t, min(t, v)), j = max(-s, min(s, u)), c = cos(o.h), n = sin(o.h); return { d: hypot(u - j, v - k), x: o.x + j * c + k * n, z: o.z - j * n + k * c, k }; }
/** How high its top is there. */
export const topAt = (o, x, z) => o.top + (o.up ? mid(o, x, z).k * o.up : 0);
export const size = (o) => hypot(o.a, o.b) + o.p;
export const near = (o, q, more = 0) => hypot(o.x - q.x, o.z - q.z) < size(o) + size(q) + more;
/** How much of its place to point at the others cover, 0 to 1. */
export function covered(o, others) {
  const Q = others.filter((q) => near(o, q)); if (!Q.length) return 0; const A = o.a + o.p, B = o.b + o.p, n = max(5, ceil(A / 0.24)), m = max(5, ceil(B / 0.24)), c = cos(o.h), s = sin(o.h); let all = 0, hid = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = (2 * (i + 0.5) / n - 1) * A, v = (2 * (j + 0.5) / m - 1) * B; const e = max(0, abs(u) - o.a), f = max(0, abs(v) - o.b); if (e * e + f * f > o.p * o.p) continue; all++; const x = o.x + u * c + v * s, z = o.z - u * s + v * c; if (Q.some((q) => far(q, x, z) <= q.p)) hid++; }
  return all ? hid / all : 0;
}
/** Its two ends (or two sides), for: is there room for it. */
export const endsOf = (o) => { const w = o.a > o.b, r = max(o.a, o.b), c = cos(o.h), s = sin(o.h), x = w ? c * r : s * r, z = w ? -s * r : c * r; return [[o.x - x, o.z - z], [o.x + x, o.z + z]]; };

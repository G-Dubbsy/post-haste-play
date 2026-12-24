// fence/bend.js: fence lines that are not square. The numbers for all of it are in the one table here: what goes on a corner that is not 90 degrees, and how the lots with such a line are laid out.
// Plain data, no three.js.
//
//   bendsOf(posts, sides, spec)     fence/model.js: marks every corner post that is not square: p.bend (degrees the line turns there), p.half (the way half between the two sides) and p.slight (a line post does)
//   inwards(points, mid, ...)       fence/model.js: which side of a line is the yard, also where the line steps in and out
//   bendLayout(shape, o)            gen/project.js: one try at 'slant', 'curve' or 'jogtree' on a back yard
//
// Chain link at a corner that is not square, as it is built here:
//   under BEND.slight degrees       a line post. The top rail runs through its loop cap, which sits half way between the two sides, and one brace band holds it there. No tension bar shows
//   from there on up                a terminal post with a dome cap. The mesh ends there and starts again: a tension bar each way, brace bands each way, bent to the angle, and the rail goes in cups that swivel
//   at 90                           a corner as on any yard
import { inPoly } from './model.js';

export const BEND = {
  square: 2,            // this many degrees off 90 is still a square corner
  slight: 15,           // under this many degrees a line post does
  band: 0.055,          // how far the bands of the two sides sit apart up a bent corner post, feet: so both show
  cup: 0.13,            // the pin of the swivel cup, feet from the skin of the post
  // The lots. odds: how many of the plain back yards (full, neighbour's, round the shed) have such a line instead. Together about 1 Project in 9
  odds: 0.4, from: ['back', 'neighbour', 'jog'], kinds: [['slant', 1], ['curve', 1], ['jogtree', 1.2]],
  slant: { back: 0.6, deg: [9, 20], side: [9, 17] },                                 // back: how often it is the back line, else a side. deg, side: how far off square
  curve: { round: 0.55, r: [23, 29], piece: 9.5, most: 11.5, bow: [9, 13] },         // round: how often a round corner, else the whole back line in a bow. r: the radius, feet. piece: how long a piece should be, most: and never longer. bow: degrees at every bend of a bow
  jog: { tree: 0.6, deep: [6.5, 7.5], half: 4.5, slope: [3.5, 4.5], box: 5, square: 0.4, room: 11 },      // tree: how often a tree, else the green power box. deep: how far the line steps in. half: half of the short piece behind it. slope: how much wider at the back, tree; box: the same, power box; square: how often the box gets square sides. room: feet to the corner of the yard at least
  path: { off: 1.7, wide: 4, mat: 'gravel' },                                        // the footpath the line follows, feet outside it
};
const { abs, min, max, hypot, atan2, acos, round, ceil, sin, cos, tan, PI } = Math, RAD = PI / 180;

export function bendsOf(posts, sides, spec) {
  const link = !spec.wood && !spec.temp && !spec.panel && !spec.farm;
  sides.forEach((a, i) => {
    const b = sides[i + 1] || sides[0], id = a.posts.at(-1); if (b === a || b.posts[0] !== id) return; const deg = acos(max(-1, min(1, a.ux * b.ux + a.uz * b.uz))) / RAD; if (abs(deg - 90) <= BEND.square) return;
    const p = posts[id]; p.bend = round(deg * 10) / 10; p.half = atan2(a.ux + b.ux, a.uz + b.uz); if (link && deg < BEND.slight && !p.tall) p.slight = true;
  });
}
/** Is the yard on the side (nx, nz) of the line from a to b? true or false, or null when the outline does not say. Only where the middle of the yard is inside the outline itself. */
export function inwards(points, mid, ax, az, bx, bz, nx, nz) {
  if (points.length < 4 || !inPoly(points, mid[0], mid[1])) return null; const x = (ax + bx) / 2, z = (az + bz) / 2, a = inPoly(points, x + nx * 0.3, z + nz * 0.3), b = inPoly(points, x - nx * 0.3, z - nz * 0.3); return a === b ? null : a;
}

const lerp = (R, [a, b]) => R.range(a, b);
/** A footpath along the outside of these points, as pieces of pad: `out` says which way is outside at each of them. Never over the lot line. */
function path(pts, out, hw) {
  const P = BEND.path, at = (i, d) => [max(-hw, min(hw, pts[i][0] + out[i][0] * d)), pts[i][1] + out[i][1] * d], L = [];
  for (let i = 0; i + 1 < pts.length; i++) { const q = [at(i, P.off), at(i, P.off + P.wide), at(i + 1, P.off + P.wide), at(i + 1, P.off)]; let area = 0; q.forEach(([x, z], k) => { const [u, v] = q[(k + 1) % 4]; area += x * v - u * z; }); if (abs(area) > 0.6) L.push(q); }
  return { t: 'lane', x: pts[0][0], z: pts[0][1], rot: 0, mat: P.mat, quads: L };
}
/** Cut a line into short pieces, for the path along it. */
const cut = (a, b, n = 6) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);

/**
 * o: { ring, gate, cw, back, hw, o, mid, R, try_, leaf }: the plain back yard (its six points: tie, corner, back corner, back corner, corner, tie), its gate, half the width of the line, how far back it goes, half the lot, the roomy side, the middle, dice, which try, a leaf colour.
 */
export function bendLayout(shape, { ring, gate, cw, back, hw, o, mid, R, try_ = 0, leaf = '#6d9a3c' }) {
  const [t0, c0, c1, c2, c3, t1] = ring, less = 1 - try_ * 0.12, all = (pts, things, say) => ({ pts, ...gate, house: true, mid, things, say });
  if (shape === 'slant') {
    const K = BEND.slant; if (R.chance(K.back)) {
      const rise = tan(lerp(R, K.deg) * less * RAD) * 2 * cw, e = R.chance(0.5), A = [c1[0], back + (e ? rise : 0)], B = [c2[0], back + (e ? 0 : rise)], L = hypot(B[0] - A[0], B[1] - A[1]), n = [abs(B[1] - A[1]) / L * (e ? 1 : -1) * Math.sign(A[0]), -abs(B[0] - A[0]) / L], P = cut([Math.sign(A[0]) * hw, A[1] + (B[1] - A[1]) / (B[0] - A[0]) * (Math.sign(A[0]) * hw - A[0])], [Math.sign(B[0]) * hw, B[1] + (B[1] - A[1]) / (B[0] - A[0]) * (Math.sign(B[0]) * hw - B[0])]);
      return all([t0, c0, A, B, c3, t1], [path(P, P.map(() => n), hw)], 'back yard, the back line runs at an angle along a footpath');
    }
    const s = R.chance(0.5) ? 1 : -1, k = s === o ? [c0, c1] : [c3, c2], deep = abs(k[1][1] - k[0][1]), over = tan(lerp(R, K.side) * less * RAD) * deep, E = [k[1][0] - s * over, back], L = hypot(over, deep), n = [s * deep / L, -over / L], P = cut(k[0], [E[0] - s * over / deep * 5, back - 5]);
    return all(s === o ? [t0, c0, E, c2, c3, t1] : [t0, c0, c1, E, c3, t1], [path(P, P.map(() => n), hw)], 'back yard, one side line runs at an angle along a footpath');
  }
  if (shape === 'curve') {
    const K = BEND.curve; if (R.chance(K.round)) {      // one back corner taken off round, in short straight pieces
      const s = R.chance(0.5) ? 1 : -1, r = lerp(R, K.r) * less, n = max(3, ceil(r * PI / 2 / K.piece - 0.35)), x = s * (cw - r), z = back + r, on = (k, q = r) => [x + s * cos(k * PI / 2) * q, z - sin(k * PI / 2) * q], A = Array.from({ length: n + 1 }, (_, i) => on(i / n)), m = 14, far = (-s * hw - x) * -s;
      if (abs((s === o ? c0 : c3)[1] - z) < 11) return null; const P = Array.from({ length: m + 1 }, (_, i) => on(i / m)), N = P.map((_, i) => [s * cos(i / m * PI / 2), -sin(i / m * PI / 2)]); for (let i = 1; i <= 4; i++) { P.push([x - s * far * i / 4, back]); N.push([0, -1]); }
      return all(s === o ? [t0, c0, ...A, c2, c3, t1] : [t0, c0, c1, ...A.reverse(), c3, t1], [path(P, N, hw)], 'back yard, one back corner goes round with a footpath');
    }
    let deg = lerp(R, K.bow) * RAD, n = 4; while (2 * cw / sin(n * deg / 2) * sin(deg / 2) > K.most && n < 9) n++;      // the whole back line in a bow: the same bend at every post
    const r = cw / sin(n * deg / 2), on = (a, q = r) => [o * sin(a) * q, back + r - cos(a) * q], half = n * deg / 2; if (half > 1 || r * (1 - cos(half)) > 14) return null; const A = Array.from({ length: n + 1 }, (_, i) => on(half - i * deg)), m = 16, a = half + 0.03, P = Array.from({ length: m + 1 }, (_, i) => on(a - 2 * a * i / m));
    return all([t0, c0, ...A, c3, t1], [path(P, P.map((_, i) => { const q = a - 2 * a * i / m; return [o * sin(q), -cos(q)]; }), hw)], 'back yard, the back line follows a curved footpath');
  }
  if (shape === 'jogtree') {      // something stands right on the back line: the fence steps in round it, and it stays outside
    const K = BEND.jog, tree = R.chance(K.tree), d = lerp(R, K.deep), w = K.half, k = tree ? lerp(R, K.slope) : R.chance(K.square) ? 0 : K.box, free = cw - w - k - K.room; if (free < 0) return null; const x = R.range(-free, free);
    const J = [[x + o * (w + k), back], [x + o * w, back + d], [x - o * w, back + d], [x - o * (w + k), back]], z = back + (tree ? 0.2 : 1.6);
    const it = tree ? [{ t: 'linetree', x, z, rot: 0, kind: R.pick(['maple', 'oak', 'maple']), s: R.range(1, 1.2), turn: R.range(0, 6.28), col: leaf }] : [{ t: 'powerbox', x, z, rot: 0 }];
    return all([t0, c0, c1, ...J, c2, c3, t1], it, tree ? 'back yard, the line steps in round a tree' : 'back yard, the line steps in round a green power box');
  }
  return null;
}

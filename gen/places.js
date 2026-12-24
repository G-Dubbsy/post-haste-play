// gen/places.js: the places everybody in town uses, west along the main street between the houses and the farms. Each takes one whole block. Plain data, no three.js.
//
//   layPlaces(S, dim)              called last by gen/areas.js: the old houses of a block go, the place comes, its addresses go to the end of S.sites
//   placeProject(S, seed, want, k) the record every other Project has, or null when something else was asked for
//   PLACE_SHAPES                   the shapes these Projects have (?shape=)
//
//   p1  the park's line along the road, round the corner to the old iron fence      p2  the fence round its playground
//   s1  the school yard's line, from the building and back to it, a drive gate from the parking lot      s2  temp panels round a corner of the gym
//   d1  the ball diamond's side lines and outfield, from one players' bench round to the other      d2  the 8 ft backstop behind home plate, from bench to bench
//
// The ground, the paths and the old fences are laid once with the town; a Project only picks the fence that goes on lot.plan. Its own random streams, so no
// other Project changes. Lot feet as everywhere: x across, z = 0 at the front lot line and negative going back.
//   lot.plan = { shape, pts, closed, gates, house, inside, start, ring, line: { cw, front, back }, where, gate, corners }     ring: what the line closes in together with what stands there already
//   lot.curb = where along the front the truck parks     lot.play = [{ x0, x1, z0, z1, n, role }] on the ground: who is there, kept inside that box (play/crowd.js)
//       from the third level on he wants the tall one there (shape=tallstop, spec.tall): 24 ft behind the plate, 16 ft on both wings, and down to 8 ft at the benches
//   lot.plan.looks = where dev/place-look.mjs takes its pictures     lvlOf(shape) = the company's level from which they ring (play/career.js needs, play/prices.js RANKS)
import { stream } from './rand.js';
import { lotToWorld } from './lot.js';
import { specFor, makeFence } from '../fence/model.js';
import { tempWords } from '../fence/temp.js';
import { DRIVEN, drivenWords } from './project.js';
import { slopeProject, SLOPE } from './slopelot.js';

const { min, max, abs, round, hypot, cos, sin, sqrt, PI } = Math;
export const PLACE_SHAPES = ['park', 'playground', 'school', 'outfield', 'backstop', 'tallstop', 'hill'];      // the school's temp fence is a 'temp', like any other
/** What each one asks for. lvl: see above. */
const ASKS = {
  park: { heights: [4, 5, 5, 6], black: 0.6, lvl: 2 },
  playground: { heights: [4, 4, 5], black: 0.6, lvl: 1 },
  school: { heights: [5, 6, 6], black: 0.35, lvl: 3 },
  temp: { kind: 'temp', lvl: 1 },
  outfield: { heights: [4, 5, 5, 6], black: 0.3, lvl: 2 },
  hill: { lvl: SLOPE.lvl },      // the sledding hill (gen/slopelot.js)
  backstop: { heights: [8], black: 0.3, heavy: 1, lvl: 1 }, tallstop: { heights: [8], black: 0.3, heavy: 1, lvl: 3 },
  slidegate: { lvl: 3 },      // a yard, not a place: its layout is in gen/project.js
};
const BRICK = [['brick', '#a4553c'], ['brick', '#8a4333'], ['brick', '#b98a63'], ['stone', '#a79d8c']], LEAF = ['maple', 'oak', 'oak', 'birch'];

/** A plain flat-roofed building in the shape the rest of the town expects a house to have (view/places.js draws it). vols: [x0, x1, z0, z1, h]. */
function building(R, { vols, door, drive, pads = [], sign = null, windows = [], skin = R.pick(BRICK), band = '#e6e2d8' }) {
  const V = vols.map(([x0, x1, z0, z1, h]) => ({ x0: min(x0, x1), x1: max(x0, x1), z0, z1, y: 0, h, skin, roof: { type: 'flat' } })), main = V[0], [dx, dz] = door;
  return { layout: 'place', sid: skin, trim: band, band, roofCol: '#a9adae', vols: V, main, dormers: [], windows, gdoors: [], lamps: [], docks: [], chimney: null, deck: null, detGarage: null, sign,
    x0: min(...V.map((v) => v.x0)), x1: max(...V.map((v) => v.x1)), front: main.z1, back: main.z0, rear: main.z0, side: 1, base: 0, door: { x: dx, z: dz, y: 0 }, porch: { kind: 'none', x0: dx - 2, x1: dx + 2, z0: dz, z1: dz + 1.5, y: 0, stair: dx }, drive, pads };
}

/** A piece of ground with any outline that bulges outwards, in lot feet: a pad when it has a mat, a mown band when it has a k (how dark against the lawn). */
const area = (pts, o) => ({ x0: min(...pts.map((p) => p[0])), x1: max(...pts.map((p) => p[0])), z0: min(...pts.map((p) => p[1])), z1: max(...pts.map((p) => p[1])), pts, ...o });
/** P moved d feet to its inside, corners kept sharp. P: an open line round something on its left hand (turn 1) or right hand (-1). */
function inset(P, d, turn) {
  const N = P.slice(1).map((q, i) => { const p = P[i], l = hypot(q[0] - p[0], q[1] - p[1]); return [-(q[1] - p[1]) / l * turn, (q[0] - p[0]) / l * turn]; });
  return P.map((p, i) => { const a = N[max(0, i - 1)], b = N[min(N.length - 1, i)], k = d / (1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; });
}
/** What of the outline q lies inside the outline P, both bulging outwards. */
function within(q, P) {
  const s = Math.sign(P.reduce((a, p, i) => { const n = P[(i + 1) % P.length]; return a + p[0] * n[1] - n[0] * p[1]; }, 0)); let out = q;
  for (let i = 0; i < P.length && out.length; i++) { const a = P[i], b = P[(i + 1) % P.length], side = (p) => s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])), was = out; out = [];
    was.forEach((p, k) => { const n = was[(k + 1) % was.length], u = side(p), v = side(n); if (u >= 0) out.push(p); if ((u > 0 && v < 0) || (u < 0 && v > 0)) { const t = u / (u - v); out.push([p[0] + (n[0] - p[0]) * t, p[1] + (n[1] - p[1]) * t]); } }); }
  return out;
}
/** The ground of a ball diamond in feet from home plate: a clay infield that ends in an arc, grass inside the bases, a warning track along the fence, arcs mown in the outfield. line: the fence, from bench to bench. */
function fieldGround(line, BASE, off) {
  const M = BASE / 2, ROUND = 49, clay = [], mow = [], on = (r, t) => [M + cos(t) * r, M + sin(t) * r], ray = (t, lo, hi) => min(...[[cos(t), 0], [sin(t), 1]].map(([c]) => (abs(c) < 1e-6 ? 1e9 : ((c > 0 ? hi : lo) - M) / c)));
  // the infield, ray by ray round the mound: from the grass square out to the arc, or to 5 ft outside the foul lines
  const T = []; for (let i = 0; i < 48; i++) T.push(i / 48 * 2 * PI); T.push(Math.atan2(-5 - M, sqrt(ROUND * ROUND - (M + 5) ** 2)) + 2 * PI, Math.atan2(sqrt(ROUND * ROUND - (M + 5) ** 2), -5 - M)); T.sort((a, b) => a - b);
  T.forEach((t, i) => { const n = i + 1 < T.length ? T[i + 1] : 2 * PI, far = (q) => min(ROUND, ray(q, -5, 1e6)), near = (q) => ray(q, 5, BASE - 5); clay.push([on(near(t), t), on(far(t), t), on(far(n), n), on(near(n), n)]); });
  const disc = (a, b, r) => Array.from({ length: 16 }, (_, i) => [a + cos(i / 16 * 2 * PI) * r, b + sin(i / 16 * 2 * PI) * r]); clay.push(disc(0, 0, 10), disc(M, M, 7));
  // the track, 3 ft off the fence so every post still stands in grass
  const o = inset(line, 3, 1), i = inset(line, 12, 1); for (let k = 0; k + 1 < line.length; k++) clay.push([o[k], o[k + 1], i[k + 1], i[k]]);
  const grass = [...inset(line, 12.2, 1), [3 - off, 3 - off]]; for (let r = ROUND + 0.2, k = 0; r < 200; r += 12, k++) if (k % 2 === 0) for (let j = 0; j < 32; j++) { const t = -PI / 2 + j / 32 * 1.5 * PI, n = t + 1.5 * PI / 32 + 0.002, q = within([on(r, t), on(r + 12, t), on(r + 12, n), on(r, n)], grass); if (q.length > 2) mow.push(q); }
  mow.push([[5, 5], [BASE - 5, 5], [BASE - 5, BASE - 5], [5, BASE - 5]]); return { clay, mow };
}
/** One block emptied, and what puts things on it. */
function ground(S, dim, B, name) {
  const R = stream(S.seed, `place/${name}`), side = B.v0 === dim.road ? 1 : -1, W = dim.walk1 - dim.road, L0 = B.u0 + W, L1 = B.u1 - W, deep = B.v1 - B.v0 - 2 * W, face = side > 0 ? 'a' : 'b', k = side > 0 ? -1 : 1, gone = new Set(B.lots); let n = 0;
  S.lots = S.lots.filter((l) => !gone.has(l)); B.lots = []; B.spans = { a: [], b: [] }; B.place = name;
  const on = (t) => t.x > B.u0 + 8 && t.x < B.u1 - 8 && t.z > B.v0 + 8 && t.z < B.v1 - 8; S.trees = S.trees.filter((t) => !on(t)); S.bushes = S.bushes.filter((t) => !on(t));
  const big = S.age === 'new' ? 0.95 : S.age === 'mid' ? 1.05 : 1.2;
  return { R, side, L0, L1, deep, wide: L1 - L0, face,
    /** The piece from u = a to c, as a lot. key: null when nobody there wants a fence. */
    lot(a, c, key, o = {}) {
      const u = (a + c) / 2, l = { u, v: side * dim.walk1, x: u, z: side * dim.walk1, y: 0, rot: side > 0 ? PI : 0, w: c - a, depth: deep, side, row: B.row, col: B.col, i: 80 + n++, core: false, first: false, inner: true, near: true, onMain: true, corner: false, shop: false, place: name, customer: true, key, detail: 1,
        num: 900 + (S.seed % 40) * 2 + (side > 0 ? 1 : 0) + { p: 0, s: 40, d: 80 }[key[0]] * 2 + (+key[1] - 1) * 20, items: [], fences: [], beds: [], lawn: { tint: 0.01, dry: 0.45, stripes: 0 }, ...o };
      B.lots.push(l); S.lots.push(l); S.sites.push(l); return l;
    },
    /** A way in over the curb, x0 to x1 in lot feet: the walk is cut, no tree and no parked car in it. */
    mouth(l, x0, x1) { const p = [l.u + k * x0, l.u + k * x1].sort((x, y) => x - y); B.spans[face].push([...p, 'asphalt']); S.trees = S.trees.filter((t) => !(t.x > p[0] - 5 && t.x < p[1] + 5 && abs(t.z - l.v) < 12)); S.cars = S.cars.filter((q) => !(q.u > p[0] - 10 && q.u < p[1] + 10 && abs(q.v - side * (dim.road - 3.7)) < 2)); },
    /** Lot x moved a few feet when a hydro pole stands in a way in there, half feet wide. */
    dodge(l, x, half) { const hit = (q) => S.poles.some((p) => p.v * side > 0 && p.u > l.u + k * q - half - 5 && p.u < l.u + k * q + half + 5 || (p.v * side > 0 && p.u + 2.3 > l.u + k * q - half - 3 && p.u + 2.3 < l.u + k * q + half + 3)); for (const d of [0, 4, -4, 8, -8, 12, -12, 16, -16, 20, -20]) if (!hit(x + d)) return x + d; return x; },
    put: (l, t, x, z, solid, o = {}) => { l.items.push({ t, x, z, rot: 0, ...(solid ? { solid } : {}), r: R.next(), ...o }); },
    old: (l, kind, ...p) => { for (let i = 1; i < p.length; i++) if (hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) > 2) l.fences.push({ kind, a: p[i - 1], b: p[i], age: 0.4 }); },
    /** n trees on open grass of a lot: clear of everything on it, and of its new line. */
    trees(l, n, kinds, keep = []) {
      const P = l.plan.pts, C = l.plan.closed ? [...P, P[0]] : P, hw = l.w / 2 - 12, H = l.house, taken = [...keep, ...H.vols, ...H.pads, { ...H.drive, z1: 0 }].map((q) => [q.x0 - 9, q.x1 + 9, q.z0 - 9, q.z1 + 9]), at = [];
      const off = (x, z) => min(...C.slice(1).map((b, i) => { const a = C[i], dx = b[0] - a[0], dz = b[1] - a[1], t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return hypot(a[0] + dx * t - x, a[1] + dz * t - z); }));
      for (let t = 0; t < 400 && at.length < n; t++) { const x = R.range(-hw, hw), z = R.range(-l.depth + 12, -24); if (taken.some((q) => x > q[0] && x < q[1] && z > q[2] && z < q[3]) || off(x, z) < 19 || at.some((q) => hypot(q[0] - x, q[1] - z) < 24) || l.items.some((i) => hypot(i.x - x, i.z - z) < 11)) continue; at.push([x, z]);
        const [wx, wz] = lotToWorld(l, x, z), kind = R.pick(kinds); S.trees.push({ x: wx, z: wz, kind, s: big * R.range(0.85, 1.2), rot: R.range(0, 6.28), tint: R.pick(kind === 'spruce' ? S.season.conifer : S.season.leaf), near: true, yard: true }); }
    },
    /** A box in lot feet as one on the ground. */
    box: (l, x0, x1, z0, z1) => { const [ax, az] = lotToWorld(l, x0, z0), [bx, bz] = lotToWorld(l, x1, z1); return { x0: min(ax, bx), x1: max(ax, bx), z0: min(az, bz), z1: max(az, bz) }; } };
}

// ── The park: grass, trees and a washroom at one end of the block, the playground and a ball court at the other ──
function park(S, dim, B) {
  const G = ground(S, dim, B, 'park'), { R, side, L0, L1, deep } = G, FRONT = -7, IN = 4, back = -(deep - IN), w1 = round(max(215, min(268, G.wide * 0.56))), o = R.pick([1, -1]), east = (side > 0 ? -1 : 1) * o > 0;      // o: which way in lot feet the street corner of the lawn lies
  const A = G.lot(east ? L1 - w1 : L0, east ? L1 : L0 + w1, 'p1'), P = G.lot(east ? L0 : L0 + w1, east ? L1 - w1 : L1, 'p2'), w2 = P.w;
  {                                                        // the lawn: X(d) runs from the playground to the street corner
    const X = (d) => o * (d - w1 / 2), end = w1 - IN, ret = R.range(34, 48), d0 = max(6, end - (R.range(185, 235) - ret)), GATE = 12, lane = G.dodge(A, X(d0 + (end - d0) * R.range(0.4, 0.58)), 5), pts = [[X(d0), FRONT], [X(end), FRONT], [X(end), FRONT - ret]], hz = -158;
    A.house = building(R, { vols: [[lane - 13, lane + 13, hz - 17, hz, 10]], door: [lane - 6, hz], drive: { x0: lane - 4, x1: lane + 4, z0: hz + 9, mat: 'asphalt' }, pads: [{ x0: lane - 13, x1: lane + 13, z0: hz, z1: hz + 9, mat: 'concrete' }, { x0: min(X(0), X(w1 - 9)), x1: max(X(0), X(w1 - 9)), z0: -113, z1: -107, mat: 'concrete' }], sign: { x: lane + 4, y: 8.4, z: hz + 0.3, w: 11, h: 1.5, text: 'TOWN PARK' } });
    G.mouth(A, lane - 4, lane + 4);
    A.plan = { shape: 'park', pts, closed: false, gates: [{ side: 0, at: abs(lane - X(d0)), width: GATE }], house: false, inside: [lane + 12, FRONT - 42], start: [lane - 14, FRONT - 14], ring: [pts[0], pts[1], [X(end), -118], [X(d0), -118]], line: { cw: w1 / 2 - IN, front: FRONT, back: -118 }, where: 'along the road side of the park', gate: `${GATE} ft double drive gate at the lane`, corners: 1 };
    G.old(A, 'iron', [X(0), FRONT], [X(d0 - 0.9), FRONT]); G.old(A, 'iron', [X(end), FRONT - ret - 0.9], [X(end), back], [X(0), back]); A.curb = max(-w1 / 2 + 34, min(w1 / 2 - 74, lane - 10));
    for (const [dx, z, rot] of [[8, -60, -PI / 2], [-8, -84, PI / 2], [8, -132, -PI / 2]]) G.put(A, 'bench', lane + dx, z, abs(rot) > 1 ? [2.9, 1] : [2.9, 1], { rot }); G.put(A, 'trashcan', lane + 7.5, -103, [1.1]);
    for (let i = 0, t = 0; i < 4 && t < 80; t++) { const x = R.range(-w1 / 2 + 24, w1 / 2 - 24), z = R.range(-196, -126); if (abs(x - lane) < 26 || A.items.some((q) => hypot(q.x - x, q.z - z) < 15)) continue; G.put(A, 'picnic', x, z, [3.1, 2.7], { rot: R.range(-0.3, 0.3) }); i++; }
    G.trees(A, 11, [...LEAF, 'spruce'], [{ x0: lane - 24, x1: lane + 24, z0: FRONT - 60, z1: 0 }]);
  }
  {                                                        // the playground, its fence round the sand, a court behind it
    const X = (d) => o * (d - w2 / 2), hw = R.range(24, 29), hd = R.range(20, 24), cx = G.dodge(P, 0, 3), cz = -36 - hd, pts = [[cx - hw, cz + hd], [cx + hw, cz + hd], [cx + hw, cz - hd], [cx - hw, cz - hd]], bx = X(24), cw = 23, courtX = X(w2 - 34), hz = -178;
    const court = { x0: courtX - cw, x1: courtX + cw, z0: -164, z1: -122, mat: 'asphalt' };
    P.house = building(R, { vols: [[bx - 8, bx + 8, hz - 12, hz, 9]], skin: A.house.sid, door: [bx, hz], drive: { x0: cx - 1.7, x1: cx + 1.7, z0: cz + hd - 7, mat: 'concrete', walk: true }, pads: [{ x0: cx - hw + 7, x1: cx + hw - 7, z0: cz - hd + 7, z1: cz + hd - 7, mat: 'sand' }, court, { x0: min(X(w2), bx - 3), x1: max(X(w2), bx + 3), z0: -113, z1: -107, mat: 'concrete' }, { x0: bx - 3, x1: bx + 3, z0: hz, z1: -113, mat: 'concrete' }] });
    P.plan = { shape: 'playground', pts, closed: true, gates: [{ side: 0, at: hw, width: 4 }], house: false, inside: [cx, cz + hd - 4], start: [cx + (cx > 0 ? -1 : 1) * (hw + 11), cz + hd + 4], ring: null, line: { cw: abs(cx) + hw, front: cz + hd, back: cz - hd }, where: 'round the playground in the park', gate: 'walk gate at the path', corners: 4, looks: [['ground', [cx + 34, 8, cz + hd + 16], [cx, 3, cz]], ['court', [courtX - o * 40, 7, -108], [courtX, 3, -145]]] };
    G.old(P, 'iron', [X(w2), FRONT], [X(IN), FRONT], [X(IN), back], [X(w2), back]); { const f = P.fences[0], s = f.a[0] < f.b[0] ? 1 : -1; P.fences.splice(0, 1, { ...f, b: [cx - s * 5, FRONT] }, { ...f, a: [cx + s * 5, FRONT] }); }      // the way in from the sidewalk
    P.curb = max(-w2 / 2 + 30, min(w2 / 2 - 70, cx - 6)); const f = R.pick([1, -1]);
    G.put(P, 'playset', cx - f * (hw - 15), cz + 1, [5.5, 4.5], { rot: 0, col: R.pick(['#c2442f', '#2f6d8c', '#3f7a4f']) }); G.put(P, 'swingset', cx + f * (hw - 16.5), cz - 3, [7, 1.2]); G.put(P, 'bouncer', cx + f * 3, cz + hd - 12, [1.4], { col: R.pick(['#d39a2b', '#5a9bd4', '#c2442f']) });
    G.put(P, 'hoop', courtX, court.z0 - 1, [0.5]); G.put(P, 'bench', cx - 12, cz + hd + 9, [2.9, 1], { rot: PI }); G.put(P, 'bench', courtX - o * (cw + 4), -140, [2.9, 1], { rot: o > 0 ? PI / 2 : -PI / 2 }); G.put(P, 'bikerack', bx + 9, -118, [3, 1]); G.put(P, 'trashcan', cx + 7, cz + hd + 8, [1.1]);
    G.trees(P, 7, LEAF, [{ x0: cx - hw - 6, x1: cx + hw + 6, z0: cz - hd - 6, z1: 0 }]);
    P.play = [{ ...G.box(P, court.x0 + 3, court.x1 - 3, court.z0 + 4, court.z1 - 3), n: 4, role: 'kid' }]; A.play = P.play;
  }
}

// ── The school: classrooms, a parking lot and a yard behind on the bigger lot, the gym with a corner under repair on the other ──
function school(S, dim, B) {
  const G = ground(S, dim, B, 'school'), { R, side, L0, L1, deep } = G, back = -(deep - 4), w1 = round(max(230, min(300, G.wide * 0.6))), o = R.pick([1, -1]), east = (side > 0 ? -1 : 1) * o > 0, skin = R.pick(BRICK), CARS = ['sedan', 'suv', 'suv', 'pickup', 'van', 'sedan'], COL = ['#7d1f1f', '#24405e', '#e9e9e4', '#3f5a48', '#8d9296', '#1f2226'];
  const A = G.lot(east ? L1 - w1 : L0, east ? L1 : L0 + w1, 's1'), Q = G.lot(east ? L0 : L0 + w1, east ? L1 - w1 : L1, 's2'), w2 = Q.w, span = (X, a, b) => ({ x0: min(X(a), X(b)), x1: max(X(a), X(b)) });
  {                                                        // d: from the gym's side to the street corner. The building ends at e, the parking lot lies past it
    const X = (d) => o * (d - w1 / 2), e = w1 - 98, b0 = 20, F = -44, REAR = -98, LINE = -93, OUT = 54, GATE = 20, gd = 36, left = round(R.range(48, 66)), far = LINE - round(R.range(54, 66)), ed = b0 + (e - b0) * 0.38;
    const pts = [[X(e + 0.5), LINE], [X(e + OUT), LINE], [X(e + OUT), far], [X(left), far], [X(left), REAR - 0.5]], lane = G.dodge(A, X(e + 44), 11), lot = { ...span(X, e + 14, e + 78), z0: -84, z1: -30, mat: 'asphalt' };
    const win = []; for (let d = b0 + 9; d < e - 6; d += 12) { if (abs(d - ed) > 23) win.push({ face: 'f', x: X(d), z: F, y: 3.4, w: 8, h: 6, lit: R.next() }); if (abs(d - left) > 7) win.push({ face: 'b', x: X(d), z: REAR, y: 3.4, w: 8, h: 6, lit: R.next() }); } for (const z of [-56, -70]) win.push({ face: o > 0 ? 'r' : 'l', x: X(e), z, y: 3.4, w: 8, h: 6, lit: R.next() }, { face: o > 0 ? 'l' : 'r', x: X(b0), z, y: 3.4, w: 8, h: 6, lit: R.next() });
    A.house = { ...building(R, { vols: [[X(b0), X(e), REAR, F, 14], [X(ed) - 17, X(ed) + 17, F, F + 10, 17.5]], skin, door: [X(ed), F + 10], windows: win, drive: { x0: lane - 11, x1: lane + 11, z0: -30, mat: 'asphalt' }, sign: { x: X(ed), y: 13.4, z: F + 10.3, w: 24, h: 2.2, text: 'TOWN SCHOOL' },
      pads: [lot, { x0: X(ed) - 5, x1: X(ed) + 5, z0: F + 10, z1: 0, mat: 'concrete' }, { ...span(X, e + gd - 7, e + gd + 7), z0: LINE - 8, z1: -84, mat: 'asphalt' }, { ...span(X, left + 9, e + OUT - 9), z0: far + 9, z1: LINE - 8, mat: 'asphalt' }] }), wide: 3.2 };
    G.mouth(A, lane - 11, lane + 11);
    A.plan = { shape: 'school', pts, closed: false, gates: [{ side: 0, at: gd - 0.5, width: GATE }], house: true, inside: [X(e + 20), far + 24], start: [X(e + gd), LINE - 14], ring: null, line: { cw: max(abs(X(e + OUT)), abs(X(left))), front: LINE, back: far }, where: 'round the school yard', gate: `${GATE} ft double drive gate from the parking lot`, corners: 3,
      looks: [['yard', [X(e + OUT + 30), 12, far + 6], [X(left + 40), 3, LINE - 16]], ['parking', [X(e + 84), 9, -10], [X(e + 30), 3, -80]], ['field', [X(w1 / 2), 8, far + 12], [X(w1 / 2), 2, -205]]] };
    A.curb = o > 0 ? lane - 63 : lane + 26; const rowN = X(e + 23), rowF = X(e + 69), t = o > 0 ? PI / 2 : -PI / 2;
    for (const z of [-36, -45, -54]) if (R.chance(0.8)) G.put(A, 'car', rowN, z, [3.2, 8], { kind: R.pick(CARS), col: R.pick(COL), rot: R.chance(0.3) ? t : -t }); G.put(A, 'schoolbus', X(e + 72.5), -57, [4.2, 17.5], { rot: PI }); G.put(A, 'stalls', rowN, -45, null, { n: 5, rot: t });
    G.put(A, 'flag', X(ed) + 11, F + 18, [0.4]); for (const s of [-1, 1]) G.put(A, 'bench', X(ed) + s * 11.5, F + 13, [2.9, 1]); G.put(A, 'bikerack', X(b0 + 8), F + 8, [3, 1]); G.put(A, 'trashcan', X(ed) - 7.5, F + 22, [1.1]);
    const hx = X(left + 14); G.put(A, 'hoop', hx, far + 24, [0.5], { rot: o > 0 ? PI / 2 : -PI / 2 }); G.put(A, 'court', X(left + 9 + 24), far + 24, null, { rot: o > 0 ? PI / 2 : -PI / 2 });
    const gx = w1 / 2 - 34, field = [-gx + 14, gx - 14, -208, far - 17]; for (const s of [-1, 1]) G.put(A, 'goal', s * gx, -190, [1.8, 8.2], { rot: 0, s });
    G.old(A, 'chain', [X(w1 - 4), far - 10], [X(w1 - 4), back], [X(0), back]); A.play = [{ ...G.box(A, ...field), n: 5, role: 'kid' }, { ...G.box(A, field[0], field[1], field[3] - 5, field[3]), n: 1, role: 'watch' }];
    G.trees(A, 6, LEAF, [{ ...span(X, left - 6, e + OUT + 6), z0: far - 6, z1: REAR }, { x0: -gx - 4, x1: gx + 4, z0: -216, z1: far - 12 }, { ...span(X, e + 12, w1), z0: -92, z1: -20 }]);
  }
  {                                                        // the gym, its corner away from the classrooms behind scaffolds
    const X = (d) => o * (d - w2 / 2), g0 = w2 - 104, F = -54, REAR = -114, dx = g0 + 64, c = X(g0), win = []; for (let d = g0 + 48; d < w2 - 24; d += 11) if (abs(d - dx) > 7) win.push({ face: 'f', x: X(d), z: F, y: 13, w: 7, h: 4.5, lit: R.next() }); for (let d = g0 + 10; d < w2 - 24; d += 11) win.push({ face: 'b', x: X(d), z: REAR, y: 13, w: 7, h: 4.5, lit: R.next() });
    const pts = [[X(g0 + 36), F + 0.5], [X(g0 + 36), F + 24.5], [X(g0 - 24), F + 24.5], [X(g0 - 24), F - 36], [X(g0 - 0.5), F - 36]];
    Q.house = { ...building(R, { vols: [[X(g0), X(w2 - 20), REAR, F, 22]], skin, door: [X(dx), F], windows: win, drive: { x0: X(dx) - 5, x1: X(dx) + 5, z0: F, mat: 'concrete', walk: true }, sign: { x: X(dx), y: 18.4, z: F + 0.3, w: 12, h: 2.2, text: 'GYM' } }), wide: 3.2 };
    Q.plan = { shape: 'temp', pts, closed: false, gates: [{ side: 1, at: 30, width: 12 }], house: true, inside: [X(g0 - 12), F + 12], start: null, ring: null, line: { cw: max(abs(X(g0 - 24)), abs(X(g0 + 36))), front: F + 24.5, back: F - 36 }, where: 'round a corner of the school gym while it is repaired', gate: '12 ft gate on a wheel, chained and locked', corners: 3, looks: [['corner', [X(g0 - 48), 9, F + 50], [X(g0 + 6), 7, F - 6]]] };
    Q.curb = max(-w2 / 2 + 30, min(w2 / 2 - 70, X(g0 + 6) - 10)); G.put(Q, 'scaffold', X(g0 + 12), F + 3.2, [10, 2.4], { rot: 0 }); G.put(Q, 'scaffold', X(g0 - 3.2), F - 14, [10, 2.4], { rot: PI / 2 }); G.put(Q, 'bricks', X(g0 - 12), F - 26, [2, 2]); G.put(Q, 'bricks', X(g0 - 7), F + 8, [2, 2]);
    G.put(Q, 'bikerack', X(dx + 14), F + 7, [3, 1]); G.put(Q, 'bench', X(dx + 14), -20, [2.9, 1], { rot: PI }); G.put(Q, 'dumpster', X(g0 + 60), REAR - 8, [2.2, 3.9], { rot: PI / 2 });
    G.old(Q, 'chain', [X(w2), back], [X(4), back], [X(4), -104]); Q.play = A.play; G.trees(Q, 6, LEAF, [{ ...span(X, g0 - 32, g0 + 44), z0: F - 44, z1: 0 }]);
  }
}

// ── The ball diamond: home plate near one corner of the block, a foul line along the street and one towards the back; on the rest a gravel lot and a clubhouse ──
function diamond(S, dim, B) {
  const G = ground(S, dim, B, 'diamond'), { R, side, L0, L1 } = G, o = R.pick([1, -1]), east = (side > 0 ? -1 : 1) * o > 0, HD = 60, HZ = -44, wide = 142, OFF = 16, BASE = 50, far = round(R.range(120, 130)), cut = far - 68, skin = R.pick(BRICK);
  const Q = G.lot(east ? L0 : L1 - wide, east ? L0 + wide : L1, 'd2'), A = G.lot(east ? L0 + wide : L0, east ? L1 : L1 - wide, 'd1'), wA = A.w;
  // the field in feet from home plate: a along the street into the block, b towards the back. fq, fa: the same spot in lot feet of the lot with the plate and of the other one
  const xq = (d) => o * (d - wide / 2), xa = (d) => o * (d - wA / 2), fq = (a, b) => [xq(HD + a), HZ - b], fa = (a, b) => [xa(HD + a - wide), HZ - b], box = (f, a0, a1, b0, b1, m) => { const [p, q] = f(a0, b0), [r, s] = f(a1, b1); return { x0: min(p, r), x1: max(p, r), z0: min(q, s), z1: max(q, s), ...m }; }, field = fieldGround([[62, -OFF], [far, -OFF], [far, cut], [cut, far], [-OFF, far], [-OFF, 62]], BASE, OFF);
  {                                                        // home plate, the infield, the players' benches and the scorer's booth
    const pts = [fq(41.5, -OFF), fq(-4, -OFF), fq(-OFF, -4), fq(-OFF, 41.5)], roads = box(fq, 42, 60, -25, -15.5), backs = box(fq, -25, -15.5, 42, 60), cx = xq(17);
    Q.house = building(R, { vols: [[cx - 7, cx + 7, -90, -75, 10], [roads.x0, roads.x1, roads.z0, roads.z1, 8], [backs.x0, backs.x1, backs.z0, backs.z1, 8]], skin, door: [cx, -75], drive: { x0: cx - 2.5, x1: cx + 2.5, z0: -75, mat: 'concrete', walk: true },
      pads: field.clay.map((q) => area(q.map(([a, b]) => fq(a, b)), { mat: 'clay' })) }); Q.mow = field.mow.map((q) => area(q.map(([a, b]) => fq(a, b)), { k: 0.86 }));
    Q.house.vols[1].open = 'b'; Q.house.vols[2].open = o > 0 ? 'r' : 'l';
    // how high, and from where to where along each side (fence/model.js). Side 0 comes from the bench with the gate in it, 1 is right behind the plate, 2 goes to the other bench. Guesses, for him to check
    const wings = 17.5, tall = [{ side: 0, from: 28, to: 45.5, tiers: 2 }, { side: 1, from: 0, to: 17, tiers: 3 }, { side: 2, from: 0, to: wings, tiers: 2 }];
    Q.plan = { tall, shape: 'backstop', pts, closed: false, gates: [{ side: 0, at: 26, width: 4 }], house: false, inside: fq(4, 4), start: fq(26, -5), ring: [...pts, fq(-OFF, 100), fq(100, 100), fq(100, -OFF)], line: { cw: max(abs(xq(HD - OFF)), abs(xq(HD + 41.5))), front: HZ + OFF, back: HZ - 41.5 }, where: 'behind home plate at the ball diamond', gate: "walk gate by the players' bench", corners: 2, looks: [['plate', [xq(HD + 34), 9, HZ - 40], [xq(HD), 4, HZ]], ['bench', [xq(HD + 20), 6, HZ - 14], [xq(HD + 51), 3, HZ + 20]]] };
    for (const [x, z, t] of [[...fq(0, 0), 0], [...fq(BASE, 0), 1], [...fq(BASE, BASE), 1], [...fq(0, BASE), 1]]) G.put(Q, 'base', x, z, null, { home: !t }); G.put(Q, 'rubber', ...fq(BASE / 2, BASE / 2), null, { rot: -o * PI / 4 }); G.put(Q, 'chalk', ...fq(0, 0), null, { rot: 0, s: o, n: far - 1 });
    for (const [t, a, b, rot] of [['batter', 0, 0, -o * PI / 4], ['foulpole', far + 1.6, 0, 0], ['foulpole', 0, far + 1.6, 0], ['batrack', 51, -23.6, PI], ['batrack', -23.6, 51, o * PI / 2]]) { const [x, z] = fq(a, b); Q.items.push({ t, x, z, rot, r: 0.5 }); }
    G.put(Q, 'bleachers', ...fq(17, -29), [9, 4], { rot: PI }); G.put(Q, 'bleachers', ...fq(-26, 17), [9, 4], { rot: o * PI / 2 }); G.put(Q, 'trashcan', xq(HD - 20), -24, [1.1]);
    Q.curb = max(-wide / 2 + 30, min(wide / 2 - 70, xq(HD + 26) - 6)); G.trees(Q, 3, LEAF, [box(fq, -44, 90, -30, far + 12)]);
    Q.play = [{ ...G.box(Q, min(xq(HD + 12), xq(HD + 78)), max(xq(HD + 12), xq(HD + 78)), HZ - 78, HZ - 12), n: 7, role: 'kid' }, { ...G.box(Q, min(xq(HD + 30), xq(HD + 44)), max(xq(HD + 30), xq(HD + 44)), HZ - 44, HZ - 30), n: 1, role: 'watch' }];
  }
  {                                                        // the outfield, and past it the gravel lot, the clubhouse and a lawn
    const pts = [fa(60.5, -OFF), fa(far, -OFF), fa(far, cut), fa(cut, far), fa(-OFF, far), fa(-OFF, 60.5)], GATE = 12, gd = 33, free = HD + far - wide + 24, pc = free + 44, lane = G.dodge(A, xa(pc), 11), px = xa(pc), gx = fa(60.5 + gd, 0)[0];
    A.house = { ...building(R, { vols: [[px - 18, px + 18, -132, -108, 11]], skin, door: [px - 6, -108], drive: { x0: lane - 11, x1: lane + 11, z0: -30, mat: 'gravel' }, sign: { x: px + 6, y: 8.8, z: -107.7, w: 15, h: 1.6, text: 'BALL DIAMOND' }, windows: [{ face: 'f', x: px + 9, z: -108, y: 3.2, w: 6, h: 4, lit: R.next() }], pads: [{ x0: px - 30, x1: px + 30, z0: -86, z1: -30, mat: 'gravel' }, { x0: px - 18, x1: px + 18, z0: -108, z1: -100, mat: 'concrete' }, { x0: px - 9, x1: px - 3, z0: -100, z1: -86, mat: 'concrete' }] }) };
    G.mouth(A, lane - 11, lane + 11);
    A.plan = { shape: 'outfield', pts, closed: false, gates: [{ side: 0, at: gd, width: GATE }], house: false, inside: fa(90, 40), start: fa(60.5 + gd, -3), ring: [...pts, fa(-OFF, -4), fa(-4, -OFF)], line: { cw: max(abs(fa(-OFF, 0)[0]), abs(fa(far, 0)[0])), front: HZ + OFF, back: HZ - far }, where: 'along both sides and round the outfield of the ball diamond', gate: `${GATE} ft double drive gate for the mower`, corners: 4, looks: [['air', fa(58, -95).toSpliced(1, 0, 105), fa(62, 48).toSpliced(1, 0, 0)], ['field', fa(far + 40, -30).toSpliced(1, 0, 16), fa(50, 60).toSpliced(1, 0, 0)], ['club', [px + 34, 7, -52], [px, 4, -108]]] };
    A.curb = max(-wA / 2 + 30, min(wA / 2 - 70, gx - 8)); G.put(A, 'scoreboard', ...fa(cut + 58, cut + 58), [8.6, 0.8], { rot: -o * PI / 4 });
    for (const z of [-38, -47, -56]) for (const s of [-1, 1]) if (R.chance(0.6)) G.put(A, 'car', px + s * 21, z, [3.2, 8], { kind: R.pick(['sedan', 'suv', 'pickup', 'van']), col: R.pick(['#7d1f1f', '#24405e', '#e9e9e4', '#3f5a48', '#8d9296']), rot: R.chance(0.5) ? PI / 2 : -PI / 2 });
    G.put(A, 'picnic', px + 26, -118, [3.1, 2.7]); G.put(A, 'picnic', px - 27, -122, [3.1, 2.7]); G.put(A, 'trashcan', px + 15, -103, [1.1]); G.put(A, 'bikerack', px - 13, -103, [3, 1]);
    A.play = Q.play; G.trees(A, 9, LEAF, [box(fa, -30, far + 6, -30, far + 8), box(fa, cut + 44, cut + 72, cut + 44, cut + 72)]);
  }
}

const KINDS = [park, school, diamond];
export function layPlaces(S, dim) {
  const xs = S.town.xs, free = S.blocks.filter((b) => b.inner && !b.country && b.u1 < xs[2] && (b.v0 === dim.road || b.v1 === -dim.road)).sort((a, b) => a.u0 - b.u0 || a.v0 - b.v0), order = stream(S.seed, 'places').shuffle(free);
  KINDS.forEach((make, i) => { if (order[i]) make(S, dim, order[i]); });
}

/** Rented panels: nothing to choose (gen/temp.js). */
function tempPlace(lot, P) {
  const at = ([x, z]) => lotToWorld(lot, x, z), points = P.pts.map(at), spec = specFor({ height: 6, kind: 'temp' }); let feet = 0; for (let i = 1; i < points.length; i++) feet += hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  const panels = makeFence({ points, gates: P.gates, closed: P.closed, spec }).bays.filter((b) => !b.gate).length;
  return { shape: P.shape, what: P.where, points, lot: P.pts, closed: P.closed, pads: [], gates: P.gates, gaps: [], spec, house: P.house, inside: at(P.inside), start: null, words: tempWords({ spec, feet, panels, what: P.where, gate: P.gate }), feet, par: round(1.9 * feet + 14 * P.corners + 22 * P.gates.length + 25), things: [], fences: [], colour: spec.colour, weight: spec.weight, key: { shape: P.shape, height: spec.height, colour: spec.colour, gate: P.gate } };
}
export function placeProject(S, seed, want = {}, k = 0) {
  if (S.customer.slope) return slopeProject(S, seed, want, k);
  const lot = S.customer, P = lot.plan, up = !!P.tall && (want.shape === 'tallstop' || (!want.shape && !want.height && !want.posts && stream(seed, `tallstop/${k}`).next() < 0.5)),      /* Quick Build: one or the other. Career says which (play/career.js callOf) */ A = ASKS[up ? 'tallstop' : P.shape]; if (want.old || (want.shape && want.shape !== P.shape && !up) || (want.kind && want.kind !== (A.kind || 'chain'))) return null;
  if (A.kind === 'temp') return tempPlace(lot, P);
  const R = stream(seed, k ? `at place/${k}` : 'at place'), at = ([x, z]) => lotToWorld(lot, x, z), n = P.pts.length, points = P.pts.map(at), h = R.pick(A.heights), black = R.next() < A.black, heavy = R.next() < (A.heavy || 0.4);
  const spec = specFor({ height: want.height || h, colour: want.colour === 'galvanized' ? 'galv' : want.colour || (black ? 'black' : 'galv'), weight: want.weight || (heavy ? 'heavy' : 'light') }); if (up) Object.assign(spec, { height: 8, tall: P.tall, meshIn: true });
  let feet = 0; for (let i = 0; i < (P.closed ? n : n - 1); i++) feet += hypot(points[(i + 1) % n][0] - points[i][0], points[(i + 1) % n][1] - points[i][1]);
  // driven posts, as on any other chain link (gen/project.js)
  const asked = ['driven', 'all', 'machine'].includes(want.posts), D = stream(seed, k ? `at place driven/${k}` : 'at place driven'), yes = D.next() < DRIVEN.chain, all = D.next() < DRIVEN.every;
  if (!up && want.posts !== 'set' && (asked || yes)) { const m = makeFence({ points, gates: P.gates, closed: P.closed, spec: { ...spec, driven: true } }).posts.filter((p) => p.driven).length; if (m >= (asked ? 1 : DRIVEN.least)) spec.driven = asked ? (want.posts === 'driven' ? true : want.posts) : all ? 'all' : true; }
  const high = up ? max(...P.tall.map((t) => t.tiers)) * 8 : 0, more = up ? P.tall.reduce((a, t) => a + (t.to - t.from) * (t.tiers - 1), 0) : 0, shape = up ? 'tallstop' : P.shape;      // more: feet of fence that hang over the first height
  const par = round(2.35 * feet + 14 * P.corners + 22 * P.gates.length + 25 + (up ? 4 * more + 240 : 0));
  return { shape, ...(up ? { tall: high, more: round(more) } : null), points, lot: P.pts, closed: P.closed, pads: [], gates: P.gates, gaps: [], spec, house: P.house, inside: at(P.inside), start: P.start ? at(P.start) : null, words: up ? `A tall backstop: ${round(feet)} ft of ${spec.colour === 'black' ? 'black ' : ''}chain link, ${high} ft high behind home plate, down to 8 ft at the benches, ${P.gate}` : `${round(feet)} ft of ${spec.height} ft ${spec.colour === 'black' ? 'black ' : ''}chain link${drivenWords(spec)}, ${P.where}, ${P.gate}`, feet, par, things: [], fences: [], colour: spec.colour, weight: spec.weight, key: { shape, height: up ? high : spec.height, colour: spec.colour, gate: P.gate } };
}
/** The level a company has reached before a place with this shape rings. */
export const lvlOf = (shape) => ASKS[shape]?.lvl || 0;

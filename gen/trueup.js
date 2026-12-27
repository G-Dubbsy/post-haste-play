// gen/trueup.js: what you bump into gets the shape of what is drawn.
//
// gen/street.js finishSolids keeps rough boxes, because the Projects are worked out with them (where a fence may go, by the seed): those stay as they are, in S.planned.
//   trueUp(S)              once, when the street is ready and before the collider is made (play/main.js). S.solids: the same things in the same order at their drawn size,
//                          and what had none at all at the end: chimneys, open gates, posts under a roof, the legs of a swing
//   asPlanned(S, fn)       run something that works out a Project with the rough ones again (play/town.js projectAt)
//   shapesOf(it)           one thing: [the shape of its own solid, ...the rest], in its own frame (x to the right, z towards its front)
//
// A shape: { x, z, hx, hz } or { x, z, r }, and top.   up: he can stand on it (actors/leap.js).   rail: he climbs over it on his way up.
// pass: people and dogs of the town walk as if it was not there (life/town.js).   cam: only the camera stops at it, from `low` up (a roof).
// No three.js. The same on every computer.
import { lotToWorld } from './lot.js';
import { sortSolids } from './solids.js';
const { sin, cos, abs, max, round, PI } = Math;
const box = (x0, x1, z0, z1, top = 9, o = null) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, top, ...o }), disc = (x, z, r, top = 9, o = null) => ({ x, z, r, top, ...o });
const CAR = { sedan: [3.35, 7.9], hatch: [3.25, 6.9], suv: [3.5, 7.9], van: [3.55, 8.5], pickup: [3.6, 9.6] }, TRUNK = { maple: 0.85, oak: 1.05, birch: 0.45, small: 0.35 };
const pair = (x, z0, z1, h = 0.3, top = 8) => [-x, x].map((q) => box(q - h, q + h, z0, z1, top));
/** By the name of the thing. null: its own solid is right as it is. */
const SHAPE = {
  car: (it) => { const [a, b] = CAR[it.kind] || [3.4, 8]; return [box(-a, a, -b, b, 5.5)]; },
  boat: () => [box(-2.9, 2.9, -3.4, 9, 5.5), box(-2, 2, -7.2, -3.4, 5.5), box(-0.95, 0.95, -11.3, -7.2, 5)],
  tractor: () => [box(-3.8, 3.8, 0, 5.8), box(-3.1, 3.1, -7, 0, 6)],
  loaderbig: () => [box(-4.2, 4.2, -6.8, 7.6), box(-3.1, 3.1, 7.6, 10.6), box(-2.1, 2.1, -10.6, -6.8, 6), box(-4.6, 4.6, -12.6, -10.6, 4)],
  container: () => [box(-10.2, 10.2, -4.2, 4.2)],
  heap: (it) => { const k = it.s || 1; return [disc(0, 0, 11 * k - 2.1, 7.5 * k)]; },
  tank: (it) => { const r = it.solid[0]; return [disc(0, 0, r + 0.2, 20), box(r, r + 7, -0.4, 0.4, 2)]; },
  silo: () => [disc(0, 0, 7.6, 30), box(-1.3, 1.3, 6.8, 9, 30)],
  roundPool: () => [disc(0, 0, 9.4, 4.1), box(-0.95, 0.95, 9, 10.8, 5.6)],
  swings: () => [box(2.4, 6.4, -1.6, 1.6, 5), ...pair(7, -3.4, 3.4), box(3.5, 5.5, 1.6, 6.8, 4.5), box(-4.95, -3.05, -0.2, 1, 5), box(-0.95, 0.95, -0.75, 0.45, 5)],
  swingset: () => [...pair(6.55, -2.7, 2.7), ...[[-4.6, 0.4], [-1.6, -0.2], [1.6, 0.1], [4.6, -0.3]].map(([x, z]) => box(x - 0.85, x + 0.85, z - 0.45, z + 0.45, 5))],
  playset: () => [box(-4.8, 5.3, -1.9, 1.9, 11), box(-3.95, -1.85, 1.9, 4.2, 4.5)],
  bouncer: () => [box(-0.5, 0.5, -1.2, 1.9, 3.4)],
  bikerack: () => [box(-2.75, 2.75, -0.7, 0.7, 2.7)],
  scoreboard: () => [box(-6.35, -5.65, -0.35, 0.35, 15), box(5.65, 6.35, -0.35, 0.35, 15)],
  scaffold: () => [box(-9.8, 9.8, -2.15, 2.15, 17)],
  bleachers: () => [box(-8.9, 8.9, -3.75, 3.2, 8)],
  hoop: () => [disc(0, 0, 0.32, 10)],
  goal: (it) => { const s = -(it.s || 1); return [box(s < 0 ? 0.6 : -2.4, s < 0 ? 2.4 : -0.6, -8.2, 8.2, 5), disc(0, -8, 0.2, 7), disc(0, 8, 0.2, 7)]; },
  soccer: () => [box(-7.15, 7.15, -2.5, -0.6, 5), disc(-7, 0, 0.2, 6), disc(7, 0, 0.2, 6)],
  gazebo: () => { const P = [], a = PI / 4, L = 6.3 * sin(PI / 8), D = 6.3 * cos(PI / 8); for (let i = 0; i < 8; i++) { P.push(disc(cos(i * a) * 6.3, sin(i * a) * 6.3, 0.26, 8.2)); if (i !== 1) { const m = (i + 0.5) * a; P.push({ x: cos(m) * D, z: sin(m) * D, hx: L, hz: 0.14, turn: -(m + PI / 2), top: 3.8, rail: 1 }); } } return [disc(0, 0, 6.75, 0.8, { up: 1 }), ...P, disc(0, 0, 7.4, 12, { cam: 1, low: 7.8 })]; },
  firepit: (it) => [disc(0, 0, 2, 1.4), ...[0, 1, 2, 3, 4].map((i) => { const a = i / 5 * PI * 2 + (it.r || 0); return disc(sin(a) * 5, cos(a) * 5, 1.1, 2.8); })],
};
/** How high they are drawn, feet. The rough boxes are all 8 or 9. He can't jump over any that he could not before (actors/leap.js reads tall). */
const HIGH = { ac: 3, bale: 4.7, bench: 3.1, birdbath: 2.6, boxtruck: 13, bricks: 3.2, composter: 3, doghouse: 3.7, driveshed: 21, drums: 2.9, dumpster: 4.5, mailbox: 4.7, picnic: 2.6, piperack: 6.6, pool: 1, rainbarrel: 3.2, rig: 13, schoolbus: 9.9, tanker: 13, trampoline: 3, trashcan: 3.1, trough: 3, woodpile: 3.8 };
/** What never had a solid of its own. */
const BARE = {
  clothesline: () => [disc(-9, 0, 0.2, 6.8), disc(9, 0, 0.2, 6.8)],
  foulpole: () => [disc(0, 0, 0.2, 18)],
  batrack: () => [box(-7.7, -5.7, -0.6, 0.6, 2.3), box(-4.4, 0.4, -0.75, 0.15, 4), box(3.6, 7.4, -0.4, 0.3, 3)],
  slidegate: (it) => { const w = it.w, o = it.dir * (w - 2); return [box(o - w / 2, o + w / 2, -0.15, 0.15, 7, { tag: 'fence', tall: 7, pass: 1 }), ...[-1, 1].map((s) => box(s * w / 2 - 0.2, s * w / 2 + 0.2, -0.3, 1, 8))]; },
};
export const shapesOf = (it) => (it.solid ? SHAPE[it.t]?.(it) : BARE[it.t]?.(it)) || null;

/** The steps up to a porch or a deck: every one too high to walk over. dir: 1 out the front of the house, -1 out the back. */
const steps = (x, z, y, n, w, deep, dir, o) => { const L = []; for (let i = 1; i <= n; i++) { const h = y * (1 - i / (n + 1)); if (h >= 0.6) L.push(dir > 0 ? box(x - w, x + w, z, z + i * deep, h, o) : box(x - w, x + w, z - i * deep, z, h, o)); } return L; };
function porch(H) {
  const P = H.porch, y = P.y, o = { tag: 'porch' }, up = { ...o, up: 1 }; if (P.kind === 'none') return [box(P.x0, P.x1, P.z0, P.z1, 0, o)];
  const L = [box(P.x0, P.x1, P.z0, P.z1, y, up), ...steps(P.stair, P.z1, y, max(1, round(y / 0.62)), 2.2, 1, 1, up)]; if (P.kind === 'stoop') return L;
  const top = y + P.roofH; L.push(box(P.x0 - 0.5, P.x1 + 0.5, P.z0, P.kind === 'hood' ? P.z0 + 3.9 : P.z1 + 0.5, top + 2, { ...o, cam: 1, low: top - 0.9 })); if (P.kind === 'hood') return L;
  const k = max(2, round((P.x1 - P.x0) / 8.5) + 1), xs = [], z = P.z1 - 0.5, r = P.posts === 'tapered' ? 0.7 : 0.34; for (let i = 0; i < k; i++) xs.push(P.x0 + 0.5 + (P.x1 - P.x0 - 1) * i / (k - 1));
  for (const x of xs) L.push(box(x - r, x + r, z - r, z + r, top, o)); if (P.rail) for (let i = 0; i < k - 1; i++) if (!(P.stair > xs[i] && P.stair < xs[i + 1])) L.push(box(xs[i], xs[i + 1], z - 0.14, z + 0.14, y + 3.1, { ...o, rail: 1 }));
  return L;
}
function deck(D) {
  const y = D.y, up = { tag: 'deck', up: 1 }, L = steps(D.stair, D.z0, y, max(1, round(y / 0.65)), 2, 0.95, -1, up), r = { tag: 'part', rail: 1 }, a = D.x0 + 0.15, b = D.x1 - 0.15; if (!D.rail) return L;
  for (const [p, q] of [[a, D.stair - 2.2], [D.stair + 2.2, b]]) if (q - p > 1) L.push(box(p, q, D.z0, D.z0 + 0.34, y + 3.2, r)); else L.push(box(p - 0.17, p + 0.17, D.z0, D.z0 + 0.34, y + 3.4, r));
  for (const x of [a, b]) L.push(box(x - 0.15, x + 0.15, D.z0, D.z1, y + 3.2, r)); return L;
}
/** An open shelter (the players' bench at the ball diamond): three walls, the seat, the rail in front with the way in at its right, and a roof for the camera. */
function shelter(v) {
  const side = v.open !== 'b', w = (side ? v.z1 - v.z0 : v.x1 - v.x0) / 2, d = (side ? v.x1 - v.x0 : v.z1 - v.z0) / 2, turn = { b: PI, r: PI / 2, l: -PI / 2 }[v.open] || 0;
  return { x: (v.x0 + v.x1) / 2, z: (v.z0 + v.z1) / 2, turn, parts: [box(-w, w, -d, -d + 0.6, 8, { tag: 'house' }), box(-w, -w + 0.6, -d + 0.6, d, 8, { tag: 'house' }), box(w - 0.6, w, -d + 0.6, d, 8, { tag: 'house' }), box(-w + 1.4, w - 1.4, -d + 1.6, -d + 3.2, 1.6), box(-w + 0.6, w - 4, d - 0.4, d - 0.15, 3.3), box(-w - 0.3, w + 0.3, -d - 0.3, d + 0.6, 9, { cam: 1, low: 7.4, tag: 'house' })] };
}
/** The rest of a building: a chimney up its wall, the cushions and yellow posts at the big doors, the posts under a canopy. */
function walls(H) {
  const L = [], c = H.chimney; if (c && !c.y0) L.push(box(c.x - c.w / 2, c.x + c.w / 2, c.z - c.d / 2, c.z + c.d / 2, 30, { tag: 'house' }));
  if (H.layout === 'unit') { for (const k of H.docks || []) { L.push(box(k.x - 5.7, k.x + 5.7, k.z, k.z + 0.9, 15)); for (const s of [-1, 1]) L.push(disc(k.x + s * 5.9, k.z + 1.72, 0.2, 3.4)); } for (const g of H.gdoors || []) for (const s of [-1, 1]) L.push(disc(g.x + s * (g.w / 2 + 1), g.z + 1.6, 0.32, 3.4)); }
  if (H.layout === 'place' && H.wide) for (const s of [-1, 1]) L.push(disc(H.door.x + s * (H.wide + 0.8), H.door.z + 6.4, 0.22, 7.8));
  return L;
}

export function trueUp(S) {
  if (S.planned) return S; S.planned = { solids: S.solids, squares: S.squares };
  const near = (x, z) => `${round(x * 4)},${round(z * 4)}`, all = S.solids.map((o) => ({ ...o })), more = [], find = new Map(); all.forEach((o) => { const k = `${o.tag} ${near(o.x, o.z)}`; if (!find.has(k)) find.set(k, o); });
  const seek = (tag, x, z) => { for (const [a, b] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) { const o = find.get(`${tag} ${near(x + a, z + b)}`); if (o && abs(o.x - x) < 0.2 && abs(o.z - z) < 0.2) return o; } return null; };
  /** A shape of a thing standing at x, z and turned by rot, out in the world. */
  const world = (p, x, z, rot) => { const c = cos(rot), s = sin(rot), { turn = 0, ...q } = p; q.x = x + p.x * c + p.z * s; q.z = z - p.x * s + p.z * c; if (p.r === undefined) q.rot = rot + turn; return q; };
  const fit = (o, q) => { if (q.r === undefined) delete o.r; else { delete o.hx; delete o.hz; delete o.rot; } Object.assign(o, q); }, add = (p, x, z, rot, tag = 'part') => { const q = world(p, x, z, rot); q.tag ??= tag; more.push(q); return q; };
  const items = (list, X, Z, R, lot) => { for (const it of list) { const L = shapesOf(it); if (!L) continue; const [x, z] = lot ? lotToWorld(lot, it.x, it.z) : [X + it.x, Z + it.z], rot = R + (it.rot || 0); let i = 0; if (it.solid) { const o = seek(it.t, x, z); if (!o) continue; fit(o, world(L[0], x, z, rot)); i = 1; } for (; i < L.length; i++) add(L[i], x, z, rot); } };
  const leaves = (list, x, z, rot) => { for (const f of list || []) if (f.gate) { const [gx, gz, sd] = f.gate, a = 1.9 * sd, h = f.kind === 'wood' ? 5.8 : 4; add({ x: gx + sd * 0.4 + cos(a) * 1.9, z: gz - sin(a) * 1.9, hx: 1.9, hz: 0.1, turn: a, top: h, tall: h, tag: 'oldgate', pass: 1 }, x, z, rot); } };
  for (const lot of S.lots) {
    if (!lot.near) continue; const H = lot.house;
    for (const v of H.vols) if (v.open && H.layout === 'place') { const B = shelter(v), [x, z] = lotToWorld(lot, B.x, B.z), o = seek('house', x, z); if (!o) continue; fit(o, world(B.parts[0], x, z, lot.rot + B.turn)); for (const p of B.parts.slice(1)) add(p, x, z, lot.rot + B.turn); }
    for (const p of walls(H)) add(p, lot.x, lot.z, lot.rot);
    if (!lot.field) { const P = H.porch, [x, z] = lotToWorld(lot, (P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2), o = seek('porch', x, z); if (o) porch(H).forEach((p, i) => (i ? add(p, lot.x, lot.z, lot.rot) : fit(o, world(p, lot.x, lot.z, lot.rot)))); }
    if (H.deck && H.deck.y > 0.6) { const D = H.deck, [x, z] = lotToWorld(lot, (D.x0 + D.x1) / 2, (D.z0 + D.z1) / 2), o = seek('deck', x, z); if (o) { o.up = 1; for (const p of deck(D)) add(p, lot.x, lot.z, lot.rot); } }
    items(lot.items, 0, 0, lot.rot, lot); leaves(lot.fences, lot.x, lot.z, lot.rot);
  }
  for (const q of S.plots) items(q.items, q.x, q.z, 0, null);
  for (const c of S.cars) { const o = seek('car', c.u, c.v), [a, b] = CAR[c.kind] || [3.4, 8]; if (o) { o.hx = a; o.hz = b; } }
  for (const t of S.trees) { const o = t.near && seek('tree', t.x, t.z), k = TRUNK[t.kind]; if (o && k) o.r = max(0.4, k * t.s); }
  for (const o of all) if (HIGH[o.tag]) { if (o.tag !== 'trampoline' && o.tag !== 'pool') o.tall ??= o.top >= 5.4 ? 20 : o.top; o.top = HIGH[o.tag]; }
  S.solids = [...all, ...more, ...(S.later || [])]; sortSolids(S); return S;
}
/** Working out a Project looks at the rough boxes, so the same seed gives the same Project before and after. */
export function asPlanned(S, fn) { if (!S.planned) return fn(); const { solids, squares, planned } = S; S.solids = planned.solids; S.squares = planned.squares; S.planned = null; try { return fn(); } finally { S.solids = solids; S.squares = squares; S.planned = planned; } }

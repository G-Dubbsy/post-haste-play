// gen/field.js: the farmer's field at the far end of the main street, in place of one whole block. Plain data, no three.js.
//
//   fieldLot(S, seed, blocks, dim)   the lot itself (key 'f1'), before anything else in town is known
//   sowField(S, lot, dim)            later, when the town is made: the old lots of that block go, the field comes, and S.field:
//     S.field = { lot, work: [[x, z]...] the field to fence, inside the old fences, paddock: [[x, z]...] where the cows are,
//                 gap: { x, z, w, nx, nz } the hole in the old fence between them (n points into the work field), home: [x, z] deep in
//                 the paddock, trough: [x, z] }
//   fieldParts(lot, size)            the same field cut into pieces for the drawing: [{ x, z, part }]
// Its own random stream, so nothing else in a town changes.
// Lot feet as everywhere: x across, z = 0 at the sidewalk and negative going back. More on lot.plan, in "d" feet:
// d runs from the old fence at the barn end towards the paddock, X(d) turns it into lot feet.
import { stream } from './rand.js';
import { lotToWorld } from './lot.js';

const { abs, max, min, hypot, round, ceil, PI } = Math;
export const EDGE = 1.5;                        // how far inside the lot the old fence stands
const BARN = { w: 34, d: 46, h: 13 };

export function fieldLot(S, seed, dim) {
  const R = stream(seed, 'field'), cols = S.inner.xs.length - 1, right = R.chance(0.5), side = R.pick([1, -1]), x0 = S.inner.xs[right ? cols - 1 : 0], x1 = S.inner.xs[right ? cols : 1];
  const block = S.blocks.find((b) => b.inner && b.u0 === x0 + dim.road && b.u1 === x1 - dim.road && (side > 0 ? b.v0 === dim.road : b.v1 === -dim.road)), w = x1 - x0 - 2 * dim.walk1, u = (x0 + x1) / 2, v = side * dim.walk1;
  const lot = { u, v, w, depth: dim.pitch - 2 * dim.walk1, side, row: block.row, col: block.col, i: 0, core: false, first: false, inner: true, near: true, onMain: true, corner: true, field: true, customer: true, key: 'f1', detail: 0 };
  const p = S.land.place(u, v); lot.x = p.x; lot.z = p.z; lot.y = p.y; lot.rot = p.rot + (side > 0 ? PI : 0); lot.num = 210 + (seed % 89) * 2 + (side > 0 ? 1 : 0);
  // The barn is at the end by the edge of town or the end by the houses, the paddock at the other.
  const o = R.pick([1, -1]), hw = w / 2, share = R.range(0.35, w < 430 ? 0.36 : 0.4), all = w - 2 * EDGE, wide = round(all * (1 - share)), X = (d) => o * (hw - EDGE - d), line = -R.range(14, 18), back = -(lot.depth - EDGE);
  const lane = R.range(66, max(66.5, min(88, wide - 13 - 139)));
  lot.plan = { o, wide, all, line, back, lane, X }; lot.items = []; lot.fences = []; lot.beds = [];
  lot.lawn = { tint: R.range(-0.02, 0.05), dry: 1, stripes: -1 }; lot.old = R.range(0.2, 0.8);
  lot.house = barn(R, lot); lot.curb = o > 0 ? X(lane) - 50 : X(lane) + 24;
  return lot;
}
/** The barn, as a house record: only what the rest of the town asks a house for. No porch, no windows, nobody home. */
function barn(R, lot) {
  const { X, lane } = lot.plan, a = X(lane - 11), b = X(lane - 11 - BARN.w), x0 = min(a, b), x1 = max(a, b), z1 = -64, z0 = z1 - BARN.d, red = R.chance(0.6), cx = (x0 + x1) / 2, l0 = X(lane) - 6, l1 = X(lane) + 6;
  const sid = ['batten', red ? R.pick(['#7e2f26', '#8a3a2c']) : R.pick(['#8b8176', '#94897a'])], main = { x0, x1, z0, z1, y: 0, h: BARN.h, roof: { type: 'barn' }, skin: sid };
  return { layout: 'barn', red, sid, trim: red ? '#e6e0d2' : '#756b60', roofCol: R.pick(['#8d9296', '#7b6f66', '#6b5a50']), vols: [main], main, dormers: [], windows: [], gdoors: [], lamps: [], chimney: null, deck: null, detGarage: null, x0, x1, front: z1, back: z0, rear: z0, side: lot.plan.o,
    door: { x: cx, z: z1, y: 0 }, porch: { kind: 'none', x0: cx, x1: cx, z0: z1, z1, y: 0, stair: cx },
    drive: { x0: l0, x1: l1, z0: z0 - 8, mat: 'gravel' }, pads: [{ x0: min(x0 + 3, l0), x1: max(x1 - 3, l1), z0: z1, z1: z1 + 17, mat: 'gravel' }] };
}

export function sowField(S, lot, dim) {
  const R = stream(S.seed, 'field/on it'), P = lot.plan, { X, wide, all, line, back } = P, block = S.blocks.find((b) => b.row === lot.row && b.col === lot.col), H = lot.house;
  const v1 = lot.v + lot.side * lot.depth, on = (x, z, m = 2) => abs(x - lot.u) < lot.w / 2 + m && z > min(lot.v, v1) - m && z < max(lot.v, v1) + m, at = (d, z) => lotToWorld(lot, X(d), z);
  // ── What was here ──
  const gone = new Set(block.lots); S.lots = S.lots.filter((l) => !gone.has(l)); S.lots.push(lot); block.lots = [lot];
  S.bushes = S.bushes.filter((t) => !on(t.x, t.z)); S.trees = S.trees.filter((t) => !on(t.x, t.z));
  // the lane keeps clear of the poles along the street: nudge it, and the barn with it, a few feet
  const poles = S.poles.filter((p) => p.v * lot.side > 0), clash = (d) => { const [x] = at(d, 0); return poles.some((p) => x > p.u - 10 && x < p.u + 12.5); };
  if (clash(P.lane)) for (const k of [3, -3, 6, -6, 9, -9, 12, -12, 15, -15, 18, 21]) { const d = P.lane + k; if (d < 66 || d > wide - 152 + 2 || clash(d)) continue; const by = X(d) - X(P.lane); P.lane = d; for (const q of [H.main, H, ...H.pads, H.drive, H.porch]) { q.x0 += by; q.x1 += by; } H.door.x += by; H.porch.stair += by; lot.curb += by; break; }
  const [lx] = at(P.lane, 0); S.trees = S.trees.filter((t) => !(abs(t.x - lx) < 14 && abs(t.z - lot.side * 18.1) < 2)); S.cars = S.cars.filter((c) => !(abs(c.v - lot.side * (dim.road - 3.7)) < 1 && abs(c.u - lx) < 18));
  block.spans = { a: [], b: [] }; block.spans[lot.side > 0 ? 'a' : 'b'].push([lx - 6, lx + 6, 'gravel']);
  // ── The old fence round it ── along the road only in front of the cows, and with a hole in the one between
  const rail = (d0, z0, d1, z1) => lot.fences.push({ kind: 'rail', a: [X(d0), z0], b: [X(d1), z1], age: lot.old }), gz = line - R.range(138, 162), GW = 10;
  P.gapZ = gz; rail(0, line, 0, back); rail(0, back, all, back); rail(all, back, all, line); rail(all, line, wide, line); rail(wide, line, wide, gz + GW / 2); rail(wide, gz - GW / 2, wide, back);
  // ── On it ──
  const put = (t, d, z, rot, solid, r) => { lot.items.push({ t, x: X(d), z, rot, solid, r }); };
  const td = wide + R.range(20, 34), tz = line - R.range(40, 80); put('trough', td, tz, R.range(-0.3, 0.3), [3.6, 1.4], 0.5);
  for (let n = R.int(3, 4), t = 0; n > 0 && t < 200; t++) {                 // bales, at the back where no new fence goes
    const d = R.range(18, wide - 34), z = R.range(back + 24, line - 128); if (X(d) > H.x0 - 12 && X(d) < H.x1 + 12 && z > H.back - 14) continue; if (abs(d - P.lane) < 16 && z > H.drive.z0 - 14) continue;
    if (abs(z - gz) < 14 && d > wide - 70) continue; if (lot.items.some((i) => hypot(i.x - X(d), i.z - z) < 9)) continue; put('bale', d, z, R.range(-1.5, 1.5), [2.4, 2.5], R.next()); n--;
  }
  const big = S.age === 'new' ? 0.95 : 1.15; for (let d = R.range(16, 60); d < all - 14; d += R.range(48, 105)) { if (abs(d - wide) < 9) continue; const [x, z] = at(d, back + R.range(7, 11)); S.trees.push({ x, z, kind: R.pick(['maple', 'oak', 'oak']), s: big * R.range(0.95, 1.25), rot: R.range(0, 6.28), tint: R.pick(S.season.leaf), near: true, yard: true }); }
  const poly = (d0, d1, z0, z1) => [[d0, z0], [d1, z0], [d1, z1], [d0, z1]].map(([d, z]) => at(d, z)), [gx, gwz] = at(wide, gz), n = at(wide - 1, gz);
  S.field = { lot, work: poly(1, wide - 1, line, back + 1), paddock: poly(wide + 1, all - 1, line - 1, back + 1), gap: { x: gx, z: gwz, w: GW, nx: round(n[0] - gx), nz: round(n[1] - gwz) }, home: at((wide + all) / 2, gz + 12), trough: at(td, tz) };
}

/** The field in pieces about `size` ft across, so each is drawn by the part of the street it stands in: { x, z, part }. */
export function fieldParts(lot, size = 60) {
  const bins = new Map(), of = (x, z) => { const i = Math.floor(x / size), j = Math.floor(z / size), k = `${i},${j}`; if (!bins.has(k)) { const [wx, wz] = lotToWorld(lot, (i + 0.5) * size, (j + 0.5) * size); bins.set(k, { x: wx, z: wz, part: { ...lot, fieldPart: k, items: [], fences: [], house: { vols: [], porch: { kind: 'none' } }, bits: [], rails: [], barn: null } }); } return bins.get(k).part; };
  for (const it of lot.items) of(it.x, it.z).bits.push(it);
  for (const f of lot.fences) { const L = hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), n = max(1, ceil(L / 48 - 0.2)), q = (k) => [f.a[0] + (f.b[0] - f.a[0]) * k / n, f.a[1] + (f.b[1] - f.a[1]) * k / n]; for (let k = 0; k < n; k++) { const m = q(k + 0.5); of(m[0], m[1]).rails.push({ ...f, a: q(k), b: q(k + 1) }); } }
  const H = lot.house, B = of((H.x0 + H.x1) / 2, (H.front + H.back) / 2); B.barn = H; B.house = { ...B.house, vols: H.vols };
  return [...bins.values()];
}

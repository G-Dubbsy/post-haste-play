// gen/areas.js — the areas of town: houses in the middle, industry round the shop and east of it, farms out west past the last street.
//
//   planAreas(seed, S)          how far the country runs, before the land is made: { u0 (its far road), mid (the sideroad), u1 (the town's last street) }
//   growRoads(S, A, dim)        the country roads joined on to the town's, and what closes the west side moved out to the far one
//   layAreas(S, A, farm, dim)   later, when the town is made as it always was: industry goes in, the country is laid out, the farmer's field moves out there
//
// The town itself is made first and exactly as before, with the same numbers drawn in the same order. All of this comes after, with its own streams,
// so every Project keeps its yard. Everything here is on straight paper: u east, v south, the main street at v = 0.
//
//   S.areas = { u0, mid, u1, works: [x0, x1], mixed: [x0, x1] }     where each area lies along the main street
//   S.wide  = [{ x0, x1, z0, z1 }]      strips of extra road where the grass boulevard would be
//   S.crops = [{ x0, x1, z0, z1, kind }]    S.pastures = [{ x0, x1, z0, z1, n }]    S.plots = [{ x, z, rot, items, fences }]
import { stream } from './rand.js';
import { makeHouse, makeShop } from './house.js';
import { makeYard } from './yard.js';
import { sowField } from './field.js';
import { link } from './roads.js';
import { layPlaces } from './places.js';

const { min, max, abs, round, floor, PI } = Math;

/** Every size and share, in feet. Change them here and nowhere else. */
export const AREAS = {
  country: {
    long: [2350, 2600],                   // from the town's last street to the far road
    mid: [0.5, 0.56],                     // where the sideroad crosses, as a share of that, from the town
    front: 236,                           // how deep the farms and the first fields along the main road are; behind them only fields
    farm: { house: 122, yard: 214, gap: 8 },   // widths of a farm: the house's lot, the barnyard
    parcel: [300, 460],                   // width of one field
    head: 13,                             // grass left round a crop
    pasture: 0.3, wood: 0.24,             // share of the fields that are pasture; that are bush, behind the first ones
    pole: 150,                            // between hydro poles
    cows: [5, 8],
  },
  works: {
    wide: 5,                              // how much wider each side of the road is
    site: 118,                            // the lot out here that wants a storage yard fenced: as wide as the shop's own
    big: [132, 0.4],                      // in this share of the towns it is this wide: room for a 30 ft slide gate to roll back behind the fence
    mouth: 34,                            // the wide part starts this far from a corner
    parcel: [185, 270],                   // width of a big lot
    small: [104, 170],                    // width of a small one
    deep: 0.62,                           // share of the big lots that run right through the block
    mix: 165,                             // in the outer rows next to it: this much of the block's end is industry, the rest houses
    street: 0.5,                          // chance of a truck parked at the curb in front of a big lot
  },
};

export function planAreas(seed, S) {
  const R = stream(seed, 'areas'), K = AREAS.country, long = round(R.range(...K.long)), u1 = S.inner.u0, u0 = round(u1) - long;
  return { u0, mid: round(u1 - long * R.range(...K.mid)), u1 };
}

export function growRoads(S, A, dim) {
  const I = S.inner, T = S.roads, R = stream(S.seed, 'country roads'), rows = [[0, I.v0], [2, 0], [4, I.v1]], node = (x, z, row, col) => { const n = { id: T.nodes.length, x, z, row, col, rim: true, stops: [], out: [], in: [] }; T.nodes.push(n); return n; };
  const F = rows.map(([r, z]) => node(A.u0, z, r, -2)), M = rows.map(([r, z]) => node(A.mid, z, r, -1)), L = rows.map(([, z]) => T.nodes.find((n) => n.x === A.u1 && n.z === z));
  // the main road runs straight through from here on: whoever comes from the side stops, also at the three corners that used to be the end of town
  const stop = (q, axis) => (q === F[1] ? axis === 'x' : F.includes(q) ? false : axis === 'z');
  for (const n of L) { n.stops = []; for (const i of n.in) { const l = T.lanes[i]; l.stop = stop(n, T.edges[l.edge].axis); if (l.stop) n.stops.push(l.heading); } }
  const side = `Sideroad ${R.int(2, 9) * 5}`, con = `Concession Rd ${R.int(2, 9)}`;
  rows.forEach(([, z], k) => { const name = T.edges.find((e) => e.axis === 'x' && T.nodes[e.a].z === z).name; link(T, F[k], M[k], 'x', name, stop); link(T, M[k], L[k], 'x', name, stop); });
  for (const k of [0, 1]) { link(T, F[k], F[k + 1], 'z', con, stop); link(T, M[k], M[k + 1], 'z', side, stop); }
  // what closes the west side stands at the far road now, and the north and south sides run on along the country
  const lo = A.u0 - dim.cross; for (const e of S.edges) { if (e.side === 'W') { e.x = A.u0; e.country = true; } else if (e.side !== 'E') { const i = e.side === 'N' ? 1 : 0, s = i ? -1 : 1; e.town = e.curb[i]; e.bar[i] = e.run[i] = s * (lo - dim.bar); e.verge[i] = s * (lo - dim.road); e.bar = [...e.bar]; } }
}

export function layAreas(S, A, farm, dim) {
  const I = S.inner; S.wide = []; S.crops = []; S.pastures = []; S.plots = [];
  S.town = { ...I }; S.areas = { ...A, mixed: [I.xs[3], I.xs[4]], works: [I.xs[4], I.xs[5]] };
  if (farm) moveField(S, A, farm, dim);
  industry(S, dim); country(S, A, farm, dim); layPlaces(S, dim);
  S.inner = { ...I, u0: A.u0, xs: [A.u0, A.mid, ...I.xs] }; S.crosses = [A.u0, A.mid, ...S.crosses.slice(2)];
}

// ── The farmer's field ──
/** Lay the field where it always lay, on a copy of the town, then carry it out into the country as it is. */
function moveField(S, A, lot, dim) {
  const T = { ...S, lots: [...S.lots], trees: [...S.trees], bushes: [...S.bushes], cars: [...S.cars], blocks: S.blocks.map((b) => ({ ...b, spans: { a: [...b.spans.a], b: [...b.spans.b] }, lots: [...b.lots] })) };
  sowField(T, lot, dim); const R = stream(S.seed, 'field/where'), was = new Set(S.trees), out = lot.w / 2 + 70, dx = round(R.range(A.u0 + out, A.mid - out) - lot.u), F = T.field, by = (p) => [p[0] + dx, p[1]];
  lot.poles = S.poles.filter((p) => abs(p.u - lot.u) < lot.w / 2 + 30).map((p) => ({ ...p, u: p.u + dx, lamp: false, can: false }));
  lot.from = [dx, 0]; lot.u += dx; lot.x += dx; lot.onMain = false; for (const t of T.trees) if (!was.has(t)) { t.x += dx; S.trees.push(t); }
  S.field = { ...F, work: F.work.map(by), paddock: F.paddock.map(by), gap: { ...F.gap, x: F.gap.x + dx }, home: by(F.home), trough: by(F.trough) }; S.lots.push(lot);
}

// ── Industry ──
const WALL = [['batten', '#a9b0b2'], ['batten', '#c9c4b6'], ['batten', '#8d9ca6'], ['batten', '#b7a98e'], ['concrete', '#b5b0a6'], ['brick', '#8a5a48'], ['batten', '#7f8d86']], BAND = ['#24405e', '#7d2a23', '#2f5a3c', '#3a3d40', '#a2621f', '#1d4d6b'];
const FIRM = [['Lakeside', 'Northgate', 'Twin Rivers', 'Harbour', 'Stonebridge', 'Eastline', 'Crossroads', 'Millrace', 'Blue Heron', 'Ironwood', 'Greenfield', 'Portage'], { dock: ['Cold Storage', 'Freight', 'Warehousing', 'Distribution', 'Paper & Box'], yard: ['Aggregates', 'Pipe & Culvert', 'Equipment Rental', 'Steel Supply', 'Lumber Yard'], unit: ['Auto Glass', 'Machine Shop', 'Tire & Brake', 'Electric Motors', 'Cabinet Works', 'Sign Shop', 'Welding Supply'], tank: ['Fuel Depot', 'Asphalt', 'Grain Oils'] }];

/** A plain building with a yard, in the shape the rest of the town expects a house to have. x across the lot, z back from its front line. */
function plant(R, kind, w, deep) {
  const hw = w / 2, wall = R.pick(WALL), band = R.pick(BAND), items = [], fences = [], pads = [], aprons = [], docks = [], gdoors = [], flip = R.pick([1, -1]), X = (a, b) => (flip > 0 ? [a, b] : [-b, -a]), it = (t, x, z, solid, o = {}) => items.push({ t, x: x * flip, z, rot: 0, solid, r: R.next(), ...o, ...(o.rot ? { rot: o.rot * flip } : {}) });
  const pad = (a, b, z0, z1, mat) => { const [x0, x1] = X(a, b); pads.push({ x0, x1, z0, z1, mat }); }, drive = (c, half) => { const [x0, x1] = X(c - half, c + half); aprons.push({ x0, x1 }); }, car = (x, z, o) => it('car', x, z, [3.2, 8], { kind: R.pick(['pickup', 'pickup', 'van', 'sedan', 'suv']), col: R.pick(['#b8bcc0', '#f0f0ec', '#2a2d31', '#7d1f1f', '#24405e', '#5c6166']), rot: R.chance(0.5) ? PI : 0, ...o });
  let main, office = null, name = `${R.pick(FIRM[0])} ${R.pick(FIRM[1][kind])}`.toUpperCase(), sign, door, gate = [];
  const vol = (a, b, z0, z1, h) => { const [x0, x1] = X(a, b); return { x0, x1, z0, z1, y: 0, h, skin: wall, roof: { type: 'flat' } }; };
  if (kind === 'dock') {                                   // a warehouse: docks along the front, trailers at them, a truck court
    const front = -88, back = -(deep - 14), b1 = hw - 12; main = vol(-hw + 40, b1, back, front, R.range(26, 33)); office = vol(-hw + 40, -hw + 82, front, front + 16, 13); pad(-hw + 5, hw - 5, front, 0, 'asphalt'); pad(-hw + 5, -hw + 40, back, front, 'asphalt');
    const n = floor((w - 12 - 40 - 54) / 13.5), at = (i) => -hw + 94 + i * 13.5; for (let i = 0; i < n; i++) docks.push({ x: at(i) * flip, z: front });
    for (let i = 0, last = -9; i < n; i++) if (R.chance(0.55) && i - last > 0) { const tr = R.chance(0.25); it(tr ? 'rig' : 'trailer', at(i), front + (tr ? 34.5 : 25), tr ? [4.3, 33.5] : [4.25, 24], { rot: PI, col: R.pick(['#e9e9e4', '#e9e9e4', '#c9ccd0', '#2f4a63', '#7d2a23']), cab: R.pick(BAND) }); last = i; }
    for (let i = 0; i < 6; i++) if (R.chance(0.6)) car(-hw + 14, front - 12 - i * 12, { rot: PI / 2 }); if (R.chance(0.6)) it('container', -hw + 14, back + 14, [4, 10], { rot: PI / 2, col: R.pick(['#2f5f78', '#8a3a2c', '#4f6b45']) });
    drive(-hw + 26, 15); drive(hw - 26, 16); gate = [[-hw + 26, 15], [hw - 26, 16]]; door = [-hw + 61, front + 16]; sign = { x: -hw + 61, y: 10.6, z: front + 16.4, w: 30, h: 3 };
  } else if (kind === 'yard') {                            // a building at one side, the rest a gravel yard with what they sell
    const front = -34, bw = min(64, w * 0.4), back = -min(deep - 16, 34 + R.range(46, 66)); main = vol(-hw + 12, -hw + 12 + bw, back, front, R.range(17, 22)); pad(-hw + 5, -hw + 14 + bw, front, 0, 'asphalt'); pad(-hw + 14 + bw, hw - 5, -(deep - 5), 0, 'gravel'); if (deep > 150) pad(-hw + 5, -hw + 14 + bw, -(deep - 5), back - 4, 'gravel');
    const a = -hw + bw + 24, b = hw - 14, back0 = -(deep - 18), cols = ['#2f5f78', '#8a3a2c', '#4f6b45', '#b4552b'];
    for (let x = a + 6; x < b; x += R.range(20, 27)) { const k = R.next(); if (k < 0.3) it('container', x, back0 + 2, [10, 4], { col: R.pick(cols) }); else if (k < 0.62) it('heap', x, back0 + 2, [9], { s: R.range(0.8, 1.15), mat: R.pick(['#a39c8d', '#8a7660', '#b9b0a0']) }); else if (k < 0.85) { it('piperack', x - 4, back0 + 2, [1.9, 5.2]); it('piperack', x + 3, back0 + 2, [1.9, 5.2]); } else it('pallets', x, back0, [2.1, 2.1]); }
    for (let z = back0 + 26; z < -52; z += R.range(17, 24)) { const k = R.next(); if (k < 0.35) it('flat', b - 13, z, [4.25, 22], { rot: PI / 2, load: R.next() }); else if (k < 0.6) it('container', b - 4, z, [10, 4], { col: R.pick(cols) }); else if (k < 0.8) it('drums', b - 4, z, [2, 2]); else it('pallets', b - 4, z, [2.1, 2.1]); }
    if (deep > 150) { it('boxtruck', -hw + 22, back - 26, [4.1, 13], { col: '#eceae3', cab: band }); if (R.chance(0.7)) it('loaderbig', min((a + b) / 2 - 8, b - 46), back0 + 40, [4.4, 11], { rot: R.range(-0.5, 0.5) }); }
    for (let i = 0; i < (bw > 56 ? 3 : 2); i++) if (R.chance(0.6)) car(-hw + 13 + i * 10, -18); for (let i = 0; i < 2; i++) gdoors.push({ x: (-hw + 26 + i * 18 + (bw > 56 ? 8 : 0)) * flip, w: 12, h: 13, z: front });
    { const y = (a + b) / 2, o = -hw + bw + 1; drive(y, 15); if (y - o > 34) { drive(o, 11); gate = [[o, 11], [y, 15]]; } else gate = [[y, 15]]; } door = [-hw + 16.5, front]; sign = { x: -hw + 12 + bw / 2, y: main.h - 2.4, z: front + 0.35, w: min(26, bw - 8), h: 2.6 };
  } else if (kind === 'tank') {                            // round tanks in a wall, a small building, a loading rack
    const front = -30, n = max(2, floor((w - 84) / 34)); main = vol(-hw + 12, -hw + 46, front - 40, front, 14); pad(-hw + 5, hw - 5, front, 0, 'asphalt'); pad(-hw + 5, -hw + 52, -(deep - 6), front, 'gravel'); pad(-hw + 52, hw - 8, -(deep - 8), front - 6, 'gravel');
    const g = (hw - 14 - (-hw + 58)) / n; for (let i = 0; i < n; i++) for (let k = 0; k < (deep > 150 ? 3 : 1); k++) it('tank', -hw + 58 + g * (i + 0.5), front - 36 - k * 42, [R.range(11, min(15, g / 2 - 2))], { h: R.range(20, 34), col: R.pick(['#e6e3da', '#d5d8d6', '#e6e3da', '#8d9ca6']) });
    if (R.chance(0.7)) it('tanker', 0, -14, [4.2, 22], { rot: PI / 2, cab: band }); drive(-hw + 24, 14); drive(hw - 24, 14); gate = [[-hw + 24, 14], [hw - 24, 14]]; door = [-hw + 18, front]; gdoors.push({ x: (-hw + 34) * flip, w: 11, h: 11, z: front }); sign = { x: -hw + 29, y: 12.3, z: front + 0.35, w: 22, h: 2.2 };
  } else {                                                 // small units side by side under one low roof
    const front = -46, bw = w - 26, back = -min(deep - 12, 46 + R.range(44, 56)), n = max(2, round(bw / 34)); main = vol(-bw / 2, bw / 2, back, front, R.range(15, 19)); pad(-hw + 4, hw - 4, front, 0, 'asphalt');
    for (let i = 0; i < n; i++) { const c = -bw / 2 + (i + 0.5) * bw / n; gdoors.push({ x: (c + 4) * flip, w: 11, h: 12, z: front }); const cx = R.pick([-7, 4]), in_ = R.chance(0.62); if (in_) car(c + cx, R.range(-33, -29)); if (R.chance(0.25) && !(in_ && cx < 0)) it('dumpster', c - bw / n / 2 + 2.5, front + 6, [2.2, 3.9]); }
    if (R.chance(0.45)) it('boxtruck', hw - 14, front + 14.5, [4.1, 13], { col: '#eceae3', cab: band }); drive(-hw + 22, 13); drive(hw - 22, 13); door = [-bw / 2 + 4.5, front]; sign = { x: 0, y: main.h - 2, z: front + 0.35, w: 24, h: 2.4 };
  }
  sign.x *= flip; sign.text = name; const dx = door[0] * flip, dz = door[1], a0 = aprons[0];
  const H = { layout: 'unit', kind, flip, name, sid: wall, trim: band, band, roofCol: '#b9bdbf', vols: office ? [main, office] : [main], main, office, docks, gdoors, sign, dormers: [], windows: [], lamps: [], chimney: null, deck: null, detGarage: null, gate: gate.map(([c, h]) => [c * flip, h]),
    x0: main.x0, x1: main.x1, front: main.z1, back: main.z0, rear: main.z0, side: 1, base: 0, door: { x: dx, z: dz, y: 0 }, porch: { kind: 'none', x0: dx - 2.5, x1: dx + 2.5, z0: dz, z1: dz + 1.5, y: 0, stair: dx }, drive: { x0: a0.x0, x1: a0.x1, z0: -4, mat: 'asphalt' }, aprons, pads };
  return { H, items, fences };
}

/** The high fence with wire on top round a yard. open: sides left out ('l', 'r' in lot feet, 'b'). The front stands back from the walk, its gates pushed open. */
function ring(lot, open) {
  const H = lot.house, hw = lot.w / 2 - 1, back = -(lot.depth - 1), front = -3.5, put = (a, b) => lot.fences.push({ kind: 'barbed', a, b, age: 0.2 }), yard = H.kind !== 'unit', z = yard ? front : H.back + 8;
  if (!open.includes('l')) put([-hw, z], [-hw, back]); if (!open.includes('r')) put([hw, z], [hw, back]); if (!open.includes('b')) put([-hw, back], [hw, back]);
  if (!yard) { for (const [s, x] of [[-1, H.x0], [1, H.x1]]) if (!open.includes(s < 0 ? 'l' : 'r') && abs(s * hw - x) > 2) put([s * hw, z], [x, z]); return; }
  let x = -hw; for (const [c, h] of [...H.gate].sort((p, q) => p[0] - q[0])) { if (c - h - x > 3) put([x, front], [c - h, front]); x = c + h; lot.items.push({ t: 'slidegate', x: c, z: front - 0.8, w: 2 * h, dir: c > 0 ? -1 : 1, rot: 0, r: 0 }); } if (hw - x > 3) put([x, front], [hw, front]);
}

function industry(S, dim) {
  const K = AREAS.works, [m0, m1] = S.areas.mixed, [w0, w1] = S.areas.works, W = dim.walk1 - dim.road; const SITE = stream(S.seed, 'works/big').next() < K.big[1] ? K.big[0] : K.site; let num = 0; const last = S.blocks.filter((b) => b.inner && b.u0 === w0 + dim.road), tanks = stream(S.seed, 'works/tanks').pick(last), WR = stream(S.seed, 'works/site'), wants = WR.pick(last.filter((b) => b.v0 === dim.road || b.v1 === -dim.road));      // one block with big round tanks, never more
  const clear = (x0, x1, z0, z1) => { const on = (x, z) => x > x0 && x < x1 && z > z0 && z < z1; S.trees = S.trees.filter((t) => !on(t.x, t.z)); S.bushes = S.bushes.filter((t) => !on(t.x, t.z)); };
  /** One lot of industry in a block, from u = a to c, facing the street on `side`. */
  const put = (B, side, a, c, deep, kind, R, open) => {
    const w = c - a, u = (a + c) / 2, v = side > 0 ? B.v0 + W : B.v1 - W, P = plant(R, kind, w, deep), s = side > 0 ? -1 : 1, front = side > 0 ? B.v0 - dim.road : B.v1 + dim.road;
    const lot = { u, v, x: u, z: v, y: 0, rot: side > 0 ? PI : 0, w, depth: deep, side, row: B.row, col: B.col, i: 60 + num++, core: false, first: false, inner: true, near: true, onMain: front === 0, corner: false, shop: false, unit: true, detail: 0, num: 300 + num * 4 + (side > 0 ? 1 : 0), house: P.H, items: P.items, fences: P.fences, beds: [], lawn: { tint: -0.03, dry: 0.9, stripes: -1 } };
    ring(lot, open(s)); for (const q of P.H.aprons) { const p = [u + s * q.x0, u + s * q.x1].sort((x, y) => x - y); B.spans[side > 0 ? 'a' : 'b'].push([...p, 'asphalt']); S.trees = S.trees.filter((t) => !(t.x > p[0] - 5 && t.x < p[1] + 5 && abs(t.z - v) < 24)); S.cars = S.cars.filter((q) => !(q.u > p[0] - 10 && q.u < p[1] + 10 && abs(q.v - (v - side * 14.7)) < 2)); }
    B.lots.push(lot); S.lots.push(lot); return lot;
  };
  const drop = (B, gone) => { const g = new Set(gone); if (!g.size) return; S.lots = S.lots.filter((l) => !g.has(l)); B.lots = B.lots.filter((l) => !g.has(l)); for (const l of g) { const s = B.spans[l.side > 0 ? 'a' : 'b'], d = l.house.drive, k = l.side > 0 ? -1 : 1, p = min(l.u + k * d.x0, l.u + k * d.x1), i = s.findIndex((q) => abs(q[0] - p) < 0.1); if (i >= 0) s.splice(i, 1); } };
  /** Cut a length into pieces between lo and hi, near enough. */
  const cut = (R, a, c, [lo, hi]) => { const n = max(1, round((c - a) / R.range(lo + (hi - lo) * 0.3, hi - (hi - lo) * 0.2))), out = [a]; for (let i = 1; i < n; i++) out.push(round(a + (c - a) * (i + R.range(-0.09, 0.09)) / n)); out.push(c); return out; };

  // ── The last column of blocks: all industry, wide streets ──
  for (const B of last) {
    const R = stream(S.seed, `works/${B.row}`), L0 = B.u0 + W, L1 = B.u1 - W, deep = B.v1 - B.v0 - 2 * W, big = R.shuffle(['dock', 'yard', 'dock', 'yard']); drop(B, B.lots); B.spans.a = []; B.spans.b = []; B.works = true; clear(B.u0 + 22, B.u1 - 22, B.v0 - 1, B.v1 + 1);
    const main = B.v0 === dim.road ? 1 : B.v1 === -dim.road ? -1 : 0, site = B === wants, xs = cut(R, L0, L1 - (site ? SITE : 0), K.parcel); let n = 0; if (B === tanks) big[1] = 'tank';
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], c = xs[i + 1], ends = (s) => (i ? (s > 0 ? 'l' : 'r') : '');
      if (R.chance(K.deep) || (main && i === 0)) put(B, main || R.pick([1, -1]), a, c, deep, big[n++ % 4], R, ends); else for (const sd of [1, -1]) put(B, sd, a, c, deep / 2, R.pick(['unit', 'unit', 'yard', 'unit']), R, (s) => ends(s) + (sd > 0 ? '' : 'b'));
    }
    if (site) {                                            // at the far end: a shop like ours that wants its yard fenced, small units behind it
      const v = main > 0 ? B.v0 + W : B.v1 - W, u = L1 - SITE / 2, lot = { u, v, x: u, z: v, y: 0, rot: main > 0 ? PI : 0, w: SITE, depth: dim.depth, side: main, row: B.row, col: B.col, i: 58, core: false, first: false, inner: true, near: true, onMain: true, corner: false, shop: false, works: true, customer: true, key: 'w1', detail: 2, num: 700 + (S.seed % 89) * 2 + (main > 0 ? 1 : 0), house: makeShop(WR, SITE), fences: [], beds: [], lawn: { tint: -0.03, dry: 0.8, stripes: -1 } };
      makeYard(WR, lot, { mainFeature: () => null, season: S.season, treeSize: 1, S }); lot.fences.push({ kind: 'wood', a: [-SITE / 2, -dim.depth - 1.6], b: [SITE / 2, -dim.depth - 1.6], age: 0.6, rear: true });
      const d = lot.house.drive, p = main > 0 ? -1 : 1, q = [u + p * d.x0, u + p * d.x1].sort((x, y) => x - y); B.spans[main > 0 ? 'a' : 'b'].push([...q, d.mat]); clear(L1 - SITE - 14, L1 + 14, min(v + main * -12, v + main * (dim.depth + 14)), max(v + main * -12, v + main * (dim.depth + 14))); B.lots.push(lot); S.lots.push(lot); S.sites.push(lot);
      const nb = B.lots.filter((l) => l.unit && abs(l.u + l.w / 2 - (L1 - SITE)) < 1 && l.side === main); for (const l of nb) { for (const o of l.house.pads) if (p > 0) o.x1 = min(o.x1, l.w / 2 - 15); else o.x0 = max(o.x0, 15 - l.w / 2);
        l.items = l.items.filter((o) => { if (!o.solid) return true; const [a, c = a] = o.solid, r = abs(Math.cos(o.rot || 0)) * a + abs(Math.sin(o.rot || 0)) * c; return p * o.x + r < l.w / 2 - 16; }); }      // nothing leaning on the line he is to build
      put(B, -main, L1 - SITE, L1, deep / 2 - 4, 'unit', R, (s) => 'b' + (s > 0 ? 'l' : 'r'));
    }
    for (const [face, z] of [['a', B.v0], ['b', B.v1]]) if (abs(face === 'a' ? z - dim.road : z + dim.road) < abs(S.inner.v0) - 1) {      // not along the last street, where the other side is not a street
      const s = face === 'a' ? 1 : -1, q = { x0: B.u0 + K.mouth - 15, x1: B.u1 - K.mouth + 15, z0: min(z, z + s * K.wide), z1: max(z, z + s * K.wide), side: s, v: z }; if (site && s === main) q.x1 = L1 - SITE - 6; S.wide.push(q); (B.wide ||= {})[face] = q;
      S.cars = S.cars.filter((k) => !(k.u > B.u0 && k.u < B.u1 && abs(k.v - (z - s * 3.7)) < 2));
      for (const p of S.poles) if (p.u > B.u0 && p.u < B.u1 && abs(p.v - (z + s * 3.2)) < 1.5) { p.v = z + s * 11.9; const hit = () => B.spans[face].find(([a, c]) => p.u > a - 4 && p.u < c + 7); for (let k = 0, h; k < 6 && (h = hit()); k++) p.u = p.u - h[0] < h[1] - p.u ? h[0] - 4.5 : h[1] + 7.5; }
      for (const l of B.lots) if (l.side === s && l.w > 160 && R.chance(K.street)) { const sp = B.spans[face].map(([a, c]) => [(a - l.u) * -s, (c - l.u) * -s].sort((p, q) => p - q)), len = 34, ok = (x) => abs(l.u + -s * x - (B.u0 + B.u1) / 2) < (B.u1 - B.u0) / 2 - K.mouth - len - 8 && sp.every(([a, c]) => x + len < a - 4 || x - len > c + 4); for (let t = 0; t < 12; t++) { const x = R.range(-l.w / 2 + len, l.w / 2 - len); if (!ok(x)) continue; l.items.push({ t: 'rig', x, z: 10.4, rot: PI / 2, solid: [4.3, 33.5], r: R.next(), y: -0.45, col: R.pick(['#e9e9e4', '#c9ccd0', '#2f4a63']), cab: R.pick(BAND) }); break; } }
    }
  }

  // ── The shop's own column: small industry round the shop, houses towards our street and in the outer rows ──
  for (const B of S.blocks.filter((b) => b.inner && b.u0 === m0 + dim.road)) {
    const R = stream(S.seed, `mixed/${B.row}`), L1 = B.u1 - W, near = B.v0 === dim.road || B.v1 === -dim.road, shop = B.lots.find((l) => l.shop);
    for (const side of [1, -1]) {
      const mine = B.lots.filter((l) => l.side === side), onMain = near && (side > 0 ? B.v0 === dim.road : B.v1 === -dim.road), st = near && !onMain ? L1 - (L1 - B.u0) * 0.42 : L1 - K.mix; let from;
      if (onMain) from = shop && shop.side === side ? shop.u + shop.w / 2 : min(...mine.filter((l) => l.i >= 1).map((l) => l.u - l.w / 2)); else from = Math.min(L1 - 100, ...mine.map((l) => l.u - l.w / 2).filter((x) => x >= st - 30));
      const gone = mine.filter((l) => l.u - l.w / 2 > from - 1); if (!gone.length) continue; from = min(...gone.map((l) => l.u - l.w / 2)); if (L1 - from < 90) continue;
      const keep = onMain && shop?.side === side ? 15 : 1; drop(B, gone); clear(from + keep, L1 - 1, side > 0 ? B.v0 + W : B.v1 - W - dim.depth, side > 0 ? B.v0 + W + dim.depth : B.v1 - W); const xs = cut(R, from, L1, K.small);
      for (let i = 0; i < xs.length - 1; i++) { const nextShop = i === 0 && onMain && shop?.side === side, l = put(B, side, xs[i], xs[i + 1], dim.depth, xs[i + 1] - xs[i] > 128 && R.chance(0.4) ? 'yard' : 'unit', R, (s) => (i || nextShop ? (s > 0 ? 'l' : 'r') : '')); if (nextShop) for (const p of l.house.pads) { if (side < 0) p.x0 = max(p.x0, keep - l.w / 2); else p.x1 = min(p.x1, l.w / 2 - keep); } }
    }
  }
}

// ── Farms ──
const RED = ['#7e2f26', '#8a3a2c', '#8b8176', '#94897a'];
function country(S, A, farm, dim) {
  const K = AREAS.country, w = dim.road, H0 = S.inner.v0, H1 = S.inner.v1, W = dim.walk1; let id = 0;
  // the far west of the old town is gone: its scenery, its trees, its far streets
  S.lots = S.lots.filter((l) => l.inner || l.u > A.u1); S.blocks = S.blocks.filter((b) => b.inner || b.u0 > A.u1 - 1); S.trees = S.trees.filter((t) => t.x > A.u1 - W || (farm && abs(t.x - farm.u) < farm.w / 2 + 2));
  for (const m of S.marks) if (m.u < A.u1) { m.u = A.u1 - 420; m.v = Math.sign(m.v) * (H1 + dim.gap + 110); }
  const TR = stream(S.seed, 'country trees'), big = S.age === 'new' ? 1 : 1.12, tree = (x, z, kinds, k = 1) => { const kind = TR.pick(kinds); S.trees.push({ x, z, kind, s: big * k * TR.range(0.85, 1.25), rot: TR.range(0, 6.28), tint: TR.pick(kind === 'spruce' || kind === 'cedar' ? S.season.conifer : S.season.leaf), near: true, wild: true }); }, hard = ['maple', 'oak', 'oak', 'birch'];
  const plot = (x, z) => { const p = { x, z, rot: 0, items: [], fences: [] }; S.plots.push(p); return p; };
  /** A run of fence in pieces short enough to be drawn by the part of the country they stand in. */
  const fence = (kind, x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = max(1, Math.ceil(L / 110)); if (L < 4) return; for (let k = 0; k < n; k++) { const a = [x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n], c = [x0 + (x1 - x0) * (k + 1) / n, z0 + (z1 - z0) * (k + 1) / n], p = plot((a[0] + c[0]) / 2, (a[1] + c[1]) / 2); p.fences.push({ kind, a: [a[0] - p.x, a[1] - p.z], b: [c[0] - p.x, c[1] - p.z], age: 0.5 }); } };
  const box = (kind, x0, z0, x1, z1) => { fence(kind, x0, z0, x1, z0); fence(kind, x1, z0, x1, z1); fence(kind, x1, z1, x0, z1); fence(kind, x0, z1, x0, z0); };
  const row = (x0, z0, x1, z1, gap, kinds) => { const L = Math.hypot(x1 - x0, z1 - z0); for (let d = TR.range(8, 30); d < L - 6; d += TR.range(gap * 0.6, gap * 1.4)) tree(x0 + (x1 - x0) * d / L + TR.range(-2, 2), z0 + (z1 - z0) * d / L + TR.range(-2, 2), kinds); };
  const CROPS = { spring: ['plowed', 'plowed', 'beans', 'hay', 'wheat'], summer: ['corn', 'corn', 'beans', 'wheat', 'hay'], lateSummer: ['corn', 'corn', 'beans', 'hay', 'stubble'], fall: ['corn', 'corn', 'stubble', 'beans', 'plowed'], winter: ['stubble', 'plowed', 'stubble', 'hay', 'plowed'] }[S.seasonName] || ['corn', 'beans', 'hay'];

  for (const [u0, u1, last] of [[A.u0, A.mid, false], [A.mid, A.u1, true]]) for (const side of [1, -1]) {
    const R = stream(S.seed, `country/${last ? 1 : 0}/${side}`), x0 = u0 + w, x1 = u1 - w, B = { row: side > 0 ? 21 : 20, col: last ? 91 : 90, inner: true, country: true, last, u0: x0, u1: x1, v0: side > 0 ? w : H0 + w, v1: side > 0 ? H1 - w : -w, spans: { a: [], b: [] }, lots: [] }; S.blocks.push(B);
    const Z = (d) => side * d, far = abs(H1) - w, a0 = x0 + 6, a1 = x1 - (last ? 22 : 6), deck = R.shuffle([...CROPS]); let k = 0; const crop = () => deck[k++ % deck.length], open = (c, half) => B.spans[side > 0 ? 'a' : 'b'].push([c - half, c + half, 'gravel']);
    /** One field, from a to c along the road and from d0 to d1 back from it. */
    const field = (a, c, d0, d1, how) => {
      const q = { x0: a, x1: c, z0: min(Z(d0), Z(d1)), z1: max(Z(d0), Z(d1)) }; if (c - a < 46) { for (let i = 0; i < (c - a) / 14; i++) tree(TR.range(a + 4, c - 4), Z(TR.range(d0 + 12, d1 - 12)), hard); return; }
      if (how === 'pasture') { const m = 5; q.x0 += m; q.x1 -= m; q.z0 += m; q.z1 -= m; box(R.chance(0.6) ? 'rail' : 'wire', q.x0, q.z0, q.x1, q.z1); S.pastures.push({ ...q, n: R.int(...K.cows) }); const p = plot((q.x0 + q.x1) / 2 + R.range(-40, 40), q.z0 + 30); p.items.push({ t: 'trough', x: 0, z: 0, rot: R.range(-0.4, 0.4), solid: [3.6, 1.4], r: R.next() }); for (let i = 0; i < 2; i++) tree(R.range(q.x0 + 30, q.x1 - 30), R.range(q.z0 + 50, q.z1 - 20), hard, 1.15); return; }
      if (how === 'wood') { for (let i = 0, n = (c - a) * (d1 - d0) / 1500; i < n; i++) tree(TR.range(a + 8, c - 8), Z(TR.range(d0 + 10, d1 - 10)), ['maple', 'oak', 'birch', 'spruce', 'spruce'], 0.95); return; }
      const h = K.head; S.crops.push({ x0: q.x0 + h, x1: q.x1 - h, z0: q.z0 + h, z1: q.z1 - h, kind: how });
      if (how === 'hay') for (let i = 0; i < 5; i++) { const p = plot(R.range(q.x0 + 40, q.x1 - 40), R.range(q.z0 + 30, q.z1 - 30)); p.items.push({ t: 'bale', x: 0, z: 0, rot: R.range(-1.5, 1.5), solid: [2.4, 2.5], r: R.next() }); }
    };
    const pick = (back) => (R.chance(K.pasture) ? 'pasture' : back && R.chance(K.wood) ? 'wood' : crop());
    // along the main road: a farm, the Project's field when it is here, and fields in between
    const D0 = 21, D1 = 26 + K.front - 16, FW = K.farm.house + K.farm.gap + K.farm.yard, busy = []; if (farm && farm.side === side && farm.u > x0 && farm.u < x1) { busy.push([farm.u - farm.w / 2 - 8, farm.u + farm.w / 2 + 8, 'field']); farm.row = B.row; farm.col = B.col; B.lots.push(farm); const l = farm.house.drive, s = side > 0 ? -1 : 1, p = farm.u + s * (l.x0 + l.x1) / 2; open(p, 6); }
    const gaps = () => { const out = []; let x = a0; for (const [p, q] of [...busy].sort((m, n) => m[0] - n[0])) { out.push([x, p]); x = q; } out.push([x, a1]); return out.filter(([p, q]) => q - p > 1); };
    { const g = gaps().filter(([p, q]) => q - p > FW + 30), at = g.length && R.pick(g); if (at) { const a = round(R.range(at[0] + 12, at[1] - FW - 12)); busy.push([a - 6, a + FW + 6, 'farm']); steading(a); } }
    for (const [p, q] of gaps()) { const n = max(1, round((q - p) / R.range(...K.parcel))); for (let i = 0; i < n; i++) { const c0 = p + (q - p) * i / n, c1 = p + (q - p) * (i + 1) / n; field(c0, c1, D0, D1, pick(false)); if (i) row(c0, Z(D0 + 14), c0, Z(D1), 42, hard); } }
    // behind them
    row(a0, Z(D1 + 3), a1, Z(D1 + 3), 46, ['maple', 'oak', 'birch', 'spruce']); { const n = max(2, round((a1 - a0) / R.range(...K.parcel))); for (let i = 0; i < n; i++) { const c0 = a0 + (a1 - a0) * i / n, c1 = a0 + (a1 - a0) * (i + 1) / n; field(c0, c1, D1 + 7, far - 6, pick(true)); if (i && R.chance(0.6)) row(c0, Z(D1 + 10), c0, Z(far - 14), 40, hard); } }

    /** House, lane, barn and silos, from u = a on. The barn is on the side away from town or towards it. */
    function steading(a) {
      const flip = R.chance(0.5), F = K.farm, hu = flip ? a + F.yard + F.gap + F.house / 2 : a + F.house / 2, bu = flip ? a + F.yard / 2 : a + F.house + F.gap + F.yard / 2, rot = side > 0 ? PI : 0, s = side > 0 ? -1 : 1, base = (u, v, wd, dp, H) => ({ u, v, x: u, z: v, y: 0, rot, w: wd, depth: dp, side, row: B.row, col: B.col, i: id++, core: false, first: false, inner: true, near: true, onMain: false, corner: false, shop: false, farmed: true, detail: 0, num: 1200 + id * 14, house: H, items: [], fences: [], beds: [], lawn: { tint: R.range(-0.03, 0.03), dry: 0.7, stripes: -1 } });
      const V = 58, lot = base(hu, side * V, F.house, 150, makeHouse(stream(S.seed, `farmhouse/${B.row}/${B.col}`), 62, [], { layouts: ['storeyHalf', 'detached', 'storeyHalf', 'bungalow'] })), H = lot.house, d = H.drive; d.mat = 'gravel'; H.pads = [...(H.pads || []), { x0: d.x0, x1: d.x1, z0: 0, z1: V - 15.5, mat: 'gravel' }]; open(hu + s * (d.x0 + d.x1) / 2, (d.x1 - d.x0) / 2);
      if (-d.z0 > 15) lot.items.push({ t: 'car', kind: 'pickup', col: R.pick(['#7d1f1f', '#24405e', '#f0f0ec', '#3f5a48']), x: (d.x0 + d.x1) / 2, z: -10, rot: PI, solid: [3.2, 8] }); lot.items.push({ t: 'mailbox', x: d.x0 - 4, z: V - 19, rot: PI / 2, col: '#8d9296', solid: [0.5], r: 0 }); B.lots.push(lot); S.lots.push(lot);
      for (const [x, z] of [[-46, 14], [44, 16], [-52, -60], [50, -84], [-20, -118], [22, -124]]) { const px = hu + s * x, pz = side * V - side * z; if (abs(x - (d.x0 + d.x1) / 2) > 13 && (x < H.x0 - 13 || x > H.x1 + 13 || z < H.rear - 22 || z > 10)) tree(px, pz, ['maple', 'oak', 'maple'], 1.1); } for (let x = -56; x < 58; x += 13) tree(hu + s * x, side * (V + 142), ['spruce'], 0.95);
      const col = R.pick(RED), red = col === RED[0] || col === RED[1], bw = R.range(38, 46), bd = R.range(58, 74), bx = -s * (flip ? -1 : 1) * R.range(28, 36), z1 = -96, main = { x0: bx - bw / 2, x1: bx + bw / 2, z0: z1 - bd, z1, y: 0, h: 14, roof: { type: 'barn' }, skin: ['batten', col] }, lx = bx - Math.sign(bx) * (bw / 2 + 16), P = { x0: lx - 7, x1: lx + 7, z0: z1 - 30, mat: 'gravel' }, cx = bx;
      const yard = base(bu, side * W, F.yard, K.front - 26, { layout: 'barn', red, sid: ['batten', col], trim: red ? '#e6e0d2' : '#756b60', roofCol: R.pick(['#8d9296', '#7b6f66', '#a9adae']), vols: [main], main, dormers: [], windows: [], gdoors: [], lamps: [], chimney: null, deck: null, detGarage: null, x0: main.x0, x1: main.x1, front: z1, back: main.z0, rear: main.z0, side: 1, door: { x: cx, z: z1, y: 0 }, porch: { kind: 'none', x0: cx - 1, x1: cx + 1, z0: z1, z1: z1 + 0.5, y: 0, stair: cx }, drive: P, pads: [{ x0: min(lx - 7, main.x0), x1: max(lx + 7, main.x1), z0: z1, z1: z1 + 40, mat: 'gravel' }, { x0: P.x0, x1: P.x1, z0: 0, z1: 10.5, mat: 'gravel' }] });
      const o = Math.sign(bx), at = (t, x, z, solid, q = {}) => yard.items.push({ t, x, z, rot: 0, solid, r: R.next(), ...q }); for (let i = 0, n = R.int(1, 3); i < n; i++) at('silo', bx + o * (bw / 2 + 11) + 0, z1 - 14 - i * 21, [8], { h: R.range(40, 58), col: R.pick(['#c9c6bd', '#c9c6bd', '#2f4f73', '#b7bcbe']) });
      const sx = -o * 72; at('driveshed', sx, -112, [19, 27], { col: R.pick(['#a9b0b2', '#8d9ca6', '#b7a98e', '#6f7d70']) }); at('tractor', lx - o * 2, z1 + 22, [4, 7.5], { rot: R.range(-0.6, 0.6), col: R.pick(['#2f6b34', '#b03024', '#2b5f9a']) }); for (let i = 0; i < 4; i++) at('bale', bx + o * (14 - i * 5.2), z1 + 9, [2.4, 2.5], { rot: PI / 2 }); if (R.chance(0.6)) at('flat', sx, -66, [4.25, 22], { rot: PI / 2, load: 0.9 });
      open(bu + s * lx, 7); B.lots.push(yard); S.lots.push(yard);
    }
  }

  // ── Hydro poles on out along the main road, trees along the roads ──
  const sd = S.poleSide, lanes = S.blocks.filter((b) => b.country && (sd > 0 ? b.v0 > 0 : b.v1 < 0)).flatMap((b) => b.spans[sd > 0 ? 'a' : 'b']), mine = farm && farm.side === sd ? farm.poles : [], out = [], bad = (u) => [A.u0, A.mid, A.u1].some((x) => abs(u - x) < 32) || lanes.some(([a, c]) => u > a - 5 && u < c + 5) || mine.some((p) => abs(p.u - u) < 50);
  for (let u = A.u1 - 60; u > A.u0 + 34; u -= K.pole) { let q = u; for (const d of [0, 14, -14, 26, -26, 40, -40]) if (!bad(u + d)) { q = u + d; break; } if (!bad(q)) out.push({ u: q, v: sd * 18.2, line: 0 }); }
  if (farm) for (const p of mine) out.push(p); out.sort((a, b) => a.u - b.u); out.forEach((p, i) => { p.out = true; p.lamp = false; p.can = i % 3 === 1; }); S.poles = [...out, ...S.poles];
  for (const B of S.blocks) if (B.country) for (const [z, sp] of [[B.v0 + 5, B.spans.a], [B.v1 - 5, B.spans.b]]) for (let u = B.u0 + TR.range(40, 90); u < B.u1 - 46; u += TR.range(70, 210)) if (!sp.some(([a, c]) => u > a - 16 && u < c + 16) && !(farm && abs(u - farm.u) < farm.w / 2 + 20 && abs(z) < 40) && !S.poles.some((p) => abs(p.u - u) < 16 && abs(p.v - z) < 10)) tree(u, z, hard);
}

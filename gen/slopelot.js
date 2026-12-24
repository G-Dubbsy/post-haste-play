// gen/slopelot.js: the sledding hill at the edge of town, the one place where the ground under a Project is not level. Plain data, no three.js.
//
//   laySlope(S, dim)                    when the country is laid (gen/areas.js) and before the hills (gen/hills.js): finds a free field along the main road, puts the hill on it and its address 'h1' at the end of S.sites. Sets S.land.rise (shared/rise.js)
//   slopeProject(S, seed, want, k)      the record every other Project has: chain link, wood or page wire, down one side of the hill, along the foot, up the other side, now and then with one foot corner round. Both ends meet an old rail fence
//   No free field: the town has no such hill. Its own random streams, so every other Project keeps its yard.
import { stream } from './rand.js';
import { lotToWorld } from './lot.js';
import { specFor } from '../fence/model.js';
import { woodWords } from '../fence/wood.js';
import { farmWords } from '../fence/farm.js';
import { BEND } from '../fence/bend.js';
const { abs, min, max, round, ceil, sin, cos, hypot, PI } = Math;

/** Everything to change is here, in feet. high: the top of the hill. foot, top, back: from the middle of the road to where it starts, is up, and starts down again. wet: the soft spots along the foot, [how far along, how big]. The fence: how wide, how far down the hill, how far its front stands from the road. wood, farm: how often it is a wood fence, page wire; the rest is chain link. tube: the lengths of a farm gate. bend: how often one foot corner goes round in short pieces instead of square, round: its radius. */
export const SLOPE = { high: [13, 18], foot: 34, top: 200, back: 246, flat: 60, side: [150, 176], wide: [54, 66], long: [70, 84], front: 58, gate: 5, wet: [[0.04, 9], [0.4, 7]], heights: [4, 5, 5, 6], wood: 0.35, farm: 0.18, tube: [10, 12, 14], bend: 0.35, round: [22, 26], lvl: 1 };

export function laySlope(S, dim) {
  const A = S.areas; S.land.rise = null; if (!A) return; const K = SLOPE, R = stream(S.seed, 'slope lot'), V = S.inner.v1 - 24, can = [], need = K.side[0] + 6;
  for (const [a, b, last] of [[A.mid + 34, A.u1 - 26, 1], [A.u0 + 60, A.mid - 34, 0]]) for (const side of [1, -1]) {
    const busy = S.lots.filter((l) => l.side === side && l.u + l.w / 2 > a && l.u - l.w / 2 < b && (l.farmed || l.field)).map((l) => [l.u - l.w / 2, l.u + l.w / 2]).sort((p, q) => p[0] - q[0]); let x = a;
    for (const [p, q] of [...busy, [b, b]]) { if (p - x >= need * 2) can.push({ x0: x, x1: p, side, last }); x = max(x, q); }
  }
  // beside ground that is level anyway: the edge of town, or the farmer's field. So the road keeps its hills
  const F = S.lots.find((l) => l.field), flats = [[A.u1 - 70, A.u1], ...(F ? [[F.u - F.w / 2 - 40, F.u + F.w / 2 + 40]] : [])], spots = can.flatMap((g) => { const half = min(K.side[1], (g.x1 - g.x0) / 2 - 4); return [g.x0 + half, g.x1 - half].map((x) => ({ x, half, side: g.side, far: min(...flats.map(([p, q]) => max(p - x, x - q, 0))) })); });
  const G = spots.sort((p, q) => p.far - q.far)[0]; if (!G) return; const { half, side } = G, cx = round(G.x), h = R.range(...K.high);
  S.land.rise = { x: cx, side, h, d: [K.foot, K.top, K.back, min(V - 6, K.back + 250)], w: [K.flat, half] };
  // the fields that were here: the hill is mown grass
  const B = S.blocks.find((b) => b.country && b.u0 < cx && b.u1 > cx && (side > 0 ? b.v0 >= 0 : b.v1 <= 0)), W = 130, box = { x0: cx - W, x1: cx + W, z0: side > 0 ? 18 : -(K.back + 14), z1: side > 0 ? K.back + 14 : -18 }, hit = (q) => q.x0 < box.x1 && q.x1 > box.x0 && q.z0 < box.z1 && q.z1 > box.z0, on = (x, z) => x > box.x0 && x < box.x1 && z > box.z0 && z < box.z1;
  const gone = [...S.crops, ...S.pastures].filter(hit), was = (x, z) => on(x, z) || gone.some((q) => x > q.x0 - 7 && x < q.x1 + 7 && z > q.z0 - 7 && z < q.z1 + 7);
  S.crops = S.crops.filter((q) => !hit(q)); S.pastures = S.pastures.filter((q) => !hit(q)); for (const q of S.plots) q.fences = q.fences.filter((f) => !was(q.x + (f.a[0] + f.b[0]) / 2, q.z + (f.a[1] + f.b[1]) / 2)); S.plots = S.plots.filter((q) => !(was(q.x, q.z) && q.items.length) && (q.items.length || q.fences.length)); S.trees = S.trees.filter((t) => !(abs(t.x - cx) < 100 && t.z * side > 14 && t.z * side < K.back + 8));
  const w = 2 * W, v = side * dim.walk1, Z = (d) => -(d - dim.walk1), hut = [-34, Z(K.top + 20)];
  const vol = { x0: hut[0] - 7, x1: hut[0] + 7, z0: hut[1] - 5, z1: hut[1] + 5, y: 0, h: 9, skin: ['batten', R.pick(['#8a3a2c', '#3f5a48', '#6d5a45'])], roof: { type: 'flat' } };
  const house = { layout: 'place', sid: vol.skin, trim: '#e6e2d8', band: '#e6e2d8', roofCol: '#6f7577', vols: [vol], main: vol, dormers: [], windows: [], gdoors: [], lamps: [], docks: [], chimney: null, deck: null, detGarage: null, sign: { x: hut[0], y: 7.6, z: hut[1] + 5.3, w: 11, h: 1.4, text: 'SLEDDING HILL' }, x0: vol.x0, x1: vol.x1, front: vol.z1, back: vol.z0, rear: vol.z0, side: 1, base: 0, door: { x: hut[0] - 3, z: hut[1] + 5, y: 0 }, porch: { kind: 'none', x0: hut[0] - 5, x1: hut[0] - 1, z0: hut[1] + 5, z1: hut[1] + 6.5, y: 0, stair: hut[0] - 3 }, drive: { x0: 74, x1: 84, z0: -22, mat: 'gravel' }, pads: [] };
  const cw = R.range(...K.wide) / 2, long = R.range(...K.long), f = Z(K.front), pts = [[-cw, f - long], [-cw, f], [cw, f], [cw, f - long]], gate = R.range(cw * 0.7, cw * 1.3), k = side > 0 ? -1 : 1;
  const lot = { u: cx, v, x: cx, z: v, y: 0, rot: side > 0 ? PI : 0, w, depth: K.back + 10 - dim.walk1, side, row: B.row, col: B.col, i: 90, core: false, first: false, inner: true, near: true, onMain: false, corner: false, shop: false, place: 'hill', slope: true, customer: true, key: 'h1', detail: 1, num: 1100 + (S.seed % 40) * 2 + (side > 0 ? 1 : 0), house, items: [], fences: [], beds: [], lawn: { tint: 0.01, dry: 0.45, stripes: 0 },
    curb: -20, plan: { shape: 'hill', pts, closed: false, gates: [{ side: 1, at: gate, width: K.gate }], house: false, inside: [0, f - 24], start: [cw + 12, f + 6], ring: null, line: { cw, front: f, back: f - long }, where: 'down both sides of the sledding hill and along the foot of it', gate: `${K.gate} ft walk gate at the foot`, corners: 2, looks: [['foot', [cw + 40, 9, f + 26], [0, 5, f - 40]], ['down', [-cw - 22, 8, f - long - 18], [cw, 2, f + 10]]] } };
  for (const [x, d] of [[16, K.top + 14], [34, K.top + 14]]) lot.items.push({ t: 'bench', x, z: Z(d), rot: 0, solid: [2.9, 1], r: R.next() }); lot.items.push({ t: 'trashcan', x: 25, z: Z(K.top + 15), rot: 0, solid: [1.1], r: R.next() });
  const at = (x, z) => lotToWorld(lot, x, z), [ax, az] = at(-20, Z(K.top + 6)), [bx, bz] = at(28, Z(K.top + 24)); lot.play = [{ x0: min(ax, bx), x1: max(ax, bx), z0: min(az, bz), z1: max(az, bz), n: 3, role: 'kid' }];
  B.lots.push(lot); B.spans[side > 0 ? 'a' : 'b'].push([...[cx + k * 74, cx + k * 84].sort((p, q) => p - q), 'gravel']); S.lots.push(lot); S.sites.push(lot);
  for (let t = 0, n = 0; t < 60 && n < 7; t++) { const x = R.range(-W + 12, W - 12), d = R.range(60, K.back - 6); if (abs(x) < cw + 34) continue; const [wx, wz] = at(x, Z(d)); if (S.trees.some((q) => hypot(q.x - wx, q.z - wz) < 24)) continue; const kind = R.pick(['maple', 'oak', 'spruce', 'spruce']); S.trees.push({ x: wx, z: wz, kind, s: R.range(0.85, 1.15), rot: R.range(0, 6.28), tint: R.pick(kind === 'spruce' ? S.season.conifer : S.season.leaf), near: true, yard: true }); n++; }
}

/** The low spots of the hill, where the rain water runs to: along the foot of the fence. Nothing on any other address. */
export const lowOf = (S, J) => { if (J.shape !== 'hill') return []; const [, a, b] = J.points; return SLOPE.wet.map(([k, r]) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, r]); };

/** The line with its right foot corner taken off round, in short straight pieces like the round corner of a back yard (fence/bend.js). */
function roundFoot(P, r) {
  const [a, b, c, d] = P.pts, n = max(3, ceil(r * PI / 2 / BEND.curve.piece - 0.35)), arc = Array.from({ length: n + 1 }, (_, i) => { const t = i / n * PI / 2; return [c[0] - r + sin(t) * r, c[1] - r + cos(t) * r]; }); return [a, b, ...arc, d];
}

export function slopeProject(S, seed, want = {}, k = 0) {
  const lot = S.customer, P = lot.plan; if (want.old || (want.shape && want.shape !== 'hill') || (want.kind && !['chain', 'wood', 'farm'].includes(want.kind))) return null;
  const R = stream(seed, k ? `at slope/${k}` : 'at slope'), at = ([x, z]) => lotToWorld(lot, x, z), roll = R.next(), wood = want.kind ? want.kind === 'wood' : roll < SLOPE.wood, farm = want.kind ? want.kind === 'farm' : !wood && roll > 1 - SLOPE.farm, h = R.pick(SLOPE.heights), black = R.next() < 0.3, B = stream(seed, k ? `slope line/${k}` : 'slope line'), bent = !farm && (want.bend ? want.bend === '1' : B.next() < SLOPE.bend), pts = bent ? roundFoot(P, B.range(...SLOPE.round)) : P.pts, points = pts.map(at); let feet = 0; for (let i = 1; i < points.length; i++) feet += hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  const foot = pts[2][0] - pts[1][0], tube = B.pick(SLOPE.tube), gates = farm ? [{ side: 1, at: foot / 2, width: tube }] : bent ? [{ ...P.gates[0], at: min(P.gates[0].at, foot - 9) }] : P.gates;
  const spec = farm ? specFor({ kind: 'farm', hot: want.hot === '1' }) : wood ? specFor({ kind: 'wood', style: want.style || R.pick(['privacy', 'picket']), stain: want.stain || 'cedar', height: want.height }) : specFor({ height: want.height || h, colour: want.colour === 'galvanized' ? 'galv' : want.colour || (black ? 'black' : 'galv'), weight: want.weight || 'light' });
  const corners = pts.length - 2, par = round((farm ? 1.9 : wood ? 3.1 : 2.35) * feet * 1.15 + 14 * corners + 22 + 25), gate = farm ? `${tube} ft tube gate at the foot` : wood ? P.gate.replace('walk gate', 'wood gate') : P.gate, where = bent ? 'down both sides of the sledding hill and round the foot of it, one corner in a curve' : P.where;
  return { shape: 'hill', points, lot: pts, closed: false, pads: [], gates, gaps: [], spec, house: false, inside: at(P.inside), start: at(P.start), words: farm ? `${farmWords(feet, gate, spec.hot)}, ${where}` : `${round(feet)} ft of ${wood ? woodWords(spec) : `${spec.height} ft ${spec.colour === 'black' ? 'black ' : ''}chain link`}, ${where}, ${gate}`, feet, par, things: [], fences: [-1, 1].map((s) => { const [x, z] = pts.at(s < 0 ? 0 : -1); return { kind: 'rail', a: [x + s * 0.9, z], b: [x + s * 26, z], age: 0.6 }; }), colour: spec.colour, weight: spec.weight, key: { shape: 'hill', height: spec.height, colour: spec.colour, gate, bent } };
}

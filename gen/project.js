// gen/project.js — what fence the customer wants: the shape, the gates, the height, the colour. Plain data, no three.js.
//
//   makeProject(S, seed, want = {}, k = 0) -> { shape, points: [[x, z] world], lot: [[x, z] lot feet], closed, gates: [{ side, at, width }],
//        gaps: [line numbers somebody else's fence already covers], spec, house: true when the ends tie into the house,
//        inside: [x, z], start: [x, z] where the machine waits, words, feet, par (seconds for gold), things, fences }
//   pickProject(S, seed, want, memory) -> a Project that is not too like the last three (memory: list of keys, or null)
//   dressProject(S, J) -> puts the Project's own things (shed, trampoline, the neighbour's fence) into the street's solids.
//                        Call before the town is drawn and the collider made.
// Its own random stream, so nothing else in the town changes. Both players work it out from the same seed.
// Lot feet: x across the lot (0 in the middle), z = 0 at the front lot line and negative going back (gen/house.js).
// Gates: side = the line from point k to point k + 1, at = feet along it.
import { SLIDE } from '../fence/slide.js';
import { stream } from './rand.js';
import { lotToWorld } from './lot.js';
import { fenceTall, solidsAt, gapTo, sortSolids } from './solids.js';
import { specFor, makeFence } from '../fence/model.js';
import { poolLayout, clearForPool } from './pool.js';
import { woodWords } from '../fence/wood.js';
import { withOld } from '../fence/old.js';
import { tempLayout } from './temp.js';
import { tempWords } from '../fence/temp.js';
import { farmProject } from './farm.js';
import { placeProject } from './places.js';
import { BEND, bendLayout } from '../fence/bend.js';

const { abs, min, max, hypot } = Math;
export const SHAPES = ['temp', 'pool', 'compound', 'slidegate', 'back', 'neighbour', 'both', 'jog', 'drive', 'front', 'dogrun', 'slant', 'curve', 'jogtree'];
const BENT = ['slant', 'curve', 'jogtree'];      // lines that are not square: laid out in fence/bend.js
const NAME = { compound: 'storage yard beside the shop', slidegate: 'works yard', back: 'full back yard', neighbour: "back yard, the neighbour's fence on one side", both: 'back and two returns, the neighbours have the sides', jog: 'back yard, jogging round the shed', drive: 'back yard', front: 'front yard', dogrun: 'dog run off the back of the house', pool: 'pool enclosure round the pool deck', slant: 'back yard, one line at an angle', curve: 'back yard, one line in a curve', jogtree: 'back yard, the line steps in' };
// How often each comes up. Corner lots: not done, the street has none to give.
const WOOD = ['back', 'neighbour', 'both', 'jog', 'drive'];      // the back-yard shapes that roll wood about 1 time in 4
const ODDS = [['back', 5], ['neighbour', 3], ['both', 2], ['jog', 2], ['drive', 5], ['front', 2], ['dogrun', 3], ['pool', 4], ['temp', 5]];      // temp: about 1 in 6
/** How many Projects of each kind have driven posts, 0..1 (no dog runs, and none with fewer line posts than `least`: that brings 0.45 down to about 1 in 3 of them all). every: how many of those drive every post, not just the line posts. machine: how many of the big ones (industrial) bring the machine with the post pounder, which drives them all. Guesses. */
export const DRIVEN = { chain: 0.45, industrial: 0.67, wood: 0.2, panel: 0.25, every: 0.4, machine: 0.6, least: 4 };
/** For the words on the board and the cards. */
export const drivenWords = (spec) => (!spec.driven || spec.farm ? '' : spec.driven === 'machine' ? ', every post driven by machine' : spec.driven === 'all' ? ', every post driven' : ', driven line posts');
// Things that can be in the yard: half sizes to keep clear, and what is solid.
const THINGS = { shed: { h: [6.5, 5.5], solid: [5, 4] }, garden: { h: [11, 8] }, trampoline: { h: [8, 8], solid: [6.6] }, swings: { h: [9, 6], solid: [7.5, 1.2] }, kidpool: { h: [4, 4] }, pool: { h: [16.5, 10.5], solid: [12, 6] }, apron: { h: [1, 1] }, lane: { h: [0, 0] }, linetree: { h: [2, 2], solid: [0.9] }, powerbox: { h: [3, 3], solid: [1.8, 1.5], top: 3.4 } };

/** How far the house reaches out to side s (+1 / -1) at depth z, or null when nothing of it is there. */
export function wallAt(H, s, z) {
  let w = null; for (const v of H.vols) if (z > v.z0 + 0.5 && z < v.z1 - 0.5) w = w === null ? (s > 0 ? v.x1 : v.x0) : s > 0 ? max(w, v.x1) : min(w, v.x0);
  return w;
}
/** Somewhere to tie into the side wall on side s, `from` feet forward of the back corner, clear of a chimney and windows. */
function tieIn(H, s, R, back = true) {
  const C = H.chimney && abs(H.chimney.x) > 0 && (s > 0 ? H.chimney.x > H.x1 - 0.2 : H.chimney.x < H.x0 + 0.2) ? H.chimney : null;
  for (const k of [R.range(2.6, 4), 3, 4.5, 2.2, 6, 8]) {
    const z = back ? H.back + k : H.front - k, x = wallAt(H, s, z); if (x === null || wallAt(H, s, back ? z - 1.2 : z + 1.2) === null) continue;
    if (abs(x - (s > 0 ? H.x1 : H.x0)) > 0.3) continue;                                     // a bump-out further forward: tie to the main wall only
    if (C && abs(z - C.z) < C.d / 2 + 1.4) continue;
    if (H.windows.some((w) => w.face === (s > 0 ? 'r' : 'l') && abs(w.z - z) < w.w / 2 + 0.8 && w.y < 4)) continue;
    return { x: x + s * 0.45, z };
  }
  if (!back) return null;      // the front yard has its own way out
  // the outer wall stops further forward (a garage in front that sticks out): on to the wall that is there, never an end in the grass
  for (const k of [3, 4.5, 2.2, 6, 8, 1.4]) { const z = H.back + k, x = wallAt(H, s, z); if (x === null || wallAt(H, s, z - 0.8) !== x) continue; if (H.chimney && abs(H.chimney.x - x) < 3 && abs(z - H.chimney.z) < H.chimney.d / 2 + 1.4) continue; if (k > 1.4 && H.windows.some((w) => w.face === (s > 0 ? 'r' : 'l') && abs(w.z - z) < w.w / 2 + 0.8 && w.y < 4)) continue; return { x: x + s * 0.45, z }; }
  return null;
}
const weigh = (R, list) => { let t = 0; for (const [, w] of list) t += w; let r = R.next() * t; for (const [k, w] of list) if ((r -= w) <= 0) return k; return list[0][0]; };

/** One try at a shape. null when this lot can't take it. */
function layout(S, shape, R, try_ = 0) {
  const C = S.customer, H = C.house, L = S.line, cw = L.cw, hw = C.w / 2, back = L.back, o = L.open;
  const last = (s) => ({ x: (wallAt(H, s, H.back + 3) ?? (s > 0 ? H.x1 : H.x0)) + s * 0.45, z: H.back + 3 }), a = tieIn(H, o, R) || last(o), b = tieIn(H, -o, R) || last(-o);
  const retA = abs(o * cw - a.x), retB = abs(o * cw + b.x), walk = (seg, ret, from = 3) => ({ side: seg, at: min(from, ret - 6) + 2, width: 4 });
  const ring = [[a.x, a.z], [o * cw, a.z], [o * cw, back], [-o * cw, back], [-o * cw, b.z], [b.x, b.z]];
  const byHouse = () => (retA >= 9 ? { gates: [walk(0, retA)], gate: 'walk gate by the house' } : { gates: [{ side: 1, at: 5.5, width: 4 }], gate: 'walk gate round the corner' });
  const neighbour = (s, zf) => ({ kind: R.pick(['wood', 'wood', 'chain']), a: [s * hw, zf + 5], b: [s * hw, back - 1.6], age: R.next() });
  const deep = (pts) => [(pts[0][0] + pts.at(-1)[0]) / 2 * 0.3, (min(a.z, b.z) + back) / 2];
  switch (shape) {
    case 'back': return { pts: ring, ...byHouse(), house: true, mid: deep(ring) };
    case 'neighbour': return { pts: ring, gaps: [3], ...byHouse(), fences: [neighbour(-o, b.z)], house: true, mid: deep(ring) };
    case 'both': { const g = retA >= 9 ? [walk(0, retA)] : retB >= 9 ? [walk(4, retB)] : [{ side: 2, at: cw, width: 4 }];
      return { pts: ring, gaps: [1, 3], gates: g, gate: g[0].side === 2 ? 'walk gate in the back' : 'walk gate by the house', fences: [neighbour(o, a.z), neighbour(-o, b.z)], house: true, mid: deep(ring) }; }
    case 'jog': { if (cw < 22 || L.front - back < 34) return null; const w = 13, d = 12, x = -o * (cw - w);
      const pts = [ring[0], ring[1], ring[2], [x, back], [x, back + d], [-o * cw, back + d], ring[4], ring[5]];
      return { pts, ...byHouse(), house: true, mid: deep(ring), things: [{ t: 'shed', x: -o * (cw - 6.2), z: back + 5.6, rot: 0, col: R.pick(['#8c3b2e', '#4d6a7a', '#d8d2c2', '#5d6f52']) }] }; }
    case 'drive': { if (retA < 14) return null; const gw = Math.floor(min(12, retA - 4)), side = (H.drive.x0 + H.drive.x1) / 2 * o > 0;
      const g = [{ side: 0, at: retA - 2 - gw / 2, width: gw }]; if (retB >= 9) g.push(walk(4, retB, retB - 5.4));
      return { pts: ring, gates: g, gate: `${gw} ft double drive gate on the ${side ? 'driveway' : 'wide'} side${g.length > 1 ? ', walk gate on the other' : ''}`, house: true, drive: true, mid: deep(ring) }; }
    case 'slant': case 'curve': case 'jogtree': return bendLayout(shape, { ring, gate: byHouse(), cw, back, hw, o, mid: deep(ring), R, try_, leaf: S.season?.leaf ? R.pick(S.season.leaf) : undefined });
    case 'front': {
      const d = H.drive, dm = (d.x0 + d.x1) / 2, s = dm > 0 ? -1 : 1, t = tieIn(H, s, R, false); if (!t) return null;
      let e = dm > 0 ? d.x0 - [2.4, 4, 5.5][try_ % 3] : d.x1 + [2.4, 4, 5.5][try_ % 3]; const zl = -3.5; if (abs(e - s * cw) < 16) return null;
      let ze = null; for (const v of H.vols) if (e > v.x0 && e < v.x1) ze = max(ze ?? -1e9, v.z1); const P = H.porch; if (e > P.x0 - 0.5 && e < P.x1 + 0.5) ze = max(ze ?? -1e9, P.z1);
      let end; if (ze !== null) end = [[e, ze + 0.45]]; else { const u = tieIn(H, -s, R, false); if (!u) return null; if (abs(e - u.x) < 3.5) { e = u.x; end = [[u.x, u.z]]; } else end = [[e, u.z], [u.x, u.z]]; }
      const pts = [[t.x, t.z], [s * cw, t.z], [s * cw, zl], [e, zl], ...end];
      // the walk gate where the front path comes through: along the drive, or out to the sidewalk. Else the middle of the front.
      const path = C.items.find((i) => i.t === 'path'); let gate = { side: 2, at: abs(P.stair - s * cw), width: 4 };
      if (path) { const far = path.x0 > path.to.x1 + 4 ? path.to.x1 : path.x1 < path.to.x0 - 4 ? path.to.x0 : null; if (far !== null && path.to.z0 < path.z0) gate = { side: 3, at: zl - (path.z0 + 2), width: 4 }; }
      const len = hypot(pts[gate.side + 1][0] - pts[gate.side][0], pts[gate.side + 1][1] - pts[gate.side][1]); if (try_ >= 3 || gate.at < 4 || gate.at > len - 4) gate = { side: 2, at: abs(e - s * cw) / 2, width: 4 };
      return { pts, gates: [gate], gate: 'walk gate at the front path', house: true, height: 4, mid: [(s * cw + e) / 2, (zl + t.z) / 2], start: [(s * cw + e) / 2, zl + 8] };
    }
    case 'pool': return poolLayout(S, R);      // V5: gen/pool.js
    case 'temp': return tempLayout(S, R, try_, (k) => layout(S, k, R, try_));      // rented panels: gen/temp.js
    case 'compound': {                                  // the shop's storage yard: 8 ft, three strands, a gate a truck fits through
      if (H.layout !== 'shop') return null; const x = H.x1 + 0.45, zf = H.dock.front, zb = H.dock.back, g = H.dock.x - x;
      return { pts: [[x, zf], [cw, zf], [cw, zb], [x, zb]], gates: [{ side: 0, at: g, width: 20 }], gate: '20 ft double drive gate', house: true, drive: true, barb: 3, mid: [H.dock.x + 26, (zf + zb) / 2 - 2], start: [H.dock.x + 26, zf - 12] };
    }
    case 'slidegate': {                                 // the same yard, shut by a gate that rolls sideways on two big posts (fence/slide.js): the opening at the end by the building, the tail behind the fence beside it
      if (H.layout !== 'shop') return null; const x = H.x1 + 0.45, zf = H.dock.front, zb = H.dock.back, g = H.dock.x - x, side = cw - x; const two = R.chance(0.5) ? [24, 20] : [20, 24]; for (const w of side > SLIDE.long ? [30, ...two] : two) { const tail = Math.ceil(w * SLIDE.tail), at = max(g, w / 2 + 4.6); if (at + w / 2 + tail > side - 2 || at + w * 1.5 + tail > side) continue;      // open, all of it stays short of the corner
       
        return { pts: [[x, zf], [cw, zf], [cw, zb], [x, zb]], gates: [{ side: 0, at, width: w, slide: 1, tail }], gate: `${w} ft cantilever slide gate`, slide: w, house: true, drive: true, barb: 3, mid: [H.dock.x + 26, (zf + zb) / 2 - 2], start: [H.dock.x + 26, zf - 12] }; }
      return null;
    }
    case 'dogrun': {
      const M = H.main, zw = M.z0, D = R.pick([14, 16]), w = R.pick([10, 12]), dk = H.deck, door = H.patio?.x;
      for (let xa = M.x0 + 1.5; xa + w <= M.x1 - 1.5; xa += 1) {
        const xb = xa + w; if (dk && xb > dk.x0 - 1.5 && xa < dk.x1 + 1.5) continue; if (door !== undefined && door > xa - 3.5 && door < xb + 3.5) continue;
        if (H.vols.some((v) => v !== M && v.z0 < zw - 0.2 && v.z1 > zw - D - 2 && v.x1 > xa - 2 && v.x0 < xb + 2)) continue;
        if (H.windows.some((q) => q.face === 'b' && q.y < 3 && q.x > xa - 1 && q.x < xb + 1)) continue;
        const pts = [[xa, zw - 0.45], [xa, zw - D], [xb, zw - D], [xb, zw - 0.45]];
        return { pts, gates: [{ side: 1, at: w / 2, width: 4 }], gate: 'walk gate at the end', house: true, mid: [(xa + xb) / 2, zw - D / 2], start: [(xa + xb) / 2 + (xa > 0 ? -1 : 1) * (w / 2 + 9), zw - D - 6] };
      }
      return null;
    }
  }
  return null;
}

/** True when no post or line would sit inside something solid (the house only where it ties in). */
function clear(S, J, pts) {
  const C = S.customer, n = pts.length;
  for (let k = 0; k + 1 < n; k++) {
    if (J.gaps?.includes(k)) continue; const [ax, az] = pts[k], [bx, bz] = pts[k + 1], len = hypot(bx - ax, bz - az);
    for (let s = 0; s <= len; s += 1) {
      const lx = ax + (bx - ax) * s / len, lz = az + (bz - az) * s / len, tie = J.house && ((k === 0 && s < 1.3) || (k === n - 2 && s > len - 1.3)), [x, z] = lotToWorld(C, lx, lz);
      for (const i of solidsAt(S, x, z)) { const o = S.solids[i]; if (o.tag === 'fence' || (tie && /house|porch/.test(o.tag || ''))) continue; if (gapTo(o, x, z) < 0.55) return false; }
    }
  }
  return true;
}
/** The machine, nose at the bit: does it fit somewhere with the bit on (x, z)? 16 ways round. No fence is up yet to stop it. */
export function reach(S, x, z) {
  for (let k = 0; k < 16; k++) { const h = k / 16 * Math.PI * 2, ux = Math.sin(h), uz = Math.cos(h), cx = x - ux * 5.5, cz = z - uz * 5.5; let ok = true;
    for (const [a, b] of [[0, 0], [-1.75, -2.6], [1.75, -2.6], [-1.75, 2.6], [1.75, 2.6], [0, 2.6], [0, -2.6]]) { const px = cx + uz * a + ux * b, pz = cz - ux * a + uz * b; if (solidsAt(S, px, pz).some((n) => S.solids[n].tag !== 'auger' && gapTo(S.solids[n], px, pz) < 0.15)) { ok = false; break; } }
    if (ok) return true; }
  return false;
}
/** Can a gate leaf w feet wide swing a quarter turn one way or the other from its hinge post? */
export function swings(S, hx, hz, ux, uz, nx, nz, w) {
  for (const out of [1, -1]) { let ok = true; for (let a = 0.15; a <= Math.PI / 2 && ok; a += 0.15) { const vx = ux * Math.cos(a) + nx * out * Math.sin(a), vz = uz * Math.cos(a) + nz * out * Math.sin(a); for (let d = 0.5; d <= w; d += 0.5) { const x = hx + vx * d, z = hz + vz * d; if (solidsAt(S, x, z).some((n) => S.solids[n].tag !== 'auger' && gapTo(S.solids[n], x, z) < 0.2)) { ok = false; break; } } } if (ok) return true; }
  return false;
}
/** Lines clear, every mark in reach of the bit, every gate swings, no scrap of a run. */
function sound(S, j) {
  if (!clear(S, j, j.pts)) return false; const C = S.customer, at = (x, z) => lotToWorld(C, x, z);
  const f = makeFence({ points: j.pts.map(([x, z]) => at(x, z)), gates: j.gates, gaps: j.gaps || [], house: j.house, inside: at(...j.mid), closed: !!j.closed, pads: j.pad ? [j.pad.map(([x, z]) => at(x, z))] : [], spec: j.temp ? specFor({ kind: 'temp' }) : {} });
  if (f.runs.some((r) => !r.gate && r.len < 1.5) || f.runs.filter((r) => r.gate).length !== j.gates.length) return false;
  if (j.temp) j.panels = f.bays.filter((b) => !b.gate).length; if (!j.temp && !f.posts.every((p) => p.plate || reach(S, p.x, p.z))) return false;      // a post bolted to the deck needs no machine, temp panels stand on bases
  return f.runs.filter((r) => r.gate && !r.leaf.slide).every((r) => { const sd = f.sides[r.side]; return swings(S, sd.ax + sd.ux * r.s0, sd.az + sd.uz * r.s0, sd.ux, sd.uz, sd.nx, sd.nz, r.leaf.double ? r.len / 2 : r.len); });
}
/** Is a lot point inside the shape, and this far from every line of it? */
function within(pts, x, z, off) {
  let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; }
  if (!c) return false;
  for (let i = 0; i < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], L = hypot(bx - ax, bz - az) || 1, k = max(0, min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (L * L))); if (hypot(ax + (bx - ax) * k - x, az + (bz - az) * k - z) < off) return false; }
  return true;
}

export function makeProject(S, seed, want = {}, k = 0) {
  if (S.customer.place) return placeProject(S, seed, want, k); if (S.customer.field) return farmProject(S, seed, want, k); if (want.kind === 'farm' || want.shape === 'farm') return null;      // farm fence goes on the field and nowhere else (gen/farm.js)
  const R = stream(seed, k ? `project/${k}` : 'project'), C = S.customer, at = (x, z) => lotToWorld(C, x, z);
  // what the link asks for narrows the dice: kind=temp is the temp shape, kind=wood or kind=chain never rolls a pool or temp panels, an old fence to tear out (old=chain) rolls a back yard
  const oldAsked = want.old === 'chain' || want.old === 'wood' || want.old === '1', odds = ODDS.filter(([s]) => (!want.kind || (s !== 'pool' && s !== 'temp')) && (!oldAsked || WOOD.includes(s)));
  let shape = SHAPES.includes(want.shape) ? want.shape : want.kind === 'temp' ? 'temp' : weigh(R, odds.length ? odds : ODDS), J = null;
  // a line that is not square (fence/bend.js): asked for, or now and then where a plain back yard was rolled. Its own dice, so every other yard stays as it was
  const AR = stream(seed, k ? `angle/${k}` : 'angle'), bent = BENT.includes(want.shape) ? want.shape : !want.shape && !want.square && !oldAsked && (!want.kind || want.kind === 'chain') && BEND.from.includes(shape) && AR.next() < BEND.odds ? weigh(AR, BEND.kinds) : null;
  for (let t = 0; bent && t < 6 && !J; t++) { const j = layout(S, bent, AR, t); if (j && sound(S, j)) { J = j; shape = bent; } } if (!J && BENT.includes(shape)) shape = 'back';
  for (let t = 0; t < 6 && !J; t++) { const j = layout(S, shape, R, t); if (j && (sound(S, j) || (shape === 'back' && t === 5))) J = j; else if (t >= 2 && !want.shape) shape = 'back'; }
  if (!J) { shape = 'back'; J = layout(S, 'back', R); }
  // wood (fence/wood.js): asked for with kind=wood, or about 1 in 4 back yards. Its own random stream, so the other Projects of a seed stay as they were
  const WR = stream(seed, k ? `wood/${k}` : 'wood'), wood = !J.panel && !J.barb && !J.temp && (want.kind === 'wood' || (!want.kind && WOOD.includes(shape) && WR.next() < 0.25)), style = wood && (want.style || (shape === 'front' || shape === 'dogrun' ? 'picket' : WR.pick(['privacy', 'privacy', 'privacy', 'picket', 'boardonboard'])));
  const spec = wood ? specFor({ kind: 'wood', style, stain: want.stain || (WR.next() < 0.35 ? 'brown' : 'cedar'), height: want.height }) : J.temp ? specFor({ height: J.height || 6, kind: 'temp' }) : J.panel ? specFor({ height: want.height || R.pick([5, 5, 4, 6]), kind: 'panel' }) : J.barb ? specFor({ height: 8, barb: 3 }) : specFor({ height: want.height || J.height || R.pick([4, 5, 5, 6, 6, 6, 4, 5, 6, 6, 5, 4, 5, 6, 6, 4, 5, 6, 5, 8]), colour: want.colour === 'galvanized' ? 'galv' : want.colour || (R.next() < 0.4 ? 'black' : 'galv'), weight: want.weight || (R.next() < 0.35 ? 'heavy' : 'light') });
  // driven posts (fence/passes/drive.js): some Projects of every kind, more of the industrial ones. Asked for with posts=driven (the line posts), posts=all or posts=machine, never with posts=set. Its own random streams too: the first one says yes or no, the second how many of them and with what
  const chain = !J.temp, asked = ['driven', 'all', 'machine'].includes(want.posts); if (chain && want.posts !== 'set' && (asked || (shape !== 'dogrun' && stream(seed, k ? `driven/${k}` : 'driven').next() < (J.barb ? DRIVEN.industrial : wood ? DRIVEN.wood : J.panel ? DRIVEN.panel : DRIVEN.chain)))) {
    const n = makeFence({ points: J.pts, gates: J.gates, gaps: J.gaps || [], closed: !!J.closed, pads: J.pad ? [J.pad] : [], spec: { ...spec, driven: true } }).posts.filter((p) => p.driven).length; const D2 = stream(seed, k ? `drivenhow/${k}` : 'drivenhow'), all = D2.next() < DRIVEN.every, mach = D2.next() < DRIVEN.machine;
    if (n >= (asked ? 1 : DRIVEN.least)) spec.driven = asked ? (want.posts === 'driven' ? true : want.posts) : J.barb && mach ? 'machine' : all ? 'all' : true; }
  // One or two of the customer's own things in the yard, well clear of the line and of where the machine waits
  const things = [...(J.things || [])], big = shape === 'back' || shape === 'neighbour' || shape === 'both' || shape === 'jog' || shape === 'drive' || BENT.includes(shape);
  if (big) { const taken = [...(C.items || []).filter((i) => i.solid || i.t === 'birdbath').map((i) => [i.x, i.z, 3]), ...(C.house.deck ? [[(C.house.deck.x0 + C.house.deck.x1) / 2, (C.house.deck.z0 + C.house.deck.z1) / 2, 10]] : [])];
    for (const t of R.shuffle(['garden', 'trampoline', 'swings', 'kidpool', 'shed'].filter((t) => !things.some((q) => q.t === t))).slice(0, R.int(1, 2))) { const h = THINGS[t].h;
      for (let i = 0; i < 40; i++) { const x = R.range(-S.line.cw, S.line.cw), z = R.range(S.line.back, C.house.back - 8); if (!within(J.pts, x, z, max(h[0], h[1]) + 7) || taken.some(([tx, tz, r]) => hypot(tx - x, tz - z) < r + max(...h) + 2)) continue;
        const [wx, wz] = at(x, z); if (solidsAt(S, wx, wz).some((n) => gapTo(S.solids[n], wx, wz) < max(...h) + 1)) continue; things.push({ t, x, z, rot: 0, col: R.pick(['#8c3b2e', '#4d6a7a', '#d8d2c2', '#5d6f52']) }); taken.push([x, z, max(...h)]); break; } } }
  // the middle of the yard: on clear grass, not on the birdbath or a thing just put there
  const free = (x, z) => { const [wx, wz] = at(x, z); return within(J.pts, x, z, 3) && !solidsAt(S, wx, wz).some((n) => gapTo(S.solids[n], wx, wz) < 2.5) && !things.some((t) => hypot(t.x - x, t.z - z) < max(...THINGS[t.t].h) + 2); };
  for (let r = 0, done = free(...J.mid); r < 30 && !done; r += 1.5) for (let a = 0; a < 6.28 && !done; a += 0.5) { const x = J.mid[0] + Math.cos(a) * r, z = J.mid[1] + Math.sin(a) * r; if (free(x, z)) { J.mid = [x, z]; done = true; } }
  const points = J.pts.map(([x, z]) => at(x, z)), gaps = J.gaps || [];
  let feet = 0; for (let i = 1; i < points.length; i++) if (!gaps.includes(i - 1)) feet += hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]); if (J.closed) feet += hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]);
  const corners = J.closed ? J.pts.length : J.pts.length - 2 - gaps.length * 2 + 1, gates = J.gates.length;
  // Gold time: about 2 s a foot, more for every end, corner and gate. Guesses, to be played in.
  const par = Math.round(1.9 * feet + 14 * corners + 22 * gates + 25 * (1 + gaps.length) + (J.barb ? 0.5 * feet : 0) + (wood ? 0.8 * feet : J.temp || J.panel ? 0 : 0.25 * feet) + (J.temp ? 0 : 0.2 * feet));      // each post levelled after its pour. wood: stringers, every board, every post top
  const pads = J.pad ? [J.pad.map(([x, z]) => at(x, z))] : [], words = wood ? `${Math.round(feet)} ft of ${woodWords(spec)}${drivenWords(spec)}, ${J.say || NAME[shape]}, ${J.gate.replace('walk gate', 'wood gate')}` : J.temp ? tempWords({ ...J, spec, feet }) : J.panel ? `${Math.round(feet)} ft of ${spec.height} ft black ornamental panels${drivenWords(spec)}, ${NAME[shape]}, ${J.gate}` : `${Math.round(feet)} ft of ${spec.height} ft ${spec.colour === 'black' ? 'black ' : ''}chain link${J.barb ? ' and barbed wire' : ''}${drivenWords(spec)}, ${J.say || NAME[shape]}, ${J.gate}`;
  const gateKey = J.slide ? 'slide' : J.drive ? 'drive' : J.gate.split(' ').slice(-2).join(' ');
  return withOld({ shape, ...(J.slide ? { slide: J.slide } : null), ...(J.temp ? { what: J.what, where: J.where } : {}), points, lot: J.pts, closed: !!J.closed, pads, gates: J.gates, gaps, spec, house: J.house, inside: at(...J.mid), start: J.start ? at(...J.start) : null, words, feet, par, things, fences: J.fences || [], colour: spec.colour, weight: spec.weight, key: { shape, height: spec.height, colour: spec.colour, gate: gateKey } }, { seed, k, want, big: big && !J.pool && !BENT.includes(shape) });      // tear out and replace: fence/old.js
}

/** A Project not too like the last three: at least two of shape, height, colour and gate differ from each. */
export function pickProject(S, seed, want = {}, memory = null) {
  let J = makeProject(S, seed, want);
  const like = (a, b) => ['shape', 'height', 'colour', 'gate'].filter((k) => a[k] === b[k]).length > 2;
  for (let k = 1; memory?.length && k < 14 && memory.some((m) => like(J.key, m)); k++) J = makeProject(S, seed, want, k);
  return J;
}

/** The Project's own things, and the neighbours' fences it counts on, into the street before it is drawn. */
export function dressProject(S, J) {
  const C = S.customer; (C.items ||= []); (C.fences ||= []);
  for (const t of J.things) if (t.t === 'pool') clearForPool(S, t);
  for (const t of J.things) if (t.t === 'lane') for (const q of t.quads) { const xs = q.map((p) => p[0]), zs = q.map((p) => p[1]); (C.house.pads ||= []).push({ x0: min(...xs), x1: max(...xs), z0: min(...zs), z1: max(...zs), pts: q, mat: t.mat }); }      // the footpath a line follows
    else if (t.t === 'linetree') { const [x, z] = lotToWorld(C, t.x, t.z); S.trees.push({ x, z, kind: t.kind, s: t.s, rot: t.turn, tint: t.col, near: true, yard: true }); S.solids.push({ x, z, r: 0.9 * t.s, top: 30, tag: 'tree' }); C.items.push({ t: 'ring', x: t.x, z: t.z, rot: 0, r: 2.3 }); }
    else { const T = THINGS[t.t], it = { t: t.t, x: t.x, z: t.z, rot: t.rot, r: 0.5, col: t.col, solid: T.solid, ...(t.hw ? { hw: t.hw, hd: t.hd } : {}), ...(t.wx ? { wx: t.wx, wz: t.wz } : {}) }; C.items.push(it);
    if (T.solid) { const [x, z] = lotToWorld(C, t.x, t.z); S.solids.push(T.solid.length === 1 ? { x, z, r: T.solid[0], top: 8, tag: t.t } : { x, z, hx: T.solid[0], hz: T.solid[1], rot: C.rot + t.rot, top: T.top || 9, tag: t.t }); Object.assign(S.solids.at(-1), { of: it, lot: C }); } }
  for (const f of J.fences) { C.fences.push(f); const [ax, az] = lotToWorld(C, ...f.a), [bx, bz] = lotToWorld(C, ...f.b), L = hypot(bx - ax, bz - az); S.solids.push({ x: (ax + bx) / 2, z: (az + bz) / 2, hx: L / 2, hz: 0.25, rot: -Math.atan2(bz - az, bx - ax), top: 7, tag: 'fence', tall: fenceTall(f) }); }
  sortSolids(S);
}

/** A town the street turns down (side yards too tight for the machine to get round the back) can still take a front yard,
 *  where the machine never leaves the street side. About one in thirty such towns does, so front yards don't take over. */
export function frontOnly(S, seed) {
  if (stream(seed, 'tight').next() > 0.035) return false; const R = stream(seed, 'project');
  for (let t = 0; t < 3; t++) { const j = layout(S, 'front', R, t); if (j && sound(S, j)) return true; } return false;
}

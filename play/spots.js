// play/spots.js — round H: what the Project needs and where the orange boxes go. No three.js, so dev/haul-check.mjs can run it.
//
//   const { need, runNeed, total } = needs(fence)                  need[side][kind], runNeed[run][kind], total[kind], in pieces
//   const { spots, spotOf } = layout(fence, need, spot, clear, room)     spots: { x, z, h, sides, feet, have, used, want }, spotOf[side]
// Posts and concrete go by the post, pipe in sticks (10 ft residential, 21 ft industrial: shared/stock.js), mesh in 50 ft rolls, the gate by the gate.
import { insideBy, mixOf } from '../fence/model.js';
import { stock } from '../shared/stock.js';
import { offLine } from './room.js';
import { tempNeeds, ownerOf, bagJoints, clampJoints, braced } from '../fence/temp.js';
import { farmNeeds } from '../fence/farm.js';
import { frameLen, isSlide } from '../fence/slide.js';

/** The painted box, feet: long enough for the rail to lie in it. */
export const BOX = { get w() { return stock.rail > 12 ? 25 : 17; }, d: 13 };
/** How many more than its fence needs one box takes. After that it's full. */
export const CAP = { posts: 2, concrete: 2, pipe: 2, mesh: 1, gate: 0, panel: 1 };

export const KINDS = ['posts', 'concrete', 'pipe', 'mesh', 'gate', 'panel'];      // V5 panel last: the link sends them by position
const { max, ceil } = Math, none = () => ({ posts: 0, concrete: 0, pipe: 0, mesh: 0, gate: 0, panel: 0 });

export function needs(fence) {
  if (fence.spec.temp) { const t = tempNeeds(fence); return { ...t, total: Object.fromEntries(KINDS.map((k) => [k, t.need.reduce((a, n) => a + n[k], 0)])) }; }      // temp fence: bases, sandbags, braces, clamps (play/tempload.js)
  if (fence.spec.farm) { const t = farmNeeds(fence); return { ...t, total: Object.fromEntries(KINDS.map((k) => [k, t.need.reduce((a, n) => a + n[k], 0)])) }; }      // farm fence: wood posts, line posts, brace rails, rolls of page wire, the tube gate (play/farmload.js)
  const need = fence.sides.map(none), seen = new Set(), runNeed = [], padN = fence.sides.map(() => ({ posts: 0 })), drvN = fence.sides.map(() => ({ posts: 0 })), pan = !!fence.spec.panel, wood = !!fence.spec.wood;      // wood: a 2x4 for every stringer, a bundle of boards for every bay
  let rail = 0, wire = 0;      // padN: posts bolted to the deck, no concrete. drvN: driven ones, no concrete either      // what is left of a stick or a roll does the start of the next run
  fence.sides.forEach((s, i) => {
    for (const id of s.posts) if (!seen.has(id)) { seen.add(id); need[i].posts++; if (fence.posts[id].plate) padN[i].posts++; else if (fence.posts[id].driven) drvN[i].posts++; else need[i].concrete += mixOf(fence.posts[id]); }
    for (const k of s.runs) { const r = fence.runs[k], more = (have, size) => max(0, ceil((r.len - have) / size - 0.1)), n = runNeed[k] = wood ? { pipe: r.gate ? 0 : r.bays.length * fence.spec.rows, mesh: 0, gate: r.gate ? 1 : 0, panel: r.gate ? 0 : r.bays.length } : pan ? { pipe: 0, mesh: 0, gate: r.gate ? 1 : 0, panel: r.gate ? 0 : r.bays.length } : { pipe: r.gate ? 0 : more(rail, stock.rail), mesh: r.gate ? 0 : more(wire, 50), gate: r.gate ? 1 : 0 }; if (isSlide(r)) { n.gate = 0; n.mesh = ceil(frameLen(fence, r) / 50 - 0.1); }      /* a slide gate: its frame goes on the forks, never through a box (play/load.js), and it takes a roll of mesh */ if (!r.gate && !pan && !wood) { rail = max(0, rail + n.pipe * stock.rail - r.len); wire = max(0, wire + n.mesh * 50 - r.len); } for (const q in n) need[i][q] += n[q]; }
  });
  return { need, runNeed, padN, drvN, total: Object.fromEntries(KINDS.map((k) => [k, need.reduce((a, n) => a + n[k], 0)])) };
}

/** What is in the fence already, per side, as needs() counts it: a yard a crew left half done (play/site.js). Only what is finished; for a piece that is begun the material still lies there. */
export function usedUp(fence) {
  const { need, runNeed } = needs(fence), out = fence.sides.map(none), seen = new Set(), S = fence.spec; if (S.farm) return out;
  if (S.temp) { const o = ownerOf(fence); fence.sides.forEach((s, i) => { const u = out[i]; for (const id of new Set(s.posts)) if (o[id] === i && fence.posts[id].state === 'set') u.posts++; for (const p of bagJoints(fence, s, true)) if (p.bag === 1 || p.br === 1) u[braced(p) ? 'pipe' : 'concrete']++; const J = clampJoints(fence, s, true); if (J.length && J.every((p) => p.cl === 1)) u.mesh = need[i].mesh; for (const k of s.runs) { const r = fence.runs[k]; if (r.gate) u.gate += r.leaf.state === 'shut' || r.leaf.state === 'hung' ? 1 : 0; else u.panel += r.bays.filter((b) => fence.bays[b].pan === 1).length; } }); return out; }
  fence.sides.forEach((s, i) => {
    const u = out[i]; for (const id of s.posts) if (!seen.has(id)) { seen.add(id); const p = fence.posts[id]; if (p.state === 'set') { u.posts++; if (!p.plate && !p.driven) u.concrete += mixOf(p); } }
    for (const k of s.runs) { const r = fence.runs[k], n = runNeed[k]; if (r.gate) u.gate += r.leaf.state === 'shut' ? n.gate : 0; else if (S.wood) for (const b of r.bays) { const q = fence.bays[b]; if ((q.ws?.length || 0) >= S.rows) u.pipe += S.rows; if (r.wood.bd || (q.wb?.length && !q.wb.includes(99))) u.panel++; } else if (S.panel) u.panel += r.bays.filter((b) => fence.bays[b].pan === 2).length; else { if (r.rail.fin) u.pipe += n.pipe; if (r.mesh.state === 'tight') u.mesh += n.mesh; } }
  }); return out;
}

/** One box for every 75 to 115 ft of fence: short returns share the neighbour's, and a tight yard (play/room.js) gets one, off to the
 *  side. spot(side, along, in) gives [x, z, heading]. */
export function layout(fence, need, spot, clear, room = null, from = null) {
  const spots = [], spotOf = []; let cur = null;
  fence.sides.forEach((s, i) => { if (!cur || (!room?.tight && (cur.feet >= 75 || (cur.feet + s.len > 115 && s.len > 25)))) { cur = { sides: [], feet: 0 }; spots.push(cur); } cur.sides.push(i); cur.feet += s.len; spotOf[i] = spots.length - 1; });
  if (spots.length > 1 && spots.at(-1).feet < 25) { const l = spots.pop(); for (const i of l.sides) { spots.at(-1).sides.push(i); spotOf[i] = spots.length - 1; } spots.at(-1).feet += l.feet; }
  for (const sp of spots) {
    let best = null; const long = sp.sides.reduce((a, i) => (fence.sides[i].len > fence.sides[a].len ? i : a), sp.sides[0]), len = fence.sides[long].len;
    // in a small dog run it may come closer to the line, and then stand along another side
    const order = [long, ...sp.sides.filter((i) => i !== long)];
    if (room?.tight) best = beside(fence, room, spot, sp);
    if (from && fence.spec.temp) best = towards(fence, spot, clear, from, spots);
    for (const [gap, wide] of [[9, 7.5], [7, 6.5], [5.5, 5.5], [4, 5.5], [2.5, 5.5]]) for (const i of order) for (const r of [13, 11, 15, 18, 9, 21, 24, 8, 6.5, 5]) for (const k of along(fence, i)) { if (best) break; const [x, z, h] = spot(i, fence.sides[i].len * k, r); if (clear(x, z, wide) && insideBy(fence, x, z, gap)) best = [x, z, h]; }
    sp.open = !!best; best ||= spot(long, len / 2, 9);
    Object.assign(sp, { x: best[0], z: best[1], h: best[2], have: none(), used: none(), want: Object.fromEntries(KINDS.map((k) => [k, sp.sides.reduce((a, i) => a + need[i][k], 0)])) });
  }
  return { spots, spotOf };
}
/** Temp fence: nothing has to go through the box, so it is only worth having on the way: open grass between the truck (from) and the fence, inside the line or out, never round the back. */
function towards(fence, spot, clear, from, spots) {
  let best = null, bs = 1e9;
  for (const s of fence.sides) for (const r of [13, 10, -12, -15]) for (const k of [0.5, 0.3, 0.7, 0.15, 0.85]) {
    const [x, z, h] = spot(s.i, s.len * k, r), d = Math.hypot(x - from[0], z - from[1]); if (d >= bs || d < 16 || !clear(x, z, 7.5) || fence.sides.some((q) => segFar(q, x, z) < 8.5) || spots.some((q) => q.x !== undefined && Math.hypot(q.x - x, q.z - z) < 24)) continue; bs = d; best = [x, z, h];
  }
  return best;
}
const segFar = (s, x, z) => { const k = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)); return Math.hypot(s.ax + s.ux * k - x, s.az + s.uz * k - z); };
/** Where down the side to try, 0..1. A farm fence runs for hundreds of feet: its pile goes just past the gate, where the truck comes in, and the rest is hauled down the line. */
function along(fence, i) {
  const s = fence.sides[i], g = fence.spec.farm && s.runs.map((k) => fence.runs[k]).find((r) => r.gate); if (!g) return [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8];
  return [26, 34, 42, 20, 52, -26, -34].map((d) => (d > 0 ? g.s0 + g.len + d : g.s0 + d) / s.len).filter((k) => k > 0.03 && k < 0.97);
}
/** Too small to work in and unload in: somewhere else on the lot, near enough to walk, clear of the line and of the machine. */
function beside(fence, room, spot, sp) {
  let best = null, bs = 1e9; const [x0, x1, z0, z1] = room.box, [mx, mz] = room.inside, h = spot(sp.sides.reduce((a, i) => (fence.sides[i].len > fence.sides[a].len ? i : a), sp.sides[0]), 5, 5)[2];
  for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) { const d = offLine(fence, x, z); if (d < 9 || !room.open(x, z, 7, 9)) continue; const s = Math.hypot(x - mx, z - mz) + (d < 12 ? 6 : 0); if (s < bs) { bs = s; best = [x, z, h]; } }
  return best;
}

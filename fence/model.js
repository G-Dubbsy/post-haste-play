// fence/model.js — the fence as plain data. No three.js.
//
// Real chain link, and how this holds it:
//  · Terminal posts (ends, corners, gate posts) are bigger and a little taller, with a dome cap.
//    Line posts are smaller and shorter; their loop cap holds the top rail.
//  · A RUN is the stretch between two terminals. Rail, mesh and ties belong to a run.
//  · Mesh hangs on the outside of the posts. The work of tying is done from inside.
// Post:  { id, x, z, kind, terminal, ground, state, depth, lean, leanDir, high, off, fill, hole, q }
//   state 'mark' -> 'hole' -> 'post' (standing loose) -> 'set'. lean in degrees, leanDir a heading
//   (0 faces -z). high in inches above where it should stand. off in inches off the string.
// Bay:   { i, a, b, run, len, rail 0..1, sag, mesh 0..1, tension, ties: [q], q }

import { woodSpec } from './wood.js';
import { farmSpec, farmCuts, farmBraces } from './farm.js';
import { bendsOf, inwards } from './bend.js';

export const SPEC = {
  height: 5, colour: 'galv', weight: 'light', wire: 0.075, bay: 10, hole: { line: 0.42, term: 0.5 }, depth: { line: 3, term: 3.5 },
  od: { line: 1.9 / 12, term: 2.875 / 12, rail: 1.66 / 12 },       // real sizes; the view may thicken them a hair
  stick: 10.5, tie: 2, gateGap: 0.1,
};
/** Pipe and wire for a fence: height 4, 5, 6 or 8 ft, colour 'galv' or 'black', weight 'light' or 'heavy' residential.
 *  Taller goes a little deeper. Sizes are OD in feet; wire is the diamond's wire, as the mesh draws it. */
export function specFor({ height = 5, colour = 'galv', weight = 'light', barb = 0, kind = 'chain' } = {}) {
  // ornamental (the usual welded steel panels, src/designer/catalog.js + src/calc/sectional.js): black, 8 ft panels, 2 in. square posts (2.0" x 16 GA), post = height + 2'9", 4 in. base plates on concrete
  if (kind === 'wood') return woodSpec(arguments[0] || {});      // wood: fence/wood.js
  if (kind === 'farm') return farmSpec(arguments[0]);      // page wire on driven posts: fence/farm.js
  // temp fence panels (src/calc/rental.js, rentaldwg.js): 12 ft rented panels, 6 or 8 ft high, 1 3/8 in. galvanized frame, on feet at every joint: fence/temp.js
  if (kind === 'temp') return { height: height === 8 ? 8 : 6, colour: 'galv', weight: 'light', temp: true, bay: 12, depth: { line: 0, term: 0 }, hole: { line: 0.3, term: 0.3 }, od: { line: 1.375 / 12, term: 1.375 / 12, rail: 1.375 / 12 }, wire: 0.05 };
  if (kind === 'panel') return { height, colour: 'black', weight: 'light', panel: true, bay: 8, depth: { line: 2.5, term: 2.75 }, hole: { line: 0.36, term: 0.4 }, od: { line: 2 / 12, term: 2 / 12, rail: 1 / 12 }, wire: 0.05 };
  // commercial: 4 in terminals, 2 7/8 line posts, 1 5/8 rail in 21 ft sticks, 9 gauge mesh, and three strands on arms
  if (barb) return { height, colour, weight: 'heavy', barb, depth: { line: 4, term: 4.5 }, od: { line: 2.875 / 12, term: 4 / 12, rail: 1.66 / 12 }, wire: 0.1, stick: 21 };
  const heavy = weight === 'heavy', d = height <= 4 ? 2.5 : height <= 5 ? 3 : height <= 6 ? 3.5 : 4;
  return { height, colour, weight, depth: { line: d, term: d + 0.5 },
    od: heavy ? { line: 2.375 / 12, term: 2.875 / 12, rail: 1.66 / 12 } : { line: 1.66 / 12, term: 2.375 / 12, rail: 1.375 / 12 },
    wire: heavy ? 0.088 : 0.068 };
}
/**
 * A tall fence (a ball diamond's backstop): several heights of mesh on the same posts. spec.tall = [{ side, from, to, tiers }], feet along that side: there the fence is tiers x spec.height high.
 * Where the height changes a post of its own goes in ('step'), and the mesh ends there like at any end post. Every height over the first is a stretch of its own on the same posts:
 * run.up 1, 2 ... (nothing for the lowest), run.tiers how many there are on those posts. So its rail, mesh, ties and rings are the same work as on any fence, only higher up, and from a lift.
 * Guesses, for him to check. od: the pipe, across. hole: from the middle to the edge. depth: how deep. mix: how many ordinary post holes of concrete it takes. slow: how much slower it digs.
 */
export const TALL = { 2: { od: 4.5 / 12, hole: 0.75, depth: 5, mix: 4, slow: 2.4 }, 3: { od: 6.625 / 12, hole: 1, depth: 6, mix: 8, slow: 3.6 } };
/** The posts a cantilever slide gate hangs on (fence/slide.js): the two with the rollers, and the one it shuts against. Guesses too, the same measures. */
export const GATEPOST = { roller: { od: 6.625 / 12, hole: 1, depth: 5, mix: 6, slow: 3 }, catch: { od: 4.5 / 12, hole: 0.75, depth: 5, mix: 4, slow: 2.4 } };
/** Is this one of the big posts, that no man digs a hole for by hand or stands up alone? */
export const isTall = (p) => p?.tall > 1 || !!p?.big;
const big = (p) => (p?.big ? GATEPOST[p.big] : p?.tall > 1 ? TALL[Math.min(3, p.tall)] : null);
/** Does an end post stand there, or a line post? At a slight bend (fence/bend.js) the stretches meet on a line post. */
const term = (p) => !!p?.terminal && !p.slight;
export const odOf = (f, p) => big(p)?.od ?? (term(p) ? f.spec.od.term : f.spec.od.line), holeOf = (f, p) => big(p)?.hole ?? (term(p) ? f.spec.hole.term : f.spec.hole.line), depthOf = (f, p) => big(p)?.depth ?? f.spec.depth[term(p) ? 'term' : 'line'], mixOf = (p) => big(p)?.mix ?? 1, slowOf = (p) => big(p)?.slow ?? 1;
/** Where a stretch starts and ends, feet over the grass. */
export const lowOf = (f, run) => (run?.up || 0) * f.spec.height, highOf = (f, run) => ((run?.up || 0) + 1) * f.spec.height;
/** The way the mesh faces: on most fences the outside (-1), on a backstop the field (spec.meshIn: 1), so a ball never pushes it off its rails. */
export const faceOf = (f) => (f.spec.meshIn ? 1 : -1);
export const D2R = Math.PI / 180;

/** Unit vector a heading points along. */
export const fwd = (h) => [-Math.sin(h), -Math.cos(h)];
export const headingOf = (x, z) => Math.atan2(-x, -z);
/** Screen-right when you face along (x, z). */
export const rightOf = (x, z) => [-z, x];

/**
 * makeFence({ points: [[x, z], ...], closed, gates: [{ side, at, width }], spec, ground, inside: [x, z] })
 */
export function makeFence({ points, closed = false, gates = [], spec = {}, ground = null, inside = null, house = false, gaps = [], pads = [] }) {
  const S = { ...SPEC, ...spec }, posts = [], bays = [], runs = [], sides = [];
  const n = points.length, count = closed ? n : n - 1;
  let cx = 0, cz = 0; for (const p of points) { cx += p[0] / n; cz += p[1] / n; }
  const mid = inside || [cx, cz];
  const post = (x, z, kind) => {
    const g = ground ? ground.at(x, z) : { soil: 'loam', hard: 1, grab: 0.3, wander: 0.8, bands: [], tilt: 1, dirt: '#6b4a2c' };
    const p = { id: posts.length, x, z, mx: x, mz: z, kind, terminal: kind !== 'line', ground: g, state: 'mark', depth: 0, lean: 0, leanDir: 0, high: 0, off: 0, fill: 0, hole: null, cap: false, q: 0 };
    if (S.temp) { p.temp = true; p.state = 'spot'; } else if (pads.some((q) => inPoly(q, x, z))) { p.plate = true; p.state = 'pad'; } else if (S.driven && (kind === 'line' || S.driven === 'all' || S.driven === 'machine')) { p.driven = true; p.state = 'stake'; }      // driven: no hole, no concrete (fence/passes/drive.js). on the pool deck or the patio: a base plate and anchors, no hole
    posts.push(p); return p;
  };
  let prev = null, first = null; const gapSegs = [];
  for (let k = 0; k < count; k++) {
    const [ax, az] = points[k], [bx, bz] = points[(k + 1) % n], len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    if (gaps.includes(k)) { if (prev) prev.kind = 'end'; prev = null; gapSegs.push([ax, az, bx, bz]); continue; }      // somebody else's fence already runs here: ours stops at it and starts again past it
    const i = sides.length;
    let nx = -uz, nz = ux;                                           // toward the inside
    if ((mid[0] - (ax + bx) / 2) * nx + (mid[1] - (az + bz) / 2) * nz < 0) { nx = -nx; nz = -nz; }
    { const w = inwards(points, mid, ax, az, bx, bz, nx, nz); if (w === false) { nx = -nx; nz = -nz; } }      // the line steps in and out: what the outline itself says
    const side = { i, seg: k, ax, az, bx, bz, ux, uz, nx, nz, len, posts: [], bays: [], runs: [] };
    const A = prev || post(ax, az, closed ? 'corner' : 'end'); first ||= A;
    const stops = [{ s: 0, p: A }];
    for (const g of gates.filter((g) => g.side === k).sort((a, b) => a.at - b.at)) {      // a gate's side is the line between points k and k + 1
      const s0 = g.at - g.width / 2, s1 = g.at + g.width / 2;
      if (g.slide < 0) stops.push({ s: s0 - g.tail, kind: 'roller' });      // a slide gate: the rear roller post stands in the line, a tail's length from the opening
      stops.push({ s: s0, kind: 'gate' }, { s: s1, kind: 'gate', gate: g });
      if (g.slide > 0) stops.push({ s: s1 + g.tail, kind: 'roller' });
    }
    const last = k === count - 1, tall = (S.tall || []).filter((t) => t.side === k), tiersAt = (s) => tall.reduce((a, t) => (s > t.from && s < t.to ? Math.max(a, t.tiers) : a), 1);
    stops.push({ s: len, p: last && closed ? first : null, kind: last && !closed ? 'end' : 'corner' });
    if (tall.length) { for (const s of new Set(tall.flatMap((t) => [t.from, t.to]))) if (s > 1 && s < len - 1 && !stops.some((o) => Math.abs(o.s - s) < 1)) stops.push({ s, kind: 'step' }); stops.sort((a, b) => a.s - b.s); }      // the height changes at a post of its own
    const put = (s, kind, ft = null) => { const p = post(ax + ux * s, az + uz * s, kind); if (S.farm) { p.ft = ft || 'big'; if (kind !== 'line') { p.driven = false; p.state = 'mark'; } else { p.driven = true; p.state = 'stake'; p.make = p.ft === 'wood' ? 'fwood' : 'ftee'; } } return p; };      // farm: what sort of post, and the line posts are driven (fence/farm.js)
    side.posts.push(A.id);
    for (let k = 1; k < stops.length; k++) {
      const u = stops[k - 1], v = stops[k], L = v.s - u.s, gate = !!v.gate;
      const run = { id: runs.length, side: i, s0: u.s, len: L, posts: [u.p.id], bays: [], gate, at: [0], rail: null, mesh: null };
      const cuts = S.farm && !gate ? farmCuts(L) : null, m = cuts ? cuts.length : gate ? 1 : Math.max(1, Math.ceil(L / S.bay - 0.02)), cut = (j) => (cuts ? (j ? cuts[j - 1].at : 0) : L * j / m);
      for (let j = 1; j <= m; j++) {
        const s = u.s + cut(j), p = j < m ? put(s, cuts ? cuts[j - 1].kind : 'line', cuts && cuts[j - 1].ft) : (v.p ||= put(s, v.kind));
        const b = { i: bays.length, a: run.posts[j - 1], b: p.id, run: run.id, gate, len: cut(j) - cut(j - 1), rail: 0, sag: 0, mesh: 0, tension: 0, ties: [], q: 0 };
        bays.push(b); run.bays.push(b.i); side.bays.push(b.i); run.posts.push(p.id); run.at.push(cut(j)); side.posts.push(p.id);
      }
      if (gate) { run.leaf = { state: 'none', lift: 0, drop: 0, swing: 0, q: 0, width: v.gate.width, double: v.gate.width > 7 }; if (S.panel) run.leaf.pool = true; if (S.wood) run.leaf.wood = true; if (S.temp) Object.assign(run.leaf, { temp: true, double: false, tg: 0 }); if (S.farm) Object.assign(run.leaf, { farm: true, double: false }); if (v.gate.slide) run.leaf.slide = v.gate.slide; }
      else if (S.wood) { run.panel = { fin: false }; run.wood = { st: false, bd: false }; for (const id of run.bays) Object.assign(bays[id], { pan: 0, ws: [], wb: [] }); }      // wood: fence/wood.js. run.panel makes it a wall bay by bay (fence/route.js) once boards are on
      else if (S.temp) { run.temp = true; run.panel = { fin: false, any: false }; for (const id of run.bays) Object.assign(bays[id], { pan: 0, fell: 0, fdir: 0, sq: 0 }); }      // temp: a rented panel in every bay, on bases (fence/temp.js)
      else if (S.farm) { run.farm = true; run.mesh = { state: 'none', from: 0, rolled: 0, slack: 1.5, drift: [], T: 0, front: 0, snapT: 0, q: 0, up: 0, tied: 0, off: 0, over: 0 }; }      // page wire: the same record as mesh, no rail
      else if (S.panel) { run.panel = { fin: false }; for (const id of run.bays) Object.assign(bays[id], { pan: 0, ptilt: 0, pbr: 0, pq: 0 }); }      // ornamental: a panel in every bay, no rail, no mesh
      else {
        run.rail = { to: 0, sticks: [], wire: 0 }; if (S.barb) run.barb = { q: [], rev: false, fin: false };
        // from: which end the mesh starts at (-1 = the far end). rolled, slack and front in feet; T is the pull, 1 = right.
        run.mesh = { state: 'none', from: -1, rolled: 0, slack: 1.5, drift: [], T: 0, front: 0, snapT: 0, q: 0 };
      }
      if (!gate && tall.length) { const t = tiersAt(u.s + L / 2); if (t > 1) run.tiers = t; }
      runs.push(run); side.runs.push(run.id);
    }
    prev = posts[side.posts[side.posts.length - 1]];
    sides.push(side);
  }
  bendsOf(posts, sides, S);      // corners that are not square: fence/bend.js
  // the heights over the first: the same posts, a stretch of their own
  for (const r of runs.filter((o) => o.tiers > 1)) {
    for (const i of r.posts) posts[i].tall = Math.max(posts[i].tall || 0, r.tiers);
    for (let up = 1; up < r.tiers; up++) {
      const u = { ...r, id: runs.length, up, posts: [...r.posts], at: [...r.at], bays: [], rail: { to: 0, sticks: [], wire: 0 }, mesh: { state: 'none', from: -1, rolled: 0, slack: 1.5, drift: [], T: 0, front: 0, snapT: 0, q: 0 } };
      for (const i of r.bays) { const b = { ...bays[i], i: bays.length, run: u.id, ties: [] }; bays.push(b); u.bays.push(b.i); } runs.push(u); sides[r.side].runs.push(u.id);
    }
  }
  // strays: holes nobody asked for. under(x, z): the ground there. hard: 0 Calm, about a half Some, 1 Full.
  const slid = runs.find((r) => r.leaf?.slide); if (slid) {      // its three posts are big ones, dug and set whatever the rest of the posts are
    const d = slid.leaf.slide, rear = posts.find((p) => p.kind === 'roller' && sides[slid.side].posts.includes(p.id)), front = posts[slid.posts[d > 0 ? 1 : 0]], back = posts[slid.posts[d > 0 ? 0 : 1]]; slid.leaf.tail = rear.id;
    for (const [p, big] of [[front, 'roller'], [rear, 'roller'], [back, 'catch']]) Object.assign(p, { big, driven: false, plate: false, state: 'mark' });
  }
  const F = { spec: S, posts, bays, runs, sides, closed, house, points, gapSegs, done: false, strays: [], hard: 0.45, under: (x, z) => (ground ? ground.at(x, z) : posts[0].ground) };
  { const t = Math.max(1, ...runs.map((r) => r.tiers || 1)); if (t > 1) F.tall = t; }      // how many heights at most: such a fence needs a lift (actors/lift.js)
  if (slid) F.slide = slid.id;
  if (S.farm) { for (const p of posts) p.ft ||= 'big'; F.braces = farmBraces(F); }
  // a real machine drives some of its posts (fence/passes/drive.js): F.rig is what the work reads about its post pounder (rigRecord below). F.rigKind: which of the two machines this yard is given when nobody says so, worked out of where the fence is, so every screen has the same one. Career says which (spec.rig, play/career.js)
  if (posts.some((p) => p.driven && (p.make === 'fwood' || S.driven === 'machine'))) { const s = sides[0]; F.rigKind = S.rig || (Math.abs(Math.round(points[0][0] * 3 + points[0][1] * 7 + s.len)) % 2 ? 'ex' : 'loader'); F.rigAt = null; F.rig = rigRecord(F); }
  return F;
}

const NOWHERE = { m: null, kind: '', x: 0, z: -9999, h: 0, v: 0, on: false, aboard: true };
/**
 * What the work reads about the post pounder. Only n is kept here, and only n goes over the line and into a save: 1 a post is in it, 0 it is empty, no number: it is never empty.
 * Everything else is asked of f.rigAt(), a small function play/gear.js hands in (gear.tell): this file knows nothing of machines. There are no setters: whoever writes it is told so by name.
 *   m   the machine that wears the pounder, or null: it lies somewhere, or it is not here      kind   'ex' or 'loader': the machine it is on, or was on last
 *   x, z, h   that machine, or where the loose one lies      v   feet it went this step      on   somebody sits on that machine      aboard   it is on the trailer or at the shop, or not his at all
 */
export function rigRecord(f) {
  const at = () => f.rigAt?.() || NOWHERE;
  return { n: undefined, get m() { return at().m; }, get kind() { return at().kind || f.rigKind; }, get x() { return at().x; }, get z() { return at().z; }, get h() { return at().h; }, get v() { return at().v; }, get on() { return at().on; }, get aboard() { return at().aboard; } };
}

/** Is (x, z) inside polygon q ([[x, z], ...])? */
export function inPoly(q, x, z) { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [xi, zi] = q[i], [xj, zj] = q[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
/** Inside the yard the fence closes (through the house when it ties into it), and at least `off` feet from every side. */
export function insideBy(f, x, z, off = 0) {
  const P = f.points; if (!P) return f.sides.every((s) => (x - s.ax) * s.nx + (z - s.az) * s.nz > off);      // a bare list of sides: inside every one
  let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; }
  if (!c) return false; for (const s of f.sides) { const k = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)); if (Math.hypot(s.ax + s.ux * k - x, s.az + s.uz * k - z) < off) return false; } return true;
}
/** How far a hole or post is from its paint mark, in feet. */
export const missOf = (p) => { const x = p.x - p.mx, z = p.z - p.mz; return { d: Math.hypot(x, z), x, z }; };
/** 1 on the mark, down to 0 two feet off it. A bit off is normal. */
export const lineQ = (p) => 1 - Math.max(0, Math.min(1, (missOf(p).d - 0.35) / 1.7));
/** The mark still to dig that is nearest to b, and how far it is. */
export function nearestMark(f, b) { let best = null, bd = 1e9; for (const p of f.posts) if (p.state === 'mark') { const d = Math.hypot(p.mx - b.x, p.mz - b.z); if (d < bd) { bd = d; best = p; } } return [best, bd]; }
/** How much a bay droops because its posts are in the wrong place: the pipe is too long for one gap and bent round the next. Inches. */
export function bent(f, run, id) { const j = run.bays.indexOf(id), b = f.bays[id], [p, q] = [f.posts[run.posts[j]], f.posts[run.posts[j + 1]]], m = Math.max(missOf(p).d, missOf(q).d); return Math.max(0, m - 0.4) * 3.2 + Math.max(0, b.len - run.len / run.bays.length - 0.5) * 2.4; }
/** Where the posts of a run really stand along it, now that somebody has dug the holes. The ends stay the ends. */
export function refit(f, run) {
  const sd = f.sides[run.side]; let was = 0; for (let i = 1; i < run.posts.length - 1; i++) { const p = f.posts[run.posts[i]], s = (p.x - sd.ax) * sd.ux + (p.z - sd.az) * sd.uz - run.s0; was = run.at[i] = Math.max(was + 3, Math.min(run.len - 3, Math.round(s * 1000) / 1000)); }
  run.bays.forEach((id, j) => { f.bays[id].len = run.at[j + 1] - run.at[j]; });
}

/** Where a point on a post really is, h feet up it: in the ground where it was set, leaning how it leans. */
export function postAt(f, p, h) {
  const s = f.sides.find((q) => q.posts.includes(p.id)), o = p.off / 12, t = Math.tan(p.lean * D2R), [lx, lz] = fwd(p.leanDir);
  return [p.x + s.nx * o + lx * t * h, h, p.z + s.nz * o + lz * t * h];
}
/** Where a post lies on the grass until it goes in: beside its hole, out past where you walk, along the fence. len: how long it is. Two ends, [x, z] each. */
export function lyingAt(f, p, len) {
  const sd = f.sides[p.sd ?? f.sides.findIndex((q) => q.posts.includes(p.id))], k = sd.posts.indexOf(p.id), h = p.hole || p, s = (h.x - sd.ax) * sd.ux + (h.z - sd.az) * sd.uz, c = sd.len > len ? Math.max(len / 2, Math.min(sd.len - len / 2, s)) : sd.len / 2, o = 3.3 + (k % 2) * 0.4, x = sd.ax + sd.ux * c + sd.nx * o, z = sd.az + sd.uz * c + sd.nz * o;
  return [[x - sd.ux * len / 2, z - sd.uz * len / 2], [x + sd.ux * len / 2, z + sd.uz * len / 2]];
}
/** Is it lying there? From when somebody starts setting that side. */
export const lying = (p) => (!!p.laid && p.state === 'hole' && !p.plate) || p.state === 'bydig' || p.state === 'byhole';      // by: one that would not drive and is dug by hand (fence/passes/drive.js)
/** How high the rail sits on this post. up: which height of a tall fence. */
export const railH = (f, p, up = 0) => f.spec.height * ((up || 0) + 1) - 0.07 + p.high / 12;
/** How high the steel of the post itself goes. */
export const topH = (f, p) => f.spec.height * (p.tall || 1) + p.high / 12 + (term(p) || p.tall > 1 ? 0.2 : -0.2);
/** Lean measured to the right of travel (signed degrees). */
export function leanRight(p, dx, dz) { const [lx, lz] = fwd(p.leanDir), [rx, rz] = rightOf(dx, dz); return p.lean * (lx * rx + lz * rz); }
export function setLeanRight(p, deg, dx, dz) { const [rx, rz] = rightOf(dx, dz), k = deg < 0 ? -1 : 1; p.lean = Math.abs(deg); p.leanDir = headingOf(rx * k, rz * k); }

/** Everything shape.js and the passes need to walk along a run. */
export function runPoint(f, run, s) {
  const sd = f.sides[run.side], k = run.s0 + s;
  return [sd.ax + sd.ux * k, sd.az + sd.uz * k];
}
export function bayAt(run, s) {
  let j = 0; while (j < run.bays.length - 1 && s > run.at[j + 1]) j++;
  return [j, Math.max(0, Math.min(1, (s - run.at[j]) / (run.at[j + 1] - run.at[j])))];
}
export function overallQ(f) {
  let a = 0, n = 0;
  for (const p of f.posts) if (p.state === 'set') { a += p.q; n++; }
  for (const r of f.runs) if (!r.gate) r.bays.forEach((id, j) => { a += Math.max(f.bays[id].q, f.bays[id].kept || 0) * 1.5 * (0.65 + 0.35 * Math.min(lineQ(f.posts[r.posts[j]]), lineQ(f.posts[r.posts[j + 1]]))); n += 1.5; });
  for (const r of f.runs) if (r.leaf?.slide && r.leaf.state === 'shut') { a += r.leaf.q * 8; n += 8; }      // a slide gate that binds costs stars
  return n ? a / n : 0;
}

// fence/old.js — TEAR OUT AND REPLACE: the old fence that stands on the line when you get there. No three.js.
//
// The old fence is a second fence made by makeFence() on the same line, put up whole and then worn: rusty, sagging, a
// leaning post or two, a tie or two already broken. Tearing out is that data going backwards, so fence/view.js draws it
// coming apart. What comes off lies in the yard as scrap (old.scrap) until it is on the trailer (old.bed()).
//   const old = makeOld(J, { ground, inside, seed })      J: what gen/project.js made (points, gates, closed, house, gaps)
//   tearOrder(fence)  the passes for build.js, before the new fence's own
// Scrap piece: { id, k: 'roll' | 'rail' | 'post' | 'top' | 'stub', side, x, z, h, len, r, ball, st: 'lie' | 'fall' | 'held' | 'on', by, slot, q }
//   h: the heading its long side points along, lying. ball: the concrete is still on it (heavy: two people).
import { makeRng } from '../shared/rng.js';
import { makeFence, specFor } from './model.js';
import { makeSnip, makeRoll, makeUnrail } from './passes/strip.js';
import { makePull } from './passes/pull.js';
import { makeScrap } from './passes/scrap.js';

export const TEAR_KINDS = new Set(['snip', 'roll', 'unrail', 'pull', 'scrap']);
/** What the E-to-start light says (play/yard.js START), and duo/work.js WORDS / THE / DOING. */
export const TEAR_START = { snip: 'Snip the old ties', roll: 'Roll up the old mesh', unrail: 'Take the old rail down', pull: 'Pull the old posts', scrap: 'Load the scrap' };
export const TEAR_THE = { snip: 'the old ties', roll: 'the old mesh', unrail: 'the old rail', pull: 'the old posts', scrap: 'the scrap' };
export const TEAR_DOING = { snip: 'snipping the old ties', roll: 'rolling up the old mesh', unrail: 'taking the old rail down', pull: 'pulling old posts', scrap: 'loading scrap' };
/** The results table (play/hud.js NAMES). */
export const TEAR_NAMES = { snip: 'Snip ties', roll: 'Roll up mesh', unrail: 'Rails off', pull: 'Pull posts', scrap: 'Load scrap' };
/** The tip line the first two times (play/hud.js TIPS). */
export const TEAR_TIPS = {
  snip: 'Walk along the old fence and tap <b>Space</b>on every tie. At a post, hold <b>Space</b>to unwind it. Miss one and the mesh hangs up on it',
  roll: 'Walk along the fence: the old mesh rolls up as you go. <b>A</b><b>D</b>keep the roll straight',
  unrail: 'Tap <b>Space</b>on the ring to knock the rail loose at the cap, then hold <b>Space</b>to lower it. Let go too soon and it drops',
  pull: 'At the post: <b>A</b><b>D</b>rock it loose in time with the rings, then hold <b>Space</b>to lift it out. With a machine parked beside it, <b>Q</b>hooks on the chain',
  scrap: 'Walk to the scrap, <b>Space</b>picks it up. Carry it to the light by the trailer, <b>Space</b>puts it on. Concrete is heavy: get help',
};
/** Odds of an old fence on a back yard Project (gen/project.js): about 1 in 4. */
export const OLD_ODDS = 0.25;

/** gen/project.js: does this Project have an old fence to tear out first? Its own dice, so the rest of the Project is unchanged.
 *  want.old: 'chain' (or 'wood', not built yet: chain) forces one, '0' or 'none' forbids it. big: a back yard Project.
 *  The new fence after it: chain link or wood. Never temp panels, a pool (ornamental) or the shop yard (barbed wire), even when asked for. */
export function withOld(J, { seed = 1, k = 0, want = {}, big = false } = {}) {
  const R = makeRng((((seed >>> 0) * 31 + k * 7919 + 4421) >>> 0)), roll = R.next(), w = want.old;
  const ok = !J.spec?.panel && !J.spec?.barb && !J.spec?.temp, can = big && ok;
  const old = !ok ? null : w === 'chain' || w === 'wood' || w === '1' ? 'chain' : w === '0' || w === 'none' ? null : can && roll < OLD_ODDS ? 'chain' : null;
  if (!old) return J;
  return { ...J, old, words: `Tear out the old chain link first, then ${J.words}`, par: J.par + Math.round(1.8 * J.feet + 30), key: { ...J.key, old } };
}

/** play/yard.js: put the old fence on the new one's line when the Project has one. */
export function oldOn(fence, J, o) { fence.old = J.old ? makeOld(J, { ...o, kind: J.old }) : null; return fence; }

export function makeOld(J, { ground = null, inside = null, seed = 1, kind = 'chain' } = {}) {
  const R = makeRng((seed >>> 0) + 9173), height = R.pick([4, 4, 5]);
  const f = makeFence({ points: J.points, ground, inside: inside || J.inside, gates: J.gates || [], closed: !!J.closed, house: J.house, gaps: J.gaps || [], spec: { ...specFor({ height, colour: 'galv', weight: 'light' }), bay: 9 } });
  f.old = kind; f.t = 0; f.scrap = []; f.bed = null; f.seed = seed;
  const S = f.spec, lean = new Set(R.shuffle(f.posts.map((p) => p.id)).slice(0, R.int(1, 2)));
  for (const p of f.posts) {
    const d = S.depth[p.terminal ? 'term' : 'line'] * R.range(0.8, 1);
    Object.assign(p, { state: 'set', cap: true, fill: 1, q: 0.5, depth: d, tied: 1, rake: 1, wet: 0, ties: p.terminal ? 0 : 5, high: R.range(-1.5, 1.5), off: R.range(-1, 1), lean: lean.has(p.id) ? R.range(6.5, 11) : R.range(0.4, 3), leanDir: R.range(-3.14, 3.14) });
    p.hole = { x: p.x, z: p.z, depth: d, lean: 0, wide: 0.15, pile: 0, open: false };
    p.stuck = { clay: 1.35, rock: 1.45, fill: 1.3, root: 1.2, sand: 0.75, wet: 0.8 }[p.ground.soil] || 1;      // how much rocking it takes
  }
  for (const b of f.bays) { if (b.gate) continue; const n = Math.max(1, Math.round(b.len / S.tie)); Object.assign(b, { rail: 1, mesh: 1, tension: 0.75, sag: R.range(1, 4.5), q: 0.5, ties: Array.from({ length: n - 1 }, () => (R.chance(0.12) ? 0 : 0.8)) }); }
  for (const r of f.runs) {
    if (r.gate) continue; const sticks = []; for (let s = 0; s < r.len - 0.3; s += 10.5) sticks.push({ s0: s, s1: Math.min(r.len, s + 10.5), gap: 0, home: true, q: R.range(0.5, 0.85), hit: -9 });
    r.rail = { to: r.len, sticks, wire: r.len, held: -1, rev: false, fin: true, done: [] };
    r.mesh = { state: 'tight', from: 0, rolled: r.len, slack: 0, drift: [], T: R.range(0.78, 0.9), front: r.len, snapT: -99, q: 0.5 }; r.tied = true;
  }
  return f;
}

// ── A crew without him (play/outsim.js): no scrap, it goes straight on their truck ──
/** What is left for them: each stretch that still has mesh or rail, and each post whose stretches are bare. all: every post that is still in the ground. */
export function oldLeft(old, all = false) {
  if (!old) return []; const on = (r) => !r.gate && (r.mesh.state !== 'none' || r.rail.sticks.some((s) => s.home)), L = old.runs.filter(on), full = new Set(L.flatMap((r) => r.posts));
  return [...L.map((r) => ({ id: `strip${r.id}`, kind: 'strip', old: r, cp: -1, side: old.sides[r.side] })), ...old.posts.filter((p) => p.state !== 'out' && (all || !full.has(p.id))).map((p) => ({ id: `pull${p.id}`, kind: 'pull', old: p, cp: -1, x: p.x, z: p.z }))];
}
/** How far a stretch is, 0 to 1: the first half rolls the mesh up from its beginning to its end, the second takes the rail down on the way back. */
export const stripAt = (r) => (r.mesh.state === 'rolling' ? 0.5 * (1 - r.mesh.rolled / r.len) : r.mesh.state === 'none' ? 0.5 + 0.5 * r.rail.sticks.filter((s) => !s.home).length / max1(r.rail.sticks.length) : 0);
export function strip(old, r, k) {
  const M = r.mesh; if (k < 0.5) { for (const i of r.bays) old.bays[i].ties.fill(0); for (const i of r.posts) old.posts[i].ties = 0; Object.assign(M, { state: 'rolling', from: 1, rolled: r.len * (1 - 2 * k), rollD: 0, slack: 0 }); r.snipped = true; return; }
  if (M.state !== 'none') { for (const i of r.bays) old.bays[i].ties.fill(0); Object.assign(M, { state: 'none', rolled: 0 }); r.rail.wire = 0; r.rolled = true; }
  const to = r.len * 2 * (1 - k); for (const s of r.rail.sticks) if (s.home && (k >= 1 || (s.s0 + s.s1) / 2 > to)) s.home = false; if (k >= 1) { r.rail.to = 0; r.rail.fin = false; r.unrailed = true; }
}
export function pullOut(p, q) { Object.assign(p, { state: 'out', fill: 0, drop: 0, pull: null, lean: 0, cap: false, ties: 0, outQ: q }); Object.assign(p.hole, { depth: p.depth * 0.75, open: true, pile: 1.5, wide: 0.35 }); }
const max1 = (n) => Math.max(1, n);

/** The scrap still lying about on side i (or anywhere: i < 0). */
export const lying = (old, i = -1) => old.scrap.filter((p) => p.st !== 'on' && (i < 0 || p.side === i));
/** Is the old fence all down and loaded? */
export const tornOut = (old) => !!old && old.posts.every((p) => p.state === 'out') && !old.scrap.some((p) => p.st !== 'on');
/** Is this side clear for the new posts: every old post on it out of the ground? */
export const sideClear = (old, i) => !old || old.sides[i].posts.every((id) => old.posts[id].state === 'out');
/** How near a mark a piece of the old fence is in the way of digging there, feet. */
export const IN_WAY = 1.6;
/**
 * What of the old fence stands in the way of a new hole at (x, z): 'mesh', 'rail', 'post', or '' when nothing does. Mesh and rail that go past
 * the mark, and any old post at it. Where a stretch only ends there it hangs on that post, so once the post is out the mark is free: the other
 * side of a corner can wait. A mark on a side that is clear is always free.
 */
export function inWay(old, x, z) {
  if (!old) return ''; const at = old.posts.find((p) => p.state !== 'out' && Math.hypot(p.x - x, p.z - z) < IN_WAY); let rail = false, mesh = false;
  for (const r of old.runs) {
    if (r.gate) continue; const sd = old.sides[r.side], k = (x - sd.ax) * sd.ux + (z - sd.az) * sd.uz - r.s0, off = Math.abs((x - sd.ax) * sd.nx + (z - sd.az) * sd.nz); if (off > IN_WAY || k < -IN_WAY || k > r.len + IN_WAY) continue;
    if (!at && (k < IN_WAY || k > r.len - IN_WAY)) continue; if (r.mesh.state !== 'none') mesh = true; if (r.rail.sticks.some((s) => s.home && k > s.s0 - IN_WAY && k < s.s1 + IN_WAY)) rail = true;
  }
  return mesh ? 'mesh' : rail ? 'rail' : at ? 'post' : '';
}
/** That, in words. */
export const IN_WAY_SAY = { mesh: 'The old mesh is in the way here. Roll it up first', rail: 'The old rail is in the way here. Take it down first', post: 'The old post is in the way here. Pull it first' };
/** Another piece of scrap, lying. */
/** old.who: 0 the host (or one player), 1 the guest: each numbers its own pieces, so two players never pick the same id. */
export function addScrap(old, o) { const w = old.who || 0, p = { id: w * 100000 + old.scrap.filter((q) => Math.floor(q.id / 100000) === w).length, st: 'lie', by: -1, slot: -1, q: 0, r: 0.2, ball: false, h: 0, len: 1, ...o }; old.scrap.push(p); return p; }
const SLOTS = { post: [], rail: [], roll: [] };
/** Where the n-th piece of a kind goes on the trailer's deck, trailer-local: [lx, ly, lz, yaw]. The machine rides on the middle. */
export function slotOn(k, n) {
  if (k === 'roll') return [0, Math.floor(n / 3) * 1.15, -7.75 + (n % 3) * 1.3 + (Math.floor(n / 3) % 2) * 0.65, Math.PI / 2];      // across the front, clear of the machine's boom, stacked
  if (k === 'rail') { const e = n % 2 ? -1 : 1, j = Math.floor(n / 2); return [e * (2.95 - (j % 3) * 0.17), 0.12 + Math.floor(j / 3) * 0.16, -3.2, 0]; }
  const e = n % 2 ? -1 : 1, j = Math.floor(n / 2); return [e * (2.3 + (j % 2) * 0.48), 0.25 + Math.floor(j / 2) * 0.42, 2.6, 0];      // posts and stubs: lengthwise down the edges, concrete at the back
}
void SLOTS;
export const slotKind = (k) => (k === 'roll' ? 'roll' : k === 'rail' ? 'rail' : 'post');

/** The running order before the new fence: every side stripped, rails down, posts out. Then all the scrap onto the trailer. */
export function tearOrder(fence) {
  const O = fence.old, order = []; if (!O) return order;
  for (const sd of O.sides) {
    const rs = sd.runs.map((i) => O.runs[i]).filter((r) => !r.gate);
    for (const r of rs) order.push((c) => makeSnip(c, O, r, null));
    for (const r of [...rs].reverse()) order.push((c) => makeRoll(c, O, r, null));
    for (const r of rs) order.push((c) => makeUnrail(c, O, r, null));
    order.push((c) => makePull(c, O, sd, null));
  }
  order.push((c) => makeScrap(c, O, -1));
  return order;
}

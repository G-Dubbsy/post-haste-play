// play/loosebox.js: the hitboxes of what comes and goes in the yard: posts standing without their wire, gates left open, piles, a wheelbarrow, the step ladder. No three.js.
//
//   const B = makeLooseBoxes({ world, me, fence, build })      one a yard (play/yard.js), stepped on every computer
//   B.from({ kit, load, lads })      where the lists come from: () => play/tools.js, () => play/load.js, () => [[x, z, h, 1: at a post], ...] the ladders of the others
//   B.step(); B.clear()            B.low: the piles you step over, lower than LOW: not in the world, but no bird stands in them (life/perch.js)
//   standing(f)                      the same for a fence nobody is at work on any more: its gates, and posts that never got their wire (play/standing.js, play/town.js)
//
// Every one has lies: 1. You slide round it, softly (actors/collide.js), and so do wheelbarrows and the crew. It never decides what there is room for: world.free() does not see it, so things
// are put down, work is found and holes are reached as before. The machines that knock posts over (fence/knocks.js) skip the posts, and everything on wheels skips an open gate leaf.
import { odOf } from '../fence/model.js';
import { isUp as runUp } from '../fence/passes/down.js';
import { partsOf, frameLen, SLIDE } from '../fence/slide.js';
import { ladderHigh } from '../fence/passes/drive.js';
import { RUNGS } from '../actors/rungs.js';
import { lay } from './outline.js';
const { sin, cos, abs, atan2, hypot, max } = Math;

const up = (r) => runUp(r) || !!r.panel?.fin, OPEN = 0.12;
/** A gate leaf that stands open and still: { x, z, hx, hz, rot, top }, two for a double gate. Shut ones are the yard's own wall (play/yard.js gateTick). */
export function leavesOf(f, r) {
  const L = r.leaf; if (!r.gate || !L || L.state !== 'shut' || !(L.swing > OPEN) || (L.want !== undefined && L.want !== L.swing)) return [];
  const sd = f.sides[r.side], H = f.spec.height || 5, a = f.posts[r.posts[0]], b = f.posts[r.posts[1]];
  if (L.slide) { const P = partsOf(f, r), n = frameLen(f, r), front = (P.front.x - sd.ax) * sd.ux + (P.front.z - sd.az) * sd.uz, s = P.nose + P.d * (L.swing * (r.len - 0.6) + n / 2), [x, z] = P.at(s, SLIDE.off); void front; return [{ x, z, hx: n / 2, hz: 0.14, rot: atan2(-sd.uz, sd.ux), top: H }]; }
  const inS = sd.uz * sd.nx - sd.ux * sd.nz > 0 ? 1 : -1, way = f.spec.panel || f.spec.temp ? -1 : 1, rot = atan2(-sd.uz, sd.ux), th = way * inS * L.swing * 1.35, out = odOf(f, a) / 2 + 0.2 || 0.35, W = (r.len - 2 * out) / (L.double ? 2 : 1), one = (p, k, turn) => ({ x: p.x + sd.ux * out * k + cos(turn) * W / 2 * k, z: p.z + sd.uz * out * k - sin(turn) * W / 2 * k, hx: W / 2, hz: 0.1, rot: turn, top: H });
  return L.double ? [one(a, 1, rot + th), one(b, -1, rot - th)] : [one(a, 1, rot + th)];
}
/** Posts standing with no wire, boards or panel on at least one side of them. The others are in the wall of their stretch. */
export function barePosts(f) {
  if (f.spec.temp) return []; const done = new Set(), open = new Set(); for (const r of f.runs) if (!r.up) for (const k of r.posts) (up(r) ? done : open).add(k);
  return f.posts.filter((p) => (p.state === 'set' || p.state === 'post') && (open.has(p.id) || !done.has(p.id)));
}
const postBox = (f, p) => ({ x: p.x, z: p.z, r: max(0.15, (odOf(f, p) || 0.4) / 2), top: (f.spec.height || 5) * (p.tall > 1 ? p.tall : 1) });
export function standing(f) {
  const L = []; for (const r of f.runs) if (r.gate && !r.up) {
    for (const o of leavesOf(f, r)) L.push({ ...o, tag: 'oldgate', pass: 1, tall: o.top });
    if (r.leaf?.state === 'shut' && !(r.leaf.swing > OPEN)) { const s = f.sides[r.side], m = r.s0 + r.len / 2, H = f.spec.height || 5; L.push({ x: s.ax + s.ux * m, z: s.az + s.uz * m, hx: r.len / 2, hz: 0.12, rot: -atan2(s.uz, s.ux), top: H, tall: H, tag: 'oldgate', pass: 1 }); }
  }
  for (const p of barePosts(f)) L.push({ ...postBox(f, p), tag: 'oldpost' }); return L;
}

/** The tool standing on its legs: from the front of the wheel to a little short of the grips, so taking hold of it never shoves him. */
const CART = [-1.1, 1.1, -0.8, 3.7], LOW = 0.6;
export function makeLooseBoxes({ world, me, fence, build }) {
  const on = new Map(); let src = {}, tick = 0, seen = null;
  function put(id, o, tag, more = null) {
    seen.add(id); let q = on.get(id); if (q && abs(q.x - o.x) < 0.01 && abs(q.z - o.z) < 0.01 && abs((q.rot || 0) - (o.rot || 0)) < 0.005 && q.r === o.r && q.hx === o.hx && q.hz === o.hz && q.top === o.top) return q;
    if (q) world.remove(q); q = { ...o, tag, lies: 1 }; if (more) Object.defineProperties(q, more); on.set(id, q); return world.add(q);
  }
  const box = (l) => ({ x: l.x, z: l.z, hx: l.a, hz: l.b, rot: l.h || 0, top: l.top });
  function sweep(is) { for (const [id, q] of on) if (is(id) && !seen.has(id)) { world.remove(q); on.delete(id); } }
  /** The post somebody works on right now is in his hands. */
  const busy = (p) => { const P = build().pass; return !!P && (P.post === p || P.post?.id === p.id) && hypot(me.state.x - p.x, me.state.z - p.z) < 2.5; };
  function slow() {
    for (const [f, key] of [[fence, 'p'], [fence.old, 'o']]) if (f) { for (const p of barePosts(f)) put(`p${key}${p.id}`, postBox(f, p), 'yardpost', { off: { get: () => busy(p) } }); }
    for (const r of fence.runs) if (r.gate) leavesOf(fence, r).forEach((o, i) => put(`g${r.id}${i}`, { ...o, tall: o.top }, 'yardleaf'));
    B.low = []; const flat = (o) => B.low.push({ x: o.x, z: o.z, hx: o.hx, hz: o.hz, rot: o.rot, top: o.top }), L = src.load?.(); if (L) { for (const q of L.loose || []) if (!q.from) { const o = lay({ k: q.k, n: q.n }, q.x, q.z, q.h); if (o.top >= LOW) put(`l${q.id}`, box(o), 'yardpile'); else flat(box(o)); } for (const q of L.heaps?.() || []) if (q.top >= LOW) put(`h${q.id}`, q, 'yardpile'); else flat(q); }
  }
  function ladder(id, [x, z, h, at], off = null) { const k = at ? RUNGS.on : 0; put(id, { x: x - sin(h) * k, z: z - cos(h) * k, hx: RUNGS.wide, hz: 0.7, rot: h, top: ladderHigh(fence) }, 'yardladder', off && { off: { get: off } }); }
  function quick() {
    const K = src.kit?.(); if (K) for (const t of K.list.values()) if (t.id === 'mixbarrow' && t.s === 'd') { const s = sin(t.h), c = cos(t.h), v = (CART[2] + CART[3]) / 2; put('cart', { x: t.x + s * v, z: t.z + c * v, hx: CART[1], hz: (CART[3] - CART[2]) / 2, rot: t.h, top: 2.9 }, 'yardcart', { off: { get: () => t.s !== 'd' } }); }
    const F = fence.lad; if (F && (fence.t || 0) - (F.up ?? -9) >= 0.25) ladder('mine', [F.x, F.z, F.h, F.on || F.at != null], () => me.state.up > 0 || me.state.back > 0 || !!build().pass?.lad); let n = 0; for (const a of src.lads?.() || []) if (a) ladder(`lad${n++}`, a);
  }
  const FAST = (id) => id === 'cart' || id === 'mine' || id.startsWith('lad'), B = {
    low: [], from(o) { src = o; }, count: () => on.size,
    step() { if (!seen) seen = new Set(); if (tick++ % 10 === 0) { seen.clear(); slow(); quick(); sweep(() => true); } else { seen.clear(); quick(); sweep(FAST); } },
    clear() { for (const q of on.values()) world.remove(q); on.clear(); B.low = []; },
  };
  return B;
}

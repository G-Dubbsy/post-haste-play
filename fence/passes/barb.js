// fence/passes/barb.js — three strands of barbed wire along the arms, once the mesh is tied. No three.js.
//
// Walk the wire down the run and clip it at every post: tap, tap, tap, bottom strand to top. A miss leaves that strand
// off the arm and it hangs there. What is done: run.barb = { q: [one per clip, in the order they went on], rev, fin }.
import { clamp, lane, brake, stride, tapped, wentBy } from './common.js'; import { standOn } from '../route.js';
import { beatQ, firstQ, beatBands } from '../grade.js';

const LANE = 1.9, HAND = 0.7, GAP = 0.82, W = 0.46;

/** Where the next strand is clipped, feet from the end he started at. n: how many are on. */
export const barbAt = (run, rev, n) => { const at = rev ? run.at.map((s) => run.len - s).reverse() : run.at, j = Math.min(at.length - 1, Math.floor(n / 3)), k = n % 3, mid = j === 0 ? at[j] + 0.3 + GAP : j === at.length - 1 ? at[j] - 0.2 - GAP : at[j]; return mid + (k - 1) * GAP; };
export function makeBarb(ctx, run, rev = false) {
  const foot = !!ctx.foot?.(), f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), H = f.spec.height, B = run.barb, beats = [];
  const posts = run.posts.map((i) => f.posts[i]), at = rev ? run.at.map((s) => run.len - s).reverse() : run.at; if (rev) posts.reverse();
  const i0 = B.rev === rev ? B.q.length : 0; if (!i0) { B.q = []; B.rev = rev; }
  posts.forEach((p, j) => { const mid = j === 0 ? at[j] + 0.3 + GAP : j === posts.length - 1 ? at[j] - 0.2 - GAP : at[j]; for (let k = 0; k < 3; k++) beats.push({ s: mid + (k - 1) * GAP, k, post: p, j, w: W }); });
  const P = { kind: 'barb', run, side, progress: i0 / beats.length, done: i0 >= beats.length, beats, i: i0, beat: beats[i0] || null, t: 0, hand: -2 }, from = beats[Math.min(i0, beats.length - 1)].s; let slow = 0;
  P.enter = (st) => { standOn(f, L, st, LANE); return L.at(clamp(from - HAND, 1.2, L.len - 0.6), L.st * LANE); };
  const finish = () => {
    const good = (j) => { const a = rev ? posts.length - 1 - j : j; return (B.q[a * 3] + B.q[a * 3 + 1] + B.q[a * 3 + 2]) / 3; };
    run.bays.forEach((id, j) => { const b = f.bays[id]; b.q = clamp(0.86 * b.q + 0.14 * (good(j) + good(j + 1)) / 2); }); B.fin = P.done = true; P.progress = 1;
  };
  const score = (b, q) => { B.q.push(q); P.i++; P.beat = beats[P.i] || null; P.progress = P.i / beats.length; ctx.emit('tie', { x: b.post.x, y: H + 0.4 + b.k * 0.3, z: b.post.z, q }); };
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; slow = Math.max(0, slow - dt); if (!foot) P.hand = L.along(player) + HAND; player.mode = 'walk'; player.pose = 'tie'; player.carry = 'pliers';
    if (foot) { P.hand = stride(P, L, player, 4.3 + 2.6 * ctx.flow(), HAND, P.beat.s, beats[P.i - 1]?.s); for (let n = 0; n < 3 && wentBy(P, input, W); n++) { const o = P.beat, [x, z] = L.at(o.s); score(o, 0); ctx.hit(0, 5, { x, y: H + 1.4, z }, true); } }
    const b = P.beat, v = (b && b.k === 0 && b.s - P.hand > 2 ? 7.2 : 4.3) + 2.6 * ctx.flow();
    if (!foot) player.path = L.path(0.9, L.len - 0.9, L.st * LANE, P.i === i0 ? brake(from + 0.05 - P.hand, 8) : slow > 0 ? v * 0.5 : v);
    if (!foot && P.i === i0 && P.hand > from + (from < 1.2 ? (P.back ? 1.9 : 4) : P.back ? 0.8 : 1)) { P.back = true; player.path = { ...L.path(L.len + 2, 0.9, -L.st * LANE, 9), auto: true }; return; }
    if (b) {
      const err = P.err = P.hand - b.s, [x, z] = L.at(b.s);
      if (input.act?.pressed) {
        if (foot ? tapped(ctx, P, input, err, b.w, 0.4) : err > -b.w * 1.3) { const q = foot || P.i > i0 ? beatQ(err, b.w) : firstQ(err, b.w); score(b, q); ctx.hit(q, b.k === 2 ? 8 : 5, { x, y: H + 1.4, z }); ctx.kick(0.08); } else if (!foot) { slow = 0.2; ctx.miss(0.5); }
      } else if (!foot && P.i > i0 && (err > b.w || (L.along(player) > L.len - 1 && (P.end = (P.end || 0) + dt) > 0.9))) { score(b, 0); P.end = 0; ctx.miss(); }
    }
    if (!P.beat) finish();
  };
  P.pause = () => true;
  P.guide = () => { const b = P.beat; if (!b) return { x: 0, z: 0, label: '' }; const [x, z] = L.at(b.s); return { x, z, y: H + 0.3 + b.k * 0.3, label: `Clip the ${['bottom', 'middle', 'top'][b.k]} strand`, err: P.err, bands: beatBands(b.w), close: clamp(1 + (P.err ?? -9) / 2), ring: true, hold: false, on: true }; };
  P.cam = () => { const [x, z] = L.at(P.hand + 1.6); return { dist: 9, height: H + 2.4, yaw: -0.56 * L.st, look: { x, y: H - 0.5, z }, k: 3 }; };
  Object.defineProperty(P, 'waits', { get: () => P.i === i0 }); P.lane = L; return P;
}

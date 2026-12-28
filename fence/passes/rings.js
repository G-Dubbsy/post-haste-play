// fence/passes/rings.js — the bottom of the mesh, hog-ringed to the tension wire on the walk back once the ties are done. No three.js.
//
// Bent over, he goes back down the side: a ring every few feet along the bottom wire. Tap ACT on each. A miss leaves that one off.
// Since 2026-12-26 (fence/vary.js): no closing circle. Squeeze the pliers (hold ACT) and let go in the bright part of the dial, still walking. In the groove, and with ?vary=0, it is the tap again.
// What is done is on the run: ringQ (one per ring, in the order they went on), ringRev, ringed once the side is.
import { clamp, lane, brake, stride, tapped, wentBy } from './common.js'; import { standOn } from '../route.js';
import { beatQ, firstQ, beatBands } from '../grade.js'; import { lowOf } from '../model.js'; import { VARY, how, count, squeeze, squeezeQ } from '../vary.js'; import { handy } from '../now/grammar.js'; import { makeRingsNow } from './now/rings.js';

const LANE = 1.9, HAND = 0.7, W = 0.62; export const RING_GAP = 3.4, RING_Y = 0.22;
/** The bottom edge of a higher mesh goes on the rail under it, with ties. */
export const ringY = (f, run) => (run.up ? lowOf(f, run) - 0.05 : RING_Y);
/** How many go on in a bay. */
/** Where they all are, feet from the end he started at. */
export const ringsAt = (f, run, rev) => ringList(f, run, rev).map((o) => o.s);
/** The same, with which bay of the run each is in and how many that bay has. */
export const ringList = (f, run, rev) => { const a = run.bays.flatMap((i, j) => { const s0 = run.at[j], len = run.at[j + 1] - s0, n = ringsIn(len); return Array.from({ length: n }, (_, k) => ({ s: s0 + len * (k + 0.5) / n, bay: j, of: n })); }); return rev ? a.map((o) => ({ ...o, s: run.len - o.s })).reverse() : a; };
export const ringsIn = (len) => Math.max(1, Math.round(len / RING_GAP));

export function makeRings(ctx, run, rev = false) {
  const N = handy(ctx, run) && makeRingsNow; if (N) return N(ctx, run, rev);
  const foot = !!ctx.foot?.(), f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), bays = run.bays.map((i, j) => ({ b: f.bays[i], s0: run.at[j], len: run.at[j + 1] - run.at[j] })), beats = [], Y0 = ringY(f, run);
  for (const o of bays) { const n = ringsIn(o.len); for (let k = 0; k < n; k++) beats.push({ kind: 'ring', s: o.s0 + o.len * (k + 0.5) / n, bay: o.b, w: W, q: -1 }); }
  if (rev) { for (const b of beats) b.s = run.len - b.s; beats.reverse(); }
  const old = run.ringRev === rev && run.ringQ?.length ? run.ringQ : null, i0 = old ? old.length : 0; if (!old) { run.ringQ = []; run.ringRev = rev; } else old.forEach((q, i) => { if (beats[i]) beats[i].q = q; });
  const P = { kind: 'rings', run, side, progress: i0 / beats.length, done: i0 >= beats.length, beats, i: i0, beat: beats[i0] || null, t: 0, hand: -2 }, from = beats[Math.min(i0, beats.length - 1)].s; let slow = 0; const D = VARY.ring; P.sq = null;
  P.enter = (st) => { standOn(f, L, st, LANE); return L.at(clamp(from - HAND, 1.2, L.len - 0.6), L.st * LANE); };
  const score = (b, q) => {
    b.q = q; P.i++; run.ringQ.push(q); P.sq = null; P.beat = beats[P.i] || null; P.progress = P.i / beats.length; const mine = beats.filter((x) => x.bay === b.bay);
    if (mine.every((x) => x.q >= 0)) { const y = b.bay; y.q = clamp(0.92 * (y.q || 0) + 0.08 * mine.reduce((a, x) => a + x.q, 0) / mine.length); }
  };
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; slow = Math.max(0, slow - dt); if (!foot) P.hand = L.along(player) + HAND; player.mode = 'walk'; player.pose = run.up ? 'tie' : 'stoop'; player.carry = run.up ? 'twister' : 'hogrings';
    if (!P.sq) P.how = how(ctx, 'ring'); const full = P.how === 'full', v = (4.4 + 2.8 * ctx.flow()) * (full ? (foot ? D.walk : D.crew) : 1); if (foot) { P.hand = stride(P, L, player, v, HAND, P.beat.s, beats[P.i - 1]?.s); for (let n = 0; n < 3 && !P.sq && wentBy(P, input, full ? D.reach / 1.3 : W); n++) { const o = P.beat, [x, z] = L.at(o.s); score(o, 0); ctx.hit(0, 3, { x, y: Y0 + 1.4, z }, true); } } const b = P.beat; if (!foot) player.path = L.path(0.9, L.len - 0.9, L.st * LANE, P.i === i0 ? brake(from + 0.05 - P.hand, 8) : slow > 0 ? v * 0.5 : v);
    if (!foot && P.i === i0 && P.hand > from + (from < 1.2 ? (P.back ? 1.9 : 4) : P.back ? 0.8 : 1)) { P.back = true; player.pose = 'idle'; player.path = { ...L.path(L.len + 2, 0.9, -L.st * LANE, 9), auto: true }; return; }
    if (b && full) {
      const err = P.err = P.hand - b.s, near = Math.abs(err) < (!foot && P.i === i0 ? 4 : D.reach) && (!foot || P.reach), [x, z] = L.at(b.s);
      if (!P.sq && input.act?.pressed && near) { P.sq = { k: 0 }; P.took = P.last = P.t; }
      if (P.sq) {
        if (foot) player.top = D.slow; else player.path.max = Math.min(player.path.max, D.slow); const k = squeeze(P.sq, input.act, dt, D);
        if (k === 0) P.sq = null; else if (k !== null) { const q = squeezeQ(k, D); P.begun = true; P.easy = false; P.from = null; P.took = -9; P.last = P.t; score(b, q); ctx.emit('tie', { x, y: Y0, z, q, ring: !run.up }); ctx.hit(q, 3, { x, y: Y0 + 1.4, z }); count(ctx, 'ring', q); ctx.kick(0.05); }
      } else if (!foot && P.i > i0 && (err > D.reach || (L.along(player) > L.len - 1 && (P.end = (P.end || 0) + dt) > 0.9))) { score(b, 0); P.end = 0; ctx.miss(); }
    } else if (b) {
      const err = P.err = P.hand - b.s, [x, z] = L.at(b.s);
      if (input.act?.pressed) {
        if (foot ? tapped(ctx, P, input, err, b.w) : err > -b.w * 1.3) { const q = foot || P.i > i0 ? beatQ(err, b.w) : firstQ(err, b.w); score(b, q); ctx.emit('tie', { x, y: Y0, z, q, ring: !run.up }); ctx.hit(q, 3, { x, y: Y0 + 1.4, z }); count(ctx, 'ring', q); ctx.kick(0.05); } else if (!foot) { slow = 0.2; ctx.miss(0.5); }
      } else if (!foot && P.i > i0 && (err > b.w || (L.along(player) > L.len - 1 && (P.end = (P.end || 0) + dt) > 0.9))) { score(b, 0); P.end = 0; ctx.miss(); }
    }
    if (!P.beat) { run.ringed = true; P.done = true; P.progress = 1; }
  };
  P.pause = () => !P.sq;
  P.guide = () => { const b = P.beat; if (!b) return { x: 0, z: 0, label: '' }; const [x, z] = L.at(b.s); if (P.how === 'full') return { x, z, y: Y0, label: '', on: true, vary: { k: 'dial', v: P.sq?.k || 0, bands: D.bands, on: !!P.sq, near: Math.abs(P.err ?? 9) < D.reach }, ...(P.sq && P.sq.k > 1 - D.bands[0][0] ? { label: 'Let go!' } : { key: ['Space', `hold to squeeze the ${run.up ? 'tie' : 'hog ring'} shut, let go in the bright part`] }) }; return { x, z, y: Y0, label: run.up ? 'Tie it to the rail' : 'Hog ring', err: P.err, bands: beatBands(b.w), close: clamp(1 + (P.err ?? -9) / 2), ring: true, hold: false, on: true }; };
  P.cam = () => { const [x, z] = L.at(P.hand + 1.6); return { dist: 8, height: 5.2, yaw: -0.56 * L.st, look: { x, y: 1.2, z }, k: 3 }; };
  Object.defineProperty(P, 'waits', { get: () => P.i === i0 }); P.lane = L; return P;
}

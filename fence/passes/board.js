// fence/passes/board.js — wood fence: nail the boards on, along the run, in a rhythm. No three.js.
//
// You walk the run by yourself with the nailer. A ring comes up on every board: tap ACT as the gun reaches it. On the beat
// the board goes on tight (or at its picket gap) and straight; early and it crowds the last one and sits crooked; late and it
// leaves a gap and leans the other way. Meanwhile the board tops wander off the string line: W / S keep them on it.
// Since 2026-12-26 (fence/vary.js): no ring on every board. Hold ACT and walk: the boards go on one after another, and with each one the gun creeps further off its mark.
// Let go for a moment and it settles. In the groove it creeps much slower. With ?vary=0 it is a tap a board.
// What you did stays in the fence: b.wb holds [gap in inches (+ wider, - crowded), lean in degrees, top in inches (+ high)] for
// each board of the bay, 99 where none is on yet. b.pan = 1 once a board is on (it is a wall then); b.q when the bay is full.
// Two players can each take part of the same run (from, to: bays, in run order).
import { clamp, lane, brake, wob, stride, tapped, handOn, shaky } from './common.js';
import { beatQ, beatBands, fallBands, note, row, tighten } from '../grade.js';
import { standOn } from '../route.js';
import { boardsIn } from '../wood.js'; import { VARY, how as how1, count } from '../vary.js';

const LANE = 2.1, HAND = 1.0, EMPTY = 99;
/** How good one board is from what it left behind. */
export const boardQ = (dx, dy, w = 0.2, spot = 1) => 0.62 * beatQ(dx / 12, w, spot) + 0.38 * clamp(1 - Math.max(0, Math.abs(dy) - 0.35) / 1.6);
/** Is every board of this bay on? */
export const bayFull = (b) => !!b.wb?.length && b.wb.every((v, i) => i % 3 || v !== EMPTY);
/** The bay's quality from its boards and its stringers. */
export function bayQ(b) { let a = 0, n = 0; for (let i = 0; i < b.wb.length; i += 3) { a += boardQ(b.wb[i], b.wb[i + 2]); n++; } return clamp(0.35 * (b.wsq ?? 0.7) + 0.65 * (n ? a / n : 0)); }

export function makeBoard(ctx, run, rev = false, { from = 0, to = run.bays.length } = {}) {
  const foot = !!ctx.foot?.(), f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), ids = run.bays.slice(from, to);
  // the beats: every board of the bays in hand, in the order you walk to them
  const beats = []; let pitch = 0;
  run.bays.forEach((id, j) => {
    if (j < from || j >= to) return; const b = f.bays[id], list = boardsIn(f.spec, b.len); if (!b.wb?.length || b.wb.length !== list.length * 3) b.wb = list.flatMap(() => [EMPTY, 0, 0]);
    list.forEach((o, k) => { const s = run.at[j] + o.s; beats.push({ b, k, s: rev ? run.len - s : s, layer: o.layer, n: list.length }); }); pitch += b.len / list.length;
  });
  beats.sort((a, c) => a.s - c.s); pitch = ids.length ? pitch / ids.length : 0.45;
  const W = Math.min(0.2, pitch * 0.42), base = 36 / Math.max(1, beats.length / Math.max(1, ids.length));      // about $36 a bay, however many boards it takes
  let i0 = beats.findIndex((o) => o.b.wb[o.k * 3] === EMPTY); if (i0 < 0) i0 = beats.length;
  const P = { kind: 'board', wood: true, phase: 'nail', run, side, progress: i0 / Math.max(1, beats.length), done: i0 >= beats.length, hand: -2, beats, i: i0, beat: beats[i0] || null, count: beats.length, t: 0, slow: 0, top: 0, lift: 0, w: W, pitch, from, to };
  let spot = 1; const D = VARY.board, G = { d: 0, sgn: 1, fire: 0, n: 0, worst: 1, on: false }; P.gun = G; const seed = run.id * 17 + from * 5 + 3, from0 = beats[Math.min(i0, beats.length - 1)]?.s ?? 0;
  P.enter = (st) => { standOn(f, L, st, LANE); return L.at(clamp(from0 - HAND, -HAND, L.len - 0.6), L.st * LANE); };
  const finish = () => { P.done = true; P.progress = 1; P.beat = null; if (run.bays.every((id) => bayFull(f.bays[id]))) { run.wood.bd = true; run.panel.fin = true; } };
  if (P.done) finish();

  const land = (o, err, how) => {
    const b = o.b, at = o.k * 3, dx = clamp(err * 12, -1.6, 2.2), lean = clamp(err * 12 * 2.4, -7, 7) * (how === 'late' ? 1 : 1), dy = clamp(P.top, -3, 3), q = how === 'hit' ? boardQ(dx, dy, W, spot) : how === 'late' ? 0.12 : 0.2;
    b.wb[at] = Math.round(dx * 100) / 100; b.wb[at + 1] = Math.round(lean * 10) / 10; b.wb[at + 2] = Math.round(dy * 100) / 100; b.wb = b.wb.slice(); b.bn = Array.from({ length: o.n }, (_, i) => (i === o.k ? Math.round(q * 100) / 100 : b.bn?.[i] ?? 1));      // a new list, so the link sees the change
    b.pan = 1; run.panel.any = true; P.i++; P.beat = beats[P.i] || null; P.progress = P.i / beats.length;
    const [x, z] = L.at(o.s); ctx.hit(q, base, { x, y: f.spec.height + 0.8, z }, how === 'late' && 'late'); ctx.emit(ctx.has?.('nailer') === false ? 'knockNail' : 'nail', { x, y: f.spec.height * 0.6, z, q, board: true }); ctx.kick(q > 0.6 ? 0.05 : 0.18);
    if (bayFull(b)) { b.q = bayQ(b); b.rail = b.mesh = 1; ctx.emit('railJoin', { x, y: f.spec.height * 0.5, z, q: b.q, wood: true }); }
    if (!P.beat) finish(); return q;
  };
  /** The end of one long press: that is one go, as good as its worst board. */
  const letUp = () => { if (G.on && G.n) count(ctx, 'board', G.worst); G.on = false; G.n = 0; G.worst = 1; };

  P.update = (dt, { input, player }) => {
    if (P.done) return;
    P.t += dt; P.slow = Math.max(0, P.slow - dt);
    const s = L.along(player); if (!foot) P.hand = s + HAND;
    player.mode = 'walk'; player.pose = 'tie'; player.carry = ctx.has?.('nailer') === false ? 'hammer' : 'nailer';
    // the tops wander; W / S hold them on the string
    const my = foot ? 0 : input.my || 0; if (foot) P.top = 0; else { P.lift += my * dt * 5.5; P.top = wob(seed, P.t * 0.5) * (1.4 + 1.6 * f.hard) + Math.sin(P.t * 0.37 + seed) * 0.6 + P.lift; P.lift = clamp(P.lift, -6, 6); }
    if (!G.on) P.how = how1(ctx, 'board'); const run1 = P.how !== 'old', pace = ctx.pace?.('board') ?? 1, v = P.pitch * (2.2 + 0.8 * ctx.flow()) * (P.slow > 0 ? 0.4 : 1) * pace;
    const b = P.beat; if (!b) return finish();
    if (foot) P.hand = stride(P, L, player, v * (run1 ? D.walk : 1.25), HAND, b.s, beats[P.i - 1]?.s); else player.path = { ...L.path(-HAND - 0.3, L.len + 0.5, L.st * LANE, P.i > i0 ? v : brake(b.s + 0.02 - P.hand, 6)), auto: true };      // the first one waits for you
    if (!foot && P.i === i0 && P.hand > b.s + 0.5) { player.path = { ...L.path(L.len + 2, -HAND - 0.3, -L.st * LANE, 6), auto: true }; return; }        // started past it: back up
    const HD = handOn(ctx, 'board'); spot = HD.spot; if (run1) return hold(dt, input, player, HD, pace, s); const err = P.hand - b.s + shaky(HD, seed + P.i, P.t, W); P.err = err;      // a rusty nailer jumps about in his hand
    if (foot) { if (tapped(ctx, P, input, err, Math.max(W, 0.3), 0.25)) count(ctx, 'board', land(b, err, 'hit')); } else if (input.act?.pressed && err > -P.pitch * 0.6) land(b, err, 'hit');
    else if (P.i > i0 && (err > W * 1.4 || (s > L.len + 0.3 && (P.end = (P.end || 0) + dt) > 0.6))) { note('late'); land(b, W * 1.4, 'late'); P.slow = 0.35; ctx.miss(); }      // went past it: the gun fires late and leaves a gap
  };
  /** Held down: a board every so often, as long as the next one is in reach. */
  function hold(dt, input, player, HD, pace, s) {
    const b = P.beat, off = P.err = P.hand - b.s, down = !!input.act?.down, near = Math.abs(off) < D.reach && (!foot || P.reach || P.easy); G.fire -= dt; if (input.act?.pressed) G.arm = true; if (!down) G.arm = false; if (G.arm && near) G.on = true;      // held on the way up to the next board counts too
    if (!down) { letUp(); G.d = Math.max(0, G.d - D.back * dt); if (G.d < 0.02) G.sgn = wob(seed, P.i * 1.7) < 0 ? -1 : 1; }
    if (G.on && down && G.fire <= 0 && (foot ? near : off > -0.12)) {
      P.begun = true; P.easy = false; P.from = null; P.took = -9; P.last = P.t; const q = land(b, G.sgn * G.d * W, 'hit'); G.n++; G.worst = Math.min(G.worst, q); G.fire = 1 / ((D.rate + D.flow * ctx.flow()) * pace);
      G.d += D.step * (1 + 0.45 * wob(seed + 9, P.i * 2.3)) * (1 + D.jump * HD.jump) * (P.how === 'short' ? D.short : 1); if (!P.beat) letUp();
    } else if (!foot && P.i > i0 && (off > Math.max(W * 1.4, P.pitch * 0.9) || (s > L.len + 0.3 && (P.end = (P.end || 0) + dt) > 0.6))) { note('late'); land(b, W * 1.4, 'late'); P.slow = 0.35; ctx.miss(); }
  }
  P.guide = () => {
    const b = P.beat; if (!b) return { x: 0, z: 0, label: '' }; const [x, z] = L.at(b.s), off = Math.abs(P.top) > 0.7;
    if (P.how && P.how !== 'old') { const B = tighten(beatBands(1), spot); return { x, z, y: f.spec.height - 0.4, label: G.d > B[0] ? 'Let go a moment!' : '', on: true, vary: { k: 'creep', v: G.d, bands: B, on: G.on, near: Math.abs(P.err ?? 9) < D.reach }, live: foot ? null : [row('Tops', P.top, fallBands(0.35, 1.6))], ...(G.d > B[0] ? null : { key: ['Space', P.how === 'short' ? 'hold and walk: they go on one after another' : 'hold and walk. Let go for a moment before the gun runs off'] }), or: foot ? null : ['W S', 'keep the tops on the string'] }; }
    return { x, z, y: f.spec.height - 0.4, label: P.waits ? 'Nail the first board' : foot ? 'Board' : off ? (P.top > 0 ? 'Tops high: S' : 'Tops low: W') : 'Board', close: clamp(1 - Math.abs(P.err ?? 9) / 3), err: P.err, bands: tighten(beatBands(W), spot), live: foot ? null : [row('Tops', P.top, fallBands(0.35, 1.6))], ring: true, on: true, key: ['Space', 'tap as the nailer reaches each board'], or: foot ? null : ['W S', off ? `tops ${P.top > 0 ? 'high' : 'low'}: back on the string` : 'keep the tops on the string'] };
  };
  P.cam = () => ({ dist: 10, height: f.spec.height + 1.6, yaw: -0.5 * L.st, look: { x: L.at(P.hand + 2)[0], y: f.spec.height - 1.2, z: L.at(P.hand + 2)[1] }, k: 2.6 });
  Object.defineProperty(P, 'waits', { get: () => P.i === i0 });
  P.pause = () => true;
  P.lane = L;
  return P;
}

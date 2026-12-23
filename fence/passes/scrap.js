// fence/passes/scrap.js — load the scrap: free running, no lane. No three.js.
//
// Walk to a piece, Space picks it up (rails and broken tops: an armful of what lies close together). Carry it to the light by
// the trailer, Space puts it on. Put it on at the light and it lies tidy; tossed on from anywhere near, it pays less. A post
// with its ball of concrete is heavy: alone you drag it, slowly; with a friend on the other end (ctx.help) you walk.
// Knocked over while carrying: it drops where you fell (O.down()). The yard is not finished while scrap lies in it.
// O.bed(): the trailer, { at(lx, lz) -> [x, z], h, y } (play/tear.js). side: which side's scrap (-1: all of it).
import { clamp } from './common.js';
import { lying, slotOn, slotKind } from '../old.js';

// dials: how much one armful holds (by weight: a line post with its concrete 1, a terminal 2), how fast a heavy load goes alone
export const DIAL = { cap: { rail: 16, top: 8, roll: 4, post: 8, stub: 8 }, alone: 0.7, reach: { rail: 30, roll: 30, other: 30 }, NEAR: 3.4, BED: 5 };
const { NEAR, BED } = DIAL, PAY = { roll: 8, rail: 3, top: 5, post: 10, stub: 9 }, WT = (p) => (p.ball ? (p.term ? 2 : 1) : 1);
const { hypot, min, max, abs, sin, cos } = Math;

/** Where you stand to put a piece on, and where it goes: world [x, z] for the stand, and the slot. */
export function bedSpot(O, k, st) {
  const b = O.bed?.(); if (!b) return null; const n = O.scrap.filter((p) => p.st === 'on' && slotKind(p.k) === slotKind(k)).length, [lx, , lz] = slotOn(slotKind(k), n);
  const sides = [-1, 1].map((e) => b.at(e * 5.2, lz)), [x, z] = st && hypot(sides[0][0] - st.x, sides[0][1] - st.z) < hypot(sides[1][0] - st.x, sides[1][1] - st.z) ? sides[0] : b.near ? b.near(sides) : sides[1];
  return { x, z, n, lx };
}

export function makeScrap(ctx, O, side = -1) {
  const sd = O.sides[max(0, side)], who = () => ctx.who ?? 0;
  const P = { kind: 'scrap', side: sd, old: O, free: true, progress: 0, done: !lying(O, side).length, phase: 'fetch', held: [], target: null, near: 99, ready: false, t: 0, n0: lying(O, side).length };
  let t0 = 0, from = null, walkTo = null;
  const mine = () => lying(O, side).filter((p) => p.st === 'lie');
  function nearest(st) { let b = null, bd = 1e9; for (const p of mine()) { const d = hypot(p.x - st.x, p.z - st.z); if (d < bd) { bd = d; b = p; } } return b; }
  function drop(st) { for (const [i, p] of P.held.entries()) { Object.assign(p, { st: 'lie', by: -1, x: st.x + cos(i) * 0.6, z: st.z + sin(i) * 0.6, h: st.heading || 0 }); } if (P.held.length) ctx.emit('postDrop', { x: st.x, y: 0, z: st.z, q: 0.6 }); P.held = []; P.phase = 'fetch'; st.slow = 1; }
  P.update = (dt, { input, player }) => {
    O.t = ctx.fence.t || O.t; P.t += dt; const st = player, auto = !!ctx.auto?.(); st.mode = 'walk'; if (!walkTo) st.path = null;
    if (O.down?.(who()) && P.held.length) drop(st);
    for (const p of lying(O, side)) if (p.st === 'held' && p.by === who() && !P.held.includes(p)) P.held.push(p);      // after a reconnect, or he was knocked off his feet with it
    if (P.held.length && !from) { from = [st.x, st.z]; t0 = P.t; }
    P.held = P.held.filter((p) => p.st === 'held' && p.by === who());
    const heavy = P.held.some((p) => p.ball), help = !!ctx.help?.();
    st.slow = heavy ? (help ? 0.95 : DIAL.alone) : P.held.length ? 0.92 : 1; P.heavy = heavy; P.helped = heavy && help;
    if (P.held.length) { P.phase = 'carry'; st.pose = heavy && !help ? 'pull' : 'carry'; st.carry = 'none'; st.facing = heavy && !help ? -1 : 0; }
    else { P.phase = 'fetch'; st.pose = 'idle'; st.carry = null; st.facing = 0; }
    let tx, tz;
    if (P.phase === 'fetch') {
      const p = nearest(st); P.target = p; if (!p) { if (!lying(O, side).length) { P.done = true; P.progress = 1; st.slow = 1; st.carry = null; } P.ready = false; return; }
      tx = p.x; tz = p.z; P.near = hypot(p.x - st.x, p.z - st.z); P.ready = P.near < NEAR;
      if (P.ready && input.act?.pressed) {
        const k = p.k, cap = DIAL.cap[k] || 1, pile = [p]; let w = WT(p); for (const q of mine().filter((q) => q !== p && (q.k === k || (q.ball && p.ball)) && hypot(q.x - p.x, q.z - p.z) < (DIAL.reach[k] || DIAL.reach.other)).sort((a, b) => hypot(a.x - p.x, a.z - p.z) - hypot(b.x - p.x, b.z - p.z))) if (w + WT(q) <= cap) { pile.push(q); w += WT(q); }
        for (const q of pile) { q.st = 'held'; q.by = who(); } P.held = pile; t0 = P.t; from = [st.x, st.z]; ctx.emit('railStep', { x: p.x, y: 0.4, z: p.z, q: 0.4 }); walkTo = null; return;
      }
    } else {
      const k = P.held[0].k, b = bedSpot(O, k, st); if (!b) { drop(st); return; } tx = b.x; tz = b.z; P.target = b;
      P.near = hypot(b.x - st.x, b.z - st.z); const bed = O.bed(), [cx, cz] = bed.at(0, 0), onIt = hypot(cx - st.x, cz - st.z) < 9.5; P.ready = P.near < BED || onIt;
      if (P.ready && input.act?.pressed) {
        const tidy = P.near < 2.6 ? 1 : 0.62, trip = P.t - t0, par = hypot(from[0] - b.x, from[1] - b.z) / (heavy && !help ? 5.5 : 9.5) + 1.6, fast = clamp(par / max(0.5, trip)), q = clamp(tidy * (0.62 + 0.38 * fast));
        for (const p of P.held) { const n = O.scrap.filter((o) => o.st === 'on' && slotKind(o.k) === slotKind(p.k)).length; Object.assign(p, { st: 'on', by: -1, slot: n, q, messy: tidy < 1 ? 1 : 0 }); }
        ctx.hit(q, P.held.reduce((a, p) => a + (PAY[p.k] || 4), 0), { x: st.x, y: 4, z: st.z }); ctx.emit(heavy ? 'postDrop' : 'railJoin', { x: b.x, y: 2, z: b.z, q: 0.5 }); ctx.kick(heavy ? 0.3 : 0.12);
        if (tidy < 1) ctx.emit('digNote', { text: 'Tossed on. It lies every which way', who: who() ? 'pal' : 'you' });
        P.held = []; st.slow = 1; walkTo = null; P.progress = 1 - lying(O, side).length / max(1, P.n0); if (!lying(O, side).length) { P.done = true; P.progress = 1; st.carry = null; } return;
      }
    }
    // a page that plays itself walks there (build.js steps ctx.walk before this): a person runs about free
    if (auto && ctx.walk && !P.ready) { const far = hypot(tx - st.x, tz - st.z); if (!walkTo || hypot(walkTo[0] - tx, walkTo[1] - tz) > 1) { walkTo = [tx, tz]; ctx.walk.go(st, walkTo); } else if (far > NEAR && !ctx.walk.on) ctx.walk.go(st, walkTo); }
    else if (P.ready) walkTo = null;
    void abs; void min;
  };
  P.enter = (st) => { const p = nearest(st); return p ? [p.x, p.z] : null; };
  P.pause = () => !P.held.length;      // empty hands: E and you are off to something else. The rest keeps
  P.guide = () => {
    const T = P.target; if (!T) return { x: 0, z: 0, label: '' };
    if (P.phase === 'fetch') return { x: T.x, z: T.z, y: 1, label: P.ready ? '' : 'Scrap', key: P.ready ? ['Space', `pick up the ${T.k === 'roll' ? 'old mesh' : T.k === 'rail' ? 'rails' : T.ball ? 'post. It is heavy' : 'broken post'}`] : null, mark: P.ready ? null : [T.x, 2.5, T.z, 'Scrap'] };
    return { x: T.x, z: T.z, y: 3, label: P.ready ? '' : P.heavy && !P.helped ? 'Heavy! Drag it to the trailer, or get help' : 'To the trailer', key: P.ready ? ['Space', 'put it on the trailer'] : null, mark: [T.x, 3, T.z, P.ready ? 'Put it here' : 'Trailer'] };
  };
  P.cam = () => null;
  return P;
}

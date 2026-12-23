// fence/passes/poolgate.js — the pool gate: hung like any gate (fence/passes/gate.js, steps 1 to 3, spring hinges this
// time), then it has to shut and latch by itself from wide open. No three.js.
//
//   4 Spring  W / S wind the spring hinges up or let them off. The ring lights up when the tension is about right.
//   5 Test    ACT swings it wide open and lets go. Too weak: it stops ajar. Too hard: it slams, bounces off the latch
//             and stands open. About right: it swings to and the latch up top clicks. Back to the spring till it does.
// Real parts (src/calc/sectional.js, src/designer/catalog.js): Ameristar Montage pool gates ship with TRU CLOSE self-closing
// hinges and a LokkLatch up high, 45 in. leaf for a 4 ft opening.
// Kept on the leaf: pool, lv (levelled, so the spring is next), tens 0..1, tst (last test: 0 none, 1 ajar, 2 slammed).
import { clamp } from './common.js'; import { fallQ, fallBands, row } from '../grade.js';
import { makeGate } from './gate.js';

const OPEN = 1, PAY = [15, 30], WIDE = 0.09;
/** The tension this gate wants: its own, from the run. */
export const sweet = (run) => 0.42 + 0.22 * (((run.id * 7919 + 13) % 97) / 97);

export function makePoolGate(ctx, run, rev = false) {
  const f = ctx.fence, leaf = run.leaf, G = makeGate(ctx, run, rev), hp = f.posts[run.posts[0]], lp = f.posts[run.posts[1]], H = f.spec.height, c = sweet(run);
  const P = { kind: 'gate', pool: true, run, side: G.side, progress: 0, done: leaf.state === 'shut', phase: 'walk', t: 0, err: null, tens: leaf.tens ?? 0.15, tries: 0 };
  let age = 0, from = 1, stop = 0, wait = 0, told = '';
  leaf.tens ??= 0.15;
  P.enter = G.enter;
  const own = () => P.phase === 'spring' || P.phase === 'test' || P.phase === 'shut';
  function latch() {
    const qs = leaf.qs || [], less = 1 - 0.15 * Math.min(3, P.tries), wound = fallQ(leaf.tens - c, 0.03, 0.2, ['a bit weak', 'a bit hard']), q = wound * less, all = ((qs[0] ?? 0.7) * 0.2 + (qs[1] ?? 0.7) * 0.2 + (qs[2] ?? 0.7) * 0.2 + q * 0.4);
    leaf.swing = 0; leaf.state = 'shut'; leaf.tst = 0; leaf.hit = f.t; leaf.q = all; f.bays[run.bays[0]].q = all; leaf.sag = Math.abs(leaf.sag || 0) * 0.5;
    ctx.hit(wound, PAY[1], { x: lp.x, y: H + 1.4, z: lp.z }, false, less); ctx.emit('railJoin', { x: lp.x, y: H - 0.5, z: lp.z, q, latch: true }); ctx.kick(0.3); P.phase = 'shut'; age = 0;
  }
  P.update = (dt, w) => {
    if (P.done) return; P.t += dt; const { input, player } = w, act = input.act || {}; P.err = null;
    if (!own()) {
      G.update(dt, w); P.progress = G.progress * 0.75; P.phase = G.phase; P.err = G.err;
      if (G.phase === 'level' && leaf.lv && !leaf.redo) { P.phase = 'spring'; wait = 0.2; }                   // levelled before: straight on to the spring
      else if (G.phase === 'latch') { leaf.lv = 1; leaf.state = 'hung'; leaf.swing = 0.12; P.phase = 'spring'; wait = 0.3; }      // gate.js would swing it shut by hand now: not on a pool gate
      return;
    }
    player.mode = 'walk'; player.carry = null; player.path = { ax: player.x, az: player.z, bx: hp.x, bz: hp.z, side: 0, max: 0 };
    if (wait > 0) { wait -= dt; player.pose = 'idle'; return; }
    if (P.phase === 'spring') {                                 // 4: wind the spring hinges
      const my = input.my || 0; player.pose = 'tie'; player.carry = 'ratchet'; leaf.tens = clamp(leaf.tens + my * dt * 0.38); P.tens = leaf.tens; P.err = (leaf.tens - c) * 4; P.progress = 0.78 + 0.07 * clamp(1 - Math.abs(leaf.tens - c) * 3);
      if (my && Math.random() < dt * 4) ctx.emit('ratchet', { x: hp.x, y: H * 0.8, z: hp.z, q: 0.6 });
      if (act.pressed) { P.phase = 'test'; age = 0; from = leaf.swing; told = ''; ctx.emit('railStep', { x: hp.x, y: 2, z: hp.z, q: 0.8 }); }
      return;
    }
    age += dt; player.pose = 'idle';
    if (P.phase === 'test') {                                   // 5: open it right up and let it go
      const open = 0.55; if (age < open) { leaf.swing = from + (OPEN - from) * (age / open); player.pose = 'pull'; return; }
      const t = age - open, e = leaf.tens - c;
      if (e < -WIDE) {                                          // too weak: runs out of push and stands there ajar
        stop = clamp(0.12 + (-e - WIDE) * 1.6, 0.12, 0.7); const k = clamp(t / 1.6); leaf.swing = OPEN + (stop - OPEN) * (1 - (1 - k) ** 2);
        if (k >= 1 && !told) { told = 'ajar'; leaf.tst = 1; P.tries++; ctx.miss(0.6, 'too weak'); ctx.emit('digNote', { text: 'It stopped ajar. Wind the spring up (W)' }); }
        if (t > 2.4) { P.phase = 'spring'; wait = 0.1; }
      } else if (e > WIDE) {                                    // too hard: slams, bounces off the latch, stands open
        const T = 0.38; stop = clamp(0.18 + (e - WIDE) * 1.2, 0.18, 0.6);
        if (t < T) leaf.swing = OPEN * (1 - (t / T) ** 2); else { if (!told) { told = 'slam'; leaf.tst = 2; leaf.hit = f.t; P.tries++; ctx.miss(0.6, 'too hard'); ctx.kick(0.7); ctx.emit('clang', { x: lp.x, y: H * 0.8, z: lp.z, q: 1 }); ctx.emit('digNote', { text: 'Slammed, bounced off the latch and stood open. Let the spring off (S)' }); } const u = t - T; leaf.swing = stop * Math.sin(Math.min(Math.PI / 2, u * 5)) * Math.exp(-Math.max(0, u - 0.3) * 0.4); }
        if (t > 2.2) { leaf.swing = stop; P.phase = 'spring'; wait = 0.1; }
      } else {                                                  // about right: swings to, and the latch takes it
        const T = 1.3 - 0.4 * (e + WIDE) / (2 * WIDE), k = clamp(t / T); leaf.swing = OPEN * (1 - k * k);
        if (k >= 1) latch();
      }
      P.progress = 0.85 + 0.1 * clamp(t / 1.5); return;
    }
    P.progress = 0.95 + 0.05 * clamp(age / 0.7); if (age > 0.7) { P.done = true; P.progress = 1; }
  };
  P.guide = () => {
    if (!own()) { const g = G.guide(); if (g.key) g.key = [g.key[0], g.key[1].replace(' hinge', ' spring hinge').replace('of 4)', 'of 5)')]; if (g.or) g.or = [g.or[0], g.or[1].replace('of 4)', 'of 5)')]; return g; }
    const top = { x: lp.x, z: lp.z, y: H - 0.35 };
    if (P.phase === 'spring') { const tx = leaf.tst === 1 ? 'Too weak last time. ' : leaf.tst === 2 ? 'Too hard last time. ' : ''; return { x: hp.x, z: hp.z, y: H * 0.8, ring: true, err: P.err, bull: P.err, bands: fallBands(0.03, 0.2, 4), live: [row('Spring', leaf.tens - c, fallBands(0.03, 0.2))], hold: Math.abs(leaf.tens - c) < WIDE * 0.8, fill: leaf.tens, key: ['W S', `${tx}wind the spring up or let it off`], or: ['Space', 'swing it open and let go (step 5 of 5)'], label: `Spring ${Math.round(leaf.tens * 100)}%` }; }
    if (P.phase === 'test') return { ...top, label: 'Hands off. Watch the latch' };
    return { ...top, label: 'Click! Latched by itself' };
  };
  P.cam = () => (own() ? { dist: 12, height: H + 3, yaw: 0.7 * (G.lane.st || 1), look: { x: (hp.x + lp.x) / 2, y: H * 0.5, z: (hp.z + lp.z) / 2 }, k: 2.4 } : G.cam());
  P.lane = G.lane;
  Object.defineProperty(P, 'hand', { get: () => G.hand });
  Object.defineProperty(P, 'lift', { get: () => G.lift }); Object.defineProperty(P, 'tilt', { get: () => G.tilt }); Object.defineProperty(P, 'pin', { get: () => G.pin });
  return P;
}

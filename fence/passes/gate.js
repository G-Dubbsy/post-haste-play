// fence/passes/gate.js — hang the gate in its opening, in four steps. No three.js.
//
//   1 Hinges  a clamp slides along the gate post. Tap ACT as it crosses each ring: the bottom hinge, then the top one.
//   2 Hang    hold ACT to lift the leaf. Let go when the ring closes and it drops onto the pins.
//   3 Level   it hangs with the latch end low or high. W / S bring it level, ACT tightens the bolts.
//   4 Latch   it swings shut on its own weight. Tap ACT as it meets the latch post and the fork catches.
//
// Every step has a ring that says when (fence/fx.js) and pays for itself. Where it was left is on the leaf (state, pins),
// so anybody can pick a half-hung gate up again. If the two gate posts lean, the pins wander and it wants more levelling.
// Once it is shut it is a gate: E opens and shuts it (play/gates.js). Hung badly it drags, and Q puts it back to step 3.
import { clamp, lane, brake } from './common.js';
import { beatQ, fallQ, beatBands, fallBands, row, note, LETGO } from '../grade.js';
import { standOn } from '../route.js';

/** How much harder a tube gate is than a 12 ft one, by its length: 8 ft -1, 16 ft +1. The rings are up to WINDOW narrower or wider, and a long one is slower to lift and drops further at the latch end. Every other gate: 0. */
export const WINDOW = 0.35, heavy = (leaf) => (leaf.farm ? clamp((leaf.width - 12) / 4, -1, 1) : 0);
const R = 2.3, AT = 1.5, SLIDE = 2.3, PAY = [20, 20, 25, 20], WORD = ['bottom', 'top'], OPEN = 1.35;

export function makeGate(ctx, run, rev = false) {
  const f = ctx.fence, side = f.sides[run.side], L = lane(f, side, false, run.s0, run.s0 + run.len), leaf = run.leaf, [hp, lp] = run.posts.map((i) => f.posts[i]), bay = f.bays[run.bays[0]]; void rev;
  const bad = 1 - ((hp.setQ ?? 1) + (lp.setQ ?? 1)) / 2, H = f.spec.height, HY = [H * 0.16 + 0.22, H * 0.84 + 0.22], inS = side.uz * side.nx - side.ux * side.nz > 0 ? 1 : -1, wide = (leaf.double ? run.len / 2 : run.len) - 0.5;
  const big = heavy(leaf), ez = 1 - WINDOW * big;
  const P = { kind: 'gate', run, side, progress: 0, done: leaf.state === 'shut', phase: 'walk', lift: 0, t: 0, pin: 1, err: null, tilt: leaf.state === 'hung' ? leaf.sag || 0 : 0, k: Math.min(1, leaf.pins || 0), y: 0, qs: leaf.qs || (leaf.qs = []) };
  /** Where a half-hung gate was left. */
  const left = () => (leaf.state === 'hung' ? 'level' : (leaf.pins || 0) >= 2 ? 'lift' : 'hinge'), Q = (i) => P.qs[i] ?? 0.7;
  let age = 0, tries = 0, wait = 0, vel = 0, travel = 0, from = 1, T = 1.25;
  const wrench = f.spec.wood ? 'impact' : 'ratchet', turn = (o) => ctx.emit(f.spec.wood ? 'screw' : 'ratchet', o);      // wood: hinges are screwed on. Steel: nuts and bolts
  P.enter = (st) => { standOn(f, L, st, R); return L.at(clamp(L.along(st), Math.max(-8, 1.3 - run.s0), L.len + 2), L.st * R); };

  const pay = (i, q, p, y = H + 1.4, less = 1) => { P.qs[i] = q * less; ctx.hit(q, PAY[i] * (leaf.redo ? 0.4 : 1), { x: p.x, y, z: p.z }, false, less); };      // put right the second time: it pays, but less
  P.redo = !!leaf.redo && leaf.state === 'hung';
  function shut(tap, less = 1) {
    const q = tap * less, all = (Q(0) * 0.25 + Q(1) * 0.25 + Q(2) * 0.3 + q * 0.2) * (1 - 0.3 * clamp(bad)); leaf.swing = 0; leaf.want = 0; leaf.state = 'shut'; leaf.hit = f.t; leaf.q = P.q = all; bay.q = all; leaf.sag = Math.abs(P.tilt) + bad * 2;
    ctx.emit('railJoin', { x: lp.x, y: 3, z: lp.z, q, latch: true }); ctx.kick(0.35); pay(3, tap, leaf.double ? { x: (hp.x + lp.x) / 2, z: (hp.z + lp.z) / 2 } : lp, H + 1.4, less); P.phase = 'shut'; age = 0;
  }

  P.update = (dt, { input, player }) => {
    if (P.done) return;
    P.t += dt; const s = L.along(player), act = input.act || {}; player.mode = 'walk'; player.carry = null; P.err = null;
    if (P.phase === 'walk') {                                    // to the gate post, by himself
      if (leaf.state === 'none') { leaf.state = 'carried'; leaf.from = L.st * L.inR; } const d = s - AT; player.pose = leaf.state === 'carried' ? 'carry' : 'idle'; P.progress = 0.05;
      player.path = d > 0 ? { ...L.path(Math.max(s, AT) + 0.02, AT, -L.st * R, brake(d + 0.05, 7)), auto: true } : { ...L.path(Math.min(s, AT) - 0.02, AT, L.st * R, brake(0.05 - d, 7)), auto: true };
      if (Math.abs(d) < 0.4) { if (leaf.state === 'carried') { leaf.state = 'lift'; leaf.lift = 0; ctx.emit('postSet', { x: hp.x, y: 1, z: hp.z, q: 0.6 }); } P.phase = left(); travel = 0; wait = 0.35; if (P.phase === 'level') leaf.swing = 1; }
      return;
    }
    player.path = { ax: player.x, az: player.z, bx: hp.x, bz: hp.z, side: 0, max: 0 };      // standing at the gate post, facing it
    if (wait > 0) { wait -= dt; player.pose = 'idle'; return; }
    if (P.phase === 'hinge') {                                   // 1: the two hinges go on the post, bottom first
      const k = P.k, dir = k ? 1 : -1, key = k ? 'py1' : 'py0'; player.pose = 'tie'; player.carry = wrench;
      travel += (1.4 + 0.7 * ctx.flow()) * dt; P.err = travel - SLIDE; P.y = HY[k] + dir * P.err; leaf[key] = P.y; P.progress = 0.1 + 0.12 * k + 0.1 * clamp(travel / SLIDE);
      if (act.pressed && P.err > -0.55) {
        const tap = beatQ(P.err, 0.4 * ez), less = 1 - 0.2 * Math.min(2, tries), q = tap * less; leaf[key] = HY[k] + dir * clamp(P.err, -0.4, 0.4); leaf.pins = k + 1; P.qs[0] = k ? (Q(0) + q) / 2 : q;
        ctx.emit('railStep', { x: hp.x, y: leaf[key], z: hp.z, q }); turn({ x: hp.x, y: leaf[key], z: hp.z, q }); ctx.kick(0.12); ctx.hit(tap, PAY[0] / 2, { x: hp.x, y: H + 1.4, z: hp.z }, false, less); P.k++; travel = 0; tries = 0; wait = 0.3; if (P.k > 1) P.phase = 'lift';
      } else if (act.pressed || P.err > 0.6) { tries++; travel = 0; ctx.miss(0.7); wait = 0.2; }      // too soon, or it went past: slide it back and come again
      return;
    }
    if (P.phase === 'lift') {                                    // 2: up, and down onto the pins
      player.pose = 'set'; P.pin = 1 + Math.sin(P.t * 2.6) * 0.16 * clamp(bad * 1.6);
      if (act.down) P.lift = Math.min(1.5, P.lift + dt * (0.75 - 0.12 * big - 0.2 * P.lift)); else if (P.lift < 0.72) P.lift = Math.max(0, P.lift - dt * 1.2);
      leaf.lift = P.lift; P.err = (P.lift - P.pin) * 2.4; P.progress = 0.35 + 0.25 * clamp(P.lift);
      if (!act.down && P.lift >= 0.72) {
        const q = fallQ(P.lift - P.pin, 0.045 * ez, 0.3 * ez, LETGO); leaf.state = 'hung'; leaf.swing = 1; pay(1, q, hp);
        P.tilt = (hp.id % 2 ? 1 : -1) * (5.5 + 2.5 * big + 6 * (1 - (Q(0) + q) / 2) + 3 * clamp(bad)); leaf.sag = P.tilt; vel = 0; P.phase = 'level'; wait = 0.4; ctx.emit('postDrop', { x: hp.x, y: 3, z: hp.z, q, gate: true }); ctx.kick(0.6);
      }
      return;
    }
    if (P.phase === 'level') {                                   // 3: the latch end up or down until it hangs level
      const my = input.my || 0; player.pose = 'set'; vel += (-my * 9 - vel) * Math.min(1, dt * 7); P.tilt = clamp(P.tilt + vel * dt + (my ? 0 : (0.3 + 0.25 * big) * dt), -16, 16);      // left alone it settles a little more
      leaf.sag = P.tilt; leaf.swing = 1; P.err = -Math.abs(P.tilt) * 0.14; P.progress = 0.6 + 0.2 * clamp(1 - Math.abs(P.tilt) / 10);
      if (act.pressed) { const q = fallQ(P.tilt, 0.7 * ez, 6 * ez); pay(2, q, hp); turn({ x: hp.x, y: HY[1], z: hp.z, q }); ctx.kick(0.15); P.phase = 'latch'; age = 0; tries = 0; from = 1; T = 1.25; wait = 0.45; }
      return;
    }
    age += dt;
    if (P.phase === 'latch') {                                   // 4: it swings to, and the fork has to catch
      const k = age / T, late = age - T; leaf.swing = Math.max(0, from * (1 - k * k)); P.err = late * 3.2; P.progress = 0.8 + 0.15 * clamp(k); player.pose = 'idle';
      if (act.pressed && late > -0.32) shut(beatQ(late, 0.2 * ez), tries ? 0.6 : 1);
      else if (late > 0.22) { if (++tries >= 2) { note('late'); shut(0.15); } else { from = 0.42; T = 0.85; age = 0; leaf.hit = f.t; ctx.emit('railStep', { x: lp.x, y: 3, z: lp.z, q: 0.2 }); ctx.kick(0.25); ctx.miss(0.6); } }      // nobody caught it: it bangs the post and comes round again
      return;
    }
    player.pose = 'idle'; P.progress = 0.95 + 0.05 * clamp(age / 0.7); if (age > 0.7) { P.done = true; P.progress = 1; }
  };
  /** Let go of, or knocked off his feet: it stays as far as it was. (Not when he is walked: then it is held to the end.) */
  if (ctx.foot?.()) P.pause = () => { if (P.phase === 'shut') return false; if (P.phase === 'walk' && leaf.state === 'carried') leaf.state = 'none'; if (P.phase === 'lift') { P.lift = leaf.lift = 0; } if (P.phase === 'latch') { leaf.swing = 1; } return true; };
  /** The top corner of the open leaf at its latch end. */
  const tip = () => { const th = inS * OPEN, ex = side.ux * Math.cos(th) + side.uz * Math.sin(th), ez = side.uz * Math.cos(th) - side.ux * Math.sin(th); return [hp.x + side.ux * 0.35 + ex * wide, hp.z + side.uz * 0.35 + ez * wide]; };
  const step = (n, t) => `${t} (step ${n} of 4)`;
  P.guide = () => {
    const at = { x: hp.x, z: hp.z, y: 3, label: '' };
    if (P.phase === 'walk') return { ...at, label: leaf.state === 'carried' ? (big ? `Bring the ${leaf.width} ft gate to its post. ${big > 0 ? 'It is a long one: harder to hang' : 'A short one: easy to hang'}` : 'Bring the gate to its post') : 'Back to the gate post' }; if (P.err == null) return at;
    if (P.phase === 'hinge') return { ...at, y: HY[P.k], ring: true, err: P.err, bands: beatBands(0.4 * ez), key: ['Space', step(1, `tap on the ring: ${WORD[P.k]} hinge`)] };
    if (P.phase === 'lift') { const now = P.lift >= 0.72 && Math.abs(P.lift - P.pin) < 0.09; return { ...at, y: HY[1], ring: true, err: P.err, bands: fallBands(0.045 * ez, 0.3 * ez, 2.4), hold: true, lift: P.lift, pin: P.pin, ...(now ? { label: 'Let go!' } : { key: ['Space', step(2, 'hold to lift it on. Let go when the ring closes')] }) }; }
    if (P.phase === 'level') { const [x, z] = tip(); return { x, z, y: H * 0.62, ring: true, err: P.err, bull: P.tilt * 0.14, bands: fallBands(0.7 * ez, 6 * ez, 0.14), live: [row('Level', P.tilt, fallBands(0.7 * ez, 6 * ez))], hold: Math.abs(P.tilt) < 1.4, key: ['W S', 'raise or lower the latch end'], or: ['Space', step(3, 'tighten it when the ring lights up')] }; }
    if (P.phase === 'latch') { const [x, z] = leaf.double ? L.at(run.len / 2) : [lp.x, lp.z]; return { x, z, y: H * 0.58 + 0.22, ring: true, err: P.err, bands: beatBands(0.2 * ez * 3.2), key: ['Space', step(4, 'tap as it meets the latch')] }; }
    return at;
  };
  P.cam = () => { const two = !!leaf.double, [x, z] = L.at(two ? run.len / 2 : Math.min(run.len / 2, 3)); return { dist: two ? 20 : 11.5, height: H + 2.8, yaw: 0.85 * L.st, look: { x, y: H * 0.55, z }, k: 2.4 }; };
  P.lane = L;
  return P;
}

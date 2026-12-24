// fence/passes/temp.js — temp fence panels: what you do at one spot (fence/temphands.js), once you have walked there. No three.js.
//
// No holes and no concrete: it is running about with things in your arms. Nothing here walks you anywhere. A pass is soft while you
// are only near its spot: you can walk on, put your load down, or press Space and do it.
//   base    it swings across the line in your hands: tap Space when it sits on the line. You never stop for it
//   tpanel  hold Space to stand it up, let go at the ring, then tap as the legs line up. A blown-over one is stood up where it lies
//   clamp   tap to start, then three turns of the ratchet: tap as it comes round
//   bag     a sandbag: hold Space to lift it onto the base, let go when the ring closes. A brace: tap when its foot lands square
//   tgate   one end at a time. Hinges: tap to hang it, then two clamps. Wheel: lift the free end, let go at the ring, then tap the chain
// ctx.used(k, side): one of them came out of your arms. P.mode is for the pretend players (fence/tempbots.js): pick (tap), slide (tap
// on 0), hold (let go at 1), beat (tap on 0).
import { clamp, EARLY, makeCrank } from './common.js';
import { PULL, pullQ, pullWord } from './mesh.js';
import { beatQ, fallQ, beatBands, fallBands, LETGO, note, row, tighten, zone, PERFECT } from '../grade.js';
import { makeRng } from '../../shared/rng.js';
import { TEMP, settle } from '../temp.js';

const { hypot, min, max, abs, sin } = Math;
const PAY = { base: 10, lift: 14, sit: 14, turn: 6, bag: 10, brace: 14, hinge: 12, wheel: 18, chain: 18 }, WRENCH = 0.75, AGAIN = 0.35, CRANK = 0.9, STRIP = 1.24, FINE = { spot: 1, jump: 0 };      // CRANK: how fast a clamp comes up, tapped steadily. STRIP: past this it is stripped

/** What every one of them shares. */
function core(ctx, S, more) {
  const f = ctx.fence, rng = makeRng(((f.t || 0) * 1000 | 0) + S.side.i * 97 + S.id * 31 + S.kind.length * 13);
  const P = { rnd: rng.next, kind: S.kind, side: S.side, run: S.run, spot: S, phase: 'at', mode: 'hold', swing: false, progress: 0, done: false, t: 0, err: null, lift: 0, help: 0, pushed: false, ...more, get soft() { return P.phase === 'at' || P.swing; }, get free() { return P.soft; } };
  /** Face the work and stand still. */
  P.stand = (st, x, z) => { st.path = { ax: st.x, az: st.z, bx: x, bz: z, side: 0, max: 0 }; st.facing = 0; };
  /** The last step or two to the spot, then stand and face the work. */
  P.to = (st, x, z, lx, lz) => { if (hypot(x - st.x, z - st.z) > 0.5 && P.t < 1.2) { st.path = { ax: st.x, az: st.z, bx: x, bz: z, side: 0, max: 8, auto: true }; st.facing = 0; } else P.stand(st, lx, lz); };
  /** Nothing done here yet and he pushes off again: he is walking. (Keys still down from getting here don't count.) */
  P.off = (input) => { const m = hypot(input.mx || 0, input.my || 0); if (m < 0.2) P.pushed = true; return P.pushed && m > 0.5; };
  P.back = (st) => { P.phase = 'at'; P.lift = 0; P.err = null; st.path = null; st.pose = 'idle'; };
  P.begin = (st, phase) => { P.phase = phase; P.t = 0; P.pushed = false; st.carry = null; };
  P.quit = () => {};
  P.pause = () => true;
  P.enter = () => [S.x, S.z];
  P.cam = () => ({ dist: 13, height: f.spec.height + 4, yaw: -0.45, look: P.look || null, k: 2.2 });
  return P;
}
/** Hold to lift, let go at the ring: the same as V5's panels. help: a second pair of hands lifts quicker. */
function lifting(P, act, dt, k = 0.75) { if (act.down) P.lift = min(1.5, P.lift + dt * (k + 0.3 * P.help - 0.2 * P.lift)); else if (P.lift < 0.7) P.lift = max(0, P.lift - dt * 1.2); P.err = (P.lift - 1) * 2.4; P.mode = 'hold'; return !act.down && P.lift >= 0.7 ? fallQ(P.lift - 1, 0.05 + 0.04 * P.help, 0.3, LETGO) : null; }
/** Let go early and it is back on the ground: he can walk again. */
const downAgain = (P, act, input) => !act.down && (P.lift <= 0.01 || (P.lift < 0.15 && P.off(input)));
/** The scale the ring shows for it. */
const LIFT = (P) => fallBands(0.05 + 0.04 * P.help, 0.3, 2.4);
const ring = (at, P, words) => { const now = P.lift >= 0.7 && abs(P.lift - 1) < 0.08; return { ...at, ring: true, err: P.err, bands: LIFT(P), hold: true, ...(now ? { label: 'Let go!' } : { key: ['Space', words] }) }; };

// ── 1. A base ──
export function makeBase(ctx, S) {
  const p = S.post, side = S.side, P = core(ctx, S, { post: p, phase: 'place', swing: true, mode: 'slide' }); let travel = P.rnd() * 3; P.done = p.state !== 'spot';
  P.quit = () => { p.slide = 0; };
  P.update = (dt, { input }) => {
    if (P.done) return; P.t += dt; if (p.state !== 'spot') { P.done = true; return; }
    travel += dt * (1.35 + 0.5 * ctx.flow()); P.err = sin(travel * 2.3) * 1.1; p.slide = P.err; if (!input.act?.pressed) return;
    const o = P.err, q = fallQ(o, 0.08, 0.55); p.x = p.mx + side.nx * o; p.z = p.mz + side.nz * o; p.slide = 0; p.state = 'set'; p.q = q; ctx.used?.('posts', side);
    ctx.hit(q, PAY.base, { x: p.x, y: 1.4, z: p.z }); ctx.emit('postDrop', { x: p.x, y: 0.3, z: p.z, q }); ctx.kick(0.12); P.done = true; P.progress = 1;
  };
  P.guide = () => ({ x: p.mx, y: 0.3, z: p.mz, ring: true, err: -abs(P.err || 0), bull: P.err, bands: fallBands(0.08, 0.55), key: ['Space', 'drop it when it sits on the line'] });
  return P;
}

// ── 2. A panel ──
export function makeTPanel(ctx, S) {
  const f = ctx.fence, { run, side, bay, mx, mz } = S, b = bay.b, H = f.spec.height, P = core(ctx, S, { bay, slide: 0 }); let wait = 0, travel = 0, q1 = 0, pay = 1; P.look = { x: mx, y: H * 0.5, z: mz }; P.done = b.pan === 1;
  P.update = (dt, { input, player: st }) => {
    if (P.done) return; P.t += dt; P.err = null; P.help = ctx.help?.() || 0; const act = input.act || {}; if (b.pan === 1) { P.done = true; return; }
    if (P.phase === 'at') { if (!act.pressed) return; P.begin(st, 'lift'); P.fell = !!b.fell; P.lift = P.fell ? 0.1 : 0.02; pay = P.fell ? AGAIN : 1; }      // the same press starts the lift. Standing one up again that blew over pays a third
    P.to(st, S.x, S.z, mx, mz); st.pose = 'set'; if (wait > 0) { wait -= dt; return; }
    if (P.phase === 'lift') { const q = lifting(P, act, dt, P.fell ? 0.6 : 0.75); if (q !== null) { q1 = q; ctx.hit(q, PAY.lift * pay, { x: mx, y: H + 1, z: mz }); ctx.emit('railStep', { x: mx, y: H * 0.8, z: mz, q }); P.phase = 'sit'; travel = 0.4 + P.rnd(); wait = 0.15; } else if (downAgain(P, act, input)) P.back(st); return; }
    // its two legs slide along over the bases: tap when they line up and it drops in
    P.mode = 'slide'; travel += dt * (1.2 + 0.5 * ctx.flow()); P.slide = P.err = sin(travel * 2.1) * 0.7 / (1 + 0.6 * P.help); if (!act.pressed) return;
    const q = fallQ(P.err, 0.05, 0.4); if (!P.fell) ctx.used?.('panel', side); b.pan = 1; b.fell = 0; b.sq = 0.5 * q1 + 0.5 * q; P.slide = 0; run.panel.any = true; run.panel.fin = run.bays.every((i) => f.bays[i].pan === 1); settle(f);
    ctx.hit(q, PAY.sit * pay, { x: mx, y: H + 1, z: mz }); ctx.emit('postDrop', { x: mx, y: 0.6, z: mz, q, gate: true }); ctx.kick(0.3); P.done = true; P.progress = 1;
  };
  P.guide = () => {
    const at = { x: mx, y: H * 0.5, z: mz }; if (P.phase === 'at') return { ...at, y: 0.4, key: ['Space', b.fell ? 'hold to stand it up again. Let go when the ring closes' : 'hold to stand it up here. Let go when the ring closes'] };
    if (P.phase === 'lift') return ring({ ...at, y: 0.4 }, P, 'hold to stand it up. Let go when the ring closes');
    return { ...at, y: 0.3, ring: true, err: -abs(P.err || 0), bull: P.err, bands: fallBands(0.05, 0.4), key: ['Space', 'tap when both legs are over the bases'] };
  };
  return P;
}

// ── 3. A clamp ──
export function makeClamp(ctx, S) {
  const f = ctx.fence, p = S.post, C = makeCrank(), P = core(ctx, S, { post: p, k: 0, T: 0, mode: 'pick' }), at = { x: p.x, y: TEMP.clampY, z: p.z }; let turn = 0; P.look = at; P.done = p.cl === 1 && !S.again; const was = p.clq ?? 1;      // again: a loose one, tightened once more. It is only ever better for it
  const over = { x: p.x, y: TEMP.clampY + 0.8, z: p.z }; P.quit = () => { if (p.cl !== 1) p.clT = 0; };
  P.update = (dt, { input, player: st }) => {
    if (P.done) return; P.t += dt; P.help = ctx.help?.() || 0; const act = input.act || {}, B = bands(); if (p.cl === 1 && !S.again) { P.done = true; return; }
    if (P.phase === 'at') { P.mode = 'pick'; if (!act.pressed) return; P.begin(st, 'turn'); P.k = 0; P.T = 0; C.reset(); return; }
    P.stand(st, p.x, p.z); st.pose = 'tie'; st.carry = 'ratchet'; P.mode = 'crank'; if (!P.k && P.off(input)) { P.back(st); return; }
    // the ratchet, head high: every tap is a pull on the handle, and between pulls it slips back a bit. Stop in the middle of the bar and it is on
    P.T = clamp(P.T + C.step(dt, act.pressed, CRANK * (P.T < 0.7 ? 1 : 0.55), FINE, B, P.T), 0, STRIP); P.k = Math.min(3, Math.ceil(P.T * 3)); if (p.cl !== 1) p.clT = P.k;
    if (act.pressed) { turn = P.T; ctx.emit('ratchet', { ...at, q: clamp(turn) }); ctx.kick(0.05); } if (P.T < STRIP && !(C.still && P.T >= 0.7)) return;
    const q = pullQ(P.T, B), tight = P.T > 1; p.cl = 1; p.clT = 3; p.clq = q; if (S.again) { ctx.mend(was, q, PAY.turn * 3, over); p.clq = max(was, q); } else { note(pullWord(P.T, B)); ctx.hit(q, PAY.turn * 3, over); } settle(f); if (!S.again) ctx.used?.('mesh', S.side); ctx.emit('railJoin', { ...at, q: p.clq });
    if (p.clq < TEMP.LOOSE) ctx.emit('digNote', { text: tight ? 'You stripped that clamp. It will rattle in the wind' : 'That clamp is loose. It will rattle in the wind', who: 'you' }); P.done = true; P.progress = 1;
  };
  const bands = () => tighten(PULL, 1.3 + 0.4 * (P.help || 0));
  P.guide = () => { if (P.phase === 'at') return { ...at, key: ['Space', S.again ? 'tighten this clamp again' : 'put a clamp on this joint'] }; const B = bands(), k = zone(P.T - 1, B); return { ...at, on: true, live: [row('Clamp', P.T - 1, B, { fill: true })], ...(P.T > 1 && k < PERFECT ? { label: 'Stop! Too tight!' } : k === PERFECT ? { label: 'Stop there!' } : { key: ['Space', 'keep tapping to tighten it'] }) }; };
  return P;
}

// ── 4. A sandbag, or a brace at a corner ──
export function makeBag(ctx, S) {
  const f = ctx.fence, p = S.post, side = S.side, at = { x: p.x, y: 0.4, z: p.z };
  if (S.k === 'pipe') {      // the brace's foot swings in: tap when it lands square
    const P = core(ctx, S, { post: p, phase: 'brace', swing: true, mode: 'slide' }); let travel = P.rnd(); P.done = p.br === 1 || p.bag === 1;
    P.update = (dt, { input }) => {
      if (P.done) return; P.t += dt; if (p.br === 1) { P.done = true; return; } travel += dt * (1.3 + 0.5 * ctx.flow()); P.err = sin(travel * 2.2) * 0.9; if (!input.act?.pressed) return;
      const q = fallQ(P.err, 0.06, 0.5); p.br = 1; p.brq = q; ctx.used?.('pipe', side); settle(f); ctx.hit(q, PAY.brace, { x: p.x, y: 2, z: p.z }); ctx.emit('railJoin', { x: p.x, y: 3, z: p.z, q }); P.done = true; P.progress = 1;
    };
    P.guide = () => ({ ...at, ring: true, err: -abs(P.err || 0), bull: P.err, bands: fallBands(0.06, 0.5), key: ['Space', 'tap when the brace foot lands square'] });
    return P;
  }
  const P = core(ctx, S, { post: p }); P.look = { x: p.x, y: 1, z: p.z }; P.done = p.bag === 1 || p.br === 1;
  P.update = (dt, { input, player: st }) => {
    if (P.done) return; P.t += dt; P.err = null; const act = input.act || {}; if (p.bag === 1) { P.done = true; return; }
    if (P.phase === 'at') { if (!act.pressed) return; P.begin(st, 'drop'); P.lift = 0.02; } P.stand(st, p.x, p.z); st.pose = 'set';
    const q = lifting(P, act, dt, 1.05); if (q === null) { if (downAgain(P, act, input)) P.back(st); return; }
    p.bag = 1; p.bagq = q; ctx.used?.('concrete', side); settle(f); ctx.hit(q, PAY.bag, { x: p.x, y: 1.5, z: p.z }); ctx.emit('thud', { x: p.x, y: 0.4, z: p.z, q: 0.8 }); P.done = true; P.progress = 1;
  };
  P.guide = () => (P.phase === 'at' ? { ...at, key: ['Space', 'hold to lift a sandbag onto it. Let go when the ring closes'] } : ring(at, P, 'hold to lift it onto the base. Let go when the ring closes'));
  return P;
}

// ── 5. The gate: a panel on a wheel, one end at a time ──
export function makeTGate(ctx, S) {
  const f = ctx.fence, { run, side, step } = S, L = run.leaf, H = f.spec.height, hinge = f.posts[run.posts[0]], latch = f.posts[run.posts.at(-1)], again = (L.redo || 0) > 0, atHinge = step === 'hang' || step === 'hinge';
  const P = core(ctx, S, { k: L.pins && step === 'hinge' ? min(1, L.pins) : 0, redo: again, mode: atHinge ? 'pick' : 'hold', ...(step === 'chain' ? { phase: 'chain', swing: true } : {}) }), pay = (q, base, at, less = 1) => ctx.hit(q, base * (again ? 0.4 : 1), at, false, less), of = (k, t) => `${t} (step ${k} of 3)`;
  let wait = 0, travel = 0; const qs = []; P.look = { x: (hinge.x + latch.x) / 2, y: H * 0.5, z: (hinge.z + latch.z) / 2 }; P.done = L.state === 'shut'; P.progress = P.done ? 1 : 0;
  P.quit = () => { L.lift = 0; L.chain = 0; };
  P.update = (dt, { input, player: st }) => {
    if (P.done) return; P.t += dt; P.err = null; P.help = ctx.help?.() || 0; const act = input.act || {};
    if (P.phase === 'at' && atHinge) { P.mode = 'pick'; if (!act.pressed) return; P.begin(st, 'hinge'); travel = 0; wait = 0.2; if (step === 'hang' && L.state !== 'hung') { L.state = 'hung'; L.swing = 0; L.tg = 0; L.pins = 0; ctx.used?.('gate', side); ctx.emit('railStep', { x: hinge.x, y: H * 0.7, z: hinge.z, q: 0.6 }); } }
    if (P.phase === 'hinge') {                                   // 1: two hinge clamps onto the next panel's upright
      P.stand(st, hinge.x, hinge.z); st.pose = 'tie'; st.carry = 'ratchet'; P.mode = 'beat'; if (wait > 0) { wait -= dt; return; } if (!qs.length && P.off(input)) { P.back(st); return; } travel += dt * (1.2 + 0.5 * ctx.flow()); P.err = travel - WRENCH;
      if ((act.pressed && travel > EARLY) || P.err > 0.55) { const q = beatQ(P.err, 0.3); qs.push(q); P.k++; L.pins = P.k; pay(q, PAY.hinge, { x: hinge.x, y: P.k === 1 ? 1.2 : H - 0.8, z: hinge.z }); ctx.emit('ratchet', { x: hinge.x, y: 2, z: hinge.z, q }); travel = 0; wait = 0.12; if (P.k >= 2) { L.hq = qs.reduce((a, v) => a + v, 0) / qs.length; L.tg = 1; P.done = true; P.progress = 0.4; } } return;
    }
    if (P.phase === 'at') { if (!act.pressed) return; P.begin(st, 'wheel'); P.lift = 0.02; }
    if (P.phase === 'wheel') {                                   // 2: lift the free end, let the wheel down level
      P.stand(st, latch.x, latch.z); st.pose = 'set'; const q = lifting(P, act, dt, 0.7); L.lift = P.lift;
      if (q !== null) { L.wq = q; L.tg = 2; L.sag = (1 - q) * 9; L.lift = 0; pay(q, PAY.wheel, { x: latch.x, y: H, z: latch.z }); ctx.emit('thud', { x: latch.x, y: 0.3, z: latch.z, q: 0.7 }); P.phase = 'chain'; P.swing = true; P.progress = 0.7; travel = P.rnd(); st.path = null; st.pose = 'idle'; } else if (downAgain(P, act, input)) P.back(st); return;
    }
    // 3: the chain swings over the upright: tap when it is on it, and the lock snaps shut
    P.mode = 'slide'; travel += dt * (1.3 + 0.5 * ctx.flow()); P.err = sin(travel * 2.6) * 0.8; L.chain = P.err; if (!act.pressed) return;
    const q = fallQ(P.err, 0.05, 0.45); L.cq = q; L.chain = 0; L.q = clamp(0.3 * (L.hq ?? 1) + 0.35 * (L.wq ?? 1) + 0.35 * q); L.state = 'shut'; L.swing = 0; L.want = 0; L.tg = 3; pay(q, PAY.chain, { x: latch.x, y: H * 0.6, z: latch.z }); ctx.emit('gateShut', { x: latch.x, y: 3, z: latch.z }); ctx.emit('railJoin', { x: latch.x, y: 3, z: latch.z, q }); ctx.kick(0.2); P.done = true; P.progress = 1;
  };
  P.guide = () => {
    if (P.phase === 'at') return atHinge ? { x: hinge.x, y: 2, z: hinge.z, key: ['Space', step === 'hang' ? 'hang the gate on this upright' : 'bolt the hinges'] } : { x: latch.x, y: 0.4, z: latch.z, key: ['Space', of(2, 'hold to lift the end. Let go when the ring closes and the wheel sits level')] };
    if (P.phase === 'hinge') return { x: hinge.x, y: P.k ? H - 0.8 : 1.2, z: hinge.z, ring: true, err: P.err, bands: beatBands(0.3), key: ['Space', of(1, `tap as the ratchet comes round (hinge ${P.k + 1} of 2)`)] };
    if (P.phase === 'wheel') return ring({ x: latch.x, y: 0.4, z: latch.z }, P, of(2, 'hold to lift the end. Let go when the ring closes and the wheel sits level'));
    return { x: latch.x, y: 3, z: latch.z, ring: true, err: -abs(P.err || 0), bull: P.err, bands: fallBands(0.05, 0.45), key: ['Space', of(3, 'tap when the chain is over the upright')] };
  };
  return P;
}
export const TEMP_MAKERS = { base: makeBase, tpanel: makeTPanel, clamp: makeClamp, bag: makeBag, tgate: makeTGate };
/** The pass for one spot (fence/temphands.js). */
export const tempPass = (ctx, S) => TEMP_MAKERS[S.kind](ctx, S);

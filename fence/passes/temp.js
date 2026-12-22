// fence/passes/temp.js — temp fence panels: the five pieces of work. No three.js.
//
// No holes and no concrete: it is carrying. Everything waits in the orange box (fence.tempBox, or a pile 7 ft in from the side
// in the checks). With empty hands you walk back by yourself; with something in them, hold W. A panel alone is slow and it swings.
//   base    tap Space at the box for up to 4 bases. At each paint mark the base swings across the line: tap Space when it sits on it.
//   tpanel  a panel from the box, W to carry it to its bay. Hold Space to stand it up, let go at the ring, then tap as the legs line up.
//           A panel the wind blew over is stood up where it lies.
//   clamp   the bucket of clamps, then at every joint, head high, three turns of the ratchet: tap as it comes round.
//   bag     two sandbags (or a brace at a corner): hold Space to lift it onto the base, let go when the ring closes.
//   tgate   the gate panel: 1 two hinge clamps (tap as the ratchet comes round), 2 lift the free end and let the wheel down level
//           (let go at the ring), 3 the chain swings over the upright: tap to lock it.
// For the pretend players (fence/tempbots.js) every pass says P.mode: walk, pick (tap), slide (tap on 0), hold (let go at 1), beat (tap on 0).
import { clamp } from './common.js';
import { beatQ, fallQ, beatBands, fallBands, LETGO } from '../grade.js';
import { makeRng } from '../../shared/rng.js';
import { TEMP, clampJoints, bagJoints, braced, panelsAt, pileFor, settle } from '../temp.js';

const { hypot, min, max, abs, sin } = Math;
export const V = { back: 11, carry: 7.5, solo: 5 };
const PAY = { base: 10, lift: 14, sit: 14, turn: 6, bag: 10, brace: 14, hinge: 12, wheel: 18, chain: 18 }, NEAR = 1.3, WRENCH = 0.75, PICK = 2.6;

/** What every temp pass shares: the walk to the box and back, holding things, being knocked over with them. */
function core(ctx, kind, side, more) {
  const f = ctx.fence, rng = makeRng(((f.t || 0) * 1000 | 0) + side.i * 97 + kind.length * 13), P = { rnd: rng.next, kind, side, progress: 0, done: false, phase: 'fetch', mode: 'walk', t: 0, err: null, lift: 0, hold: 0, carry: null, help: 0, near: 99, ...more };
  let leg = null;
  /** Walk to (x, z): by himself with empty hands, holding W with something in them. True when he is there. */
  P.walk = (player, x, z, loaded) => {
    const d = hypot(x - player.x, z - player.z); P.near = d; player.mode = 'walk'; player.facing = 0;
    if (d < NEAR) { player.path = { ax: player.x, az: player.z, bx: x, bz: z, side: 0, max: 0 }; leg = null; return true; }
    if (!leg || hypot(leg.bx - x, leg.bz - z) > 0.5) leg = { ax: player.x, az: player.z, bx: x, bz: z };
    const solo = loaded === 'panel' && P.help < 0.5, v = !loaded ? V.back : solo ? V.solo : V.carry, sway = solo ? sin(P.t * 2.4) * 0.8 : 0;
    player.path = { ...leg, side: sway, max: v * (0.85 + 0.25 * ctx.flow()), auto: !loaded }; return false;
  };
  /** Face the work and stand still. */
  P.stand = (player, x, z) => { player.path = { ax: player.x, az: player.z, bx: x, bz: z, side: 0, max: 0 }; player.mode = 'walk'; };
  /** At the box: tap to pick up. n: how many. */
  P.pick = (player, act, n, k, carry = 'gate') => { const [x, z] = pileFor(f, side); if (!P.walk(player, x, z, null)) { P.mode = 'walk'; return false; } P.mode = 'pick'; P.near = 0; if (!act.pressed) return false; P.hold = n; P.what = k; P.carry = player.carry = carry; player.pose = 'carry'; ctx.emit('carryGrab', { x: player.x, y: 3, z: player.z, q: 0.6 }); return true; };
  /** Knocked over with it in his arms: it goes back on the pile (the box), and he fetches it again. */
  P.dropped = (player) => { if (!P.hold || !P.carry || player.carry === P.carry) return false; P.hold = 0; P.carry = null; ctx.emit('thud', { x: player.x, y: 0.4, z: player.z, q: 0.6 }); return true; };
  P.empty = (player) => { const was = P.carry; P.hold = 0; P.what = null; P.carry = null; if (was && player.carry === was) player.carry = null; player.pose = 'idle'; };
  P.enter = () => pileFor(f, side);
  P.pause = () => true;
  P.cam = () => ({ dist: 13, height: f.spec.height + 4, yaw: -0.45, look: P.look || null, k: 2.2 });
  return P;
}
/** Hold to lift, let go at the ring: the same as V5's panels. help: a second pair of hands lifts quicker. */
function lifting(P, act, dt, k = 0.75) { if (act.down) P.lift = min(1.5, P.lift + dt * (k + 0.3 * P.help - 0.2 * P.lift)); else if (P.lift < 0.7) P.lift = max(0, P.lift - dt * 1.2); P.err = (P.lift - 1) * 2.4; P.mode = 'hold'; return !act.down && P.lift >= 0.7 ? fallQ(P.lift - 1, 0.05 + 0.04 * P.help, 0.3, LETGO) : null; }
/** The scale the ring shows for it. */
const LIFT = (P) => fallBands(0.05 + 0.04 * P.help, 0.3, 2.4);
/** Where you stand to work on a joint or a bay: a little inside the line. */
const inside = (sd, x, z, d = 1.8) => [x + sd.nx * d, z + sd.nz * d];

// ── 1. Bases ──
export function makeBases(ctx, side) {
  const f = ctx.fence, todo = side.posts.map((i) => f.posts[i]).filter((p, k, a) => p.state === 'spot' && a.indexOf(p) === k);
  const P = core(ctx, 'base', side, { count: todo.length, post: todo[0] || null }); P.done = !todo.length; P.progress = P.done ? 1 : 0;
  let n = 0, wait = 0, travel = 0;
  const next = () => { n++; P.post = todo[n] || null; P.progress = n / todo.length; travel = P.rnd() * 3; if (!P.post) { P.done = true; P.progress = 1; } };
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; P.err = null; const act = input.act || {}, p = P.post;
    if (p.state !== 'spot') return next(); if (wait > 0) { wait -= dt; return; } if (P.dropped(player)) P.phase = 'fetch';
    if (P.phase === 'fetch') { if (P.pick(player, act, min(4, todo.length - n), 'base', 'bag')) P.phase = 'carry'; return; }
    const [x, z] = inside(side, p.mx, p.mz); P.look = { x: p.mx, y: 0.5, z: p.mz };
    if (P.phase === 'carry') { P.mode = 'walk'; player.pose = 'carry'; if (P.walk(player, x, z, 'base')) { P.phase = 'place'; wait = 0.15; } return; }
    // the base swings across the line in his hands: tap when it is on it
    P.stand(player, p.mx, p.mz); P.mode = 'slide'; player.pose = 'set'; travel += dt * (1.25 + 0.5 * ctx.flow()); P.err = sin(travel * 2.3) * 1.1; p.slide = P.err;
    if (act.pressed) {
      const o = P.err, q = fallQ(o, 0.08, 0.55); p.x = p.mx + side.nx * o; p.z = p.mz + side.nz * o; p.slide = 0; p.state = 'set'; p.q = q; P.hold--;
      ctx.hit(q, PAY.base, { x: p.x, y: 1.4, z: p.z }); ctx.emit('postDrop', { x: p.x, y: 0.3, z: p.z, q }); ctx.kick(0.12); P.phase = P.hold > 0 ? 'carry' : 'fetch'; if (!P.hold) P.empty(player); wait = 0.2; next();
    }
  };
  P.guide = () => {
    const p = P.post; if (!p) return { x: 0, z: 0, label: '' }; const [bx, bz] = pileFor(f, side), at = { x: p.mx, y: 0.3, z: p.mz };
    if (P.phase === 'fetch') return P.mode === 'pick' ? { x: bx, y: 1, z: bz, key: ['Space', 'pick up bases'] } : { x: bx, y: 1, z: bz, label: 'Bases are in the orange box', mark: [bx, 3, bz, 'Bases'] };
    if (P.phase === 'carry') return { ...at, key: ['W', `carry it to the paint (${P.hold} in your arms)`], mark: [p.mx, 2, p.mz, 'Base here'] };
    return { ...at, ring: true, err: -abs(P.err), bull: P.err, bands: fallBands(0.08, 0.55), key: ['Space', 'drop it when it sits on the line'] };
  };
  return P;
}

// ── 2. Panels ──
export function makeTPanel(ctx, run) {
  const f = ctx.fence, side = f.sides[run.side], H = f.spec.height, todo = run.bays.map((id, j) => ({ b: f.bays[id], j })).filter((o) => o.b.pan !== 1);
  const P = core(ctx, 'tpanel', side, { run, count: todo.length, bay: todo[0] || null, slide: 0 }); P.done = !todo.length; P.progress = P.done ? 1 : 0; if (P.done) run.panel.fin = true;
  let n = 0, wait = 0, travel = 0, q1 = 0;
  const ends = (o) => [f.posts[run.posts[o.j]], f.posts[run.posts[o.j + 1]]], mid = (o) => { const [a, c] = ends(o); return [(a.x + c.x) / 2, (a.z + c.z) / 2]; };
  const next = () => { n++; P.bay = todo[n] || null; P.progress = n / todo.length; P.lift = 0; if (!P.bay) { run.panel.fin = true; P.done = true; P.progress = 1; } else P.phase = P.bay.b.fell ? 'walk' : 'fetch'; };
  if (P.bay?.b.fell) P.phase = 'walk';
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; P.err = null; P.help = ctx.help?.() || 0; const act = input.act || {}, o = P.bay, b = o.b;
    if (b.pan === 1) return next(); if (wait > 0) { wait -= dt; return; } if (P.dropped(player)) P.phase = 'fetch';
    const [mx, mz] = mid(o), [x, z] = inside(side, mx, mz, 2.2); P.look = { x: mx, y: H * 0.5, z: mz };
    if (b.fell && (P.phase === 'fetch' || P.phase === 'carry')) { if (P.hold) { P.hold = 0; } P.phase = 'walk'; }      // it blew over while you were fetching: stand that one up first
    if (P.phase === 'fetch') { if (P.pick(player, act, 1, 'tpanel')) P.phase = 'carry'; return; }
    if (P.phase === 'carry' || P.phase === 'walk') { P.mode = 'walk'; player.pose = P.phase === 'carry' ? 'carry' : 'walk'; if (P.walk(player, x, z, P.phase === 'carry' ? 'panel' : null)) { P.phase = 'lift'; P.lift = b.fell ? 0.1 : 0; P.again = b.fell ? 0.35 : 1; P.hold = 0; P.carry = null; wait = 0.15; } return; }
    P.stand(player, mx, mz); player.pose = 'set'; player.carry = null;
    if (P.phase === 'lift') { const q = lifting(P, act, dt, b.fell ? 0.6 : 0.75); if (q !== null) { q1 = q; ctx.hit(q, PAY.lift * (P.again ?? 1), { x: mx, y: H + 1, z: mz }); ctx.emit('railStep', { x: mx, y: H * 0.8, z: mz, q }); P.phase = 'sit'; travel = 0.4 + P.rnd(); wait = 0.15; } return; }
    // its two legs slide along over the bases: tap when they line up and it drops in
    P.mode = 'slide'; travel += dt * (1.2 + 0.5 * ctx.flow()); P.slide = P.err = sin(travel * 2.1) * 0.7 / (1 + 0.6 * P.help);
    if (act.pressed) {
      // standing one up again that blew over pays a third (P.again)
      const q = fallQ(P.err, 0.05, 0.4); b.pan = 1; b.fell = 0; b.sq = 0.5 * q1 + 0.5 * q; P.slide = 0; P.hold = 0; P.carry = null; run.panel.any = true; settle(f);
      ctx.hit(q, PAY.sit * (P.again ?? 1), { x: mx, y: H + 1, z: mz }); ctx.emit('postDrop', { x: mx, y: 0.6, z: mz, q, gate: true }); ctx.kick(0.3); wait = 0.25; next();
    }
  };
  P.guide = () => {
    const o = P.bay; if (!o) return { x: 0, z: 0, label: '' }; const [mx, mz] = mid(o), [bx, bz] = pileFor(f, side), at = { x: mx, y: H * 0.5, z: mz };
    if (P.phase === 'fetch') return P.mode === 'pick' ? { x: bx, y: 1, z: bz, key: ['Space', 'pick up a panel'] } : { x: bx, y: 1, z: bz, label: 'Panels are in the orange box', mark: [bx, 3, bz, 'Panels'] };
    if (P.phase === 'carry') return { ...at, key: ['W', P.help ? 'carry it together, quick' : 'carry it to its bases. Alone it is slow and it swings'], mark: [mx, H + 1, mz, 'Panel here'] };
    if (P.phase === 'walk') return { ...at, label: 'It blew over. Stand it up again', mark: [mx, 2, mz, 'Blown over'] };
    if (P.phase === 'lift') { const now = P.lift >= 0.7 && abs(P.lift - 1) < 0.08; return { ...at, y: 0.4, ring: true, err: P.err, bands: LIFT(P), hold: true, ...(now ? { label: 'Let go!' } : { key: ['Space', 'hold to stand it up. Let go when the ring closes'] }) }; }
    return { ...at, y: 0.3, ring: true, err: -abs(P.err), bull: P.err, bands: fallBands(0.05, 0.4), key: ['Space', 'tap when both legs are over the bases'] };
  };
  return P;
}

// ── 3. Clamps ──
export function makeClamps(ctx, side) {
  const f = ctx.fence, todo = clampJoints(f, side).filter((p) => p.cl !== 1 && panelsAt(f, p).every((b) => b.pan === 1));
  const P = core(ctx, 'clamp', side, { count: todo.length, post: todo[0] || null, k: 0 }); P.done = !todo.length; P.progress = P.done ? 1 : 0;
  let n = 0, wait = 0, travel = 0, tries = 0, qs = [];
  const next = () => { n++; P.post = todo[n] || null; P.progress = n / todo.length; P.k = 0; qs = []; if (!P.post) { P.done = true; P.progress = 1; P.empty({}); } else P.phase = 'walk'; };
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; P.err = null; P.help = ctx.help?.() || 0; const act = input.act || {}, p = P.post;
    if (p.cl === 1 || !panelsAt(f, p).every((b) => b.pan === 1)) return next(); if (wait > 0) { wait -= dt; return; } if (P.dropped(player)) P.phase = 'fetch';
    if (P.phase === 'fetch') { if (P.pick(player, act, 1, 'clamps', 'bucket')) P.phase = 'walk'; return; }
    const [x, z] = inside(side, p.x, p.z, 1.5); P.look = { x: p.x, y: TEMP.clampY, z: p.z };
    if (P.phase === 'walk') { P.mode = 'walk'; if (P.walk(player, x, z, 'bucket')) { P.phase = 'turn'; travel = 0; tries = 0; wait = 0.15; } return; }
    // three turns of the ratchet, head high: tap as it comes round onto the ring
    P.stand(player, p.x, p.z); player.pose = 'tie'; P.carry = player.carry = 'ratchet'; P.mode = 'beat'; travel += dt * (1.25 + 0.5 * ctx.flow()); P.err = travel - WRENCH;
    if (act.pressed && P.err > -0.5) {
      const tap = beatQ(P.err, 0.3 + 0.12 * P.help), less = 1 - 0.15 * min(2, tries), q = tap * less; qs.push(q); P.k++; p.clT = P.k; ctx.hit(tap, PAY.turn, { x: p.x, y: TEMP.clampY + 0.8, z: p.z }, false, less); ctx.emit('ratchet', { x: p.x, y: TEMP.clampY, z: p.z, q }); ctx.kick(0.06); travel = 0; tries = 0; wait = 0.1;
      if (P.k >= 3) { p.cl = 1; p.clq = qs.reduce((a, v) => a + v, 0) / qs.length; settle(f); ctx.emit('railJoin', { x: p.x, y: TEMP.clampY, z: p.z, q: p.clq }); if (p.clq < TEMP.LOOSE) ctx.emit('digNote', { text: 'That clamp is loose. It will rattle in the wind', who: 'you' }); next(); }
    } else if (act.pressed || P.err > 0.55) { tries++; travel = 0; ctx.miss(0.7); wait = 0.15; }
  };
  P.guide = () => {
    const p = P.post; if (!p) return { x: 0, z: 0, label: '' }; const [bx, bz] = pileFor(f, side), at = { x: p.x, y: TEMP.clampY, z: p.z };
    if (P.phase === 'fetch') return P.mode === 'pick' ? { x: bx, y: 1, z: bz, key: ['Space', 'pick up the bucket of clamps'] } : { x: bx, y: 1, z: bz, label: 'The clamps are in the orange box', mark: [bx, 3, bz, 'Clamps'] };
    if (P.phase === 'walk') return { ...at, label: 'To the next joint', mark: [p.x, TEMP.clampY, p.z, 'Clamp here'] };
    return { ...at, ring: true, err: P.err, bands: beatBands(0.3 + 0.12 * P.help), key: ['Space', `tap as the ratchet comes round (turn ${P.k + 1} of 3)`] };
  };
  return P;
}

// ── 4. Sandbags and braces ──
export function makeBags(ctx, side) {
  const f = ctx.fence, todo = bagJoints(f, side).filter((p) => p.state === 'set' && p.bag !== 1 && p.br !== 1 && panelsAt(f, p).some((b) => b.pan === 1));
  const P = core(ctx, 'bag', side, { count: todo.length, post: todo[0] || null }); P.done = !todo.length; P.progress = P.done ? 1 : 0;
  let n = 0, wait = 0, travel = 0;
  const brace = () => !!P.post && braced(P.post);
  const next = () => { n++; P.post = todo[n] || null; P.progress = n / todo.length; P.lift = 0; if (!P.post) { P.done = true; P.progress = 1; } else P.phase = P.hold > 0 && P.what === 'bag' && !brace() ? 'carry' : 'fetch'; if (P.phase === 'fetch' && P.hold) P.hold = 0; };
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; P.err = null; const act = input.act || {}, p = P.post;
    if (p.bag === 1 || p.br === 1) return next(); if (wait > 0) { wait -= dt; return; } if (P.dropped(player)) P.phase = 'fetch';
    if (P.phase === 'fetch') { const two = brace() ? 1 : min(2, todo.slice(n).filter((q, i) => i < 2 && !braced(q)).length || 1); if (P.pick(player, act, two, brace() ? 'brace' : 'bag', 'bag')) P.phase = 'carry'; return; }
    const [x, z] = inside(side, p.x, p.z, brace() ? 2.6 : 1.6); P.look = { x: p.x, y: 1, z: p.z };
    if (P.phase === 'carry') { P.mode = 'walk'; player.pose = 'carry'; if (P.walk(player, x, z, 'bag')) { P.phase = brace() ? 'brace' : 'drop'; travel = P.rnd(); wait = 0.15; } return; }
    P.stand(player, p.x, p.z); player.pose = 'set';
    if (P.phase === 'drop') { const q = lifting(P, act, dt, 0.9); if (q !== null) { p.bag = 1; p.bagq = q; P.hold--; settle(f); ctx.hit(q, PAY.bag, { x: p.x, y: 1.5, z: p.z }); ctx.emit('thud', { x: p.x, y: 0.4, z: p.z, q: 0.8 }); if (!P.hold) P.empty(player); wait = 0.2; next(); } return; }
    // a corner: the brace's foot swings in, tap when it lands square
    P.mode = 'slide'; travel += dt * (1.2 + 0.5 * ctx.flow()); P.err = sin(travel * 2.2) * 0.9;
    if (act.pressed) { const q = fallQ(P.err, 0.06, 0.5); p.br = 1; p.brq = q; P.hold = 0; P.empty(player); settle(f); ctx.hit(q, PAY.brace, { x: p.x, y: 2, z: p.z }); ctx.emit('railJoin', { x: p.x, y: 3, z: p.z, q }); wait = 0.2; next(); }
  };
  P.guide = () => {
    const p = P.post; if (!p) return { x: 0, z: 0, label: '' }; const [bx, bz] = pileFor(f, side), at = { x: p.x, y: 0.4, z: p.z }, w = brace() ? 'a brace' : 'sandbags';
    if (P.phase === 'fetch') return P.mode === 'pick' ? { x: bx, y: 1, z: bz, key: ['Space', `pick up ${w}`] } : { x: bx, y: 1, z: bz, label: `Sandbags and braces are in the orange box`, mark: [bx, 3, bz, brace() ? 'Brace' : 'Sandbags'] };
    if (P.phase === 'carry') return { ...at, key: ['W', brace() ? 'carry the brace to the corner' : 'carry it to the base'], mark: [p.x, 2, p.z, brace() ? 'Brace here' : 'Bag here'] };
    if (P.phase === 'drop') { const now = P.lift >= 0.7 && abs(P.lift - 1) < 0.08; return { ...at, ring: true, err: P.err, bands: LIFT(P), hold: true, ...(now ? { label: 'Let go!' } : { key: ['Space', 'hold to lift it onto the base. Let go when the ring closes'] }) }; }
    return { ...at, ring: true, err: -abs(P.err), bull: P.err, bands: fallBands(0.06, 0.5), key: ['Space', 'tap when the brace foot lands square'] };
  };
  return P;
}

// ── 5. The gate: a panel on a wheel ──
export function makeTGate(ctx, run) {
  const f = ctx.fence, side = f.sides[run.side], L = run.leaf, H = f.spec.height, hinge = f.posts[run.posts[0]], latch = f.posts[run.posts.at(-1)], again = (L.redo || 0) > 0 && L.state === 'hung';
  const P = core(ctx, 'tgate', side, { run, k: 0, redo: again }); P.done = L.state === 'shut'; P.progress = P.done ? 1 : 0;
  const pay = (q, base, at, less = 1) => ctx.hit(q, base * (again ? 0.4 : 1), at, false, less);
  let wait = 0, travel = 0, tries = 0, qs = [];
  P.phase = again ? 'wheel' : L.tg >= 2 ? 'chain' : L.tg >= 1 ? 'wheel' : L.state === 'hung' ? 'hinge' : 'fetch'; if (again) { L.tg = 1; L.swing = 0; L.want = undefined; }
  const mx = (hinge.x + latch.x) / 2, mz = (hinge.z + latch.z) / 2;
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; P.err = null; P.help = ctx.help?.() || 0; const act = input.act || {}; P.look = { x: mx, y: H * 0.5, z: mz };
    if (wait > 0) { wait -= dt; return; } if (P.dropped(player)) { P.phase = 'fetch'; L.state = 'none'; }
    if (P.phase === 'fetch') { if (P.pick(player, act, 1, 'gate')) { P.phase = 'carry'; L.state = 'carried'; } return; }
    if (P.phase === 'carry') { const [x, z] = inside(side, hinge.x + side.ux * 1.2, hinge.z + side.uz * 1.2, 2); P.mode = 'walk'; player.pose = 'carry'; if (P.walk(player, x, z, 'panel')) { P.phase = 'hinge'; L.state = 'hung'; L.swing = 0; P.k = 0; travel = 0; P.hold = 0; P.carry = null; player.carry = null; wait = 0.2; } return; }
    if (P.phase === 'hinge') {                                   // 1: two hinge clamps onto the next panel's upright
      const [x, z] = inside(side, hinge.x, hinge.z, 1.5); if (!P.walk(player, x, z, null)) { P.mode = 'walk'; return; } P.stand(player, hinge.x, hinge.z); player.pose = 'tie'; player.carry = 'ratchet'; P.mode = 'beat'; travel += dt * (1.2 + 0.5 * ctx.flow()); P.err = travel - WRENCH;
      if (act.pressed && P.err > -0.5) { const tap = beatQ(P.err, 0.3), less = 1 - 0.15 * min(2, tries), q = tap * less; qs.push(q); P.k++; L.pins = P.k; pay(tap, PAY.hinge, { x: hinge.x, y: P.k === 1 ? 1.2 : H - 0.8, z: hinge.z }, less); ctx.emit('ratchet', { x: hinge.x, y: 2, z: hinge.z, q }); travel = 0; tries = 0; wait = 0.12; if (P.k >= 2) { L.hq = (qs[0] + qs[1]) / 2; L.tg = 1; player.carry = null; P.phase = 'wheel'; P.lift = 0; wait = 0.3; } }
      else if (act.pressed || P.err > 0.55) { tries++; travel = 0; ctx.miss(0.7); wait = 0.15; } return;
    }
    if (P.phase === 'wheel') {                                   // 2: lift the free end, let the wheel down level
      const [x, z] = inside(side, latch.x - side.ux * 1.2, latch.z - side.uz * 1.2, 1.8); if (!P.walk(player, x, z, null)) { P.mode = 'walk'; return; } P.stand(player, latch.x, latch.z); player.pose = 'set';
      const q = lifting(P, act, dt, 0.7); L.lift = P.lift; if (q !== null) { L.wq = q; L.tg = 2; L.sag = (1 - q) * 9; L.lift = 0; pay(q, PAY.wheel, { x: latch.x, y: H, z: latch.z }); ctx.emit('thud', { x: latch.x, y: 0.3, z: latch.z, q: 0.7 }); P.phase = 'chain'; travel = P.rnd(); wait = 0.25; } return;
    }
    // 3: the chain swings over the upright: tap when it is on it, and the lock snaps shut
    const [x, z] = inside(side, latch.x, latch.z, 1.5); if (!P.walk(player, x, z, null)) { P.mode = 'walk'; return; } P.stand(player, latch.x, latch.z); player.pose = 'tie'; P.mode = 'slide'; travel += dt * (1.3 + 0.5 * ctx.flow()); P.err = sin(travel * 2.6) * 0.8; L.chain = P.err;
    if (act.pressed) { const q = fallQ(P.err, 0.05, 0.45); L.cq = q; L.chain = 0; L.q = clamp(0.3 * (L.hq ?? 1) + 0.35 * (L.wq ?? 1) + 0.35 * q); L.state = 'shut'; L.swing = 0; L.want = 0; L.tg = 3; pay(q, PAY.chain, { x: latch.x, y: H * 0.6, z: latch.z }); ctx.emit('gateShut', { x: latch.x, y: 3, z: latch.z }); ctx.emit('railJoin', { x: latch.x, y: 3, z: latch.z, q }); ctx.kick(0.2); P.done = true; P.progress = 1; }
  };
  P.guide = () => {
    const [bx, bz] = pileFor(f, side), at = { x: mx, y: H * 0.5, z: mz }, step = (k, t) => `${t} (step ${k} of 3)`;
    if (P.phase === 'fetch') return P.mode === 'pick' ? { x: bx, y: 1, z: bz, key: ['Space', 'pick up the gate'] } : { x: bx, y: 1, z: bz, label: 'The gate is in the orange box', mark: [bx, 3, bz, 'Gate'] };
    if (P.phase === 'carry') return { ...at, key: ['W', 'carry the gate to the opening'], mark: [mx, H, mz, 'Gate here'] };
    if (P.mode === 'walk') return { ...at, label: '', mark: [P.phase === 'hinge' ? hinge.x : latch.x, 2, P.phase === 'hinge' ? hinge.z : latch.z, P.phase === 'hinge' ? 'Hinge' : 'Wheel'] };
    if (P.phase === 'hinge') return { x: hinge.x, y: P.k ? H - 0.8 : 1.2, z: hinge.z, ring: true, err: P.err, bands: beatBands(0.3), key: ['Space', step(1, `tap as the ratchet comes round (hinge ${P.k + 1} of 2)`)] };
    if (P.phase === 'wheel') { const now = P.lift >= 0.7 && abs(P.lift - 1) < 0.08; return { x: latch.x, y: 0.4, z: latch.z, ring: true, err: P.err, bands: LIFT(P), hold: true, ...(now ? { label: 'Let go!' } : { key: ['Space', step(2, 'hold to lift the end. Let go when the ring closes and the wheel sits level')] }) }; }
    return { x: latch.x, y: 3, z: latch.z, ring: true, err: -abs(P.err), bull: P.err, bands: fallBands(0.05, 0.45), key: ['Space', step(3, 'tap when the chain is over the upright')] };
  };
  return P;
}
export const TEMP_MAKERS = { base: makeBases, panel: makeTPanel, clamp: makeClamps, bag: makeBags, gate: makeTGate };

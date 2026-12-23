// fence/passes/plate.js — posts on the pool deck or the patio: no hole, a base plate bolted to the concrete. No three.js.
//
//   1 Mark     the plate slides over the paint. Tap ACT when it sits on the mark.
//   2 Drill    four anchor holes. Hold ACT, let go when the ring closes: too shallow and the anchor won't hold.
//   3 Stand    tap ACT: the post goes down over the anchors.
//   4 Tighten  four nuts. The driver comes round onto each: tap as it comes onto the ring.
//   5 Plumb    A / D shim it plumb, ACT when the ring lights up.
// Where a post was left is on the post (pl 0..4, ph holes or nuts done), so anybody can pick it up again.
// Real sizes (src/reference/inventory.json): 4" x 4" x 1/4" base plate, black powder coat, four 3/8" x 3" wedge anchors.
import { clamp, lane, brake, mine } from './common.js';
import { beatQ, fallQ, beatBands, fallBands, row, LETGO } from '../grade.js';
import { standOn } from '../route.js';
import { setLeanRight, refit } from '../model.js';

const LANE = 2.2, BEFORE = 1.9, PAY = { mark: 6, hole: 3, nut: 3, plumb: 10 }, SLIDE = 1.1, NUT = 0.75;
export const PLATE_STEPS = ['Mark', 'Drill', 'Stand', 'Tighten', 'Plumb'];

export function makePlate(ctx, side, rev = false) {
  const f = ctx.fence, L = lane(f, side, rev), todo = side.posts.map((i) => f.posts[i]).filter((p) => p.plate && p.state === 'pad' && mine(ctx, p));
  if (rev) todo.reverse();
  const P = { kind: 'plate', side, progress: todo.length ? 0 : 1, done: !todo.length, phase: 'walk', post: todo[0] || null, count: todo.length, t: 0, err: null, k: 0, depth: 0, lean: 0, leanV: 0, slide: 0 };
  let n = 0, wait = 0, travel = 0, tries = 0, qs = [];
  P.enter = (st) => { standOn(f, L, st, LANE); return L.at(clamp(P.post ? L.ofPost(P.post) - BEFORE : L.along(st), -2.5, L.len + 1), L.st * LANE); };
  const q0 = (p) => p.plQ || (p.plQ = []);
  /** Carry on from where this post was left. */
  const resume = (p) => { const pl = p.pl || 0; P.k = p.ph || 0; P.phase = ['mark', 'drill', 'stand', 'tight', 'plumb'][pl] || 'mark'; travel = 0; tries = 0; P.depth = 0; qs = q0(p); if (P.phase === 'plumb') { P.lean = p.lean0 ?? 2; P.leanV = 0; } };
  const pay = (q, base, p, y = 2.4, less = 1) => { qs.push(q * less); ctx.hit(q, base, { x: p.x, y, z: p.z }, false, less); };
  const next = () => { n++; P.progress = n / todo.length; P.post = todo[n] || null; P.phase = 'walk'; if (!P.post) { P.done = true; P.progress = 1; } };

  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; const p = P.post, act = input.act || {}; P.err = null; player.mode = 'walk';
    if (P.phase === 'walk') {                                   // to the next post on the deck, by himself
      if (p.state !== 'pad') return next(); const d = L.ofPost(p) - BEFORE - L.along(player); player.pose = 'carry'; player.carry = 'post';
      player.path = d >= 0 ? { ...L.path(-4, L.len + 4, L.st * LANE, brake(d + 0.05, 8.5)), auto: true } : { ...L.path(L.len + 4, -4, -L.st * LANE, brake(0.05 - d, 8.5)), auto: true };
      if (Math.abs(d) < 0.45) { resume(p); wait = 0.25; } return;
    }
    player.path = { ax: player.x, az: player.z, bx: p.x, bz: p.z, side: 0, max: 0 }; player.carry = null;
    if (wait > 0) { wait -= dt; player.pose = 'idle'; return; }
    if (P.phase === 'mark') {                                   // 1: the plate rides back and forth over the paint
      player.pose = 'set'; travel += dt * (1.25 + 0.6 * ctx.flow()); P.slide = Math.sin(travel * 2.4) * SLIDE; P.err = P.slide; p.slide = P.slide;
      if (act.pressed) { const e = clamp(P.slide, -0.9, 0.9), q = beatQ(e, 0.28); p.x = p.mx + L.ux * e * 0.7; p.z = p.mz + L.uz * e * 0.7; p.slide = 0; for (const r of f.runs) if (r.posts.includes(p.id)) refit(f, r); p.pl = 1; p.ph = 0; P.k = 0; pay(q, PAY.mark, p, 1.2); ctx.emit('railStep', { x: p.x, y: 0.2, z: p.z, q }); ctx.kick(0.1); P.phase = 'drill'; P.depth = 0; wait = 0.25; }
      return;
    }
    if (P.phase === 'drill') {                                  // 2: four anchor holes in the slab
      player.pose = 'stoop'; player.carry = 'drill';
      if (act.down) { P.depth += dt * (1.35 + 0.35 * ctx.flow()); if (Math.random() < dt * 14) ctx.emit('dirt', { x: p.x, y: 0.15, z: p.z, q: 0.5, soil: 'dust', color: '#cfcac0' }); ctx.kick(0.04); }
      P.err = (P.depth - 1) * 1.6;
      if ((act.released && P.depth > 0.15) || P.depth > 1.6) { const q = fallQ(P.depth - 1, 0.08, 0.4, LETGO); pay(q, PAY.hole, p, 1); ctx.emit('rock', { x: p.x, y: 0.1, z: p.z, q: 0.3 }); P.k++; p.ph = P.k; P.depth = 0; wait = 0.18; if (P.k >= 4) { p.pl = 2; p.ph = 0; P.k = 0; P.phase = 'stand'; } }
      return;
    }
    if (P.phase === 'stand') {                                  // 3: down over the anchors
      player.pose = 'set'; player.carry = 'post';
      if (act.pressed) { p.pl = 3; p.ph = 0; p.drop = 0; ctx.emit('postDrop', { x: p.x, y: 0, z: p.z, q: 1, terminal: p.terminal }); ctx.kick(0.35); P.phase = 'tight'; P.k = 0; travel = 0; tries = 0; wait = 0.3; }
      return;
    }
    if (P.phase === 'tight') {                                  // 4: four nuts, the driver comes round onto each
      player.pose = 'stoop'; player.carry = 'impact'; travel += dt * (1.3 + 0.5 * ctx.flow()); P.err = travel - NUT;
      if (act.pressed && P.err > -0.5) { const tap = beatQ(P.err, 0.3), less = 1 - 0.15 * Math.min(2, tries), q = tap * less; pay(tap, PAY.nut, p, 1, less); ctx.emit('tie', { x: p.x, y: 0.2, z: p.z, q }); ctx.kick(0.08); P.k++; p.ph = P.k; travel = 0; tries = 0; wait = 0.15;
        if (P.k >= 4) { const bad = 1 - qs.slice(-8).reduce((a, c) => a + c, 0) / Math.max(1, qs.slice(-8).length); p.pl = 4; p.ph = 0; P.k = 0; P.lean = p.lean0 = ((p.id % 2) ? 1 : -1) * (1.6 + 5 * bad); P.leanV = 0; P.phase = 'plumb'; wait = 0.2; } }
      else if (act.pressed || P.err > 0.55) { tries++; travel = 0; ctx.miss(0.7); wait = 0.15; }
      return;
    }
    // 5: shims under the plate till it stands plumb
    const mx = input.mx || 0; player.pose = 'set'; P.leanV += (mx * 9 - P.leanV) * Math.min(1, dt * 6); P.lean = clamp(P.lean + P.leanV * dt, -8, 8); setLeanRight(p, P.lean, L.ux, L.uz); P.err = P.lean * 0.12;
    if (act.pressed) {
      const q = fallQ(P.lean, 0.45, 4); setLeanRight(p, Math.abs(P.lean) < 0.25 ? 0 : P.lean, L.ux, L.uz); pay(q, PAY.plumb, p, f.spec.height + 0.9);
      const all = qs.reduce((a, c) => a + c, 0) / qs.length; p.setQ = (all + q) / 2; p.digQ = all; p.q = p.setQ; p.pl = 5; p.state = 'set'; p.fill = 1; if (ctx.who !== undefined) p.who = ctx.who;
      ctx.emit('postSet', { x: p.x, y: 0.1, z: p.z, q, terminal: p.terminal }); next();
    }
  };
  const step = (k, t) => `${t} (step ${k} of 5)`;
  P.guide = () => {
    const p = P.post; if (!p) return { x: 0, z: 0, label: '' }; const at = { x: p.x, z: p.z, y: 0.5, label: '' };
    if (P.phase === 'walk' || P.err == null && P.phase !== 'stand') return { ...at, label: P.phase === 'walk' ? 'To the next post on the deck' : '' };
    if (P.phase === 'mark') return { x: p.mx + L.ux * P.slide * 0.7, z: p.mz + L.uz * P.slide * 0.7, y: 0.15, ring: true, err: P.err, bull: P.slide, bands: beatBands(0.28), key: ['Space', step(1, 'tap when the plate sits on the paint')] };
    if (P.phase === 'drill') return { ...at, y: 0.15, ring: true, err: P.err, bands: fallBands(0.08, 0.4, 1.6), hold: P.depth > 0.92 && P.depth < 1.08, ...(P.depth > 0.92 && P.depth < 1.12 ? { label: 'Let go!' } : {}), key: ['Space', step(2, `hold to drill anchor hole ${P.k + 1} of 4, let go when the ring closes`)] };
    if (P.phase === 'stand') return { ...at, y: 1.5, ring: true, err: 0, hold: true, key: ['Space', step(3, 'stand the post on the anchors')] };
    if (P.phase === 'tight') return { ...at, y: 0.3, ring: true, err: P.err, bands: beatBands(0.3), key: ['Space', step(4, `tap as the driver comes round: nut ${P.k + 1} of 4`)] };
    return { ...at, y: f.spec.height * 0.6, ring: true, err: P.err, bull: P.lean * 0.12, bands: fallBands(0.45, 4, 0.12), live: [row('Plumb', P.lean, fallBands(0.45, 4))], hold: Math.abs(P.lean) < 0.5, key: ['A D', 'shim it plumb'], or: ['Space', step(5, 'lock it when the ring lights up')], lean: P.lean };
  };
  P.cam = () => { const p = P.post; return !p || P.phase === 'walk' ? { dist: 12, height: 6.4, yaw: -0.3 * L.st, look: null, k: 2.4 } : { dist: 8.5, height: 4.6, yaw: -0.5 * L.st, look: { x: p.x, y: P.phase === 'plumb' ? 2.4 : 0.8, z: p.z }, k: 3.2 }; };
  P.pause = () => P.phase !== 'stand' || true;
  P.lane = L;
  return P;
}

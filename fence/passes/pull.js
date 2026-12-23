// fence/passes/pull.js — the old posts out of the ground, down one side. No three.js.
//
// At each post: A/D rock it loose, in time with the rings (left, right, left ...). Loose, hold Space to lift it out with its
// ball of concrete on the end. Lift it before it is loose and it snaps off at the grass: the top falls, and the stub has to be
// dug out (tap Space). A machine parked close by: Q hooks the chain, then hold Space to take up the strain. Keep it in the
// green: too hard for too long and it snaps the same way.
// A post that comes out tips over away from you (fallStep, real swing under gravity) and knocks down whoever it lands on.
// live (two players): { taken(p) the other one has hold of it }.
import { clamp, lane, brake, pullTo } from './common.js'; import { standOn } from '../route.js';
import { addScrap } from '../old.js'; import { fallQ, fallBands, row, rowQ } from '../grade.js';
import { topH } from '../model.js';

const LANE = 2.0, BEFORE = 1.5, G = 32, BEAT = 0.62, CHAIN = 20;
const { hypot, atan2, sin, cos, abs, min, max, sign } = Math;

/** Lying posts fall the rest of the way: a stick tipping over its foot under gravity, a thump and one small bounce. */
export function fallStep(O, dt, emit, mine = null) {
  for (const p of O.scrap) {
    if (p.st !== 'fall' || (mine && !mine(p))) continue; const L = max(1, p.len), heavy = p.ball ? 1.2 : 1;
    p.w = (p.w || 0) + (1.5 * G / L) * sin(p.th) * dt / heavy; p.th += p.w * dt;
    if (p.th >= Math.PI / 2) {
      p.th = Math.PI / 2; const hard = abs(p.w);
      if (hard > 1.6 && !p.bounced) { p.bounced = 1; p.w = -p.w * 0.22; emit('postDrop', { x: p.x - sin(p.h) * L * 0.6, y: 0, z: p.z - cos(p.h) * L * 0.6, q: clamp(hard / 5), terminal: p.ball }); const [ex, ez] = [p.x - sin(p.h) * L, p.z - cos(p.h) * L]; emit('tearHit', { x0: p.x, z0: p.z, x1: ex, z1: ez, r: 1.3, by: 'post', from: L * 0.8 }); }
      else { p.st = 'lie'; p.w = 0; p.th = 0; p.x2 = p.x - sin(p.h) * L; p.z2 = p.z - cos(p.h) * L; }
    }
  }
}
/** Done falling, now. */
export function settle(O) { for (const p of O.scrap) if (p.st === 'fall') { p.st = 'lie'; p.th = 0; p.w = 0; } }

export function makePull(ctx, O, side, live = null) {
  const f = ctx.fence, foot = !!ctx.foot?.(), only = ctx.aim?.post || null, H = O.spec.height, all = side.posts.map((i) => O.posts[i]);
  const todo = () => all.filter((p) => (p.state === 'set' || p.state === 'stub' || p.state === 'loose') && (!only || p === only));
  const P = { kind: 'pull', side, old: O, progress: 0, done: !todo().length, phase: 'walk', post: null, near: 9, loose: 0, u: 0, strain: 0, key: 'A', t: 0, count: all.length, live: !!live, hits: [] };
  let L = null, rev = false, lastK = '', over = 0, tap = 0, swing = 0, me = null;
  function setup(st) { const k = st ? (st.x - side.ax) * side.ux + (st.z - side.az) * side.uz : 0; rev = k > side.len / 2; L = lane(O, side, rev); P.lane = L; pick(st); }
  function pick(st) {
    const left = todo().filter((p) => !live?.taken?.(p)); if (!left.length) { P.post = null; P.phase = live && todo().length ? 'wait' : 'walk'; if (!todo().length) { if (!foot) settle(O); P.done = true; P.progress = 1; } return; }
    const at = st ? L.along(st) : 0; let b = null, bd = 1e9; for (const p of left) { const d = L.ofPost(p) - at, c = d < -2 ? 30 - d : d; if (c < bd) { bd = c; b = p; } }
    P.post = b; P.phase = b.state === 'stub' && !foot ? 'stub' : 'walk'; P.loose = b.loose || 0; P.u = 0; P.strain = 0; over = 0; P.hits = []; P.key = 'A'; P.t = 0; swing = 0; P.progress = 1 - todo().length / all.length;
  }
  P.enter = (st) => { if (!L) setup(st); standOn(f, L, st, LANE); return P.post ? L.at(clamp(L.ofPost(P.post) - BEFORE, 0.6, L.len - 0.6), L.st * LANE) : L.at(1, L.st * LANE); };
  /** The machine close enough to chain to: the one nobody is driving. */
  const machine = (aug) => { const m = aug?.state, p = P.post; if (!m || !p) return null; const d = hypot(m.x - p.x, m.z - p.z); return d < CHAIN && d > 3 ? aug : null; };
  /** It comes out: tips over away from whoever pulled it, ball and all. */
  function out(p, q, how) {
    const sd = side, away = [-sd.nx * L.st, -sd.nz * L.st], len = topH(O, p) + p.depth, h = atan2(-away[0], -away[1]);
    p.state = 'out'; p.fill = 0; p.drop = 0; p.pull = null; p.lean = 0; p.cap = false; p.ties = 0; Object.assign(p.hole, { depth: p.depth * 0.75, open: true, pile: 1.5, wide: 0.35 }); p.outQ = q;
    addScrap(O, { k: 'post', side: side.i, x: p.x, z: p.z, h, len, r: (p.terminal ? O.spec.od.term : O.spec.od.line) / 2, br: p.terminal ? 0.5 : 0.4, ball: true, st: 'fall', th: 0.12, w: 0.4, q, term: p.terminal });
    ctx.hit(q, p.terminal ? 24 : 18, { x: p.x, y: H + 1, z: p.z }); ctx.emit('dirt', { x: p.x, y: 0.3, z: p.z, q: 0.8, soil: p.ground.soil, color: p.ground.dirt }); ctx.emit('pull', { x: p.x, y: 1, z: p.z, q }); ctx.kick(0.35);
    if (how) ctx.emit('digNote', { text: how, who: ctx.who ? 'pal' : 'you' }); next();
  }
  /** Snapped at the grass: the top falls, the stub stays in its concrete. */
  function snap(p) {
    const away = [-side.nx * L.st, -side.nz * L.st], h = atan2(-away[0], -away[1]), len = topH(O, p) - 0.25;
    p.state = 'stub'; p.drop = 0; p.pull = null; p.lean = 0; p.cap = false; p.ties = 0; P.phase = 'stub'; P.dig = 0; tap = 0;
    addScrap(O, { k: 'top', side: side.i, x: p.x + away[0] * 0.2, z: p.z + away[1] * 0.2, h, len, r: (p.terminal ? O.spec.od.term : O.spec.od.line) / 2, ball: false, st: 'fall', th: 0.3, w: 1.2, q: 0.3 });
    ctx.emit('railJoin', { x: p.x, y: 0.4, z: p.z, q: 1 }); ctx.emit('rock', { x: p.x, y: 0.2, z: p.z, q: 0.8 }); ctx.miss(0.2, 'it snapped'); ctx.kick(0.6); ctx.emit('digNote', { text: 'Snapped off! Dig the stub out', who: ctx.who ? 'pal' : 'you' });
  }
  function next() { P.loose = 0; P.u = 0; P.strain = 0; P.chain = null; pick(me); if (P.post) P.phase = P.post.state === 'stub' ? 'stub' : 'walk'; }
  P.update = (dt, { input, player, auger }) => {
    me = player; if (!L) setup(player); O.t = f.t || O.t; fallStep(O, dt, ctx.emit); if (P.done) return;
    if (!P.post || (live && P.phase === 'walk' && live.taken?.(P.post)) || (P.post && P.post.state === 'out')) { pick(player); if (!P.post) { if (P.done) return; player.path = L.path(0.5, L.len - 0.5, L.st * LANE, 0); player.pose = 'idle'; return; } }
    const p = P.post, s = L.along(player), act = !!input.act?.down; P.t += dt; player.mode = 'walk';
    if (P.phase === 'walk') {
      const d = L.ofPost(p) - BEFORE - s; P.near = d; player.pose = 'idle'; player.carry = null;
      if (foot) { if (pullTo(P, player, ...L.at(clamp(L.ofPost(p) - BEFORE, 0.6, L.len - 0.6), L.st * LANE), dt)) { P.phase = p.state === 'stub' ? 'stub' : 'rock'; P.t = 0; lastK = ''; } return; }
      player.path = L.path(-3, L.len + 3, L.st * LANE, brake(d + 0.2, 8.5 + 3 * ctx.flow())); if (d < -1.2) { player.path.max = -8; player.path.auto = true; }
      if (d > -3 && (d < 0.3 || (input.act?.pressed && d < 2.4))) { P.phase = p.state === 'stub' ? 'stub' : 'rock'; P.t = 0; lastK = ''; }
      return;
    }
    player.path = L.path(-3, L.len + 3, L.st * LANE, 0);
    const m = machine(auger); P.mach = m;
    if (P.phase === 'rock') {
      player.pose = 'set'; const k = (input.mx || 0) < -0.5 ? 'A' : (input.mx || 0) > 0.5 ? 'D' : '', pressed = k && k !== lastK; lastK = k;
      const TB = P.tb = BEAT / (1 + 0.25 * ctx.flow()); P.err = (P.t - TB) * 4.5; P.ring = P.t / TB;
      if (pressed) {
        const e = P.t - TB;
        if (k === P.key && e > -0.3) { const q = fallQ(e, 0.06, 0.24, ['early', 'late']); ctx.grade(q, { x: p.x, y: 4, z: p.z }); P.loose += (0.08 + 0.2 * q) / (p.stuck || 1) / (p.terminal ? 1.35 : 1); P.hits.push(q); swing = (k === 'A' ? -1 : 1); ctx.emit('creak', { x: p.x, y: 0.5, z: p.z, q }); if (q > 0.8) ctx.kick(0.06); P.key = P.key === 'A' ? 'D' : 'A'; P.t = 0; }
        else { P.loose += 0.015; ctx.miss(0.6, k === P.key ? 'early' : 'wrong way'); P.t = 0; P.jar = 0.3; }
      } else if (P.t > TB + 0.45) { P.t = 0; P.hits.push(0.2); }
      P.loose = min(1.15, P.loose); p.loose = P.loose; P.jar = max(0, (P.jar || 0) - dt);
      const amp = 1.5 + 9 * clamp(P.loose); p.pull = { deg: amp * swing * (0.6 + 0.4 * cos(P.t * 9)), ux: side.nx, uz: side.nz }; swing *= 1 - dt * 1.2;
      if (input.alt?.pressed && m) { P.phase = 'chain'; P.chain = { m, x: m.state.x, z: m.state.z }; P.strain = 0; over = 0; ctx.emit('railStep', { x: p.x, y: 0.5, z: p.z, q: 0.4 }); return; }
      if (P.loose >= 1 || (act && input.act?.pressed && P.loose > 0.15)) { P.phase = 'lift'; P.u = 0; }
      return;
    }
    if (P.phase === 'lift') {
      player.pose = 'pull'; const l = clamp(P.loose); p.pull = { deg: 0, ux: side.nx, uz: side.nz };
      if (act) P.u += dt * (0.45 + 0.75 * l) / (p.terminal ? 1.25 : 1) / (0.8 + 0.2 * (p.stuck || 1)); else P.u = max(0, P.u - dt * 1.2);
      p.drop = P.u * min(p.depth, 2.6) / 3.2; P.err = (P.u - 1) * 3;
      if (P.u > 0.22 && l < 0.6) { snap(p); return; }
      if (P.u >= 1) { const rq = P.hits.length ? P.hits.reduce((a, b) => a + b, 0) / P.hits.length : 0.7, q = clamp(0.45 * rq + 0.55 * l); out(p, q, q > 0.9 ? 'Clean pull!' : ''); }
      if (!act && P.u === 0 && P.loose < 1) P.phase = 'rock';
      return;
    }
    if (P.phase === 'chain') {
      player.pose = 'pull'; if (!P.chain) { P.phase = 'rock'; return; }
      P.strain = clamp(P.strain + (act ? 1.15 : -1.7) * dt, 0, 1.1); const green = P.strain > 0.5 && P.strain < 0.88;
      if (green) P.u += dt * 0.7 / (p.terminal ? 1.2 : 1); if (P.strain > 0.93) over += dt; else over = max(0, over - dt * 0.5);
      p.drop = P.u * min(p.depth, 2.6) / 3.2; p.pull = { deg: 6 * P.strain, ux: (P.chain.x - p.x) / max(1, hypot(P.chain.x - p.x, P.chain.z - p.z)), uz: (P.chain.z - p.z) / max(1, hypot(P.chain.x - p.x, P.chain.z - p.z)) };
      if ((P.creak = (P.creak || 0) - dt) <= 0 && P.strain > 0.3) { P.creak = 0.25; ctx.emit('creak', { x: p.x, y: 1, z: p.z, q: P.strain }); }
      if (over > 0.4) { P.chain = null; snap(p); return; }
      if (P.u >= 1) { const q = clamp(1 - over * 1.2); P.chain = null; out(p, q, q > 0.9 ? 'Clean pull with the chain!' : ''); }
      return;
    }
    if (P.phase === 'stub') {                                    // dig round the stub and lever it out
      player.pose = 'dig'; player.carry = 'shovel'; P.err = null; tap -= dt;
      if (input.act?.pressed && tap <= 0) { tap = 0.12; P.dig = (P.dig || 0) + 1 / 6; ctx.emit('dirt', { x: p.x, y: 0.2, z: p.z, q: 0.8, soil: p.ground.soil, color: p.ground.dirt }); ctx.emit('hole', { x: p.x, y: 0.2, z: p.z, q: 0.6 }); }
      if (P.dig >= 1) {
        const away = [-side.nx * L.st, -side.nz * L.st]; p.state = 'out'; p.fill = 0; Object.assign(p.hole, { depth: p.depth * 0.8, open: true, pile: 2, wide: 0.55 }); p.outQ = 0.3;
        addScrap(O, { k: 'stub', side: side.i, x: p.x + away[0] * 1.2, z: p.z + away[1] * 1.2, h: atan2(-away[0], -away[1]), len: p.depth + 0.3, r: (p.terminal ? O.spec.od.term : O.spec.od.line) / 2, br: p.terminal ? 0.5 : 0.4, ball: true, q: 0.3 });
        ctx.hit(0.3, p.terminal ? 24 : 18, { x: p.x, y: 2, z: p.z }); ctx.emit('pull', { x: p.x, y: 0.5, z: p.z, q: 0.3 }); next();
      }
    }
  };
  P.pause = () => { if (P.phase === 'walk' || P.phase === 'wait') return true; if (!foot || P.phase === 'lift' || P.phase === 'chain') return false; if (P.post) P.post.pull = null; return true; };
  /** Loose enough to lift? Under OKAY it snaps. */
  const looseRow = () => { const l = clamp(P.loose); return rowQ('Loose', l < 0.6 ? l * 0.8 : 0.5 + (l - 0.6) * 1.15); };
  P.guide = () => {
    const p = P.post; if (!p || !L) return { x: 0, z: 0, label: P.phase === 'wait' ? 'Your friend has the last ones' : '' };
    const at = { x: p.x, z: p.z, y: 2.6 }, pct = Math.round(clamp(P.loose) * 100);
    if (P.phase === 'walk') return { ...at, label: foot ? '' : p.state === 'stub' ? 'To the stub' : 'To the next old post' };
    if (P.phase === 'rock') return { ...at, ring: true, err: P.err, bands: fallBands(0.06, 0.24, 4.5), live: [looseRow()], key: [P.key, `rock it loose, ${pct}%`], or: P.mach ? ['Q', 'hook the chain to the machine'] : P.loose > 0.15 ? ['hold Space', P.loose < 0.6 ? 'lift (it will snap!)' : 'lift it out'] : null };
    if (P.phase === 'lift') return { ...at, ring: true, err: P.err, hold: true, live: [looseRow()], key: ['Space', P.loose < 0.6 ? 'it will snap!' : 'hold to lift it out'] };
    if (P.phase === 'chain') return { ...at, T: P.strain, live: [row('Strain', P.strain - 0.69, [[0.19, 0.25, 0.35, 0.5], [0.19, 0.21, 0.24, 0.3]], { fill: true })], label: P.strain > 0.9 ? 'Ease off! It will snap' : P.strain > 0.5 ? 'Hold it there' : 'Hold Space: take up the strain', key: P.strain > 0.9 ? null : ['Space', P.strain > 0.5 ? 'hold it in the green' : 'take up the strain'] };
    if (P.phase === 'stub') return { ...at, y: 0.6, key: ['Space', `dig the stub out, ${Math.round((P.dig || 0) * 100)}%`] };
    return at;
  };
  P.cam = () => (P.phase === 'walk' || !P.post || !L ? { dist: 12, height: 6.4, yaw: -0.3 * L?.st || 0, look: null, k: 2.4 } : { dist: 10, height: 5.2, yaw: -0.45 * L.st, look: { x: P.post.x, y: 2.4, z: P.post.z }, k: 3.2 });
  void sign;
  return P;
}

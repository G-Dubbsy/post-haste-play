// fence/passes/panel.js — ornamental panels, one in every bay of a run. No three.js.
//
// Carry a panel to its bay (that part walks by itself), then:
//   1 Set     hold ACT to lift it up onto the bottom brackets. Let go when the ring closes and it drops onto them.
//   2 Level   it sits with the far end low or high. W / S bring it level, ACT when the ring lights up.
//   3 Fasten  four brackets, near bottom, near top, far top, far bottom. The impact driver comes onto each: tap on the ring.
// Real sizes (src/designer/catalog.js, src/reference/inventory.json): Ameristar Montage, black, 8 ft wide panels,
// 49 lb for a 5 ft one, fastened with Montage line brackets (bag of 2).
// Done is on the bay: pan 0 none, 1 set on the brackets, 2 level, 3 fastened. ptilt, pbr (brackets done), pq.
import { clamp, lane, brake, mine } from './common.js';
import { beatQ, fallQ, beatBands, fallBands, row, LETGO } from '../grade.js';
import { standOn } from '../route.js';

const LANE = 2.1, PAY = [12, 10, 4], GUN = 0.7;
export const BRACKETS = [[0, 0.15], [0, 0.85], [1, 0.85], [1, 0.15]];      // [which end, how far up] in the order they go on

export function makePanel(ctx, run, rev = false) {
  const f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), H = f.spec.height;
  const bays = run.bays.map((id, j) => ({ b: f.bays[id], j })); if (rev) bays.reverse();
  const todo = bays.filter((o) => o.b.pan < 3 && mine(ctx, o.b));
  const P = { kind: 'panel', run, side, progress: 1 - todo.length / bays.length, done: !todo.length, phase: 'walk', bay: todo[0] || null, count: todo.length, t: 0, err: null, lift: 0, tilt: 0, k: 0, help: 0 };
  let n = 0, wait = 0, travel = 0, tries = 0, vel = 0;
  /** Along the lane: where this bay's middle is, and its two posts. */
  const mid = (o) => { const s0 = run.at[o.j], s1 = run.at[o.j + 1], m = (s0 + s1) / 2; return rev ? run.len - m : m; };
  const ends = (o) => { const a = f.posts[run.posts[o.j]], c = f.posts[run.posts[o.j + 1]]; return rev ? [c, a] : [a, c]; };
  P.enter = (st) => { standOn(f, L, st, LANE); return L.at(clamp(P.bay ? mid(P.bay) : L.along(st), 0.8, L.len - 0.8), L.st * LANE); };
  const resume = (o) => { const b = o.b; P.phase = ['lift', 'level', 'fasten'][b.pan] || 'lift'; P.k = b.pbr || 0; P.lift = 0; travel = 0; tries = 0; vel = 0; if (b.pan >= 1) P.tilt = b.ptilt || 0; };
  const next = () => { n++; P.bay = todo[n] || null; P.progress = 1 - (todo.length - n) / bays.length; P.phase = 'walk'; if (!P.bay) { if (bays.every((o) => o.b.pan >= 3)) run.panel.fin = true; P.done = true; P.progress = 1; } };
  const at = (o, end, up) => { const [a, c] = ends(o), p = end ? c : a, sg = end ? -1 : 1; return { x: p.x + L.ux * sg * 0.25, z: p.z + L.uz * sg * 0.25, y: 0.25 + up * (H - 0.6) }; };

  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; const o = P.bay, b = o.b, act = input.act || {}; P.err = null; player.mode = 'walk';
    if (P.phase === 'walk') {
      if (b.pan >= 3) return next(); const d = mid(o) - L.along(player); player.pose = 'carry'; player.carry = 'gate';
      player.path = d >= 0 ? { ...L.path(-4, L.len + 4, L.st * LANE, brake(d + 0.05, 8)), auto: true } : { ...L.path(L.len + 4, -4, -L.st * LANE, brake(0.05 - d, 8)), auto: true };
      if (Math.abs(d) < 0.4) { resume(o); wait = 0.2; } return;
    }
    const [a, c] = ends(o); player.path = { ax: player.x, az: player.z, bx: (a.x + c.x) / 2, bz: (a.z + c.z) / 2, side: 0, max: 0 };
    if (wait > 0) { wait -= dt; player.pose = 'idle'; return; }
    P.help = ctx.help?.() || 0;
    if (P.phase === 'lift') {                                   // 1: up and onto the bottom brackets
      player.pose = 'set'; player.carry = null; const k = 0.75 + 0.3 * P.help;
      if (act.down) P.lift = Math.min(1.5, P.lift + dt * (k - 0.2 * P.lift)); else if (P.lift < 0.7) P.lift = Math.max(0, P.lift - dt * 1.2);
      b.lift = P.lift; P.err = (P.lift - 1) * 2.4;
      if (!act.down && P.lift >= 0.7) {
        const q = fallQ(P.lift - 1, 0.05 + 0.04 * P.help, 0.3, LETGO), hi = (a.high || 0) - (c.high || 0); b.pan = 1; b.lift = 0; run.panel.any = true; ctx.hit(q, PAY[0], { x: (a.x + c.x) / 2, y: H + 1, z: (a.z + c.z) / 2 });
        P.tilt = b.ptilt = clamp(hi * 0.5 + ((b.i % 2) ? 1 : -1) * (2.2 + 6 * (1 - q)), -12, 12); b.pq = q * 0.3; vel = 0; P.phase = 'level'; wait = 0.3; ctx.emit('postDrop', { x: (a.x + c.x) / 2, y: 1, z: (a.z + c.z) / 2, q, gate: true }); ctx.kick(0.4);
      }
      return;
    }
    if (P.phase === 'level') {                                  // 2: the far end up or down
      const my = input.my || 0; player.pose = 'set'; vel += (-my * 8 - vel) * Math.min(1, dt * 7); P.tilt = clamp(P.tilt + vel * dt + (my ? 0 : 0.2 * dt), -14, 14); b.ptilt = P.tilt; P.err = -Math.abs(P.tilt) * 0.15;
      if (act.pressed) { const q = fallQ(P.tilt, 0.6, 5); b.pan = 2; b.pq += q * 0.35; ctx.hit(q, PAY[1], { x: (a.x + c.x) / 2, y: H + 1, z: (a.z + c.z) / 2 }); ctx.emit('railStep', { x: c.x, y: H * 0.8, z: c.z, q }); ctx.kick(0.12); P.phase = 'fasten'; P.k = 0; travel = 0; tries = 0; wait = 0.3; }
      return;
    }
    // 3: four brackets, the impact driver comes onto each
    player.pose = 'tie'; player.carry = 'impact'; travel += dt * (1.2 + 0.5 * ctx.flow()); P.err = travel - GUN;
    if (act.pressed && P.err > -0.5) {
      const tap = beatQ(P.err, 0.3), less = 1 - 0.15 * Math.min(2, tries), q = tap * less, [e, u] = BRACKETS[P.k], w = at(o, e, u); b.pq += q * 0.35 / 4; ctx.hit(tap, PAY[2], { x: w.x, y: w.y + 0.8, z: w.z }, false, less); ctx.emit('screw', { ...w, q }); ctx.kick(0.06); P.k++; b.pbr = P.k; travel = 0; tries = 0; wait = 0.12;
      if (P.k >= 4) { b.pan = 3; b.q = clamp(b.pq * (1 - 0.25 * Math.min(1, Math.abs(b.ptilt) / 6))); b.rail = b.mesh = 1; ctx.emit('railJoin', { x: (a.x + c.x) / 2, y: H, z: (a.z + c.z) / 2, q: b.q }); next(); }
    } else if (act.pressed || P.err > 0.55) { tries++; travel = 0; ctx.miss(0.7); wait = 0.15; }
  };
  const step = (k, t) => `${t} (step ${k} of 3)`;
  P.guide = () => {
    const o = P.bay; if (!o) return { x: 0, z: 0, label: '' }; const [a, c] = ends(o), m = { x: (a.x + c.x) / 2, z: (a.z + c.z) / 2, y: H * 0.5 };
    if (P.phase === 'walk') return { ...m, label: 'Carry the panel to its bay' }; if (P.err == null) return { ...m, label: '' };
    if (P.phase === 'lift') { const now = P.lift >= 0.7 && Math.abs(P.lift - 1) < 0.08; return { ...m, y: 0.4, ring: true, err: P.err, bands: fallBands(0.05 + 0.04 * P.help, 0.3, 2.4), hold: true, lift: P.lift, pin: 1, ...(now ? { label: 'Let go!' } : { key: ['Space', step(1, `hold to lift it onto the brackets. Let go when the ring closes${P.help ? '' : ''}`)] }) }; }
    if (P.phase === 'level') { const w = at(o, 1, 0.5); return { ...w, ring: true, err: P.err, bull: P.tilt * 0.14, bands: fallBands(0.6, 5, 0.14), live: [row('Level', P.tilt, fallBands(0.6, 5))], hold: Math.abs(P.tilt) < 1.2, key: ['W S', 'raise or lower the far end'], or: ['Space', step(2, 'lock it level when the ring lights up')] }; }
    const [e, u] = BRACKETS[P.k] || BRACKETS[3], w = at(o, e, u); return { ...w, ring: true, err: P.err, bands: beatBands(0.3), key: ['Space', step(3, `tap as the impact driver comes onto bracket ${P.k + 1} of 4`)] };
  };
  P.cam = () => { const o = P.bay; if (!o || P.phase === 'walk') return { dist: 12, height: H + 3, yaw: -0.4 * L.st, look: null, k: 2.4 }; const [a, c] = ends(o); return { dist: 11, height: H + 2.2, yaw: -0.55 * L.st, look: { x: (a.x + c.x) / 2, y: H * 0.5, z: (a.z + c.z) / 2 }, k: 3 }; };
  P.pause = () => true;
  P.lane = L;
  return P;
}

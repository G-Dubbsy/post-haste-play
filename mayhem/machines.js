// mayhem/machines.js — the truck and the auger against soft things. Loose stuff bounces off them (they are moving solids in
// the physics world). People jump clear if they can, get bumped onto their behinds if they can't, and a machine ALWAYS
// stops for somebody lying in front of it. Nobody is ever run over.
import { H } from './world.js';
import { clamp } from './people.js';
import { emit } from '../shared/bus.js';
import { tierOf, throwOf } from './knock.js';

const { sin, cos, abs, min, max, hypot, sign, sqrt } = Math;
export function makeMachines(M, machines) {
  const F = M.folk, { W } = M, list = machines.map((m) => ({ m, kind: m.kind, id: m.id, post: W.machine(m.kind, m.spec), posts: new Map(), get hx() { return m.solid?.hx ?? 2; }, get hz() { return m.solid?.hz ?? 4; }, front: m.kind === 'auger' ? 6.1 : m.kind === 'loader' ? 9.6 : m.kind === 'ex' ? 4.7 : 0, arm: m.whip ? W.machine('exarm') : null, beep: 0 }));
  /** Which of the other players drives it, or undefined. */
  const at = (q) => q.pals?.find((p) => p.st.mode === q.kind);
  /** Another truck in its place: the box things bounce off is that one's. */
  function fit(q) { q.posts.set(q.id, q.post); q.post.off(); q.id = q.m.id; q.post = q.posts.get(q.id) || W.machine(q.kind, q.m.spec); }
  function step(only = null) {
    for (const q of only ? [only] : list) {
      if (q.m.id !== q.id) fit(q);
      const s = q.m.state, sn = sin(s.heading), cs = cos(s.heading), v = s.speed, go = sign(v) || 1, quick = abs(v); q.post.set(s.x, W.gy(s.x, s.z), s.z, s.heading);
      for (const p of F.list) {
        if (F.driving(p)) continue; const dx = p.st.x - s.x, dz = p.st.z - s.z; if (hypot(dx, dz) > 45) continue;
        const lx = dx * cs - dz * sn, f = -(dx * sn + dz * cs) * go, long = go > 0 && q.front ? q.front : q.hz, gap = f - long, half = q.hx + 0.75, side = lx >= 0 ? 1 : -1;
        if (F.DOWN.has(p.mode)) {                                             // brakes on, hard, before it gets to him
          if (quick > 0.1 && abs(lx) < q.hx + 2 && gap > -long && gap < quick * quick / 110 + 4.5) { const most = sqrt(max(0, 2 * 55 * (gap - 2.8))); if (quick > most) { if (q.beep <= 0) { q.beep = 1; emit('screech', { who: q.kind, x: s.x, y: 1, z: s.z, q: clamp(quick / 35, 0.2, 1) }); } s.speed = go * most; } }
          continue;
        }
        if (!F.standing(p) || (p.st.fly || 0) > 1.5 || abs(lx) > half || f < -q.hz - 0.8) continue;
        const tier = tierOf(quick, M.level); if (tier === 'aside' && p.kind !== 'you') continue;                 // slow: they step out of the way by themselves (mayhem/street.js)
        if (gap / quick < 0.6 && !(p.saw > M.time)) { p.saw = M.time + 2.5; p.nimble = p.rng.chance(0.5); }      // half of them see it coming
        if (tier !== 'launch' && p.nimble && quick > 8 && gap > 0.8 && gap / quick < 0.5 && p.kind !== 'you') {  // out of the way!
          F.knock(p, { v: [cs * side * 15 - sn * v * 0.12, 8, -sn * side * 15 - cs * v * 0.12], spin: [-sn * side * 2.4, 0, -cs * side * 2.4], by: q.kind, how: 'dive', speed: 5 }); M.count.add('dodges'); continue;
        }
        if (gap < 0.8 && tier !== 'aside') {                                  // bumped onto his behind, off to the side. Fast: up and away
          const [vx, vy, vz] = throwOf(tier, quick, M.level, -sn * go, -cs * go, side * go), l = hypot(vx, vz) || 1, w = tier === 'launch' ? 5 : 2.4;
          if (F.knock(p, { v: [vx, vy, vz], spin: [vz / l * w, 0, -vx / l * w], by: at(q) ? at(q).id : q.owner && F.driving(q.owner) && q.owner.st.mode === q.kind ? q.owner.id : q.kind, how: 'machine', speed: tier === 'launch' ? quick : min(20, quick) })) { s.speed *= tier === 'launch' ? 0.9 : 0.5; M.jolt?.(p, 8); }
        }
      }
      if (q.arm) {                                                            // the auger on the end of a boom: swing it into somebody and off he goes
        const b = q.m.bit, w = q.m.whip(), ws = w ? hypot(w.vx, w.vz) : 0; q.arm.set(b.x, W.gy(b.x, b.z), b.z, 0);
        if (ws > 4) for (const p of F.list) { if (F.driving(p) || !F.standing(p) || hypot(p.st.x - w.x, p.st.z - w.z) > 2.6) continue; const k = min(1.2, 0.45 + 10 / ws); F.knock(p, { v: [w.vx * k, 6 + min(5, ws * 0.25), w.vz * k], spin: [w.vz / ws * 3, 0, -w.vx / ws * 3], by: at(q) ? at(q).id : q.owner && F.driving(q.owner) && q.owner.st.mode === q.kind ? q.owner.id : q.kind, how: 'machine', speed: min(20, ws) }); }
      }
      if (q.beep > 0) q.beep -= H;
    }
  }
  return { step, list };
}

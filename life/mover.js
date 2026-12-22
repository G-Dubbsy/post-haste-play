// life/mover.js — walking along a path, shared by people, the dog and the cat. Plain data.
import { clamp, toward, headTo, wrap } from './town.js';

export const mover = (x, z, h = 0) => ({ x, z, h, v: 0, vx: 0, vz: 0, path: null, i: 0, goal: null, side: 0, t: 0 });
/** Find a way to (x, z). False if there is none. */
export function go(T, m, x, z, who = 'dog') { const p = T.nav.path(m.x, m.z, x, z, who); if (!p) { m.path = null; return false; } m.path = p; m.i = 1; m.goal = [x, z]; return true; }
/** Walk straight through these points, no looking for a way. For steps, doors and boats. */
export function goBy(m, pts) { m.path = [[m.x, m.z], ...pts]; m.i = 1; m.goal = pts[pts.length - 1]; }
/** One step along the path. others = [{x, z}] to pass on the right. True when there (or no path). */
export function walk(T, m, dt, speed, { turn = 5, acc = 9, others = null, stop = 0.6, ease = true } = {}) {
  const x0 = m.x, z0 = m.z; let there = !m.path, want = there ? 0 : speed;
  if (m.path) {
    let [px, pz] = m.path[m.i], dx = px - m.x, dz = pz - m.z, d = Math.hypot(dx, dz); const last = m.i === m.path.length - 1, near = last ? stop : Math.max(0.9, m.v * 0.16);
    if (d < near || (!last && m.i > 0 && (() => { const [ax, az] = m.path[m.i - 1]; return (m.x - px) * (px - ax) + (m.z - pz) * (pz - az) > 0; })())) { if (last) { m.path = null; there = true; want = 0; } else { m.i++; [px, pz] = m.path[m.i]; dx = px - m.x; dz = pz - m.z; d = Math.hypot(dx, dz); } }
    if (m.path) {
      let push = 0; if (others) for (const o of others) { if (o === m) continue; const ox = o.x - m.x, oz = o.z - m.z, od = Math.hypot(ox, oz); if (od > 16 || od < 0.01) continue; const fw = (-ox * Math.sin(m.h) - oz * Math.cos(m.h)), rt = ox * Math.cos(m.h) - oz * Math.sin(m.h); if (fw > -1 && Math.abs(rt) < 3.2) push = Math.max(push, (1 - fw / 17) * 2.1 * (o.r && o.r > 1.5 ? 1.5 : 1)); if (fw > 0 && fw < 2.8 && Math.abs(rt) < 1.3) want = Math.min(want, speed * 0.3); }
      m.side += (push - m.side) * Math.min(1, dt * 2.2);
      const L = Math.hypot(dx, dz) || 1, look = m.side > 0.05 ? Math.max(L, 4) : L, tx = m.x + dx / L * look - dz / L * m.side, tz = m.z + dz / L * look + dx / L * m.side, h = headTo(tx - m.x, tz - m.z), off = Math.abs(wrap(h - m.h));
      m.h = toward(m.h, h, turn * dt * (1 + off)); want *= clamp(1.25 - off * 0.8, 0.12, 1); if (last && ease) want = Math.min(want, 1 + d * 2.2);
    }
  }
  m.v += clamp(want - m.v, -acc * 2 * dt, acc * dt); if (there && m.v < 0.3) m.v = 0;
  let nx = m.x - Math.sin(m.h) * m.v * dt, nz = m.z - Math.cos(m.h) * m.v * dt;
  if (T && !m.free && !T.nav.open(nx, nz) && T.nav.open(m.x, m.z)) { if (T.nav.open(nx, m.z)) nz = m.z; else if (T.nav.open(m.x, nz)) nx = m.x; else { nx = m.x; nz = m.z; } m.side *= 0.5; m.bump = (m.bump || 0) + dt; if (m.bump > 1.2 && m.goal) { m.bump = 0; go(T, m, ...m.goal, m.who); } } else m.bump = 0;
  m.x = nx; m.z = nz; m.vx = (m.x - x0) / dt; m.vz = (m.z - z0) / dt; return there;
}
export const face = (m, x, z, dt, rate = 4) => { m.h = toward(m.h, headTo(x - m.x, z - m.z), rate * dt); };

// actors/cones.js — traffic cones you can knock flying. One draw for the lot.
//
//   const cones = makeCones([[x, z], ...], { world });  scene.add(cones.obj);
//   fixed step: cones.step(dt, { machines, people: [{ x, z, vx, vz }] });    drawn frame: cones.draw()
import * as THREE from 'three';
import { Shape } from './shape.js';
import { mats } from './mats.js';
import { cone } from './truck.js';
import { emit } from '../shared/bus.js';

const { sin, cos, abs, min, max, hypot, random } = Math, UP = new THREE.Vector3(0, 1, 0);
export function makeCones(spots, { world = null } = {}) {
  const obj = new THREE.InstancedMesh(cone(new Shape(), 0, -0.55, 0).geometry(), mats.cloth, spots.length); obj.castShadow = obj.receiveShadow = true; obj.frustumCulled = false;   // turns about a point just above the base
  const list = spots.map(([x, z]) => ({ x, y: 0.55, z, hx: x, hz: z, vx: 0, vy: 0, vz: 0, w: new THREE.Vector3(), q: new THREE.Quaternion(), up: true, moving: false, quiet: 0 })), m = new THREE.Matrix4(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), ax = new THREE.Vector3(), dq = new THREE.Quaternion(), tip = new THREE.Vector3(); let dirty = true;
  function hit(c, vx, vz, nx, nz, hard) {
    const into = vx * nx + vz * nz, k = max(1.5, into) * hard; if (hypot(c.vx, c.vz) > hypot(vx, vz) + 1) return; c.vx = nx * k * 0.9 + vx * 0.35 + (random() - 0.5) * k * 0.3; c.vz = nz * k * 0.9 + vz * 0.35 + (random() - 0.5) * k * 0.3; const fast = hypot(c.vx, c.vz);
    if (fast > 5) { c.vy = min(15, fast * (0.22 + random() * 0.2)); c.up = false; c.w.set(c.vz, (random() - 0.5) * 6, -c.vx).multiplyScalar(0.32 + random() * 0.2); } if (!c.moving || fast > 8) emit('cone', { x: c.x, y: 0.5, z: c.z, q: min(1, fast / 40) }); c.moving = true; c.quiet = 0;
  }
  function step(dt, { machines = [], people = [] } = {}) {
    for (const c of list) {
      for (const M of machines) { const s = M.state, v = s.speed; if (abs(v) < 0.4 || c.y > 4) continue; const dx = c.x - s.x, dz = c.z - s.z, sn = sin(s.heading), cs = cos(s.heading), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, B = M.solid, qx = max(-B.hx, min(B.hx, lx)), qz = max(-B.hz, min(B.hz, lz)), ex = lx - qx, ez = lz - qz, l = hypot(ex, ez); if (l > 0.45) continue; let nx = l > 0.01 ? ex / l : 0, nz = l > 0.01 ? ez / l : -Math.sign(v); if (abs(lz) > B.hz - 1) { nx = nx * 0.5 + lx * 0.08; nz = -Math.sign(v); const q = hypot(nx, nz); nx /= q; nz /= q; } hit(c, -sn * v, -cs * v, nx * cs + nz * sn, -nx * sn + nz * cs, 0.95); }
      for (const P of people) { const dx = c.x - P.x, dz = c.z - P.z, l = hypot(dx, dz); if (l > 1.15 || c.y > 1.5 || hypot(P.vx, P.vz) < 0.5) continue; hit(c, P.vx, P.vz, dx / (l || 1), dz / (l || 1), 0.75); }
      if (!c.moving) continue; dirty = true;
      c.vy -= 32 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (world) { const r = world.slide(c.x, c.z, 0.45, (s) => s.tag === 'truck' || s.tag === 'auger'); if (r.hit && c.y < (r.hit.top || 9)) { const d = c.vx * r.nx + c.vz * r.nz; c.x = r.x; c.z = r.z; if (d < 0) { c.vx -= 1.5 * d * r.nx; c.vz -= 1.5 * d * r.nz; } } }
      if (c.up) { c.y = 0.55; c.vy = 0; const f = Math.exp(-dt * 5); c.vx *= f; c.vz *= f; if (hypot(c.vx, c.vz) < 0.15) c.moving = false; continue; }
      const a = c.w.length() * dt; if (a > 1e-5) c.q.premultiply(dq.setFromAxisAngle(ax.copy(c.w).normalize(), a)).normalize(); tip.set(0, 1, 0).applyQuaternion(c.q); const floor = 0.16 + 0.42 * abs(tip.y);
      if (c.y < floor) { c.y = floor; if (c.vy < -3) { c.vy *= -0.36; c.w.multiplyScalar(0.7); emit('cone', { x: c.x, y: 0, z: c.z, q: 0.2 }); } else c.vy = 0; const f = Math.exp(-dt * 3.4); c.vx *= f; c.vz *= f; c.w.multiplyScalar(Math.exp(-dt * 4)); if (c.vy === 0) { const flat = ax.set(tip.x, tip.y > 0.86 ? 1 : 0, tip.z).normalize(); c.q.premultiply(dq.setFromUnitVectors(tip, flat).slerp(new THREE.Quaternion(), 1 - min(1, dt * 7))); } if (hypot(c.vx, c.vz) < 0.25 && c.vy === 0) { c.quiet += dt; if (c.quiet > 0.6) { c.moving = false; c.vx = c.vz = 0; } } }
    }
  }
  function draw() { if (!dirty) return; dirty = false; list.forEach((c, i) => obj.setMatrixAt(i, m.compose(p.set(c.x, c.y, c.z), c.q, one))); obj.instanceMatrix.needsUpdate = true; }
  return { obj, list, step, draw, reset() { for (const c of list) { c.x = c.hx; c.z = c.hz; c.y = 0.55; c.q.identity(); c.up = true; c.moving = false; c.vx = c.vz = c.vy = 0; } dirty = true; } };
}

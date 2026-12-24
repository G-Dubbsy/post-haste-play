// actors/crew.js — a crew member who walks to a spot, does the work, and waves when somebody honks.
//
//   const bob = makeCrew({ person, x, z, world, plan: [{ go: [x, z], carry: 'post' }, { do: 'dig', secs: 8, face: [x, z] }, ...] });
//   fixed step: bob.step(dt, { machines, me })    drawn frame: bob.draw(dt, alpha)
// plan loops for ever. give(list) swaps in new orders. He walks round solid things and gets out of the way of the truck.
import { go } from './aboard.js';
import * as THREE from 'three';
import { on } from '../shared/bus.js';

const { sin, cos, abs, min, max, hypot, PI, exp } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(sin(a), cos(a));
export function makeCrew({ person, x = 0, z = 0, heading = 0, world = null, plan = [], pace = 6 } = {}) {
  const st = { x, z, heading, speed: 0, vx: 0, vz: 0, pose: 'idle', carry: null, busy: '' }, prev = { x, z, heading }; let i = 0, t = 0, wave = 0, wait = 0, stuck = 0, dodge = 0; const eye = new THREE.Vector3(); let eyeOn = false;
  person.obj.rotation.order = 'YXZ';
  const off = on('horn', (d) => { if (hypot(d.x - st.x, d.z - st.z) < 130 && d.who === 'player') { wait = 0.25 + hypot(d.x - st.x, d.z - st.z) * 0.002; wave = 2.3; eye.set(d.x, 6, d.z); } });
  function step(dt, { machines = [], me = null } = {}) {
    Object.assign(prev, { x: st.x, z: st.z, heading: st.heading }); const job = plan[i]; let tx = 0, tz = 0, face = null; st.pose = 'idle'; eyeOn = false;
    const run = machines.find((m) => { const s = m.state, v = s.speed; if (abs(v) < 5) return false; const dx = st.x - s.x, dz = st.z - s.z, f = (-sin(s.heading) * dx - cos(s.heading) * dz) * Math.sign(v), l = cos(s.heading) * dx - sin(s.heading) * dz; return f > -4 && f < 12 + abs(v) * 1.3 && abs(l) < 5.2; });
    if (run) { const s = run.state, l = cos(s.heading) * (st.x - s.x) - sin(s.heading) * (st.z - s.z), k = l >= 0 ? 1 : -1; tx = cos(s.heading) * k * 15; tz = -sin(s.heading) * k * 15; dodge = 0.7; }         // out of the way!
    else if (dodge > 0) { dodge -= dt; }
    else if (wait > 0 || wave > 0) { wait -= dt; if (wait <= 0) { wave -= dt; st.pose = 'wave'; } face = [eye.x, eye.z]; eyeOn = true; }
    else if (job?.go) {
      const dx = job.go[0] - st.x, dz = job.go[1] - st.z, d = hypot(dx, dz), v = (job.run ? 14 : job.pace || pace) * min(1, d / 2.2 + 0.15); if (st.carry !== (job.carry ?? null)) st.carry = job.carry ?? null;
      if (d < 0.35 || stuck > 3) { stuck = 0; i = (i + 1) % plan.length; t = 0; } else { tx = dx / d * v; tz = dz / d * v; if (st.speed < 1) stuck += dt; else stuck = max(0, stuck - dt); if (stuck > 0.4) { const s = 0.9; [tx, tz] = [tx * cos(s) - tz * sin(s), tx * sin(s) + tz * cos(s)]; } }
    } else if (job?.do) { t += dt; st.pose = job.do; st.carry = job.carry ?? null; if (job.face) face = job.face; if (t > (job.secs || 4)) { i = (i + 1) % plan.length; t = 0; } }
    if (me && !run && hypot(me.x - st.x, me.z - st.z) < 14 && !eyeOn && st.pose === 'idle' && !tx) { eye.set(me.x, 5.3, me.z); eyeOn = true; }
    const ex = tx - st.vx, ez = tz - st.vz, e = hypot(ex, ez), a = (run ? 60 : 26) * dt, k = e > a ? a / e : 1; st.vx += ex * k; st.vz += ez * k; let nx = st.x + st.vx * dt, nz = st.z + st.vz * dt;
    if (me) { const dx = nx - me.x, dz = nz - me.z, l = hypot(dx, dz); if (l < 1.9 && l > 0.01 && me.mode === 'walk') { nx = me.x + dx / l * 1.9; nz = me.z + dz / l * 1.9; } }
    if (world) { const r = world.slide(nx, nz, 0.8); nx = r.x; nz = r.z; } st.speed = hypot(nx - st.x, nz - st.z) / dt; st.x = nx; st.z = nz;
    const want = st.speed > 1 && (tx || tz) ? Math.atan2(-st.vx, -st.vz) : face ? Math.atan2(-(face[0] - st.x), -(face[1] - st.z)) : st.heading; st.heading = wrap(st.heading + clamp(wrap(want - st.heading) * min(1, dt * 9), -8 * dt, 8 * dt));
  }
  function draw(dt, a = 1) { const px = lerp(prev.x, st.x, a), pz = lerp(prev.z, st.z, a); person.over = 0; if (person.going && go(person, dt, { x: px, z: pz, h: st.heading })) return; person.obj.position.set(px, world?.y ? world.y(px, pz) : 0, pz); person.obj.rotation.set(0, prev.heading + wrap(st.heading - prev.heading) * a, 0); person.look(eyeOn ? eye : null); person.update(dt, { pose: st.pose === 'wave' ? 'wave' : st.pose, carry: st.carry, speed: st.speed }); }
  return { state: st, person, step, draw, give(list) { plan = list; i = 0; t = 0; }, dispose: off };
}

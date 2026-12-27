// actors/crew.js — a crew member who walks to a spot, does the work, and waves when somebody honks.
//
//   const bob = makeCrew({ person, x, z, world, plan: [{ go: [x, z], carry: 'post' }, { do: 'dig', secs: 8, face: [x, z] }, ...] });
//   fixed step: bob.step(dt, { machines, me })    drawn frame: bob.draw(dt, alpha)
// plan loops for ever. give(list) swaps in new orders. He walks round solid things (actors/way.js: never through a fence, by the gate, which he opens and shuts), gets out of the
// way of the truck, and steps aside for a player who comes at him. Where there is no way at all he waits, and is there the moment no player looks.
import { go } from './aboard.js';
import { comeDown } from './rungs.js';
import * as THREE from 'three';
import { on, emit } from '../shared/bus.js';
import { eyes, seen, straight, lookFor, GATE } from './way.js';

const { sin, cos, abs, min, max, hypot, PI, exp } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(sin(a), cos(a));
export function makeCrew({ person, x = 0, z = 0, heading = 0, world = null, plan = [], pace = 6 } = {}) {
  const st = { x, z, heading, speed: 0, vx: 0, vz: 0, pose: 'idle', carry: null, busy: '', up: 0, back: 0 }, prev = { x, z, heading, up: 0, back: 0 };      // up, back: on the step ladder (fence/passes/drive.js)
   let leg = null, path = null, hunt = null, tries = 0, lost = null, rest = 0, last = null, gate = null, side = null, i = 0, t = 0, wave = 0, wait = 0, stuck = 0, dodge = 0; const eye = new THREE.Vector3(); let eyeOn = false;
  person.obj.rotation.order = 'YXZ';
  const off = on('horn', (d) => { if (hypot(d.x - st.x, d.z - st.z) < 130 && d.who === 'player') { wait = 0.25 + hypot(d.x - st.x, d.z - st.z) * 0.002; wave = 2.3; eye.set(d.x, 6, d.z); } });
  /** Where to put his feet on the way to job.go: straight there, or by the corners round what stands between. null: he is still looking, or there is no way. */
  function toward(job, dt) {
    if (!world) return job.go; rest -= dt; if (leg !== job) { leg = job; path = hunt = lost = null; tries = 0; if (!straight(world, st.x, st.z, ...job.go)) look(job); }
    if (hunt) { const w = hunt.next().value; if (!w) return null; hunt = null; path = w; stuck = 0; if (w.none) { path = null; lost = job.go; rest = 5; } }
    if (lost) { if (!seen(st.x, st.z) && !seen(...lost)) { [st.x, st.z] = lost; Object.assign(prev, { x: st.x, z: st.z }); lost = null; } else if (rest < 0) { if (plan.length > 1) { i = (i + 1) % plan.length; t = 0; } else look(job); } return null; }
    if (stuck > 1.2 && tries < 4) { tries++; stuck = 0; look(job); return null; }
    while (path?.length > 1 && hypot(path[0][0] - st.x, path[0][1] - st.z) < 0.8) path.shift(); return path?.[0] || job.go;
  }
  const look = (job) => { path = lost = null; hunt = lookFor(world, st.x, st.z, ...job.go); };
  /** A shut gate in front of him: he opens it, and shuts a walk gate behind him. */
  function doors(tx, tz) {
    if (gate && hypot(gate.x - st.x, gate.z - st.z) > 7) { if (gate.hx < 4 && !eyes.list().some(([p]) => hypot(gate.x - p.x, gate.z - p.z) < 6)) emit('gateSwing', { r: gate.gate, open: 0, drag: 0, x: gate.x, y: 3, z: gate.z }); gate = null; }
    const v = hypot(tx, tz); if (v < 0.5 || gate) return; const r = world.slide(st.x + tx / v * 1.6, st.z + tz / v * 1.6, 0.8, (s) => !GATE(s)); if (r.hit?.gate !== undefined) { gate = r.hit; emit('gateSwing', { r: gate.gate, open: 1, drag: 0, x: gate.x, y: 3, z: gate.z }); }
  }
  /** A player walks right at him: out of the way, to the side with room. No room at all: he makes himself small (st.squeeze) and the player gets past. */
  function aside(dt, tx, tz) {
    if (st.squeeze > 0) st.squeeze -= dt; if (side && (side[2] -= dt) <= 0) side = null;
    if (!side) for (const [p] of eyes.list()) {
      if (p.mode !== 'walk' || p.busy) continue; const dx = st.x - p.x, dz = st.z - p.z, d = hypot(dx, dz), vx = p.vx || -sin(p.heading) * (p.speed || 0), vz = p.vz || -cos(p.heading) * (p.speed || 0), v = hypot(vx, vz); if (d > 4.5 || d < 0.01 || v < 1.5 || (dx * vx + dz * vz) / d / v < 0.75) continue;
      const k = (vx * dz - vz * dx) >= 0 ? 1 : -1, nx = -vz / v * k, nz = vx / v * k, ok = (q) => !world || (!world.crosses(st.x, st.z, st.x + nx * q, st.z + nz * q) && world.free(st.x + nx * q, st.z + nz * q, 0.8)), q = ok(2.2) ? 1 : ok(-2.6) ? -1 : 0; if (q) side = [nx * q * 9, nz * q * 9, 0.32]; else st.squeeze = 0.5; break;
    }
    return side ? [side[0], side[1]] : [tx, tz];
  }
  /** What he goes to stands in that pile or at that post: then it does not keep him off. */
  const over = (s, [x, z]) => { const dx = x - s.x, dz = z - s.z; if (s.r != null) return hypot(dx, dz) < s.r + 0.9; const c = cos(s.rot || 0), n = sin(s.rot || 0); return abs(dx * c - dz * n) < s.hx + 0.9 && abs(dx * n + dz * c) < s.hz + 0.9; };
  function step(dt, { machines = [], me = null } = {}) {
    if (world && last && (last[0] !== st.x || last[1] !== st.z) && hypot(last[0] - st.x, last[1] - st.z) < 3 && world.crosses(last[0], last[1], st.x, st.z, null, true)) [st.x, st.z] = last;      // shoved through a fence: no
    Object.assign(prev, { x: st.x, z: st.z, heading: st.heading, up: st.up, back: st.back }); if (st.rung > 0) st.rung--; else if ((st.up || st.back) && comeDown(st, prev, dt)) { last = [st.x, st.z]; return; } const job = plan[i]; let tx = 0, tz = 0, face = null; st.pose = 'idle'; eyeOn = false;
    const run = machines.find((m) => { const s = m.state, v = s.speed; if (abs(v) < 5) return false; const dx = st.x - s.x, dz = st.z - s.z, f = (-sin(s.heading) * dx - cos(s.heading) * dz) * Math.sign(v), l = cos(s.heading) * dx - sin(s.heading) * dz; return f > -4 && f < 12 + abs(v) * 1.3 && abs(l) < 5.2; });
    if (run) { const s = run.state, l = cos(s.heading) * (st.x - s.x) - sin(s.heading) * (st.z - s.z), k = l >= 0 ? 1 : -1; tx = cos(s.heading) * k * 15; tz = -sin(s.heading) * k * 15; dodge = 0.7; }         // out of the way!
    else if (dodge > 0) { dodge -= dt; }
    else if (wait > 0 || wave > 0) { wait -= dt; if (wait <= 0) { wave -= dt; st.pose = 'wave'; } face = [eye.x, eye.z]; eyeOn = true; }
    else if (st.hear > 0 && !job?.work) { st.hear -= dt; face = [st.hearX, st.hearZ]; eye.set(st.hearX, 5.3, st.hearZ); eyeOn = true; }      // a player has something to say (play/gang.js)
    else if (job?.go) {
      const to = toward(job, dt), end = !path || path.length < 2, dx = (to || job.go)[0] - st.x, dz = (to || job.go)[1] - st.z, d = hypot(dx, dz), v = (job.run ? 14 : job.pace || pace) * min(1, d / 2.2 + (end ? 0.15 : 0.7)); if (st.carry !== (job.carry ?? null)) st.carry = job.carry ?? null;
      if (!to) { /* he stands and looks round */ } else if ((end && d < 0.35) || stuck > 3) { stuck = 0; i = (i + 1) % plan.length; t = 0; } else { tx = dx / d * v; tz = dz / d * v; if (st.speed < 1) stuck += dt; else stuck = max(0, stuck - dt); if (stuck > 0.4) { const s = 0.9; [tx, tz] = [tx * cos(s) - tz * sin(s), tx * sin(s) + tz * cos(s)]; } }
    } else if (job?.do) { t += dt; st.pose = job.do; st.carry = job.carry ?? null; if (job.face) face = job.face; if (t > (job.secs || 4)) { i = (i + 1) % plan.length; t = 0; } }
    if (job?.work && !run && dodge <= 0) { wait = wave = 0; eyeOn = false; const over = job.work(dt); last = [st.x, st.z]; st.vx = st.vz = 0; if (over && plan[i] === job) { i = (i + 1) % plan.length; t = 0; } return; }      // a hired man at work on the fence: that moves him (play/gang.js)
    if (st.carry === 'mixbarrow' && st.pose === 'idle') st.pose = 'barrow';      // his wheelbarrow with the concrete (play/toolview.js draws it)
    if (me && !run && hypot(me.x - st.x, me.z - st.z) < 14 && !eyeOn && st.pose === 'idle' && !tx) { eye.set(me.x, 5.3, me.z); eyeOn = true; }
    if (!run) [tx, tz] = aside(dt, tx, tz); if (world) doors(tx, tz);
    const ex = tx - st.vx, ez = tz - st.vz, e = hypot(ex, ez), a = (run ? 60 : 26) * dt, k = e > a ? a / e : 1; st.vx += ex * k; st.vz += ez * k; let nx = st.x + st.vx * dt, nz = st.z + st.vz * dt;
    for (const m of me ? [me, ...eyes.list().map((e) => e[0]).filter((p) => p !== me)] : []) { const dx = nx - m.x, dz = nz - m.z, l = hypot(dx, dz); if (l < 1.9 && l > 0.01 && m.mode === 'walk') { nx = m.x + dx / l * 1.9; nz = m.z + dz / l * 1.9; } }      // room for every player, however many there are
    if (world) { const G = job?.go, r = world.slide(nx, nz, 0.8, G ? (s) => !!s.lies && over(s, G) : null); nx = r.x; nz = r.z; if (world.crosses(st.x, st.z, nx, nz, null, true)) { const o = world.wayOut?.(st.x, st.z, 0.82); if (o) [nx, nz] = o; else { nx = st.x; nz = st.z; } } } st.speed = hypot(nx - st.x, nz - st.z) / dt; st.x = nx; st.z = nz; last = [nx, nz];
    const want = st.speed > 1 && (tx || tz) ? Math.atan2(-st.vx, -st.vz) : face ? Math.atan2(-(face[0] - st.x), -(face[1] - st.z)) : st.heading; st.heading = wrap(st.heading + clamp(wrap(want - st.heading) * min(1, dt * 9), -8 * dt, 8 * dt));
  }
  function draw(dt, a = 1) { const px = lerp(prev.x, st.x, a), pz = lerp(prev.z, st.z, a); const hh = prev.heading + wrap(st.heading - prev.heading) * a, bk = lerp(prev.back, st.back, a); person.over = lerp(prev.up, st.up, a); if (person.going && go(person, dt, { x: px, z: pz, h: st.heading })) return; person.obj.position.set(px + sin(hh) * bk, (world?.y ? world.y(px, pz) : 0) + person.over, pz + cos(hh) * bk); person.obj.rotation.set(0, hh, 0); person.look(eyeOn ? eye : null); person.update(dt, { pose: st.pose === 'wave' ? 'wave' : st.pose, carry: st.carry, speed: st.speed }); }
  return { state: st, person, step, draw, /** Is there no way to where he was sent? */ get lost() { return !!lost; }, give(list) { plan = list; i = 0; t = 0; }, dispose: off };
}

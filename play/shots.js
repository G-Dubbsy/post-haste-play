// play/shots.js — who holds the camera. Walking and driving: actors/camera.js. While a fence pass runs: the pass's own
// shot, with the mouse able to lean it. At the end: the slow glide along the finished fence. Never inside a wall.
import * as THREE from 'three';
import { fwd } from '../fence/model.js';
import { riseAt } from '../shared/rise.js';

const { min, max, hypot, exp, sin, cos } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
export function makeShots({ cam, view, world, build, me, folk = () => [] }) {
  const p = new THREE.Vector3(), l = new THREE.Vector3(), L3 = new THREE.Vector3(), wantP = new THREE.Vector3(), wantL = new THREE.Vector3(), eye = new THREE.Vector3(), p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), dir = new THREE.Vector3();
  let held = false, back = 0, kick = 0, t = 0, yaw = 0, pitch = 0, idle = 9, reach = 1, fov = 58, glide = -1, duck = 0, over = 0, cut = false, leapt = false;
  const sides = build.fence.sides, long = sides.reduce((a, s) => a + s.len, 0);
  /** He has walked along it himself by now, and told them he is done (play/handover.js): a short look, and the card. Pages that end by themselves have the long one. */
  const LOOK = { run: 2.6, back: 1.5, feet: 46 }, brief = () => !!build.told;
  const along = (d, r) => { d = clamp(d, 0, long - 0.01); let i = 0; while (d > sides[i].len) d -= sides[i++].len; const s = sides[i]; return [s.ax + s.ux * d + s.nx * r, s.az + s.uz * d + s.nz * r]; };

  /** The end: low along the steel with the sun coming through it, then stand back. Returns false once it is over. */
  function glideShot(dt) {
    // first the machine he fenced in, driving out over the section that came down, seen from outside
    const o = build.fence.outing; if (o) {
      const dx = (o.ox - o.ix) / 14, dz = (o.oz - o.iz) / 14; let at = null; for (const [r, s] of [[12, 8], [12, -8], [7, 9], [7, -9], [4, 7], [4, -7]]) { const x = o.ox + dx * r - dz * s, z = o.oz + dz * r + dx * s; if (!at || (world.free(x, z, 1.5) && !at[2])) at = [x, z, world.free(x, z, 1.5)]; }
      wantP.set(at[0], 8, at[1]); wantL.set((o.ix + o.ox) / 2, 2, (o.iz + o.oz) / 2); if (!cut) { cut = true; p.copy(wantP); l.copy(wantL); } return 3;
    }
    glide += dt; if (brief()) return briefShot(); const T = clamp(long / 11, 12, 17), k = clamp((glide - 0.8) / T), e = k * k * (3 - 2 * k), d = long * (1 - e), [x, z] = along(d + 3, 6.4 - 1.4 * sin(e * 3.14)), [lx, lz] = along(d - 15, 0.4);
    wantP.set(x, 4.8 + 1.2 * cos(e * 6.28), z); wantL.set(lx, 3.3, lz);
    if (k >= 1) { const s = sides.reduce((a, b) => (b.len > a.len ? b : a)), a = clamp((glide - 0.8 - T) / 3), m = s.len * 0.45; wantP.set(s.ax + s.nx * lerp(5, 20, a) + s.ux * 14, lerp(5, 7.5, a), s.az + s.nz * lerp(5, 20, a) + s.uz * 14); wantL.set(s.ax + s.ux * m, 2.6, s.az + s.uz * m); return 1.1; }
    return 2;
  }
  /** The last of the longest side, a slow walk's worth of it, and a step back to see it all. */
  function briefShot() {
    const s = sides.reduce((a, b) => (b.len > a.len ? b : a)), k = clamp(glide / LOOK.run), e = k * k * (3 - 2 * k), a = clamp((glide - LOOK.run) / LOOK.back), run = min(LOOK.feet, s.len * 0.6), d = s.len / 2 + run * (0.5 - e), r = lerp(7, 20, a * a * (3 - 2 * a)), look = d - 15 * (1 - a);
    wantP.set(s.ax + s.ux * d + s.nx * r, lerp(4.8, 7.5, a), s.az + s.uz * d + s.nz * r); wantL.set(s.ax + s.ux * look + s.nx * 0.4, lerp(3.3, 2.6, a), s.az + s.uz * look + s.nz * 0.4);
    if (!leapt) { leapt = true; if (p.distanceTo(wantP) > 45) { p.copy(wantP); l.copy(wantL); } } return 3;      // he stands at the front door: there at once, not through the house
  }
  function passShot() {
    const P = build.pass, st = me.state, c = P.cam?.() || { dist: 14, height: 7, yaw: 0, look: null, k: 2 }, L = P.lane, h = L ? Math.atan2(-L.ux, -L.uz) : st.heading;
    if (c.pos) wantP.set(c.pos.x, c.pos.y, c.pos.z);
    else { const [x, z] = fwd(h + c.yaw), o = c.look || st, bx = c.look ? lerp(st.x, o.x, 0.55) : o.x, bz = c.look ? lerp(st.z, o.z, 0.55) : o.z; wantP.set(bx - x * c.dist, c.height, bz - z * c.dist); }
    if (c.look) wantL.set(c.look.x, c.look.y, c.look.z); else { const [x, z] = fwd(h), s = L ? L.inR * 1.6 : 0; wantL.set(st.x + x * 7 - (L ? L.rx * s : 0), 2.4, st.z + z * 7 - (L ? L.rz * s : 0)); }
    return c.k;
  }
  function update(dt, look, { pass, finish, aim = null }) {
    const hold = pass || finish; t += dt;
    if (look.x || look.y) idle = 0; else idle += dt;
    if (!hold) {
      if (held) { held = false; back = 1; p0.copy(cam.position); q0.copy(cam.quaternion); cam.getWorldDirection(dir); view.yaw = aim ?? Math.atan2(-dir.x, -dir.z); view.snap(); }
      view.update(dt, me, look); fov = cam.fov;
      if (back > 0) { back = max(0, back - dt / 1.0); const k = back * back * (3 - 2 * back); p.copy(cam.position); cam.position.lerpVectors(p, p0, k); cam.quaternion.slerp(q0, k); }
      return;
    }
    if (!held) { held = true; yaw = pitch = 0; reach = 1; p.copy(cam.position); p.y -= riseAt(p.x, p.z); cam.getWorldDirection(dir); l.copy(p).addScaledVector(dir, 14); if (finish) glide = 0; }
    const k = finish ? glideShot(dt) : passShot();
    yaw = clamp(yaw - look.x, -2.4, 2.4); pitch = clamp(pitch + look.y, -0.6, 0.5); if (idle > 1.1) { const e = exp(-dt * 1.8); yaw *= e; pitch *= e; }
    p.lerp(wantP, 1 - exp(-k * dt)); l.lerp(wantL, 1 - exp(-k * 1.35 * dt));
    // the mouse leans the shot round what it looks at
    eye.copy(p).sub(l); const r = hypot(eye.x, eye.z), a = Math.atan2(eye.x, eye.z) + yaw, up = clamp(Math.atan2(eye.y, r) - pitch, -0.12, 1.35), R = eye.length(); eye.set(l.x + sin(a) * cos(up) * R, max(1.2, l.y + sin(up) * R), l.z + cos(a) * cos(up) * R);
    // under the leaves, not in them: him and the machine can be anywhere in the yard
    const up3 = riseAt(l.x, l.z), ly = l.y + up3; let low = 0; for (const f of [0, 0.3, 0.55]) low = max(low, view.leaves(lerp(eye.x, l.x, f), lerp(eye.y, l.y, f) + up3, lerp(eye.z, l.z, f)) / (1 - f)); duck = lerp(duck, low, 1 - exp(-dt * (low > duck ? 9 : 2.5))); eye.y = max(min(eye.y, 2.6), eye.y - duck);
    // over people's heads at the end, not through them
    if (finish) { let up2 = 0; for (const q of folk()) { const d = hypot(q.x - eye.x, q.z - eye.z); if (d < 6) up2 = max(up2, 9.2 - max(0, d - 4) * 2); } over = lerp(over, up2, 1 - exp(-dt * (up2 > over ? 4 : 1.6))); eye.y = max(eye.y, over); }
    // and stops short of anything solid
    if (up3 || riseAt(eye.x, eye.z)) { eye.y = max(eye.y + up3, riseAt(eye.x, eye.z) + 1.2); L3.set(l.x, ly, l.z); } else L3.copy(l);      // on a hill the whole shot goes up with what it looks at
    const hit = world.ray(l.x, max(2.5 + up3, ly), l.z, eye.x, eye.y, eye.z, 0.6, (s) => s.tag === 'auger' || s.tag === 'yardfence' || s.tag === 'truck' || s.tag === 'deck'); reach = hit < reach ? lerp(reach, hit, 1 - exp(-dt * 20)) : lerp(reach, hit, 1 - exp(-dt * 3)); if (reach < 0.995) eye.lerpVectors(L3, eye, max(0.25, reach));
    kick = max(kick * exp(-9 * dt), finish ? 0 : build.kickNow); const s = kick * 0.16, w = t * 47;
    cam.position.copy(eye); cam.position.x += sin(w) * s; cam.position.y += sin(w * 1.37 + 1) * s; cam.up.set(0, 1, 0); cam.lookAt(l.x, ly + sin(w * 1.1) * s * 0.5, l.z); me.person.mesh.visible = true;
    fov += ((cam.aspect < 0.9 ? 66 : 53) - fov) * (1 - exp(-dt * 3)); if (Math.abs(cam.fov - fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  return { update, get glided() { if (brief()) return glide > LOOK.run + LOOK.back + 0.4; const T = clamp(long / 11, 12, 17); return glide > T + 4; }, get gliding() { return glide >= 0; } };
}

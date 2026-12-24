// play/winch.js: a truck that left the road in the hills gets winched back onto it, trailer and all. Nothing breaks and nobody has to sit in it.
//   const W = makeWinch({ scene, truck, me, world, place, say })     W.can() he stands beside a truck that needs it     W.pull() starts it     W.step(dt)     W.choice() for play/pick.js
import * as THREE from 'three';
import { emit } from '../shared/bus.js';
const { hypot, sin, cos, abs, min, atan2 } = Math, wrap = (a) => atan2(sin(a), cos(a));
/** THE DIALS. off: feet from the middle of the road that count as off it. steep: a hill, not a field. speed: feet a second. done: this near the middle of the road it stops. */
export const WINCH = { off: 19, steep: 0.05, speed: 6, done: 5, reach: 7 };

export function makeWinch({ scene, truck, me, world, place, say = () => {} }) {
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 5), new THREE.MeshBasicMaterial({ color: '#1b1d1f' })), A = new THREE.Vector3(), B = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0); line.visible = false; scene.add(line);
  let on = false, t = 0, clank = 0, late = 0, best = 1e9; const nose = () => truck.at(0, -(truck.spec.hz || 10));
  const steep = (x, z) => hypot(place.grade(x, z, 0), place.grade(x, z, Math.PI / 2)), off = () => { const s = truck.state; return place.road(s.x, s.z) > WINCH.off && abs(s.speed) < 0.6 && steep(s.x, s.z) > WINCH.steep; };
  /** Which way the nearest road is, and how far. */
  const toRoad = (x, z) => { const e = 2, d = place.road(x, z), gx = place.road(x + e, z) - place.road(x - e, z), gz = place.road(x, z + e) - place.road(x, z - e), l = hypot(gx, gz) || 1; return { d, x: -gx / l, z: -gz / l }; };
  const W = {
    get on() { return on; }, can() { if (on || me.on || truck.taken || !off()) return false; const n = nose(), s = me.state; return hypot(n.x - s.x, n.z - s.z) < WINCH.reach; },
    pull() { if (on || !off()) return; on = true; t = late = 0; best = 1e9; say('Winching it back to the road. Stand clear', 4); emit('clang', { who: 'truck', what: 'hitch', x: truck.state.x, y: 2, z: truck.state.z, q: 0.5 }); },
    choice() { if (!W.can()) return null; const n = nose(); return { key: 'winch', x: n.x, z: n.z, y: 3, r: 2, w: 0, say: 'Winch the truck back to the road' }; },
    step(dt) {
      if (!on) return; const s = truck.state, r = toRoad(s.x, s.z); t += dt; if (r.d < best - 0.2) { best = r.d; late = 0; } else late += dt;
      if (me.on === truck || truck.taken || r.d < WINCH.done || late > 6) { on = false; s.speed = 0; s.park = true; line.visible = false; if (r.d < WINCH.done + 9 && !truck.taken) say('Back on the road', 2.5); return; }
      const v = min(WINCH.speed, t * 3), fwd = -sin(s.heading) * r.x - cos(s.heading) * r.z, face = atan2(-r.x, -r.z) + (fwd < -0.2 ? Math.PI : 0), h = s.heading + wrap(face - s.heading) * min(1, dt * 0.35), p = world.slide(s.x + r.x * v * dt, s.z + r.z * v * dt, 3.4, (o) => o === truck.solid || o.light || o.tow || o.tag === 'fence');
      truck.follow(dt, p.x, p.z, h, v * fwd, 0, false, 0, true); s.park = true;
      if ((clank -= dt) < 0) { clank = 0.8; emit('clang', { who: 'truck', what: 'hitch', x: s.x, y: 2, z: s.z, q: 0.15 }); }
      const back = fwd < -0.2, n = back ? truck.at(0, truck.spec.hz || 10) : nose(), q = { x: s.x + r.x * r.d, z: s.z + r.z * r.d }; A.set(n.x, place.y(n.x, n.z) + 2, n.z); B.set(q.x, place.y(q.x, q.z) + 0.6, q.z); const l = A.distanceTo(B); line.visible = l > 1; line.position.copy(A).lerp(B, 0.5); line.scale.y = l; line.quaternion.setFromUnitVectors(UP, B.sub(A).normalize());
    },
    dispose() { line.removeFromParent(); },
  };
  return W;
}

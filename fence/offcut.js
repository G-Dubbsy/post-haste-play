// fence/offcut.js: the end that is cut off the top rail falls to the ground (fence/view.js). Nothing is sent and nothing is counted: every page sees for itself that a rail that was too long no longer is.
//
//   const O = makeOffcuts({ root, std, look, r })     std: the fence view's own material maker. look: the material of the rail. r: how thick the rail is, middle to edge
//   O.see(run, a, b)     every picture while the last rail is still too long: the piece past the end post, from the cut (a) to its free end (b)
//   O.fell(run)          every picture when it is not. The first time after a see() the piece drops
//   O.forget(run)        the rail is not up: whatever was seen of it does not count
//   O.update(dt)
import * as THREE from 'three';

const { sin, cos, exp, min, max, abs, PI, atan2, asin } = Math, V3 = THREE.Vector3, UP = new V3(0, 1, 0);
/** secs: how long it falls. lie: seconds it stays. fade: seconds it takes to go. n: this many at once, the oldest makes room. */
export const OFFCUT = { secs: 0.4, lie: 6, fade: 1, n: 4 };

export function makeOffcuts({ root, std, look, r }) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true), seen = new Map(), Q = new THREE.Quaternion(), Y = new THREE.Quaternion(), D = new V3(); let next = 0;
  // made with the fence and out of sight, so their shader is ready before the first one falls
  const all = Array.from({ length: OFFCUT.n }, () => { const m = new THREE.Mesh(geo, std({ color: look.color.clone(), metalness: look.metalness, roughness: look.roughness, envMapIntensity: look.envMapIntensity, transparent: true, side: THREE.DoubleSide })); m.name = 'offcut'; m.castShadow = true; m.visible = false; m.frustumCulled = false; root.add(m); return { m, t: -1, L: 0, x: 0, y: 0, z: 0, yaw: 0, tip: 0 }; });
  function place(o) {
    const k = min(1, o.t / OFFCUT.secs), land = o.t - OFFCUT.secs, hop = land > 0 ? abs(sin(land * 11)) * exp(-land * 7) : 0, slide = min(1, o.t / 0.75), out = slide * (2 - slide);
    const tip = land > 0 ? o.tip * (1 - min(1, land * 5)) + 0.62 * exp(-land * 5) * cos(land * 11) * min(1, land * 5) * 0.3 : o.tip + (0.62 - o.tip) * sin(k * PI / 2), low = r + abs(sin(tip)) * o.L / 2, y = max(low, land > 0 ? low + 0.16 * hop : o.y + (r + abs(sin(0.62)) * o.L / 2 - o.y) * k * k);
    o.m.position.set(o.x + o.ox * out, y, o.z + o.oz * out); D.set(cos(o.yaw + 0.7 * out) * cos(tip), -sin(tip), sin(o.yaw + 0.7 * out) * cos(tip)); Q.setFromUnitVectors(UP, D); o.m.quaternion.copy(Q.multiply(Y.setFromAxisAngle(UP, out * 5))); o.m.scale.set(r, o.L, r);
    const left = OFFCUT.secs + OFFCUT.lie + OFFCUT.fade - o.t; o.m.material.opacity = min(1, max(0, left / OFFCUT.fade)); o.m.castShadow = left > OFFCUT.fade * 0.5; if (left <= 0) { o.t = -1; o.m.visible = false; }
  }
  return {
    all,
    see(run, a, b) { let s = seen.get(run); if (!s) seen.set(run, s = { a: new V3(), b: new V3(), on: false }); s.a.copy(a); s.b.copy(b); s.on = true; },
    forget(run) { const s = seen.get(run); if (s) s.on = false; },
    fell(run) {
      const s = seen.get(run); if (!s?.on) return; s.on = false; const o = all[next]; next = (next + 1) % all.length; D.subVectors(s.b, s.a); o.L = D.length(); if (o.L < 0.05) return; D.multiplyScalar(1 / o.L); o.tip = asin(max(-1, min(1, -D.y))); o.yaw = atan2(D.z, D.x); o.x = (s.a.x + s.b.x) / 2; o.y = (s.a.y + s.b.y) / 2; o.z = (s.a.z + s.b.z) / 2;
      o.ox = D.x * 0.35 - D.z * 0.12; o.oz = D.z * 0.35 + D.x * 0.12; o.t = 0; o.m.visible = true; place(o);
    },
    update(dt) { for (const o of all) if (o.t >= 0) { o.t += dt; place(o); } },
  };
}

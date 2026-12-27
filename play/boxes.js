// play/boxes.js: ?boxes=1. Every hitbox near him as a thin outline, on its foot, at its top and up its corners. Only loaded when the address asks for it (play/main.js).
//   const B = makeBoxes({ scene, world, me, y });  B.draw()  once a frame     B.at(x, z, r)  round that place instead of round him, r feet     B.count   how many are drawn
// Orange: always there. Blue: comes and goes in the yard (play/loosebox.js), machines and cars. Green: he can climb onto it. Grey: only the camera stops there.
import * as THREE from 'three';
const { sin, cos, abs, max, min, ceil, PI } = Math, NEAR = 130, OUT = 0.05, MOST = 60000;
const COL = { fixed: [1, 0.42, 0.05], loose: [0.1, 0.62, 1], up: [0.25, 0.95, 0.35], cam: [0.6, 0.6, 0.6] }, MOVES = /^(yard|traffic|delivery|truck|trailer|auger|loader|ex$|lift|gear)/;
export function makeBoxes({ scene, world, me, y = () => 0 }) {
  const g = new THREE.BufferGeometry(), P = new Float32Array(MOST * 3), C = new Float32Array(MOST * 3), pa = new THREE.BufferAttribute(P, 3), ca = new THREE.BufferAttribute(C, 3); g.setAttribute('position', pa); g.setAttribute('color', ca);
  const line2 = (o) => { const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, ...o })); m.frustumCulled = false; m.renderOrder = 50; m.name = 'boxes'; scene.add(m); return m; };
  line2({ opacity: 1 }); line2({ depthTest: false, opacity: 0.16 }); let where = null, near = NEAR;      // bright where you can see it, faint behind something
  const B = {
    count: 0, at(x, z, r = NEAR) { where = x === undefined ? null : [x, z]; near = r; },
    draw() {
      let n = 0; const [px, pz] = where || [me.state.x, me.state.z]; B.count = 0;
      const line = (a, b, c) => { if (n + 2 > MOST) return; for (const q of [a, b]) { P.set(q, n * 3); C.set(c, n * 3); n++; } };
      for (const s of world.all()) {
        if (s.off || (s.top ?? 9) < 0.6 || abs(s.x - px) > near || abs(s.z - pz) > near) continue; B.count++; const c = s.cam ? COL.cam : s.up ? COL.up : MOVES.test(s.tag || '') && !/^yard(fence|gate|old)/.test(s.tag) ? COL.loose : COL.fixed, R = [], cs = cos(s.rot || 0), sn = sin(s.rot || 0);
        if (s.r != null) { const k = max(8, min(28, ceil(s.r * 5))); for (let i = 0; i < k; i++) R.push([s.x + cos(i / k * 2 * PI) * s.r, s.z + sin(i / k * 2 * PI) * s.r]); }
        else for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) R.push([s.x + u * (s.hx + OUT) * cs + v * (s.hz + OUT) * sn, s.z - u * (s.hx + OUT) * sn + v * (s.hz + OUT) * cs]);
        const y0 = y(s.x, s.z), lo = y0 + (s.low ?? 0.08), hi = y0 + min(s.top ?? 9, 30), up = s.r != null ? ceil(R.length / 4) : 1; R.forEach((a, i) => { const b = R[(i + 1) % R.length]; line([a[0], lo, a[1]], [b[0], lo, b[1]], c); line([a[0], hi, a[1]], [b[0], hi, b[1]], c); if (i % up === 0) line([a[0], lo, a[1]], [a[0], hi, a[1]], c); });
      }
      g.setDrawRange(0, n); pa.needsUpdate = ca.needsUpdate = true;
    },
  };
  return B;
}

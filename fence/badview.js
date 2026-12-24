// fence/badview.js: a strip of orange ribbon on every bad tie, ring, clip, nail and screw (fence/bad.js), the way a site walk marks what has to be done again. Reads, never changes the game.
//
//   const V = makeBadView({ root, fence });   V.update(dt)   every frame   V.count   how many hang there now
import * as THREE from 'three';
import { badOnes } from './bad.js';

const MOST = 160;
export function makeBadView({ root, fence: f }) {
  const strip = new THREE.PlaneGeometry(0.11, 0.62, 1, 5); strip.translate(0, -0.31, 0); { const p = strip.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, Math.sin(y * 9) * 0.03); } strip.computeVertexNormals(); }
  const m = new THREE.InstancedMesh(strip, new THREE.MeshStandardMaterial({ color: '#ff6a13', emissive: '#ff4d00', emissiveIntensity: 0.25, roughness: 0.6, side: THREE.DoubleSide }), MOST * 2); m.name = 'bad ones'; m.count = 0; m.frustumCulled = false; m.castShadow = false; root.add(m);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), A = new THREE.Vector3(), S = new THREE.Vector3(); let t = 0, next = 0, L = [];
  const V = {
    get count() { return L.length; },
    update(dt) {
      t += dt; if (t >= next) { next = t + 0.25; L = f.sides.flatMap((sd) => badOnes(f, sd)); if (L.length > MOST) L.length = MOST; } let n = 0;
      for (const o of L) { const sd = o.side, yaw = Math.atan2(sd.nx, sd.nz), low = o.y < 0.8, sw = Math.sin(t * 2.1 + o.x * 3 + o.z) * 0.16; for (const s of [-1, 1]) { E.set(sw * 0.5, yaw, s * 0.2 + sw, 'YXZ'); m.setMatrixAt(n++, M.compose(A.set(o.x + sd.nx * 0.16 * s, low ? 0.75 : o.y, o.z + sd.nz * 0.16 * s), Q.setFromEuler(E), S.set(1, 1, 1))); } }
      m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = n > 0;
    },
  };
  return V;
}

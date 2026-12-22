// mayhem/spill.js: what falls out of a garbage bin. Bags, cans, boxes and a banana peel, all one draw. Both computers make their own from the same 'spill' event.
import * as THREE from 'three';
import { on } from '../shared/bus.js';
import { stream } from '../gen/rand.js';

const { sin, cos, max, min, PI } = Math, MOST = 90, EACH = 10;
const KINDS = [['#23262a', 0.62, 0.5, 0.55], ['#e9e6dc', 0.5, 0.4, 0.45], ['#b98a57', 0.6, 0.35, 0.5], ['#c23b2e', 0.17, 0.3, 0.17], ['#3f7fb5', 0.17, 0.3, 0.17], ['#e8c93a', 0.34, 0.09, 0.12], ['#7d9a4a', 0.2, 0.18, 0.2], ['#d9dde0', 0.4, 0.03, 0.55]];
export function makeSpill({ scene, y = () => 0, seed = 1 }) {
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), MOST), bits = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(); let next = 0, live = 0;
  mesh.count = 0; mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
  on('spill', (d) => {
    const R = stream(seed, `spill/${Math.round(d.x)}/${Math.round(d.z)}`); for (let i = 0; i < EACH; i++) { const k = KINDS[i < 3 ? i : R.int(0, KINDS.length - 1)], a = (d.h || 0) + R.range(-0.9, 0.9), v = R.range(3, 11), n = next++ % MOST; bits[n] = { x: d.x + sin(a) * 0.8, y: d.y + R.range(0.2, 1), z: d.z + cos(a) * 0.8, vx: sin(a) * v, vy: R.range(3, 9), vz: cos(a) * v, rx: R.range(0, 6), ry: R.range(0, 6), sx: R.range(-9, 9), sy: R.range(-6, 6), s: k, on: true }; mesh.setColorAt(n, C.set(k[0])); }
    mesh.count = min(MOST, next); mesh.visible = true; mesh.instanceColor.needsUpdate = true; live = 1;
  });
  return { mesh, get n() { return mesh.count; }, update(dt) {
    if (!live) return; dt = min(dt, 0.05); live = 0; for (let i = 0; i < mesh.count; i++) {
      const b = bits[i]; if (!b.on) continue; live = 1; b.vy -= 32.2 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.sx * dt; b.ry += b.sy * dt; const g = y(b.x, b.z) + b.s[2] * 0.8; if (b.y < g) { b.y = g; b.vy = b.vy < -4 ? b.vy * -0.35 : 0; const k = Math.exp(-dt * 6); b.vx *= k; b.vz *= k; b.sx *= k; b.sy *= k; b.rx += (Math.round(b.rx / PI) * PI - b.rx) * min(1, dt * 9); if (!b.vy && max(Math.abs(b.vx), Math.abs(b.vz)) < 0.1) { b.on = false; b.rx = 0; } }
      mesh.setMatrixAt(i, M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.rx, b.ry, 0)), S.set(b.s[1], b.s[2], b.s[3]))); } mesh.instanceMatrix.needsUpdate = true;
  } };
}

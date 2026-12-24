// play/readyview.js: what the concrete truck looks like: a cab, a drum that turns, a chute at the back that swings to the wheelbarrow or the hole. Drawn in code, like
// the delivery truck (mayhem/troubles-view.js). Nose toward -z, 27 ft long, 8.2 wide (MIXER in play/ready.js). It is built the first time one is ordered.
//   const V = makeReadyView({ scene, ready, y })      V.draw(dt)      V.dispose()
import * as THREE from 'three';

const { PI, sin, cos, hypot, min, max, atan2 } = Math, GRAY = '#8d8b84';
function build() {
  const g = new THREE.Group(), mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.1, ...o }), box = (w, h, d, x, y, z, m, to = g, cast = true) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.castShadow = cast; to.add(q); return q; };
  const paint = mat('#e9e4d6', { roughness: 0.4 }), band = mat('#d8622a', { roughness: 0.45 }), dark = mat('#1d1f22'), glass = mat('#1c2a33', { roughness: 0.15, metalness: 0.4 }), steel = mat('#8c9297', { metalness: 0.5 }), head = mat('#f6f1d6', { emissive: '#f6f1d6', emissiveIntensity: 0.5 }), tail = mat('#a01818', { emissive: '#ff2a1a', emissiveIntensity: 0.3 }), mud = mat(GRAY, { roughness: 0.95 });
  box(3, 0.9, 25, 0, 2.4, 0.6, dark, g, false); box(7.6, 5.2, 5.4, 0, 5.4, -9.4, paint); box(7.64, 0.7, 5.44, 0, 4.4, -9.4, band, g, false); box(6.9, 2.1, 0.1, 0, 6.6, -12.13, glass, g, false); for (const s of [-1, 1]) { box(0.1, 1.9, 2.8, s * 3.82, 6.6, -9.8, glass, g, false); box(1.2, 0.12, 0.9, s * 4.4, 6.6, -11.6, dark, g, false); }
  box(7.8, 0.8, 0.6, 0, 2.2, -12.9, steel, g, false); box(5, 1.1, 0.1, 0, 4, -12.14, dark, g, false); for (const s of [-1, 1]) { box(1.1, 0.6, 0.1, s * 3, 3.4, -12.16, head, g, false); box(0.8, 0.8, 0.1, s * 3.4, 3.3, 13.1, tail, g, false); box(1.5, 0.3, 15.4, s * 3.3, 4.1, 3.6, band, g, false); }
  box(1.2, 5.2, 0.8, -1.7, 5.4, -5.6, steel); box(1.2, 5.2, 0.8, 1.7, 5.4, -5.6, steel); for (const s of [-1, 1]) { const q = box(0.7, 7.6, 0.7, s * 2.4, 6.4, 8.6, steel); q.rotation.x = -0.08; }
  // the drum: fat in the middle, up at the back, two bands round it so that it can be seen turning
  const lay = new THREE.Group(), drum = new THREE.Group(); lay.position.set(0, 7.7, 1.4); lay.rotation.x = -0.2; lay.add(drum); g.add(lay); const prof = [[0.2, -7.2], [2.4, -7.1], [3.4, -3.8], [3.9, -0.6], [3.7, 2], [2.5, 6], [1.6, 8.6], [1.45, 8.7]].map(([r, z]) => new THREE.Vector2(r, z)), body = new THREE.Mesh(new THREE.LatheGeometry(prof, 22).rotateX(PI / 2), paint); body.material.side = THREE.DoubleSide; body.castShadow = body.receiveShadow = true; drum.add(body);
  const at = (z) => { for (let i = 1; i < prof.length; i++) if (z <= prof[i].y) { const a = prof[i - 1], b = prof[i], k = (z - a.y) / (b.y - a.y); return a.x + (b.x - a.x) * k; } return 1.5; };
  for (const s of [0, PI]) { const pts = Array.from({ length: 26 }, (_, i) => { const z = -6 + i / 25 * 13.4, a = s + i / 25 * PI * 2, r = at(z) + 0.02; return new THREE.Vector3(cos(a) * r, sin(a) * r, z); }), q = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.24, 5), band); drum.add(q); }
  // the hopper and the chute under it
  box(3.4, 0.25, 2.4, 0, 9.9, 11.6, steel); const hop = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.7, 2.2, 10, 1, true), steel); hop.material.side = THREE.DoubleSide; hop.position.set(0, 7.9, 12.1); hop.castShadow = true; g.add(hop);
  const chute = new THREE.Group(); chute.position.set(0, 6.6, 12.6); g.add(chute); const half = new THREE.CylinderGeometry(0.62, 0.62, 1, 10, 1, true, PI / 2, PI).rotateX(PI / 2).translate(0, 0, 0.5), trough = new THREE.Mesh(half, steel), run = new THREE.Mesh(half, mud); trough.castShadow = true; run.scale.set(0.8, 0.5, 1); run.position.y = -0.24; const tilt = new THREE.Group(); tilt.add(trough, run); chute.add(tilt);
  const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.2, 1, 7), mud); drop.visible = false; g.add(drop);
  const tyre = new THREE.CylinderGeometry(1.75, 1.75, 1, 16).rotateZ(PI / 2), hub = new THREE.CylinderGeometry(0.8, 0.8, 1.04, 10).rotateZ(PI / 2), wheels = []; for (const [z, w] of [[-9.4, 1.1], [5.2, 2], [9.2, 2]]) for (const s of [-1, 1]) { const q = new THREE.Group(), a = new THREE.Mesh(tyre, dark), b = new THREE.Mesh(hub, steel); a.scale.x = b.scale.x = w; a.castShadow = true; for (let i = 0; i < 5; i++) { const n = new THREE.Mesh(new THREE.BoxGeometry(w * 1.08, 0.24, 0.24), dark); n.position.set(0, cos(i / 5 * PI * 2) * 0.5, sin(i / 5 * PI * 2) * 0.5); q.add(n); } q.add(a, b); q.position.set(s * (w > 1.5 ? 3 : 3.35), 1.75, z); g.add(q); wheels.push(q); }
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#e9e4d6'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#2c3238'; x.font = 'italic 800 34px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CONCRETE', 128, 34); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const sign = mat('#ffffff', { map: tex }); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), sign); p.position.set(s * 3.84, 3.45, -9.2); p.rotation.y = s * PI / 2; g.add(p); }
  return { g, drum, chute, tilt, trough, run, drop, wheels, tex };
}

export function makeReadyView({ scene, ready, y = () => 0 }) {
  let M = null, turn = PI, len = 5, wx = 0, wz = 0;
  return {
    get obj() { return M?.g || null; },
    draw(dt) {
      const S = ready.state, show = S.mode === 'come' || S.mode === 'wait' || S.mode === 'go'; if (!show) { if (M) M.g.visible = false; return; } if (!M) { M = build(); M.g.name = 'concrete truck'; scene.add(M.g); }
      const g = M.g; if (!g.visible) { wx = S.x; wz = S.z; } g.visible = true; g.position.set(S.x, y(S.x, S.z), S.z); g.rotation.y = S.h; const go = hypot(S.x - wx, S.z - wz); wx = S.x; wz = S.z; for (const w of M.wheels) w.rotation.x -= (S.back ? -1 : 1) * min(go, 3) / 1.75; M.drum.rotation.z += dt * (S.pour > 0 ? 2.6 : 0.8);
      // the chute: to where it pours, or folded to the side while it drives. Nothing reaches further than its three lengths
      let a = S.mode === 'wait' ? 0 : 1.35, l = S.mode === 'wait' ? 6 : 4.2; if (S.aim) { const dx = S.aim[0] - S.x, dz = S.aim[1] - S.z, c = cos(S.h), n = sin(S.h), lx = dx * c - dz * n, lz = dx * n + dz * c - 12.6; a = atan2(lx, lz); l = max(3, min(22, hypot(lx, lz))); }
      const k = 1 - Math.exp(-dt * 5); turn += (max(-1.9, min(1.9, a)) - turn) * k; len += (l - len) * k; const fall = min(3.4, len * 0.45), long = hypot(len, fall); M.chute.rotation.y = turn; M.tilt.rotation.x = atan2(fall, len); M.trough.scale.z = long; M.run.scale.z = long * 0.98; M.run.visible = S.pour > 0;
      M.drop.visible = S.pour > 0 && Math.abs(len - l) < 1.5; if (M.drop.visible) { const h = 6.6 - fall; M.drop.scale.y = h - 1.4; M.drop.position.set(sin(turn) * len, 1.4 + (h - 1.4) / 2, 12.6 + cos(turn) * len); }
    },
    dispose() { if (!M) return; M.g.removeFromParent(); M.tex.dispose(); M.g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); M = null; },
  };
}

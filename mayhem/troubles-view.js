// mayhem/troubles-view.js — draws the M3 yard troubles (groundhogs, sprinklers + live water spray + spreading mud +
// red valve tap, dog glove/stick, and the Canada goose). Reads mayhem/troubles.js state, never changes it.
import { whenKit, whole, bits, spot } from '../shared/kit.js';
import { unseen } from './goose.js';
import { NAMES as TRUCK_NAMES } from './delivery.js';
import * as THREE from 'three';
import { Shape, ring, hoop, at } from '../actors/shape.js';
import { mats } from '../actors/mats.js';
import { on } from '../shared/bus.js';

const { sin, cos, abs, max, min, hypot, PI } = Math;

function buildGroundhog() {
  const S = new Shape(), FUR = '#6d4c33', BELLY = '#a6825c', DARK = '#231812';
  // Chubby upright woodchuck body
  S.loft([[0, 0.36], [0.35, 0.44], [0.78, 0.38], [1.05, 0.28], [1.22, 0.08]].map(([y, r]) => ring(0, y, 0, r, r * 0.92)), 14, (i) => i < 2 ? FUR : FUR);
  S.ball(0.28, 0, 0.46, -0.22, BELLY, { scale: [0.85, 1.1, 0.55] });
  S.ball(0.28, 0, 1.08, -0.05, FUR, { scale: [1.05, 0.95, 1.1] });
  S.ball(0.11, 0, 1.04, -0.32, BELLY, { scale: [1.1, 0.85, 0.9] });
  S.ball(0.055, 0, 1.08, -0.39, DARK);
  S.box(0.08, 0.09, 0.03, 0, 0.94, -0.37, '#f5f1e6', { r: 0.01 });       // tiny buck teeth
  for (const k of [-1, 1]) {
    S.ball(0.075, k * 0.23, 1.24, -0.02, '#4f3522');                      // round ears
    S.ball(0.04, k * 0.12, 1.15, -0.28, '#14100d');                       // eyes
    S.bar([k * 0.26, 0.72, -0.14], [k * 0.16, 0.62, -0.4], 0.075, '#4f3522', 6); // little front paws
  }
  const m = new THREE.Mesh(S.geometry(), mats.cloth); m.castShadow = true; m.receiveShadow = true; return m;
}

function buildMound() {
  const S = new Shape();
  S.loft([[0, 1.45], [0.22, 1.18], [0.46, 0.78], [0.5, 0.56], [0.1, 0.46]].map(([y, r]) => ring(0, y, 0, r)), 14, (i) => i > 3 ? '#1e140c' : '#6c4b2e');
  const m = new THREE.Mesh(S.geometry(), mats.cloth); m.receiveShadow = true; m.castShadow = true; return m;
}

function buildSprinkler() {
  const g = new THREE.Group();
  const baseS = new Shape();
  baseS.box(1.1, 0.1, 0.9, 0, 0.05, 0, '#2d7a47', { r: 0.02 });
  baseS.bar([0, 0.1, 0], [0, 0.55, 0], 0.08, '#c8a23e', 8);
  const base = new THREE.Mesh(baseS.geometry(), mats.cloth); base.castShadow = true; g.add(base);
  const headS = new Shape();
  headS.bar([-0.55, 0.58, 0], [0.55, 0.58, 0], 0.05, '#d8b44c', 8);
  headS.box(0.18, 0.14, 0.18, 0, 0.58, 0, '#2d7a47', { r: 0.02 });
  const head = new THREE.Mesh(headS.geometry(), mats.cloth); head.castShadow = true; g.add(head);
  whenKit(() => { const a = whole('sprinkler', { not: ['arm'] }), b = bits('sprinkler', ['arm']); if (a && b) { base.geometry = a; head.geometry = b; head.position.y = spot('sprinkler', 'arm')[1]; } });
  // Arcing water spray jets (sleek stretched translucent droplets)
  const N = 48, dropGeo = new THREE.SphereGeometry(0.052, 6, 4);
  const dropMat = new THREE.MeshBasicMaterial({ color: '#cbeeff', transparent: true, opacity: 0.68 });
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, N);
  drops.frustumCulled = false; g.add(drops);
  return { g, head, drops, N };
}

function buildTap() {
  const g = new THREE.Group(), S = new Shape();
  S.bar([0, 0, 0], [0, 2.55, 0], 0.095, '#869199', 8);                    // standpipe
  S.bar([0, 2.22, 0], [0, 2.22, 0.5], 0.08, '#d4ad42', 8);                // brass spigot
  S.bar([0, 2.22, 0.5], [0, 1.96, 0.58], 0.065, '#d4ad42', 8);
  const body = new THREE.Mesh(S.geometry(), mats.cloth); body.castShadow = true; g.add(body);
  // Bright red shutoff wheel
  const wS = new Shape();
  wS.add(new THREE.TorusGeometry(0.35, 0.058, 7, 16), '#e02d22', at(0, 0, 0, PI / 2));
  wS.bar([-0.34, 0, 0], [0.34, 0, 0], 0.04, '#e02d22', 6);
  wS.bar([0, 0, -0.34], [0, 0, 0.34], 0.04, '#e02d22', 6);
  const wheel = new THREE.Mesh(wS.geometry(), mats.cloth); wheel.position.set(0, 2.64, 0); wheel.castShadow = true; g.add(wheel);
  return { g, wheel };
}

function buildGlove() {
  const S = new Shape(), COL = '#d98a2b', CUFF = '#a84422';
  S.box(0.36, 0.14, 0.42, 0, 0, 0, COL, { r: 0.04 });
  S.box(0.38, 0.15, 0.18, 0, 0, 0.26, CUFF, { r: 0.03 });
  for (let i = 0; i < 4; i++) S.bar([-0.12 + i * 0.08, 0, -0.18], [-0.12 + i * 0.08, 0, -0.38], 0.045, COL, 6);
  S.bar([0.16, 0, -0.02], [0.3, 0, -0.18], 0.048, COL, 6);
  const m = new THREE.Mesh(S.geometry(), mats.cloth); m.castShadow = true; return m;
}

function buildStickMesh() {
  const S = new Shape();
  S.bar([-0.9, 0, 0], [0.9, 0.04, 0.04], 0.055, '#7a5230', 6);
  S.bar([0.15, 0.01, 0.01], [0.55, 0.2, 0.24], 0.03, '#6b4728', 5);
  const m = new THREE.Mesh(S.geometry(), mats.cloth); m.castShadow = true; return m;
}

function buildPup() {
  const g = new THREE.Group(), S = new Shape(), FUR = '#c6833c', EAR = '#8c531f', BELLY = '#eed29d';
  S.box(0.82, 0.72, 1.65, 0, 1.38, 0, FUR, { r: 0.22 });
  S.ball(0.42, 0, 1.88, -0.82, FUR);
  S.box(0.36, 0.28, 0.45, 0, 1.76, -1.18, BELLY, { r: 0.08 });
  S.ball(0.08, 0, 1.82, -1.42, '#1d1410');
  S.box(0.46, 0.18, 0.12, 0, 1.56, -0.68, '#d83a24', { r: 0.03 });        // red bandana
  for (const k of [-1, 1]) {
    S.box(0.14, 0.42, 0.28, k * 0.38, 1.76, -0.76, EAR, { rz: k * 0.22, r: 0.04 });
    S.ball(0.05, k * 0.16, 1.98, -1.16, '#14100d');
    S.bar([k * 0.28, 1.1, -0.52], [k * 0.28, 0.06, -0.52], 0.12, FUR, 6);
    S.bar([k * 0.28, 1.1, 0.56], [k * 0.28, 0.06, 0.56], 0.12, FUR, 6);
  }
  const body = new THREE.Mesh(S.geometry(), mats.cloth); body.castShadow = true; body.receiveShadow = true; g.add(body);
  const tailS = new Shape(); tailS.bar([0, 0, 0], [0, 0.55, 0.55], 0.09, EAR, 6);
  const tail = new THREE.Mesh(tailS.geometry(), mats.cloth); tail.position.set(0, 1.55, 0.78); tail.castShadow = true; g.add(tail);
  return { g, tail };
}

/** A Canada goose the size of her opinion of herself: five feet with her neck up, eight across the wings. She looks along -z. */
function buildGoose() {
  const g = new THREE.Group(), BODY = '#86705a', BACK = '#5f4d3c', CHEST = '#b09c80', WHITE = '#f6f4ec', BLK = '#17181b', FOOT = '#26272b', mesh = (S, par, shadow = true) => { const m = new THREE.Mesh(S.geometry(), mats.cloth); m.castShadow = shadow; m.receiveShadow = true; par.add(m); return m; };
  const trunk = new THREE.Group(); g.add(trunk);
  const b = new Shape();
  b.loft([[1.95, 2.02, 0.2, 0.08], [1.6, 2.0, 0.5, 0.3], [1.05, 1.98, 0.84, 0.66], [0.3, 1.96, 1.0, 0.86], [-0.45, 2.0, 0.98, 0.88], [-1.05, 2.12, 0.76, 0.74], [-1.45, 2.3, 0.4, 0.44], [-1.6, 2.4, 0.16, 0.2]].map(([z, y, rx, ry]) => hoop(0, y, z, rx, ry)), 18, (i) => [BLK, WHITE, BODY, BODY, CHEST, CHEST, CHEST][Math.min(6, i)]);
  for (let i = -2; i <= 2; i++) b.box(0.2, 0.05, 0.75, i * 0.15, 2.06, 2.0, BLK, { ry: i * 0.14, rx: 0.16, r: 0.02 });
  mesh(b, trunk);
  // folded: two feathered shells laid along her sides, tips crossed over the tail
  const folded = new THREE.Group(); trunk.add(folded); const f = new Shape();
  for (const k of [-1, 1]) { f.ball(1, k * 0.72, 2.18, 0.25, BACK, { scale: [0.36, 0.62, 1.28], rx: -0.06 }); for (let i = 0; i < 4; i++) f.box(0.07, 0.3 - i * 0.04, 1.15, k * (0.82 - i * 0.16), 2.36 - i * 0.07, 1.1 + i * 0.2, i % 2 ? '#4a3b2e' : '#3a2f26', { ry: -k * 0.28, rx: 0.06, r: 0.02 }); for (let i = 0; i < 3; i++) f.box(0.05, 0.05, 0.9, k * 1.04, 2.45 - i * 0.22, 0.2, CHEST, { ry: -k * 0.06, r: 0.01 }); }
  mesh(f, folded);
  // open: shoulder, then a hand with fingers of black feather
  const wings = [-1, 1].map((k) => {
    const w = new THREE.Group(); w.position.set(k * 0.66, 2.5, -0.3); trunk.add(w); const a = new Shape();
    a.loft([[0, 0.72, 0.14], [0.7, 0.82, 0.12], [1.5, 0.74, 0.08]].map(([x, d, t]) => ({ c: [k * x, 0, 0.2], at: (q) => [k * x, sin(q) * t, 0.2 + cos(q) * d] })), 12, () => BACK);
    for (let i = 0; i < 6; i++) a.box(0.27, 0.035, 0.85, k * (0.14 + i * 0.26), -0.04, 1.05, i % 2 ? '#6d5947' : '#554536', { ry: k * 0.05, r: 0.01 }); a.box(1.5, 0.05, 0.16, k * 0.75, 0.06, 0.72, CHEST, { r: 0.02 }); mesh(a, w);
    const h = new THREE.Group(); h.position.set(k * 1.5, 0, 0); w.add(h); const c = new Shape();
    c.loft([[0, 0.7, 0.08], [0.6, 0.6, 0.06], [1.05, 0.35, 0.04]].map(([x, d, t]) => ({ c: [k * x, 0, 0.2], at: (q) => [k * x, sin(q) * t, 0.2 + cos(q) * d] })), 12, () => '#4d3f32');
    for (let i = 0; i < 6; i++) { const q = 0.15 + i * 0.27; c.box(0.2, 0.03, 1.25 - i * 0.04, k * (0.2 + i * 0.22 + sin(q) * 0.3), -0.02, 0.95 - i * 0.12, i % 2 ? '#26211d' : '#33291f', { ry: k * q, r: 0.01 }); } mesh(c, h);
    return { w, h };
  });
  // neck: two lengths and a head, each on its own joint
  const n1 = new THREE.Group(); n1.position.set(0, 2.45, -1.28); trunk.add(n1); const s1 = new Shape(); s1.loft([[-0.15, 0.36], [0.2, 0.28], [0.95, 0.21]].map(([y, r]) => ring(0, y, 0, r)), 12, (i) => (i ? BLK : CHEST)); s1.ball(0.215, 0, 0.95, 0, BLK); mesh(s1, n1);
  const n2 = new THREE.Group(); n2.position.set(0, 0.95, 0); n1.add(n2); const s2 = new Shape(); s2.loft([[0, 0.21], [0.5, 0.18], [1.0, 0.2]].map(([y, r]) => ring(0, y, 0, r)), 12, () => BLK); mesh(s2, n2);
  const hd = new THREE.Group(); hd.position.set(0, 1.0, 0); hd.scale.setScalar(1.4); n2.add(hd); const s3 = new Shape();
  s3.ball(0.32, 0, 0.1, -0.12, BLK, { scale: [0.86, 0.9, 1.25] }); for (const k of [-1, 1]) { s3.ball(0.2, k * 0.17, 0.0, -0.04, WHITE, { scale: [0.62, 1.05, 0.95] }); s3.ball(0.075, k * 0.225, 0.2, -0.28, '#f2efe6'); s3.ball(0.05, k * 0.262, 0.2, -0.31, '#0a0a0a'); s3.box(0.07, 0.06, 0.26, k * 0.235, 0.29, -0.29, BLK, { rx: -0.5, rz: k * 0.3, r: 0.02 }); } s3.ball(0.16, 0, -0.14, -0.06, WHITE, { scale: [1.25, 0.6, 1] });
  s3.loft([[-0.38, 0.13, 0.11], [-0.62, 0.11, 0.07], [-0.86, 0.085, 0.035]].map(([z, rx, ry]) => hoop(0, 0.09, z, rx, ry)), 10, () => '#2b2c31'); mesh(s3, hd);
  const jaw = new THREE.Group(); jaw.position.set(0, 0.02, -0.34); hd.add(jaw); const s4 = new Shape(); s4.box(0.19, 0.045, 0.46, 0, -0.02, -0.23, '#2b2c31', { r: 0.02 }); s4.box(0.1, 0.035, 0.4, 0, 0.025, -0.22, '#e2476a', { r: 0.015 }); mesh(s4, jaw, false);
  const legs = [-1, 1].map((k) => { const l = new THREE.Group(); l.position.set(k * 0.4, 1.25, 0.1); g.add(l); const s = new Shape(); s.bar([0, 0, 0], [0, -1.18, 0], 0.085, FOOT, 7); for (const a of [-0.45, 0, 0.45]) s.bar([0, -1.2, 0.05], [sin(a) * 0.5, -1.22, -cos(a) * 0.5], 0.05, FOOT, 5); s.box(0.42, 0.03, 0.34, 0, -1.22, -0.22, '#3a3b40', { r: 0.01 }); mesh(s, l); return l; });
  return { g, trunk, folded, wings, n1, n2, hd, jaw, legs };
}
/** neck: 0 at ease, 1 low and pointed at you, above 1 a peck, below 0 as tall as she goes. */
function neckTo(G, n, sway) {
  const A = [[-0.5, -0.12, 0.04, 0.06], [0, -0.62, 0.78, -0.16], [1, -1.42, 0.3, 1.1], [1.5, -1.78, 0.12, 0.95]]; let i = 0; while (i < 2 && n > A[i + 1][0]) i++; const k = max(0, min(1, (n - A[i][0]) / (A[i + 1][0] - A[i][0]))), v = (j) => A[i][j] + (A[i + 1][j] - A[i][j]) * k; G.n1.rotation.set(v(1), sway, 0); G.n2.rotation.set(v(2), sway * 0.6, 0); G.hd.rotation.set(v(3), -sway * 0.8, 0);
}
/** A puddle nobody drew with a compass. */
function blob(seed) { const n = 46, p = [0, 0, 0], ix = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, r = 1 + 0.07 * sin(a * 3 + seed) + 0.055 * sin(a * 5 + seed * 2.1) + 0.035 * sin(a * 9 + seed * 0.7) - 0.1; p.push(cos(a) * r, 0, sin(a) * r); ix.push(0, 1 + (i + 1) % n, 1 + i); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix); return g; }

const ARC = 1.15, REACH = 13.5, TURN = 2.1;                                    // seconds in the air, feet, radians a second. troubles.js has the same numbers
/** A delivery truck: a cab and a box with somebody's name on it. Nose toward -z, 24.5 ft long, 8.2 wide (mayhem/delivery.js TRUCK). */
const CABS = ['#b3261e', '#1f4e8c', '#2f6b3f', '#e0a41c'];
function buildTruck(k) {
  const g = new THREE.Group(), mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.1, ...o }), box = (w, h, d, x, y, z, m, cast = true) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.castShadow = cast; g.add(q); return q; };
  const paint = mat(CABS[k % 4], { roughness: 0.4 }), white = mat('#eeeae0'), dark = mat('#1d1f22'), glass = mat('#1c2a33', { roughness: 0.15, metalness: 0.4 }), steel = mat('#8c9297', { metalness: 0.5 }), head = mat('#f6f1d6', { emissive: '#f6f1d6', emissiveIntensity: 0.5 }), tail = mat('#a01818', { emissive: '#ff2a1a', emissiveIntensity: 0.3 }), amber = mat('#d98a1c', { emissive: '#ffa51f', emissiveIntensity: 0.2 });
  box(3.0, 0.9, 22.6, 0, 2.3, 0.6, dark, false); box(8.2, 8.2, 16.6, 0, 7.5, 3.9, white); box(8.3, 0.5, 16.7, 0, 3.6, 3.9, steel, false); box(8.24, 0.7, 16.62, 0, 5.3, 3.9, paint, false); box(7.5, 7.3, 0.12, 0, 7.4, 12.22, steel, false);
  box(7.6, 4.2, 5.2, 0, 4.7, -7.6, paint); box(7.2, 2.6, 3.6, 0, 8.1, -7.0, paint); box(6.7, 2.0, 0.1, 0, 8.0, -8.82, glass, false); for (const s of [-1, 1]) box(0.1, 1.8, 2.6, s * 3.62, 8.0, -7.2, glass, false);
  box(7.4, 2.2, 2.2, 0, 3.7, -11.2, paint); box(7.8, 0.7, 0.5, 0, 2.1, -12.4, steel, false); box(5, 1.3, 0.1, 0, 3.6, -12.32, dark, false);
  for (const s of [-1, 1]) { box(1.1, 0.6, 0.1, s * 3.0, 3.9, -12.33, head, false); box(0.9, 0.9, 0.1, s * 3.5, 4.1, 12.3, tail, false); box(0.5, 0.5, 0.1, s * 3.5, 5.1, 12.3, amber, false); box(0.5, 0.5, 0.1, s * 3.55, 4.6, -12.33, amber, false); box(1.4, 0.12, 0.9, s * 4.5, 7.2, -8.6, dark, false); }
  const tyre = new THREE.CylinderGeometry(1.7, 1.7, 1, 16); tyre.rotateZ(PI / 2); const hub = new THREE.CylinderGeometry(0.8, 0.8, 1.04, 10); hub.rotateZ(PI / 2);
  for (const [x, z, w] of [[3.35, -8.5, 1.1], [-3.35, -8.5, 1.1], [3.0, 7.4, 2.1], [-3.0, 7.4, 2.1]]) { const a = new THREE.Mesh(tyre, dark), b = new THREE.Mesh(hub, steel); a.scale.x = b.scale.x = w; a.position.set(x, 1.7, z); b.position.copy(a.position); a.castShadow = true; g.add(a, b); }
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const x = cv.getContext('2d'); x.fillStyle = '#eeeae0'; x.fillRect(0, 0, 512, 96); x.fillStyle = CABS[k % 4]; x.font = 'italic 800 52px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const name = TRUCK_NAMES[k % TRUCK_NAMES.length]; x.save(); x.translate(256, 50); x.scale(Math.min(1, 480 / x.measureText(name).width), 1); x.fillText(name, 0, 0); x.restore();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const plate = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 2.4), plate); p.position.set(s * 4.12, 8.6, 3.9); p.rotation.y = s * PI / 2; g.add(p); }
  g.visible = false; return { g, lamps: [head, tail, amber] };
}

export function makeTroublesView(M, { scene, dust = null } = {}) {
  const { W } = M, gy = W.gy, F = M.folk, root = new THREE.Group(), off = []; root.name = 'troubles'; scene.add(root);
  const hog = buildGroundhog(); hog.scale.setScalar(1.55); hog.rotation.order = 'YXZ'; hog.visible = false; root.add(hog); const mounds = [];
  const lumpG = new THREE.SphereGeometry(0.42, 7, 5), NL = 70, lumps = new THREE.InstancedMesh(lumpG, new THREE.MeshLambertMaterial({ color: '#6a4a2e' }), NL), lump = Array.from({ length: NL }, () => ({ x: 0, z: 0, life: 0, s: 1 })); lumps.frustumCulled = false; lumps.castShadow = lumps.receiveShadow = true; lumps.visible = false; root.add(lumps); let li = 0, lx = 0, lz = 0;
  const sp = buildSprinkler(); sp.g.scale.setScalar(1.25); sp.drops.removeFromParent(); sp.g.visible = false; root.add(sp.g); const tap = buildTap(); tap.g.scale.setScalar(1.3); tap.g.visible = false; root.add(tap.g); let hose = null, hoseKey = '';
  const ND = 360, jets = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 5, 4), new THREE.MeshBasicMaterial({ color: '#e2f4ff', transparent: true, opacity: 0.62, depthWrite: false }), ND); jets.frustumCulled = false; jets.visible = false; root.add(jets);
  const mudMat = (color, f) => new THREE.MeshLambertMaterial({ color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f }), mud = [['#5a3f26', -2, 1, 1.3], ['#3d2917', -3, 0.74, 4.1], ['#6f6a5c', -4, 0.3, 2.2]].map(([c, o, k, s]) => { const m = new THREE.Mesh(blob(s), mudMat(c, o)); m.userData.k = k; m.visible = false; m.receiveShadow = true; m.renderOrder = -o; root.add(m); return m; });
  const glove = buildGlove(); glove.scale.setScalar(1.5); glove.visible = false; root.add(glove); const stick = buildStickMesh(); stick.visible = false; root.add(stick); const pup = buildPup(); pup.g.visible = false; root.add(pup.g);
  const goose = buildGoose(); goose.g.rotation.order = 'YXZ'; goose.g.visible = false; root.add(goose.g); let mouth = 0, gait = 0, roll = 0;
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), V = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0); let t = 0, dripT = 0, landT = 0;

  const puff = (type, o) => off.push(on(type, (d) => { for (const q of [].concat(typeof o === 'function' ? o(d) : o)) dust?.puff({ x: d.x, z: d.z, ...q, y: gy(d.x, d.z) + (q.y ?? 0.3) }); }));
  const dirt = (n, up, spread) => ({ n, color: '#6b4a2c', size: 0.5, up, spread, life: 0.75, alpha: 0.95, drop: 24 }), down = (n, up = 5, spread = 6) => ({ y: 2.2, n, color: '#efe9dc', size: 0.3, up, spread, life: 1.5, alpha: 0.95, drop: 3.5 });
  puff('ghPop', [dirt(16, 9, 5), { n: 6, color: '#7a5838', size: 1.2, up: 2.5, spread: 4, life: 0.7, alpha: 0.5 }]); puff('ghPlug', [dirt(18, 7, 8), { n: 10, color: '#8a6a45', size: 1.6, up: 2, spread: 6, life: 0.8, alpha: 0.55 }]); puff('ghOut', [dirt(26, 14, 7)]);
  puff('soak', [{ y: 4, n: 16, color: '#dff3ff', size: 0.22, up: 5, spread: 7, life: 0.6, alpha: 0.95, drop: 26 }]); puff('slip', [{ ...dirt(22, 7, 8), color: '#3f2b19' }]); puff('tapShut', [{ y: 2.6, n: 8, color: '#dff3ff', size: 0.16, up: 3, spread: 3, life: 0.5, alpha: 0.9, drop: 22 }]); puff('gloveSteal', [{ y: 2, n: 10, color: '#e6b85c', size: 0.4, up: 4, spread: 4, life: 0.5, alpha: 0.8 }]);
  puff('gooseLand', [down(12), { n: 14, color: '#9a7a42', size: 0.24, up: 6, spread: 7, life: 1, alpha: 0.95, drop: 14 }]); puff('gooseCharge', [down(6)]); puff('gooseHit', [down(34, 9, 11)]); puff('gooseWhack', [down(26, 8, 10)]); puff('gooseGone', [down(14, 6, 7)]); puff('gooseNip', [down(3, 3, 3)]); puff('gooseShoo', [down(16, 7, 8)]);
  off.push(on('gooseHonk', () => { mouth = 0.34; }), on('gooseHiss', () => { mouth = 0.9; }), on('gooseHit', () => { mouth = 0.5; }), on('soak', (d) => { const p = F.list.find((q) => q.id === d.who); if (p) p.wet = 1; }));

  function drawHog(dt, G) {
    while (mounds.length < G.mounds.length) { const m = buildMound(); m.userData.k = 1; root.add(m); mounds.push(m); }
    mounds.forEach((m, i) => { const d = G.mounds[i]; m.visible = !!d && d.hole < 0 && !(G.tun && G.tun.i === i); if (!m.visible) { m.userData.id = 0; return; } if (m.userData.id !== d.id) { m.userData.id = d.id; m.userData.k = d.plugged ? 0 : 0.1; } const to = d.plugged ? 0 : 1; m.userData.k += (to - m.userData.k) * (1 - Math.exp(-dt * (to ? 12 : 22))); const k = m.userData.k; m.position.set(d.x, gy(d.x, d.z) - (1 - k) * 0.02, d.z); m.scale.set(1.5 - k * 0.2, 0.16 + k * 1.14, 1.5 - k * 0.2); });
    const c = G.mounds[G.head], o = G.out; hog.visible = !!o || (G.active && !!c && G.pop > 0.03);
    if (o) { hog.position.set(o.x, gy(o.x, o.z) + o.y + (o.y > 0.05 ? 0 : abs(sin(t * 16)) * 0.22), o.z); hog.rotation.set(o.y > 0.05 ? o.roll : -0.55, o.h, o.y > 0.05 ? 0 : sin(t * 16) * 0.16); }
    else if (hog.visible) { hog.position.set(c.x, gy(c.x, c.z) - 1.9 + G.pop * (c.hole < 0 ? 2.15 : 1.6), c.z); hog.rotation.set(0, G.h + sin(t * 2.3) * 0.3 * (sin(t * 0.7) > 0 ? 1 : 0.2), sin(t * 9) * 0.03); }
    if (G.tun && hypot(G.tun.x - lx, G.tun.z - lz) > 0.55) { lx = G.tun.x; lz = G.tun.z; Object.assign(lump[li = (li + 1) % NL], { x: lx + sin(t * 50) * 0.25, z: lz + cos(t * 37) * 0.25, life: 9, s: 0.8 + abs(sin(t * 91)) * 0.6 }); dust?.puff({ x: lx, y: gy(lx, lz) + 0.4, z: lz, ...dirt(3, 5, 3) }); }
    let any = false; for (let i = 0; i < NL; i++) { const l = lump[i]; if (l.life > 0) { l.life -= dt; any = true; } const k = l.life > 0 ? min(1, l.life / 3) * min(1, (9 - l.life) * 9) * l.s : 0; lumps.setMatrixAt(i, M4.compose(P.set(l.x, gy(l.x, l.z) + 0.02, l.z), Q.identity(), Sc.set(k + 1e-4, k * 0.75 + 1e-4, k + 1e-4))); } if (any || lumps.visible) lumps.instanceMatrix.needsUpdate = true; lumps.visible = any;
  }
  function drawWater(dt, S) {
    sp.g.visible = tap.g.visible = S.active; jets.visible = S.active && S.on; if (!S.active) { if (hose) hose.visible = false; for (const m of mud) m.visible = false; return; }
    const y0 = gy(S.x, S.z); sp.g.position.set(S.x, y0, S.z); sp.head.rotation.y = -S.ang; tap.g.position.set(S.tap[0], gy(S.tap[0], S.tap[1]), S.tap[1]); if (S.on) tap.wheel.rotation.y = sin(t * 3) * 0.25;
    const key = `${S.x.toFixed(1)},${S.z.toFixed(1)}`; if (key !== hoseKey) { hoseKey = key; if (hose) { hose.removeFromParent(); hose.geometry.dispose(); } const [ax, az] = S.tap, L = hypot(S.x - ax, S.z - az) || 1, nx = -(S.z - az) / L, nz = (S.x - ax) / L, pts = []; for (let i = 0; i <= 14; i++) { const k = i / 14, w = sin(k * PI * 3) * sin(k * PI) * min(3, L * 0.12), x = ax + (S.x - ax) * k + nx * w, z = az + (S.z - az) * k + nz * w; pts.push(new THREE.Vector3(x, gy(x, z) + 0.1, z)); } pts.unshift(new THREE.Vector3(ax, gy(ax, az) + 2.2, az)); hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.1, 7), new THREE.MeshLambertMaterial({ color: '#23a455' })); hose.castShadow = hose.receiveShadow = true; root.add(hose); } hose.visible = true;
    if (S.on) {
      for (let i = 0; i < ND; i++) {                                            // every drop left the nozzle a moment ago, when it pointed somewhere else: that's what bends the stream
        const arm = i & 1 ? PI : 0, age = ((i / ND + t / ARC) % 1) * ARC, wob = sin(i * 12.9898) * 0.5, a = S.ang + arm - TURN * age + sin(i * 78.233) * 0.045 * age, d = 0.7 + age * (REACH - 1) / ARC * (1 + wob * 0.08), vy = 16 * ARC - 32 * age + wob, y = 0.8 + 16 * ARC * age - 16 * age * age + wob * age * 0.6;
        P.set(S.x + cos(a + wob * 0.03) * d, y0 + max(0.03, y), S.z + sin(a + wob * 0.03) * d); V.set(cos(a) * REACH / ARC, vy, sin(a) * REACH / ARC).normalize(); Q.setFromUnitVectors(X, V); const k = 0.7 + age * 0.75 + abs(wob) * 0.5; jets.setMatrixAt(i, M4.compose(P, Q, Sc.set(k * 3.4, k, k)));
      } jets.instanceMatrix.needsUpdate = true;
      if ((landT -= dt) <= 0 && dust) { landT = 0.05; for (const arm of [0, PI]) { const a = S.ang + arm - TURN * ARC, x = S.x + cos(a) * REACH, z = S.z + sin(a) * REACH; dust.puff({ x, y: gy(x, z) + 0.1, z, n: 3, color: '#e6f5ff', size: 0.2, up: 4, spread: 3, life: 0.35, alpha: 0.8, drop: 20 }); } }
    }
    mud.forEach((m, i) => { const k = m.userData.k; m.visible = S.wet > 0.02; m.position.set(S.x + (i === 2 ? 1 : 0), y0 + 0.02 + i * 0.012, S.z); m.scale.set(S.mudR * k, 1, S.mudR * k); m.material.opacity = [0.8, 0.8, 0.4][i] * min(1, S.wet * 1.3); });
  }
  function drawDog(D) {
    const real = !!M.troubles.ctx.dog, life = M.troubles.ctx.dog, o = real ? life : D; pup.g.visible = D.active && !real; if (pup.g.visible) { pup.g.position.set(D.x, gy(D.x, D.z) + abs(sin(t * 11)) * min(0.32, D.v * 0.025), D.z); pup.g.rotation.set(0, D.h, 0); pup.tail.rotation.z = sin(t * 18) * 0.55; }
    glove.visible = D.active && D.hasGlove; stick.visible = D.active && D.hasStick; if (!glove.visible && !stick.visible) return; const fwd = real ? 2.0 : 1.45, x = o.x - sin(o.h) * fwd, z = o.z - cos(o.h) * fwd, y = gy(o.x, o.z) + (real ? 2.15 : 1.65);
    glove.position.set(x, y - 0.12, z); glove.rotation.set(0.9 + sin(t * 14) * 0.2, o.h, sin(t * 12) * 0.35); stick.position.set(x, y, z); stick.rotation.set(0, o.h, 0);
  }
  function drawGoose(dt, G) {
    goose.g.visible = G.active && !unseen(G); if (!goose.g.visible) { roll = 0; return; }
    const air = G.y > 0.15, over = G.mode === 'dazed', sit = over && !air, go = min(1, G.v / 5); gait += dt * (4 + G.v * 1.1) * go; mouth = max(0, mouth - dt); goose.sit = (goose.sit ?? 0) + ((sit ? 1 : 0) - (goose.sit ?? 0)) * (1 - Math.exp(-dt * 8));
    roll = over && air ? roll + dt * 13 : roll * Math.exp(-dt * 9); goose.g.position.set(G.x, gy(G.x, G.z) + G.y + abs(sin(gait)) * 0.12 * go - goose.sit * 0.95, G.z); goose.g.rotation.set(over ? roll : air ? (G.mode === 'swoop' ? -0.42 : -0.15) : 0, G.h, air ? 0 : sin(gait) * 0.2 * go); goose.trunk.rotation.x = air ? 0.1 : G.neck > 0.5 ? 0.1 : G.neck < -0.2 ? 0.32 : 0.12;
    neckTo(goose, air ? 1.05 : G.neck, G.mode === 'hiss' ? sin(t * 3.4) * 0.34 : over ? sin(t * 7) * 0.5 : 0); goose.jaw.rotation.x = -(mouth > 0 ? 0.62 : G.mode === 'hiss' || G.mode === 'charge' ? 0.34 : 0.02);
    const open = G.wing > 0.16; goose.folded.visible = !open; const beat = air ? sin(t * 13) * 0.75 : G.mode === 'hiss' ? sin(t * 2.4) * 0.06 : sin(t * 21) * 0.5 * max(0, (G.wing - 0.6) / 0.4), up = air ? 0.1 : G.mode === 'hiss' ? 0.22 : 0.42;
    goose.wings.forEach(({ w, h }, i) => { const k = i ? 1 : -1, sz = 0.35 + 0.75 * G.wing; w.visible = open; w.scale.setScalar(sz); w.rotation.set(0.1, k * (1 - G.wing) * -0.7, k * (up + beat)); h.rotation.set(0, -k * (air ? 0.12 : 0.2), k * (air ? beat * 0.7 : beat * 0.6 - 0.12)); });
    goose.legs.forEach((l, i) => { const a = gait + (i ? PI : 0); l.rotation.x = air ? 1.25 : sin(a) * 0.75 * go; l.visible = goose.sit < 0.6; });
  }
  const lorries = new Map();
  function drawTruck(D) {
    for (const [k, v] of lorries) if (!D?.active || k !== D.col) v.g.visible = false; if (!D?.active) return;
    let L = lorries.get(D.col); if (!L) { L = buildTruck(D.col); lorries.set(D.col, L); root.add(L.g); }
    const asks = (D.mode === 'wait' || D.mode === 'ask') && !D.waved, blink = sin(t * 7) > 0 ? 1 : 0, rock = D.mode === 'unload' ? sin(t * 9) * 0.004 : 0;
    L.g.visible = true; L.g.position.set(D.x, gy(D.x, D.z), D.z); L.g.rotation.set(0, D.h, rock); L.lamps[2].emissiveIntensity = asks ? 0.15 + 1.6 * blink : D.mode === 'back' ? 0.15 + 1.2 * blink : 0.15; L.lamps[1].emissiveIntensity = abs(D.v) < 0.5 ? 1.2 : D.v < 0 ? 0.9 : 0.3;
  }
  function draw(dt) {
    t += dt; const s = M.troubles?.state; if (!s) return; drawHog(dt, s.gh); drawWater(dt, s.sp); drawDog(s.dg); drawGoose(dt, s.gs); drawTruck(s.dv);
    if (dust && (dripT -= dt) <= 0) { dripT = 0.09; for (const p of F.list) if (p.wet > 0.05 && F.here(p) && sin(t * 57 + p.tall * 900) < p.wet) { const o = p.person.obj.position, a = t * 31 + p.tall * 50; dust.puff({ x: o.x + cos(a) * 0.5, y: o.y + 3.2 + sin(a * 1.7) * 1.6, z: o.z + sin(a) * 0.5, n: 1, color: '#d4ecfa', size: 0.16, up: 0.4, spread: 0.6, life: 0.55, alpha: 0.95, drop: 26 }); } }
  }
  /** What to light up when E is for this one. */
  const objOf = (tr) => (tr.k === 'dog' ? (M.troubles.ctx.dog ? M.troubles.ctx.dogObj || glove : pup.g) : tr.k === 'tap' ? tap.g : tr.k === 'goose' ? goose.g : tr.k === 'gh' ? (mounds.find((m) => m.userData.id === tr.id && m.visible) || (hog.visible ? hog : null)) : null);
  return { root, draw, objOf, dispose() { for (const f of off) f(); root.removeFromParent(); } };
}

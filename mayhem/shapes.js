// mayhem/shapes.js — what the loose things look like. One geometry per kind, shared. Middle of the shape = middle of the body.
import { stock } from '../shared/stock.js';
import * as THREE from 'three';
import { Shape, ring, at } from '../actors/shape.js';
import { mats } from '../actors/mats.js';
import { makeProp, meshRoll, pipe } from '../actors/props.js';
import { makeBody, B } from '../actors/body.js';
import { ROLL_LEN } from './world.js';
import { kitHere, whenKit, whole, pile, LONG } from '../shared/kit.js';

const { sin, cos, PI } = Math, cache = new Map();
const MAKE = {
  pipe() { return [pipe(new Shape(), 0, 0, stock.rail, 0.085), 'metal']; },
  post() { return [pipe(new Shape(), 0, 0, 9, 0.11), 'metal']; },
  roll() { return [meshRoll(new Shape(), 0, 0, 0, 1, ROLL_LEN), 'cloth']; },                            // drawn 1 ft in radius, scaled to what's left on it
  gnome() {
    const S = new Shape(); S.loft([[-1.2, 0.3], [-1.18, 0.42], [-0.9, 0.46], [-0.45, 0.44], [-0.1, 0.36], [0.08, 0.2]].map(([y, r]) => ring(0, y, 0, r)), 16, (i) => i < 1 ? '#3b2a1c' : '#2f62a8');
    S.add(new THREE.TorusGeometry(0.445, 0.05, 6, 18), '#2a1a10', at(0, -0.62, 0, PI / 2)); S.box(0.16, 0.13, 0.05, 0, -0.62, -0.47, '#e9b93a', { r: 0.01 });
    for (const k of [-1, 1]) { S.ball(0.2, k * 0.2, -1.12, -0.3, '#2a1a10', { scale: [0.8, 0.55, 1.2] }); S.bar([k * 0.38, -0.14, 0], [k * 0.44, -0.58, -0.22], 0.11, '#2f62a8', 8); S.ball(0.11, k * 0.43, -0.64, -0.26, '#e8b08c'); }
    S.ball(0.3, 0, 0.3, 0, '#e8b08c', { scale: [1, 1, 0.95] }); S.ball(0.085, 0, 0.3, -0.31, '#e08a70'); for (const k of [-1, 1]) { S.ball(0.035, k * 0.11, 0.4, -0.27, '#1d1410'); S.ball(0.07, k * 0.16, 0.26, -0.24, '#e88f78', { scale: [1, 0.8, 0.5] }); }
    S.loft([[0.28, 0.25, -0.1], [0.12, 0.29, -0.16], [-0.12, 0.24, -0.24], [-0.36, 0.1, -0.3], [-0.46, 0.01, -0.31]].map(([y, r, z]) => ring(0, y, z, r, r * 0.6)), 12, '#f3efe6');
    S.loft([[0.42, 0.34, 0], [0.5, 0.35, 0], [0.72, 0.24, 0.02], [0.98, 0.12, 0.07], [1.18, 0.01, 0.14]].map(([y, r, z]) => ring(0, y, z, r)), 16, (i) => i === 0 ? '#a82318' : '#cf2f20'); return [S, 'cloth'];
  },
  can() {
    const S = new Shape(), R = []; for (let i = 0; i <= 12; i++) { const y = -1.5 + i / 12 * 3, r = 0.68 + (i / 12) * 0.14; R.push(ring(0, y, 0, r + (i % 4 === 2 ? 0.035 : 0))); }
    S.loft([ring(0, -1.5, 0, 0.02), ...R, ring(0, 1.5, 0, 0.77), ring(0, -1.3, 0, 0.62), ring(0, -1.3, 0, 0.01)], 26, (i, j) => i > 13 ? '#4c5356' : (j % 2 ? '#9fa8ab' : '#878f92'));
    for (const k of [-1, 1]) S.add(new THREE.TorusGeometry(0.2, 0.035, 5, 12, PI), '#6f777a', at(k * 0.8, 0.75, 0, 0, PI / 2, 0)); return [S, 'cloth'];
  },
  lid() { const S = new Shape(); S.loft([[-0.1, 0.9], [-0.02, 0.92], [0.04, 0.8], [0.14, 0.45], [0.17, 0.02]].map(([y, r]) => ring(0, y, 0, r)), 26, (i, j) => j % 2 ? '#a4adb0' : '#8d9598'); S.add(new THREE.TorusGeometry(0.16, 0.035, 5, 12, PI), '#6f777a', at(0, 0.15, 0)); return [S, 'cloth']; },
  trash() {
    const S = new Shape(), G = new THREE.IcosahedronGeometry(0.98, 3), P = G.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const f = 1 + 0.08 * sin(v.x * 7 + v.y * 5) * cos(v.z * 8) + 0.05 * sin(v.y * 13 + v.x * 4); const q = v.y > 0.6 ? 1 - (v.y - 0.6) * 0.9 : 1; P.setXYZ(i, v.x * f * q, v.y * (v.y < 0 ? 0.85 : 1.02) * f, v.z * f * q); } G.computeVertexNormals();
    S.add(G, '#23272b'); S.loft([[0.8, 0.22], [0.98, 0.09], [1.06, 0.1], [1.3, 0.26], [1.34, 0.2]].map(([y, r], i) => ({ c: [0, y, 0], at: (a) => [cos(a) * r * (1 + 0.2 * sin(a * 5) * (i > 2)), y + 0.06 * sin(a * 4) * (i > 2), sin(a) * r] })), 14, '#2d3237'); S.add(new THREE.TorusGeometry(0.1, 0.03, 5, 12), '#d63a2c', at(0, 1.02, 0, PI / 2)); return [S, 'cloth'];
  },
  chair() {                                                                   // folding lawn chair: bent tube and webbing. Feet at y 0, faces -z
    const S = new Shape(), M = '#cfd5d8'; for (const k of [-1, 1]) { const x = k * 0.95; S.bar([x, 0.04, -0.75], [x, 1.9, 0.35], 0.05, M); S.bar([x, 0.04, 0.8], [x, 1.9, -0.6], 0.05, M); S.bar([x, 1.25, 0.6], [x, 3.0, 1.0], 0.05, M); S.box(0.2, 0.08, 1.35, x, 1.95, -0.1, '#e9e4d6', { r: 0.03 }); }
    for (const [y, z] of [[0.06, -0.75], [0.06, 0.8], [1.25, -0.8], [1.25, 0.62], [3.0, 1.0]]) S.bar([-0.95, y, z], [0.95, y, z], 0.05, M); for (const k of [-1, 1]) S.bar([k * 0.95, 1.25, -0.8], [k * 0.95, 1.25, 0.62], 0.045, M);
    for (let i = 0; i < 5; i++) { const x = -0.74 + i * 0.37, c = i % 2 ? '#f3f1e6' : '#2f9a6a'; S.box(0.3, 0.03, 1.4, x, 1.28 + (i % 2) * 0.012, -0.09, c, { r: 0 }); S.box(0.3, 1.78, 0.03, x, 2.13, 0.79, c, { rx: 0.225, r: 0 }); } for (let i = 0; i < 4; i++) { S.box(1.86, 0.03, 0.26, 0, 1.3, -0.6 + i * 0.36, '#3fb37e', { r: 0 }); S.box(1.86, 0.28, 0.03, 0, 1.5 + i * 0.42, 0.63 + i * 0.096, '#3fb37e', { rx: 0.225, r: 0 }); } return [S, 'cloth'];
  },
  toolbox() { const S = new Shape(); S.box(1.8, 0.6, 0.9, 0, -0.12, 0, '#c8321f', { r: 0.05 }); S.box(1.82, 0.2, 0.92, 0, 0.28, 0, '#9d2416', { r: 0.06 }); S.bar([-0.45, 0.38, 0], [-0.45, 0.58, 0], 0.04, '#333', 6); S.bar([0.45, 0.38, 0], [0.45, 0.58, 0], 0.04, '#333', 6); S.bar([-0.5, 0.58, 0], [0.5, 0.58, 0], 0.06, '#222', 8); for (const k of [-0.5, 0.5]) S.box(0.16, 0.2, 0.05, k, 0.18, -0.47, '#d9dde0', { r: 0.01 }); return [S, 'paint']; },
  bucket() { const g = makeProp('bucket').geometry.clone().rotateX(-PI / 2).translate(0, 0.8, 0); return [g, 'cloth']; },
  shovel() { return [makeProp('shovel', true).geometry.clone().rotateX(PI / 2).translate(0, 0, -0.68), 'cloth']; },
  sack() { return [makeProp('bag').geometry, 'cloth']; },
  barrow() {                                                                  // contractor wheelbarrow: feet at y 0, wheel forward (-z), handles back (+z)
    const S = new Shape(), PAN = '#e2981e', IN = '#b87714', WOOD = '#b8864c', DARK = '#2d3136', STEEL = '#646c73';
    // pan: tapered steel tub with sloped front pour lip
    S.box(1.42, 0.08, 1.85, 0, 0.92, -0.5, IN, { r: 0.02 });
    S.box(1.96, 0.88, 0.08, 0, 1.34, 0.56, PAN, { rx: 0.34, r: 0.02 });
    S.box(1.88, 0.92, 0.08, 0, 1.38, -1.68, PAN, { rx: -0.52, r: 0.02 });
    for (const k of [-1, 1]) {
      S.box(0.08, 0.88, 2.38, k * 0.88, 1.34, -0.55, PAN, { rz: -k * 0.24, r: 0.02 });
      S.bar([k * 0.98, 1.78, 0.72], [k * 0.98, 1.78, -1.96], 0.055, '#f0ad34', 6);
      // wooden handles from front fork past rear grips
      S.bar([k * 0.28, 0.62, -2.05], [k * 0.84, 1.56, 2.32], 0.075, WOOD, 8);
      S.bar([k * 0.81, 1.51, 1.82], [k * 0.86, 1.59, 2.42], 0.095, '#3b322b', 8);
      // rear steel legs and cross brace
      S.bar([k * 0.68, 0.92, 0.38], [k * 0.8, 0.05, 0.56], 0.055, STEEL, 6);
      S.bar([k * 0.8, 0.05, 0.56], [k * 0.76, 0.05, 0.92], 0.055, STEEL, 6);
      S.bar([k * 0.76, 0.05, 0.92], [k * 0.72, 1.06, 0.88], 0.055, STEEL, 6);
      S.bar([k * 0.36, 0.88, -1.55], [k * 0.24, 0.56, -2.05], 0.055, STEEL, 6);
    }
    S.bar([-0.98, 1.78, 0.72], [0.98, 1.78, 0.72], 0.055, '#f0ad34', 6);
    S.bar([-0.98, 1.78, -1.96], [0.98, 1.78, -1.96], 0.055, '#f0ad34', 6);
    S.bar([-0.78, 0.42, 0.64], [0.78, 0.42, 0.64], 0.045, STEEL, 6);
    S.bar([-0.26, 0.56, -2.05], [0.26, 0.56, -2.05], 0.06, STEEL, 8);
    // front rubber tire + rim
    S.add(new THREE.TorusGeometry(0.41, 0.16, 10, 20), DARK, at(0, 0.56, -2.05, 0, PI / 2));
    S.add(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 14), '#c7cdd1', at(0, 0.56, -2.05, 0, 0, PI / 2));
    return [S, 'cloth'];
  },
  gate() {                                                                    // 3.9 x 4.7 ft galvanized walk gate lying flat on XZ
    const S = new Shape(), W = 1.9, L = 2.3, r = 0.075, M = '#c2c8cc', Z = '#9aa3a8';
    S.bar([-W, 0, -L], [W, 0, -L], r, M, 8); S.bar([-W, 0, L], [W, 0, L], r, M, 8);
    S.bar([-W, 0, -L], [-W, 0, L], r, M, 8); S.bar([W, 0, -L], [W, 0, L], r, M, 8);
    S.bar([-W, 0, 0], [W, 0, 0], r * 0.85, M, 8);
    for (const z of [-L * 0.66, L * 0.66]) S.box(0.24, 0.18, 0.24, -W - 0.12, 0, z, Z, { r: 0.02 });
    S.box(0.32, 0.12, 0.22, W + 0.14, 0, -0.35, Z, { r: 0.02 });
    return [S, 'metal'];
  },
  stick() { return [makeProp('stick').geometry.clone().rotateX(PI / 2).translate(0, 0, -0.65), 'cloth']; },
};
const BITS = [['#cf2f20', 0.3, 0.34], ['#e8b08c', 0.22, 0.2], ['#2f62a8', 0.3, 0.2], ['#2f62a8', 0.26, 0.26], ['#f3efe6', 0.2, 0.22], ['#2a1a10', 0.16, 0.2]];
function bit(i) { const key = 'bit' + i; if (!cache.has(key)) { const [c, r, h] = BITS[i % 6], S = new Shape(), G = new THREE.ConeGeometry(r, h * 1.6, i === 0 ? 10 : 5); S.add(G, c); cache.set(key, [S.geometry(), 'cloth']); } return cache.get(key); }

// The same loose things out of the Blender kit, once it is in: the same size and the same middle, so the physics never notices.
const at4 = (x, y, z, ry = 0, s = [1, 1, 1], rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(...s)), KITMAKE = {
  pipe: () => [pile('top-rail', LONG, [[0, 0, 0]], { len: stock.rail, key: 'loose', wash }), 'metal'], post: () => [pile('pipe-bundle', LONG, [[0, 0, 0]], { len: 9, key: 'loose', wash }), 'metal'],
  roll: () => [fit('mesh-roll-lying', (b) => at4(0, -(b.min.y + b.max.y) / (b.max.y - b.min.y), 0, 0, [2 / (b.max.x - b.min.x), 2 / (b.max.y - b.min.y), ROLL_LEN / (b.max.z - b.min.z)]), wash), 'cloth'],
  gnome: () => [fit('garden-gnome', (b) => { const s = 2.4 / (b.max.y - b.min.y); return at4(0, -1.2 - b.min.y * s, 0, 0, [s, s, s]); }), 'cloth'],
  chair: () => [whole('lawn-chair', { key: 'loose' }), 'cloth'], sack: () => [whole('concrete-bag', { key: 'held', m: at4(0, -0.18, 0, PI / 2, [0.8, 0.8, 0.8]) }), 'cloth'], bucket: () => [whole('bucket', { key: 'loose', m: at4(0, -0.5, 0) }), 'cloth'],
  barrow: () => [whole('wheelbarrow', { key: 'loose', m: at4(0, 0, 0, 0, [0.98, 0.95, 1.08]) }), 'cloth'],
};
const fit = (name, how, wash = null) => { const g = whole(name); return g && whole(name, { key: 'fit', wash, m: how(g.boundingBox) }); };
let live = [], wash = null; const redo = () => { live = live.filter(([ref]) => ref.deref()); for (const [ref, kind] of live) { const o = ref.deref(), e = o && loose(kind); if (e) { o.geometry = e[0]; o.material = mats[e[1]]; } } }; whenKit(redo);
/** The colour of this Project's pipe and mesh (play/cargo.js). */
export function washThings(hex) { if (hex === wash) return; wash = hex; if (kitHere()) redo(); }
function loose(kind) { if (!kitHere() || !KITMAKE[kind]) return null; const key = `kit ${kind} ${wash || ''}`; if (!cache.has(key)) { const [g, m] = KITMAKE[kind](); cache.set(key, g ? [g, m] : null); } return cache.get(key); }
/** A mesh for a loose thing. Hats come from hatFor below, so they match the head they fell off. */
export function makeThing(kind, data = {}) {
  let e; if (kind === 'bit') e = bit(data.piece || 0); else { if (!cache.has(kind)) { const [S, m] = MAKE[kind](); cache.set(kind, [S.isBufferGeometry ? S : S.geometry(), m]); } e = loose(kind) || cache.get(kind); }
  const o = new THREE.Mesh(e[0], mats[e[1]]); live.push([new WeakRef(o), kind]); o.castShadow = o.receiveShadow = true;
  if (kind === 'gate') {
    const g = new THREE.PlaneGeometry(3.75, 4.55); g.rotateX(-PI / 2); const u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 7.5, u.getY(i) * 9.1);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: meshTexture(), color: wash || '#ffffff', transparent: true, alphaTest: 0.25, side: THREE.DoubleSide }));
    m.position.y = 0.02; o.add(m);
  }
  if (kind === 'barrow') {
    const fg = new THREE.IcosahedronGeometry(0.95, 2), P = fg.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const lump = 1 + 0.08 * sin(x * 6 + z * 5) * cos(z * 7);
      P.setXYZ(i, x * 0.9 * lump, y > 0 ? y * 0.24 * lump : y * 0.34, z * 1.15 * lump);
    }
    fg.computeVertexNormals();
    const fill = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ color: '#7e8386' }));
    fill.position.set(0, 1.48, -0.58); fill.castShadow = true; fill.receiveShadow = true;
    o.add(fill); o.userData.fill = fill;
  }
  return o;
}

/** A poured or spilled splat of concrete on the grass. Wet = darker glossy grey, hard = pale lumpy mound. */
let splatGeo = null;
export function makeSplat() {
  if (!splatGeo) {
    const g = new THREE.CylinderGeometry(1, 1.35, 0.32, 18, 2);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x);
      const wave = 1 + 0.18 * sin(a * 3 + 0.7) + 0.1 * cos(a * 5 - 0.4);
      const top = y > 0 ? 1 + 0.22 * sin(x * 4 + z * 3) : 1;
      P.setXYZ(i, x * wave, (y + 0.16) * top, z * wave);
    }
    g.computeVertexNormals();
    splatGeo = g;
  }
  const m = new THREE.Mesh(splatGeo, new THREE.MeshLambertMaterial({ color: '#686e72' }));
  m.receiveShadow = true; m.castShadow = true;
  return m;
}

/** The same body without its hat, and the hat by itself (middle at its own middle). hat is built last, so it's the tail end of the list. */
export function splitHat(L) {
  if (!L.hat) return null; const under = makeBody({ ...L, hat: 'gone' }).count, full = makeBody(L), bare = makeBody({ ...L, hat: null }).geometry(true), g = new THREE.BufferGeometry(), y = L.hat === 'hard' ? 5.82 : 5.8 * 1;
  const k = L.kid && L.hat === 'cap' ? 1.12 : 1, mid = L.hat === 'hard' ? y : 5.1 + (y - 5.1) * k, cut = (a) => a.slice(under * 3); g.setAttribute('position', new THREE.Float32BufferAttribute(cut(full.p), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(cut(full.n), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cut(full.c), 3)); g.translate(0, -mid, 0); g.computeBoundingSphere();
  return { bare, hat: g };
}

/** Mud that stays. side: 'front' or 'back', k: how much this time. */
const wet = new THREE.Color('#4f3721'), dry = new THREE.Color('#77563a');
export function muddy(geo, side, k, seed) {
  const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, dir = side === 'front' ? -1 : 1;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = sin(x * 5.1 + seed) * sin(y * 3.7 + seed * 1.7) + 0.6 * sin(x * 11 + y * 9 + seed * 2.3) * cos(z * 8 + y * 5), face = N.getZ(i) * dir, big = side === 'back' ? (y > 2.2 && y < 4.8 ? 0.35 : 0) : (y < 2 || (y > 3.4 && y < 4.8) ? 0.3 : 0);
    const w = (face * 0.75 + n * 0.55 + big - 0.75 + k * 1.1); if (w <= 0) continue; const a = Math.min(0.9, w * 1.9), c = n > 0.25 ? dry : wet; C.setXYZ(i, C.getX(i) + (c.r - C.getX(i)) * a, C.getY(i) + (c.g - C.getY(i)) * a, C.getZ(i) + (c.b - C.getZ(i)) * a);
  }
  C.needsUpdate = true;
}
void B;

/** See-through diamond mesh for what a runaway roll leaves behind. */
let tex = null;
export function meshTexture() {
  if (tex) return tex; const n = 128, cv = document.createElement('canvas'); cv.width = cv.height = n; const x = cv.getContext('2d'); x.clearRect(0, 0, n, n); x.lineWidth = 9; x.lineCap = 'round';
  for (const [c, o] of [['#6e787d', 3], ['#c3ccd0', 0]]) { x.strokeStyle = c; x.beginPath(); for (const d of [-n, 0, n]) { x.moveTo(d + o, o); x.lineTo(d + n + o, n + o); x.moveTo(d + n + o, o); x.lineTo(d + o, n + o); } x.stroke(); }
  tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return tex;
}

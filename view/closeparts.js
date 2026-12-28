// view/closeparts.js: what the stages of the round close-up (view/shots/*.js) are made of. Everything in code, all sizes in feet. No kit file, nothing of the main scene.
//
//   A stage is handed { parts, mats }. `parts` is everything below with this window's own materials filled in, so parts.pipe({ od, len }) is a galvanised pipe.
//
//   parts.pipe({ od, len, wall, sides, mat })      Group along x, its middle at 0: children outer, inner, ends
//   parts.meshPatch({ cols, rows, size })          { obj, set(pull, droop) } chain link, top middle at 0,0,0, hanging down -y, wires about z = 0. 1 draw, 80 triangles an instance
//                                                  pull 0..1: the diamonds go narrow the way he pulls (1.18 longer, 0.9 as high). droop: feet lower, a number or (x) => feet. set(pull, droop, 1): as it looks one wire further along, for a mesh that goes by
//   parts.bentWire(points, radius, sides, opts)    { obj, bend(points) } points: [[x,y,z], ...] or a flat list, always the same number of them. opts: { mat, taper }
//   parts.curve(points, n)                         n points on a smooth line through a few: for bentWire
//   parts.glove({ left, hold, wrist })             { obj, grip(u) } a gloved hand and forearm round a bar. The bar is its own +Y, thumb end up; +Z is the forearm; +X the back of the hand (left hand: -X)
//                                                  u 0 open .. 1 shut. hold: how thick what it holds is, middle to edge. wrist: [up, side] radians the forearm is bent
//   parts.sparks(n, { size })                      { obj, emit(x, y, z, k, aim), step(dt) } streaks 0.03 long: right for the cut. size 2 when more of the fence is in view. k: how many (0.3 = three times in ten). aim: [x, y, z] ft/s they set off with
//   parts.spot(w, h, strength, { round })          a soft dark patch, flat in x and y, for where one thing touches another. Put it just off the surface. round: bent round a pipe that lies along x,
//                                                  this far from its middle (a hair more than the pipe): put it at the pipe's middle, turn it about x
//   parts.kit(name, opts, mat)                     a Mesh of a kit model with points of its own, or null when the kit is not in. opts as whole() in shared/kit.js; { parts: ['hook'] } takes only those,
//                                                  about their own middle (place it with parts.at(name, part)). lv: 0..5, the finish of a tool level
//   parts.light()                                  the key light and the soft one. Put it in every stage's scene
//   parts.drop(obj)                                frees every shape under obj. Materials belong to the window: a stage frees only materials it made itself
//   parts.triangles(obj)                           how many it draws
//
//   mats: steel, black, bare (cut steel), inside (the dark inside of a pipe), wire, glove, red, rubber, dark. mats.kit.<finish>: cloth, paint, metal, satin, gloss, chrome, gold, for kit models
import * as THREE from 'three';
import { whole, bits, spot as kitSpot } from '../shared/kit.js';
import { SKINS } from '../shared/skins.js';

const { sin, cos, abs, min, max, PI, hypot, floor, sign } = Math, TAU = PI * 2, V3 = THREE.Vector3;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ── light ──

/** The room everything shiny reflects: dark, with a long lamp overhead (the bright line along a pipe), a cool one behind and a warm one in front. Made once, by the window's own renderer. Give back: the render target. */
export function studio(gl) {
  const s = new THREE.Scene(), made = [], add = (g, color, k, at) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }), o = new THREE.Mesh(g, m); if (at) { o.position.set(...at); o.lookAt(0, 0, 0); } made.push(g, m); s.add(o); return o; };
  const room = new THREE.SphereGeometry(20, 24, 16), P = room.attributes.position, c = [], a = new THREE.Color('#6d7880'), b = new THREE.Color('#10151a'), f = new THREE.Color('#4a3d2e'), t = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 20; if (y > 0) t.copy(b).lerp(a, y ** 0.8 * 0.55); else t.copy(b).lerp(f, min(1, -y * 1.6)); c.push(t.r, t.g, t.b); }
  room.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const rm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }); made.push(room, rm); s.add(new THREE.Mesh(room, rm));
  add(new THREE.PlaneGeometry(16, 1.7), '#fff6e6', 15, [0, 6.6, 4.2]);        // the key: long along x
  add(new THREE.PlaneGeometry(14, 1.1), '#cfe4ff', 7, [0, 3.2, -8]);           // behind: the thin line on the far edge
  add(new THREE.PlaneGeometry(2.6, 5), '#ffe0b4', 2.6, [-8, 1.2, 4]);          // warm, from the left
  add(new THREE.PlaneGeometry(9, 1.0), '#9db4c4', 1.6, [2, -5.5, 5]);          // off the ground: the underside is never black
  const gen = new THREE.PMREMGenerator(gl), rt = gen.fromScene(s, 0.012, 0.1, 60); gen.dispose(); for (const m of made) m.dispose(); return rt;
}
export function light() {
  const g = new THREE.Group(), key = new THREE.DirectionalLight('#fff4e0', 2.6), sky = new THREE.HemisphereLight('#dcecff', '#6f6a58', 1.5); key.position.set(-2.2, 5, 3.6); g.add(key, sky); return g;
}
/** What is behind the work: the ink of the cards, a little lighter in the middle. */
export function backdrop(n = 256) {
  const d = new Uint8Array(n * n * 4); let r = 7; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * 2 - 1, y = (j + 0.5) / n * 2 - 1.1, k = 1 - soft(0, 1.15, hypot(x, y)), o = (j * n + i) * 4; r = (r * 1103515245 + 12345) & 0x7fffffff; const g = (r >> 12) % 100 / 100; d[o] = 13 + 34 * k + g; d[o + 1] = 17 + 42 * k + g; d[o + 2] = 21 + 48 * k + g; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// ── materials ──

/** Zinc is never one even grey: long faint streaks along the pipe, in its shade and in how rough it is. */
function grain() {
  const w = 64, h = 128, d = new Uint8Array(w * h * 4), row = new Float32Array(h); let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let j = 0; j < h; j++) row[j] = rnd();
  for (let j = 0; j < h; j++) { let v = rnd(); for (let i = 0; i < w; i++) { v = mix(v, rnd(), 0.16); const k = 0.5 * row[j] + 0.25 * row[(j + 1) % h] + 0.25 * row[(j + 5) % h], q = 0.55 * k + 0.45 * mix(v, 0.5, abs(i / w * 2 - 1) ** 6), o = (j * w + i) * 4; d[o] = d[o + 1] = d[o + 2] = 165 + 90 * q; d[o + 3] = 255; } }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** The window's own materials. env: the texture of studio(). dispose() frees them all. */
export function makeMats(env = null) {
  const S = (o) => new THREE.MeshStandardMaterial({ envMap: env, ...o }), g = grain();
  const m = {
    steel: S({ color: '#aab1b7', metalness: 0.85, roughness: 0.46, roughnessMap: g, map: g, envMapIntensity: 1.15 }), black: S({ color: '#202325', metalness: 0.25, roughness: 0.42 }), bare: S({ color: '#dfe5e8', metalness: 0.92, roughness: 0.3, envMapIntensity: 1.3 }),
    inside: S({ color: '#4d5358', metalness: 0.6, roughness: 0.62, envMapIntensity: 0.5, side: THREE.BackSide }), wire: S({ color: '#b3babf', metalness: 0.88, roughness: 0.3, envMapIntensity: 1.35 }),
    glove: S({ color: '#ffffff', vertexColors: true, metalness: 0, roughness: 0.82, envMapIntensity: 0.4 }), red: S({ color: '#d92f1c', metalness: 0, roughness: 0.5 }), rubber: S({ color: '#1b1c1e', metalness: 0, roughness: 0.82 }), dark: S({ color: '#3b4147', metalness: 0.6, roughness: 0.45 }),
  }, K = (o) => S({ vertexColors: true, ...(o.metalness < 0.5 ? { color: '#a4a4a4', envMapIntensity: 0.6 } : {}), ...o });      // paint under this lamp would go pale: a third darker
  m.kit = { cloth: K({ metalness: 0, roughness: 0.75 }), paint: K({ roughness: 0.34, metalness: 0.05 }), metal: K({ roughness: 0.36, metalness: 0.7 }), satin: K({ roughness: 0.45, metalness: 0.15 }), gloss: K({ roughness: 0.18, metalness: 0.12 }), chrome: K({ roughness: 0.14, metalness: 0.92 }), gold: K({ roughness: 0.24, metalness: 0.95 }) };
  m.dispose = () => { for (const k in m) if (m[k].isMaterial) m[k].dispose(); for (const k in m.kit) m.kit[k].dispose(); g.dispose(); };
  return m;
}

// ── small helpers ──

export function triangles(obj) { let n = 0; obj.traverse((o) => { const g = o.geometry; if (!g || o.isSprite) return; const all = g.index ? g.index.count : g.attributes.position.count, k = min(all, g.drawRange.count === Infinity ? all : g.drawRange.count); n += floor(k / 3) * (o.isInstancedMesh ? o.count : 1); }); return n; }
export function drop(obj) { obj.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); obj.removeFromParent(); }
const buffers = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return g; };
const flatten = (p, out) => { if (typeof p[0] === 'number') return p; for (let i = 0; i < p.length; i++) { const q = p[i]; if (q.isVector3) { out[i * 3] = q.x; out[i * 3 + 1] = q.y; out[i * 3 + 2] = q.z; } else { out[i * 3] = q[0]; out[i * 3 + 1] = q[1]; out[i * 3 + 2] = q[2]; } } return out; };
/** n points on a smooth line through the points given. Flat list. out: written into, when given. */
export function curve(points, n, out = new Float32Array(n * 3)) {
  const m = points.length, at = (i, k) => { const q = points[clamp(i, 0, m - 1)]; return q.isVector3 ? q.getComponent(k) : q[k]; };
  for (let j = 0; j < n; j++) { const u = j / (n - 1) * (m - 1), i = min(m - 2, floor(u)), t = u - i; for (let k = 0; k < 3; k++) { const b = at(i, k), c = at(i + 1, k), a = i ? at(i - 1, k) : 2 * b - c, d = i + 2 < m ? at(i + 2, k) : 2 * c - b; out[j * 3 + k] = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); } }
  return out;
}

// ── the pipe ──

export function pipe({ od, len, wall = 0.010, sides = 48, mats = null, mat = mats?.steel || new THREE.MeshStandardMaterial({ color: '#aab1b7', metalness: 0.85, roughness: 0.34 }), bare = mats?.bare || mat, inside = mats?.inside || new THREE.MeshStandardMaterial({ color: '#4d5358', metalness: 0.6, roughness: 0.6, side: THREE.BackSide }) }) {
  const R = od / 2, r = R - wall, g = new THREE.Group(), n = sides + 1;
  const skin = (rad) => { const b = buffers(n * 2), P = b.attributes.position, N = b.attributes.normal, uv = new Float32Array(n * 4), I = []; for (let e = 0; e < 2; e++) for (let i = 0; i < n; i++) { const a = i / sides * TAU, k = e * n + i; P.setXYZ(k, (e - 0.5) * len, cos(a) * rad, sin(a) * rad); N.setXYZ(k, 0, cos(a), sin(a)); uv[k * 2] = e * len * 1.6; uv[k * 2 + 1] = i / sides; if (!e && i < sides) I.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); } b.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); b.setIndex(I); b.computeBoundingSphere(); return b; };
  const ends = buffers(n * 4), P = ends.attributes.position, N = ends.attributes.normal, I = [], uv = new Float32Array(n * 8); for (let e = 0; e < 2; e++) for (let i = 0; i < n; i++) { const a = i / sides * TAU, k = e * n * 2 + i * 2, x = (e - 0.5) * len, s = e ? 1 : -1; P.setXYZ(k, x, cos(a) * R, sin(a) * R); P.setXYZ(k + 1, x, cos(a) * r, sin(a) * r); N.setXYZ(k, s, 0, 0); N.setXYZ(k + 1, s, 0, 0); if (i < sides) { if (e) I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); else I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  ends.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); ends.setIndex(I); ends.computeBoundingSphere();
  for (const [name, geo, m] of [['outer', skin(R), mat], ['inner', skin(r), inside], ['ends', ends, bare]]) { const o = new THREE.Mesh(geo, m); o.name = name; g.add(o); }
  g.name = 'pipe'; return g;
}

// ── wire ──

const T = new V3(), U = new V3(), W = new V3(), Q = new V3();
/** A round wire of m points: writes points, normals. Points go in as a flat list. The frame is carried along, so it never twists. */
function wireInto(P, N, o, pts, m, sides, rad) {
  for (let i = 0; i < m; i++) {
    const a = max(0, i - 1) * 3, b = min(m - 1, i + 1) * 3, c = i * 3; T.set(pts[b] - pts[a], pts[b + 1] - pts[a + 1], pts[b + 2] - pts[a + 2]); if (T.lengthSq() < 1e-16) T.set(1, 0, 0); T.normalize();
    if (!i) U.set(0, 0, 1).addScaledVector(T, -T.z); else U.addScaledVector(T, -U.dot(T)); if (U.lengthSq() < 1e-6) U.set(0, 1, 0).addScaledVector(T, -T.y); U.normalize(); W.crossVectors(T, U); const r = rad(i);
    for (let s = 0; s < sides; s++) { const q = s / sides * TAU, k = (o + i * sides + s) * 3, cs = cos(q), sn = sin(q), x = U.x * cs + W.x * sn, y = U.y * cs + W.y * sn, z = U.z * cs + W.z * sn; N[k] = x; N[k + 1] = y; N[k + 2] = z; P[k] = pts[c] + x * r; P[k + 1] = pts[c + 1] + y * r; P[k + 2] = pts[c + 2] + z * r; }
    if (i === 0 || i === m - 1) { const e = o + m * sides + (i ? sides + 1 : 0), d = i ? 1 : -1; for (let s = 0; s <= sides; s++) { const k = (e + s) * 3, f = (o + i * sides + s) * 3; for (let j = 0; j < 3; j++) { N[k + j] = T.getComponent(j) * d; P[k + j] = s < sides ? P[f + j] : pts[c + j]; } } }
  }
}
function wireIndex(m, sides) { const I = []; for (let i = 0; i < m - 1; i++) for (let s = 0; s < sides; s++) { const a = i * sides + s, b = i * sides + (s + 1) % sides; I.push(a, b, a + sides, b, b + sides, a + sides); } for (const [e, f] of [[m * sides, 0], [m * sides + sides + 1, 1]]) for (let s = 0; s < sides; s++) { const a = e + s, b = e + (s + 1) % sides; if (f) I.push(a, b, e + sides); else I.push(b, a, e + sides); } return I; }
/** taper: how thick the ends are, 1 = as the rest. */
export function bentWire(points, radius, sides = 6, { mats = null, mat = mats?.wire || new THREE.MeshStandardMaterial({ color: '#b3babf', metalness: 0.8, roughness: 0.36 }), taper = 1 } = {}) {
  const m = typeof points[0] === 'number' ? points.length / 3 : points.length, tmp = new Float32Array(m * 3), g = buffers(m * sides + 2 * (sides + 1)), P = g.attributes.position, N = g.attributes.normal; P.setUsage(THREE.DynamicDrawUsage); N.setUsage(THREE.DynamicDrawUsage); g.setIndex(wireIndex(m, sides));
  const rad = taper === 1 ? () => radius : (i) => radius * (i === 0 || i === m - 1 ? taper : 1), obj = new THREE.Mesh(g, mat); obj.frustumCulled = false; obj.name = 'wire';
  const bend = (pts) => { wireInto(P.array, N.array, 0, flatten(pts, tmp), m, sides, rad); P.needsUpdate = N.needsUpdate = true; }; bend(points); return { obj, bend };
}

// ── chain link ──

/** Every wire goes down in a zigzag, over to the front one way and back behind the other, and hooks through the wire beside it at every turn. One leg of it, copied. */
export function meshPatch({ cols = 5, rows = 4, size = 0.215, wire = 0.0064, sides = 5, mats = null, mat = mats?.wire || new THREE.MeshStandardMaterial({ color: '#b3babf', metalness: 0.8, roughness: 0.36 }) } = {}) {
  const n = 9, A = size / 2 + wire * 0.98, B = wire * 1.2, pts = [];      // the leg from its right turn (y 0) to its left one (half a diamond lower), in front
  for (const t of [0, 0.03, 0.075, 0.16, 0.5, 0.84, 0.925, 0.97, 1]) { const e = min(t, 1 - t); pts.push([clamp((1 - 2 * t) * 1.04, -1, 1) * A, -t * size / 2, B * (e === 0 ? 0 : e < 0.05 ? 0.78 : 1)]); }
  const g = buffers(n * sides + 2 * (sides + 1)), I = wireIndex(n, sides).slice(0, (n - 1) * sides * 6), tmp = new Float32Array(n * 3); wireInto(g.attributes.position.array, g.attributes.normal.array, 0, flatten(pts, tmp), n, sides, () => wire); g.setIndex(I);
  const obj = new THREE.InstancedMesh(g, mat, cols * rows * 2), M = new THREE.Matrix4(), none = () => 0; obj.instanceMatrix.setUsage(THREE.DynamicDrawUsage); obj.frustumCulled = false; obj.name = 'mesh'; let was = NaN;
  const set = (pull = 0, droop = 0, odd = 0) => {
    const fn = typeof droop === 'function' ? droop : null, key = fn ? NaN : pull * 1000 + droop + odd * 1e6; if (key === was) return; was = key; const sx = 1 + 0.18 * pull, sy = 1 - 0.1 * pull, d = fn || none; let i = 0;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows * 2; r++) {
      const back = (r + c + odd) % 2, x = (c - (cols - 1) / 2) * size * sx, y = -r * size / 2 * sy, lo = d(x - A * sx) + (fn ? 0 : droop), hi = d(x + A * sx) + (fn ? 0 : droop), tilt = (lo - hi) / (2 * A), k = back ? -1 : 1;      // the back leg is the front one turned about, half a diamond lower
      M.set(k * sx, 0, 0, x, k * tilt, sy, 0, y - (lo + hi) / 2, 0, 0, k, 0, 0, 0, 0, 1); obj.setMatrixAt(i++, M);
    }
    obj.instanceMatrix.needsUpdate = true;
  }; set(0, 0); return { obj, set };
}

// ── the glove ──

const FINGERS = [[0.1125, 0.140, 0.095, 0.070, 0.0375], [0.0375, 0.152, 0.105, 0.074, 0.0385], [-0.0375, 0.143, 0.098, 0.070, 0.0375], [-0.110, 0.115, 0.078, 0.060, 0.0345]];      // [place across the hand, three bones, thickness]
const HIDE = '#c8941f', CANVAS = '#6c7780', STRIPE = '#8f2413', SLEEVE = '#26364d';
export function glove({ left = false, hold = 0.045, wrist = [0, 0], mats = null, mat = mats?.glove || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }) } = {}) {
  const sd = left ? -1 : 1, F = 13, FS = 10, TH = 11, PR = 11, PS = 32, CR = 11, CS = 18, parts = []; let count = 0, tris = 0; const part = (rows, sides) => { const p = { o: count, rows, sides }; parts.push(p); count += rows * (sides + 1); tris += (rows - 1) * sides * 2; return p; };
  const fing = FINGERS.map(() => part(F, FS)), thumb = part(TH, FS), palm = part(PR, PS), cuff = part(CR, CS);
  const g = buffers(count), P = g.attributes.position.array, N = g.attributes.normal.array, col = new Float32Array(count * 3), I = new Uint16Array(tris * 3); let q = 0; g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  for (const { o, rows, sides } of parts) for (let i = 0; i < rows - 1; i++) for (let s = 0; s < sides; s++) { const a = o + i * (sides + 1) + s, b = a + 1, c = a + sides + 1, d = c + 1; if (left) I.set([a, c, b, b, c, d], q); else I.set([a, b, c, b, d, c], q); q += 6; } g.setIndex(new THREE.BufferAttribute(I, 1));
  /** Normals off the points themselves, so any shape is right. */
  const shade = ({ o, rows, sides }) => { for (let i = 0; i < rows; i++) for (let s = 0; s <= sides; s++) { const k = o + i * (sides + 1), a = (k + (s + 1) % sides) * 3, b = (k + (s - 1 + sides) % sides) * 3, c = (o + min(rows - 1, i + 1) * (sides + 1) + s) * 3, d = (o + max(0, i - 1) * (sides + 1) + s) * 3, e = (k + s) * 3; T.set(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); U.set(P[c] - P[d], P[c + 1] - P[d + 1], P[c + 2] - P[d + 2]); W.crossVectors(T, U).multiplyScalar(sd); if (W.lengthSq() < 1e-18) W.copy(U); W.normalize(); N[e] = W.x; N[e + 1] = W.y; N[e + 2] = W.z; } };
  const C = {}; for (const [k, h] of Object.entries({ hide: HIDE, canvas: CANVAS, stripe: STRIPE, sleeve: SLEEVE })) C[k] = new THREE.Color(h); const paint = (k, c, v) => { col[k * 3] = c.r * v; col[k * 3 + 1] = c.g * v; col[k * 3 + 2] = c.b * v; };
  /** A finger: a round tube along `line`, `thick` at each point. */
  const line = new Float32Array(max(F, TH) * 3), thick = new Float32Array(max(F, TH));
  const tube = (p, across) => { for (let i = 0; i < p.rows; i++) { const a = max(0, i - 1) * 3, b = min(p.rows - 1, i + 1) * 3, c = i * 3; T.set(line[b] - line[a], line[b + 1] - line[a + 1], line[b + 2] - line[a + 2]).normalize(); U.copy(across).addScaledVector(T, -across.dot(T)).normalize(); W.crossVectors(T, U); for (let s = 0; s <= p.sides; s++) { const w = s / p.sides * TAU, k = (p.o + i * (p.sides + 1) + s) * 3, x = cos(w) * thick[i], y = -sin(w) * thick[i]; P[k] = (line[c] + W.x * x + U.x * y) * sd; P[k + 1] = line[c + 1] + W.y * x + U.y * y; P[k + 2] = line[c + 2] + W.z * x + U.z * y; } } const tx = T.x * sd, ty = T.y, tz = T.z; shade(p); for (let s = 0, k = (p.o + (p.rows - 1) * (p.sides + 1)) * 3; s <= p.sides; s++, k += 3) { N[k] = tx; N[k + 1] = ty; N[k + 2] = tz; } };
  const deg = PI / 180, OPEN = [14, 20, 12].map((d) => d * deg), RHO = hold + 0.037, UP = new V3(0, 1, 0), J = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  /** How far each joint of a finger bends when it is shut: every bone lies along the bar it holds, however thick that is, and never in it. */
  const START = [0, -0.006, 0, 0.012].map((d) => -0.028 + d), MOST = [84, 112, 80].map((d) => d * deg), SHUT = FINGERS.map(([, l1, l2, l3, r], n) => { let x = RHO + 0.009, z = START[n], a = 0; const q = hold + r * 1.04; return [l1, l2, l3].map((l, i) => { const d = hypot(x, z), to = Math.atan2(-z, x) + Math.acos(min(1, q / d)), was = a; a += clamp((to < -0.5 ? to + TAU : to) - a, 0, MOST[i]); x -= sin(a) * l; z -= cos(a) * l; return a - was; }); });
  // where along its joints each ring sits (0 in the palm, 1 the knuckle, 4 the tip), and how thick it is there: joints are fatter, the end is round
  const AT = [0, 0.7, 1, 1.4, 1.75, 2, 2.25, 2.75, 3, 3.4, 3.75, 3.94, 4], FAT = [0.95, 1.08, 1.12, 0.98, 0.98, 1.05, 0.97, 0.95, 1, 0.95, 0.76, 0.42, 0], ROUND = 0.3;
  const along = (s, c) => { const j = min(3, floor(s)), n = floor(s + 0.5), t = s - n; if (n > 0 && n < 4 && abs(t) < ROUND) { const A = mix(J[n][c], J[n - 1][c], ROUND), B = mix(J[n][c], J[n + 1][c], ROUND), k = (t + ROUND) / (2 * ROUND); return A * (1 - k) * (1 - k) + 2 * k * (1 - k) * J[n][c] + B * k * k; } return mix(J[j][c], J[j + 1][c], s - j); };
  const THIN = [1.32, 1.3, 1.2, 1.08, 1.0, 1.0, 1.04, 1.0, 0.86, 0.55, 0], tp = [], tq = [], tm = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], rt = hold + 0.036;
  tp.push([hold + 0.052, 0.052, 0.235], [hold + 0.012, 0.128, 0.15], [-0.012, 0.172, rt + 0.030], [-rt * 0.86, 0.182, rt * 0.52], [-rt * 1.02, 0.172, -rt * 0.35]);
  tq.push([hold + 0.052, 0.052, 0.235], [hold + 0.018, 0.142, 0.16], [hold - 0.012, 0.215, 0.10], [hold - 0.03, 0.275, 0.045], [hold - 0.045, 0.32, -0.015]); const THUMBSIDE = new V3(0.35, 0.8, -0.4).normalize();
  let was = -1;
  const grip = (u) => {
    u = clamp(u); if (abs(u - was) < 1e-4) return; was = u;
    fing.forEach((p, n) => {
      const [y, l1, l2, l3, r] = FINGERS[n], late = clamp(u * 1.12 - (3 - n) * 0.04), spread = (1 - u) * 0.16; let a = 0, x = RHO + 0.009, z = START[n], yy = y; J[0][0] = x; J[0][1] = y * 0.985; J[0][2] = z + 0.075; J[1][0] = x; J[1][1] = y; J[1][2] = z;
      [l1, l2, l3].forEach((l, i) => { a += mix(OPEN[i], SHUT[n][i], late); x -= sin(a) * l; z -= cos(a) * l; yy += y * spread * l / 0.1125 * 1.2; J[i + 2][0] = x; J[i + 2][1] = yy; J[i + 2][2] = z; });
      for (let i = 0; i < F; i++) { for (let c = 0; c < 3; c++) line[i * 3 + c] = along(AT[i], c); thick[i] = r * FAT[i]; }
      tube(p, UP);
    });
    for (let i = 0; i < 5; i++) for (let c = 0; c < 3; c++) tm[i][c] = mix(tq[i][c], tp[i][c], u); curve(tm, TH, line); for (let i = 0; i < TH; i++) thick[i] = 0.0375 * THIN[i]; tube(thumb, THUMBSIDE);
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  };
  /** The valleys that run back from between the fingers, 0..1. */
  const cleft = (y, z) => (abs(y) > 0.1 ? 0 : max(0, cos(y / 0.075 * TAU)) ** 2 * (1 - soft(0.03, 0.17, z)));
  // palm and forearm: rounded slabs, one ring after another, from the wrist to the knuckles. [z, middle x, half thick, half wide, middle y]
  const slab = (p, rows, pow, bend) => { rows.forEach(([z, x, ht, hw, y = 0], i) => { for (let s = 0; s <= p.sides; s++) { const w = s / p.sides * TAU, c = cos(w), n = sin(w), k = (p.o + i * (p.sides + 1) + s) * 3; Q.set(x + sign(c) * abs(c) ** pow * ht, y + sign(n) * abs(n) ** pow * hw, z); if (bend) bend(Q); P[k] = Q.x * sd; P[k + 1] = Q.y; P[k + 2] = Q.z; } }); shade(p); };
  const X = hold + 0.052; slab(palm, [[-0.030, X - 0.008, 0.012, 0.120], [-0.022, X - 0.007, 0.028, 0.136], [0.006, X - 0.004, 0.040, 0.146], [0.045, X, 0.050, 0.149], [0.066, X + 0.001, 0.0535, 0.1482], [0.0665, X + 0.001, 0.0555, 0.1495], [0.105, X + 0.004, 0.060, 0.144, 0.002], [0.180, X + 0.002, 0.062, 0.128, 0.002], [0.25, X, 0.058, 0.108], [0.31, X, 0.054, 0.092], [0.37, X, 0.050, 0.086]], 0.66, (v) => { const w = cleft(v.y, v.z); if (v.x > X) v.x -= 0.011 * w; });
  const turnUp = wrist[0], turnSide = wrist[1], hinge = 0.31, bent = (v) => { const f = soft(0.31, 0.40, v.z), z = v.z - hinge, x = v.x - X, a = turnUp * f, b = turnSide * f, x1 = x * cos(a) + z * sin(a), z1 = z * cos(a) - x * sin(a); v.x = X + x1; v.z = hinge + z1 * cos(b) - v.y * sin(b); v.y = v.y * cos(b) + z1 * sin(b); };
  slab(cuff, [[0.296, X, 0.040, 0.078], [0.298, X, 0.068, 0.106], [0.322, X, 0.071, 0.109], [0.3225, X, 0.0695, 0.1075], [0.355, X, 0.072, 0.110], [0.40, X, 0.078, 0.114], [0.475, X, 0.090, 0.122], [0.482, X, 0.084, 0.116], [0.483, X, 0.074, 0.104], [0.70, X, 0.088, 0.112], [1.5, X, 0.115, 0.135]], 0.86, wrist[0] || wrist[1] ? bent : null);
  // colours: hide fingers and palm, canvas back, a stripe at the wrist, a blue sleeve. Darker where fingers lie against each other and where they hold on
  fing.forEach((p) => { for (let i = 0; i < p.rows; i++) for (let s = 0; s <= p.sides; s++) { const w = s / p.sides * TAU, out = cos(w), side = abs(sin(w)); paint(p.o + i * (p.sides + 1) + s, C.hide, (i < 2 ? 0.75 : 1) * (1 - 0.6 * side ** 4) * (out < 0 ? 1 - 0.3 * -out : 1) * (i === 5 ? 0.84 : i === 8 ? 0.88 : 1)); } });
  for (let i = 0; i < TH; i++) for (let s = 0; s <= FS; s++) paint(thumb.o + i * (FS + 1) + s, C.hide, i === 6 ? 0.88 : 1);
  for (let i = 0; i < PR; i++) for (let s = 0; s <= PS; s++) { const back = cos(s / PS * TAU), o = palm.o + i * (PS + 1) + s; paint(o, i < 5 || back < 0.2 ? C.hide : C.canvas, (i < 2 ? 0.62 : i === 4 || i === 5 ? 0.6 : 1) * (back < -0.3 ? 0.75 : 1) * (1 - 0.5 * cleft(P[o * 3 + 1], P[o * 3 + 2])) * (i > 8 ? 0.7 : 1)); }
  for (let i = 0; i < CR; i++) for (let s = 0; s <= CS; s++) paint(cuff.o + i * (CS + 1) + s, i < 3 ? C.stripe : i < 8 ? C.hide : C.sleeve, i === 3 ? 0.55 : i === 7 ? 0.6 : i === 8 ? 0.45 : 1);
  const obj = new THREE.Mesh(g, mat); obj.frustumCulled = false; obj.name = 'glove'; grip(1); return { obj, grip };
}

// ── sparks ──

const HOT = new THREE.Color('#fff3c4'), WARM = new THREE.Color('#ff8a2a'), GRAV = 9;
export function sparks(n = 60, { size = 1 } = {}) {
  const g = new THREE.OctahedronGeometry(1, 0); g.scale(0.5, 0.06, 0.06); const m = new THREE.MeshBasicMaterial({ color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), obj = new THREE.InstancedMesh(g, m, n), M = new THREE.Matrix4(), c = new THREE.Color();
  const p = new Float32Array(n * 3), v = new Float32Array(n * 3), age = new Float32Array(n), life = new Float32Array(n); let next = 0, live = 0, r = 77; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, off = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < n; i++) { obj.setMatrixAt(i, off); obj.setColorAt(i, HOT); } obj.frustumCulled = false; obj.visible = false; obj.renderOrder = 5; obj.name = 'sparks'; obj.instanceMatrix.setUsage(THREE.DynamicDrawUsage); obj.instanceColor.setUsage(THREE.DynamicDrawUsage);
  const own = obj.dispose; obj.dispose = function () { m.dispose(); return own.call(this); };
  return {
    obj, get live() { return live; },
    emit(x, y, z, k = 1, aim = null) { let q = floor(k) + (rnd() < k % 1 ? 1 : 0); for (q = min(q, n); q > 0; q--) { const i = next; next = (next + 1) % n; const a = rnd() * TAU, s = 0.35 + rnd() * 0.75; p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; v[i * 3] = cos(a) * s * 0.6 + (aim ? aim[0] * (0.6 + 0.6 * rnd()) : 0); v[i * 3 + 1] = 0.25 + rnd() * 0.9 + (aim ? aim[1] * (0.6 + 0.6 * rnd()) : 0); v[i * 3 + 2] = sin(a) * s * 0.6 + (aim ? aim[2] * (0.6 + 0.6 * rnd()) : 0); age[i] = 0; life[i] = 0.25 + rnd() * 0.25; } live = max(live, 1); obj.visible = true; },
    step(dt) {
      if (!live) return; live = 0;
      for (let i = 0; i < n; i++) {
        if (!life[i]) continue; age[i] += dt; if (age[i] >= life[i]) { life[i] = 0; obj.setMatrixAt(i, off); continue; } live++; const o = i * 3; v[o + 1] -= GRAV * dt; for (let k = 0; k < 3; k++) p[o + k] += v[o + k] * dt;
        T.set(v[o], v[o + 1], v[o + 2]); const sp = T.length() || 1; T.divideScalar(sp); U.set(0, 0, 1).addScaledVector(T, -T.z); if (U.lengthSq() < 1e-6) U.set(0, 1, 0); U.normalize(); W.crossVectors(U, T); const k = age[i] / life[i], len = 0.03 * size * clamp(sp / 1.4, 0.5, 1.6), w = 0.032 * size * (1 - 0.6 * k);
        M.set(T.x * len, W.x * w, U.x * w, p[o], T.y * len, W.y * w, U.y * w, p[o + 1], T.z * len, W.z * w, U.z * w, p[o + 2], 0, 0, 0, 1); obj.setMatrixAt(i, M); obj.setColorAt(i, c.copy(HOT).lerp(WARM, k).multiplyScalar(1.6 * (1 - k * k)));
      }
      obj.instanceMatrix.needsUpdate = obj.instanceColor.needsUpdate = true; obj.visible = live > 0;
    },
  };
}

// ── a soft dark patch, and kit models ──

export function spot(w, h, strength = 0.5, { round = 0 } = {}) {
  const n = 32, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[(j * n + i) * 4 + 3] = 255 * max(0, 1 - hypot((i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1)) ** 1.5;
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; const g = new THREE.PlaneGeometry(w, h, 1, round ? 16 : 1), m = new THREE.MeshBasicMaterial({ map: t, color: '#05070a', transparent: true, opacity: strength, depthWrite: false, toneMapped: false }), o = new THREE.Mesh(g, m); o.renderOrder = 1; if (round) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getY(i) / round; p.setY(i, sin(a) * round); p.setZ(i, cos(a) * round); } } g.addEventListener('dispose', () => { t.dispose(); m.dispose(); }); return o;
}
export function kit(name, { parts = null, lv = 0, ...opts } = {}, mat = null, mats = null) {
  const skin = lv || null, g = parts ? bits(name, parts, { skin, ...opts }) : whole(name, { skin, ...opts }); if (!g) return null; return new THREE.Mesh(g.clone(), mat || mats?.kit[SKINS[lv]?.mat || 'cloth'] || new THREE.MeshStandardMaterial({ vertexColors: true }));
}
/** Where a named part or mark sits in a kit model: [x, y, z], or null. */
export const at = (name, part) => kitSpot(name, part);

/** Everything above with one window's materials filled in: what a stage gets as `parts`. */
export const partsWith = (mats) => ({
  pipe: (o) => pipe({ mats, ...o }), meshPatch: (o) => meshPatch({ mats, ...o }), bentWire: (p, r, s, o) => bentWire(p, r, s, { mats, ...o }), glove: (o) => glove({ mats, ...o }), sparks, light, spot, curve, triangles, drop, at,
  kit: (name, o, mat) => kit(name, o, mat, mats),
});

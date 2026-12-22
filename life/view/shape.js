// life/view/shape.js — builds the living things: rounded limbs, car bodies, wings. Every corner
// carries a colour, a shine number and which bone moves it, so one animal is one draw.
import * as THREE from 'three';

const tmp = new THREE.Color(), cache = new Map();
export function rgb(hex, k = 1) { if (Array.isArray(hex)) return k === 1 ? hex : hex.map((v) => v * k); const key = hex + k; let c = cache.get(key); if (!c) { tmp.set(hex); cache.set(key, c = [tmp.r * k, tmp.g * k, tmp.b * k]); } return c; }
export const mix = (a, b, t) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]) || 1, unit = (a) => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };

export class Shape {
  constructor() { this.v = []; this.part = 0; this.c = [1, 1, 1]; this.g = 0; this.b = [0, 0, 0]; this.k = 0.5; this.at = null; }
  /** col, shine (0 cloth .. 1 paint, 2 glass), bone (number or [a, b, share of b]), crease in degrees. */
  set({ col, gloss, bone, crease }) { if (col !== undefined) this.c = rgb(col); if (gloss !== undefined) this.g = gloss; if (bone !== undefined) this.b = Array.isArray(bone) ? bone : [bone, bone, 0]; if (crease !== undefined) this.k = Math.cos(crease * Math.PI / 180); this.part++; return this; }
  tri(a, b, c, o = {}) { for (const p of [a, b, c]) { const q = this.at ? this.at(p) : p; this.v.push({ p: q, c: p.c || o.c || this.c, b: p.b || this.b, g: this.g, k: this.k, part: this.part }); } return this; }
  quad(a, b, c, d, o) { this.tri(a, b, c, o); return this.tri(a, c, d, o); }
  /** Flat shape, turned to face dir whichever way the corners run. */
  face(pts, dir, o) { const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])); if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0) pts = [...pts].reverse(); for (let i = 1; i < pts.length - 1; i++) this.tri(pts[0], pts[i], pts[i + 1], o); return this; }
  box(x0, y0, z0, x1, y1, z1) {
    const k = this.k; this.k = 0.9; this.part++; const P = (x, y, z) => [x, y, z];
    this.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)); this.quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0)); this.quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)); this.quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1)); this.quad(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0)); this.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1));
    this.k = k; return this;
  }
  /** A skin over rings. ring = { at: [x,y,z], r: [across, deep], col, bone, n: squareness }. up says which way "deep" points. */
  loft(rings, { seg = 8, up = [0, 0, -1], cap = true, turn = 0 } = {}) {
    this.part++; const R = rings.map((q, i) => {
      const a = rings[Math.max(0, i - 1)].at, b = rings[Math.min(rings.length - 1, i + 1)].at, t = unit(q.dir || sub(b, a)); let u = unit(cross(t, q.up || up)); const w = cross(u, t), [ru, rw] = Array.isArray(q.r) ? q.r : [q.r, q.r], c = q.col ? rgb(q.col) : this.c, bn = q.bone === undefined ? this.b : Array.isArray(q.bone) ? q.bone : [q.bone, q.bone, 0], e = 2 / (q.n || 2);
      return Array.from({ length: seg }, (_, k) => { const g = (k + 0.5) / seg * Math.PI * 2 + turn, C = Math.cos(g), S = Math.sin(g), x = Math.sign(C) * Math.abs(C) ** e * ru, y = Math.sign(S) * Math.abs(S) ** e * (S < 0 && q.back ? rw * q.back : rw), p = [q.at[0] + u[0] * x + w[0] * y, q.at[1] + u[1] * x + w[1] * y, q.at[2] + u[2] * x + w[2] * y]; p.c = q.paint ? rgb(q.paint(C, S) || c) : c; p.b = bn; return p; });
    });
    for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < seg; k++) { const n = (k + 1) % seg; this.quad(R[i][k], R[i + 1][k], R[i + 1][n], R[i][n]); }
    if (cap) for (const [i, s] of [[0, 1], [R.length - 1, -1]]) { const m = [0, 0, 0]; for (const p of R[i]) for (let j = 0; j < 3; j++) m[j] += p[j] / seg; m.c = R[i][0].c; m.b = R[i][0].b; for (let k = 0; k < seg; k++) { const n = (k + 1) % seg; s > 0 ? this.tri(m, R[i][k], R[i][n]) : this.tri(m, R[i][n], R[i][k]); } }
    return this;
  }
  /** Round limb from a to b. */
  limb(a, b, ra, rb, o = {}) { const n = o.n || 3, d = sub(b, a), out = []; for (let i = 0; i <= n; i++) { const t = i / n, bulge = 1 + (o.belly || 0) * Math.sin(Math.PI * t); out.push({ at: [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t], r: (ra + (rb - ra) * t) * bulge, bone: o.bones ? (t <= 0.001 ? o.bones[0] : t > 0.999 ? o.bones[2] ?? o.bones[1] : o.bones[1]) : undefined }); } return this.loft(out, { seg: o.seg || 7, up: o.up || (Math.abs(unit(d)[2]) > 0.9 ? [0, 1, 0] : [0, 0, -1]), cap: o.cap }); }
  ball(at, r, { seg = 8, rings = 5, paint } = {}) { const [a, b, c] = Array.isArray(r) ? r : [r, r, r], out = []; for (let i = 0; i <= rings; i++) { const t = Math.PI * i / rings, s = Math.max(0.02, Math.sin(t)); out.push({ at: [at[0], at[1] - Math.cos(t) * b, at[2]], r: [a * s, c * s], dir: [0, 1, 0], col: paint?.(Math.cos(t)) }); } return this.loft(out, { seg }); }
  /** Wheel or disc whose axle runs along x. */
  disc(x0, x1, y, z, r, n = 14) { const e = []; for (let i = 0; i < n; i++) { const g = i / n * Math.PI * 2; e.push([y + Math.cos(g) * r, z + Math.sin(g) * r]); } for (let i = 0; i < n; i++) { const a = e[i], b = e[(i + 1) % n]; this.face([[x0, ...a], [x1, ...a], [x1, ...b], [x0, ...b]], [0, a[0] + b[0] - 2 * y, a[1] + b[1] - 2 * z]); } this.part++; this.face(e.map((q) => [x1, ...q]), [x1 - x0, 0, 0]); this.part++; return this.face(e.map((q) => [x0, ...q]), [x0 - x1, 0, 0]); }
  get tris() { return this.v.length / 3; }

  /** The corners as points for the card. A corner is one point when its place, part, shading, colour, bones and shine are the same. Counted in
   *  numbers, not in text keys: this runs while somebody walks up the street, and the text keys took as long as the whole rest of the frame. */
  geometry(rigged = false) {
    const V = this.v, n = V.length, F = new Float64Array(n * 3), W = new Float64Array(n), at = new Int32Array(n * 4), own = new Int32Array(n), size = 1 << Math.ceil(Math.log2(n * 2 + 2)), slot = new Int32Array(size).fill(-1), first = []; let groups = 0;
    for (let i = 0; i < n; i += 3) { const f = cross(sub(V[i + 1].p, V[i].p), sub(V[i + 2].p, V[i].p)), l = Math.hypot(...f); if (l > 1e-12) for (let j = i * 3; j < i * 3 + 9; j += 3) { F[j] = f[0] / l; F[j + 1] = f[1] / l; F[j + 2] = f[2] / l; } W[i] = W[i + 1] = W[i + 2] = l; }
    // Corners of one part at one place: own[i] says which place.
    for (let i = 0; i < n; i++) {
      const v = V[i], x = at[i * 4] = Math.round(v.p[0] * 4000), y = at[i * 4 + 1] = Math.round(v.p[1] * 4000), z = at[i * 4 + 2] = Math.round(v.p[2] * 4000), q = at[i * 4 + 3] = v.part; let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(q, 2654435761); h = (h ^ (h >>> 15)) & (size - 1);
      for (;;) { const g = slot[h]; if (g < 0) { slot[h] = own[i] = groups++; first.push(i); break; } const o = first[g] * 4; if (at[o] === x && at[o + 1] === y && at[o + 2] === z && at[o + 3] === q) { own[i] = g; break; } h = (h + 1) & (size - 1); }
    }
    const from = new Int32Array(groups + 1), list = new Int32Array(n), fill = new Int32Array(groups), N = new Float64Array(n * 3); for (let i = 0; i < n; i++) from[own[i] + 1]++; for (let g = 0; g < groups; g++) from[g + 1] += from[g]; for (let i = 0; i < n; i++) list[from[own[i]] + fill[own[i]]++] = i;
    for (let i = 0; i < n; i++) {
      if (W[i] <= 1e-12) continue; const x = F[i * 3], y = F[i * 3 + 1], z = F[i * 3 + 2], k = Math.min(V[i].k, 0.9999), g = own[i]; let a = 0, b = 0, c = 0;
      for (let m = from[g]; m < from[g + 1]; m++) { const o = list[m], j = o * 3; if (W[o] > 1e-12 && F[j] * x + F[j + 1] * y + F[j + 2] * z >= k) { a += F[j] * W[o]; b += F[j + 1] * W[o]; c += F[j + 2] * W[o]; } }
      const l = Math.hypot(a, b, c), ok = l > 1e-9; N[i * 3] = ok ? a / l : x; N[i * 3 + 1] = ok ? b / l : y; N[i * 3 + 2] = ok ? c / l : z;
    }
    // Colours and bones are lists handed about by the shapes above: each gets a number, the same one when it reads the same.
    const names = new Map(), seen = new Map(), id = (o, text) => { let k = seen.get(o); if (k === undefined) { const s = text(o); k = names.get(s); if (k === undefined) names.set(s, k = names.size); seen.set(o, k); } return k; }, tint = (c) => `${c[0].toFixed(3)},${c[1].toFixed(3)},${c[2].toFixed(3)}`, bones = (b) => `b${b}`;
    const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), Cc = new Float32Array(n * 3), Gg = new Float32Array(n), Bi = new Uint16Array(rigged ? n * 4 : 0), Bw = new Float32Array(rigged ? n * 4 : 0), I = [], head = new Int32Array(groups).fill(-1), next = new Int32Array(n), look = new Int32Array(n * 5), shine = new Float64Array(n); let e = 0;
    for (let i = 0; i < n; i++) {
      if (W[i] <= 1e-12) continue; const v = V[i], j = i * 3, a = Math.round(N[j] * 100), b = Math.round(N[j + 1] * 100), c = Math.round(N[j + 2] * 100), t = id(v.c, tint), w = id(v.b, bones), g = own[i]; let k = head[g]; while (k >= 0 && !(look[k * 5] === a && look[k * 5 + 1] === b && look[k * 5 + 2] === c && look[k * 5 + 3] === t && look[k * 5 + 4] === w && shine[k] === v.g)) k = next[k];
      if (k < 0) { k = e++; next[k] = head[g]; head[g] = k; look.set([a, b, c, t, w], k * 5); shine[k] = Gg[k] = v.g; P.set(v.p, k * 3); Nn.set([N[j], N[j + 1], N[j + 2]], k * 3); Cc.set(v.c, k * 3); if (rigged) { Bi[k * 4] = v.b[0]; Bi[k * 4 + 1] = v.b[1]; Bw[k * 4] = 1 - v.b[2]; Bw[k * 4 + 1] = v.b[2]; } } I.push(k);
    }
    const G = new THREE.BufferGeometry(), A = (name, a, s) => G.setAttribute(name, new THREE.BufferAttribute(a.slice(0, e * s), s)); A('position', P, 3); A('normal', Nn, 3); A('color', Cc, 3); A('aGloss', Gg, 1); if (rigged) { A('skinIndex', Bi, 4); A('skinWeight', Bw, 4); } G.setIndex(I); G.computeBoundingSphere(); return G;
  }
}

/** Bones standing straight in the rest pose. list = { name: [parent, x, y, z] } in body feet. */
export function makeRig(list, geo, mat, reach) {
  const names = Object.keys(list), B = {}, bones = names.map((n) => { const b = new THREE.Bone(); b.name = n; B[n] = b; return b; });
  names.forEach((n, i) => { const [p, x, y, z] = list[n]; if (p) { const q = list[p]; bones[i].position.set(x - q[1], y - q[2], z - q[3]); B[p].add(bones[i]); } else bones[i].position.set(x, y, z); bones[i].userData.rest = bones[i].position.clone(); });
  const inv = names.map((n) => new THREE.Matrix4().makeTranslation(-list[n][1], -list[n][2], -list[n][3])), mesh = new THREE.SkinnedMesh(geo, mat); for (const n of names) if (!list[n][0]) mesh.add(B[n]); mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4()); mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, reach * 0.5, 0), reach); mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-reach, -1, -reach), new THREE.Vector3(reach, reach, reach)); return { mesh, B, bones };
}
export const boneIds = (list) => Object.fromEntries(Object.keys(list).map((n, i) => [n, i]));

/** Two straight pieces reaching from a joint to a spot. Angles to turn each, in the side plane; bend 1 = knee forward. */
export function reach2(fwd, down, l1, l2, bend, out = {}) {
  const D = Math.min(l1 + l2 - 0.004, Math.max(Math.abs(l1 - l2) + 0.02, Math.hypot(fwd, down))), phi = Math.atan2(fwd, down), a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D)))), b = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + l2 * l2 - D * D) / (2 * l1 * l2))));
  out.top = phi + a * bend; out.low = -(Math.PI - b) * bend; return out;
}

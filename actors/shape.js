// actors/shape.js — piles shapes into one mesh, with a colour on every face and, for
// people, the bones each corner follows. Feet. One Shape = one draw.
import * as THREE from 'three';

const col = new THREE.Color();
const rgb = (c) => { col.set(c); return [col.r, col.g, col.b]; };
const V = THREE.Vector3;

export class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.si = []; this.sw = []; this.base = new THREE.Matrix4(); }

  _v(p, n, c, w) {
    this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c[0], c[1], c[2]);
    const a = w ? w[0] : [0, 1], b = w && w[1] ? w[1] : [0, 0];
    this.si.push(a[0], b[0], 0, 0); this.sw.push(a[1], b[1], 0, 0);
  }

  /**
   * Skin stretched over rings. rings[i] = { c: [x,y,z], pts(j, seg) -> [x,y,z] } is made by the
   * helpers below; colour(i, j) colours the quad between ring i and i+1; weight(i) -> [[bone, w], [bone, w]].
   */
  loft(rings, seg, colour, weight = null) {
    const full = seg; if (this.light) seg = Math.max(4, Math.round(seg * 0.45));     // the far-away version: fewer sides, same colours
    const R = rings.length, P = rings.map((r) => { const a = []; for (let j = 0; j < seg; j++) a.push(new V(...r.at(j / seg * Math.PI * 2))); return a; });
    const mid = rings.map((r) => new V(...r.c));
    const N = P.map(() => []), du = new V(), dv = new V(); let vote = 0;
    for (let i = 0; i < R; i++) for (let j = 0; j < seg; j++) {
      du.subVectors(P[Math.min(i + 1, R - 1)][j], P[Math.max(i - 1, 0)][j]);
      dv.subVectors(P[i][(j + 1) % seg], P[i][(j + seg - 1) % seg]);
      const n = new V().crossVectors(du, dv);
      if (n.lengthSq() < 1e-12) { n.subVectors(mid[i], mid[i === 0 ? 1 : i - 1]); n.pole = true; } // a closed end points along the limb
      n.normalize(); N[i].push(n);
      if (!n.pole) vote += n.dot(du.subVectors(P[i][j], mid[i])) > 0 ? 1 : -1;
    }
    if (vote < 0) for (const r of N) for (const n of r) if (!n.pole) n.negate();
    const cc = typeof colour === 'function' ? (i, j, a, b) => colour(i, Math.floor((j + 0.5) * full / seg), a, b) : () => colour;
    for (let i = 0; i < R - 1; i++) {
      const w0 = weight?.(i), w1 = weight?.(i + 1);
      for (let j = 0; j < seg; j++) {
        const k = (j + 1) % seg, c = rgb(cc(i, j, P[i][j], P[i + 1][k]));
        const q = [[i, j, w0], [i, k, w0], [i + 1, k, w1], [i + 1, j, w1]];
        const order = vote > 0 ? [0, 3, 2, 0, 2, 1] : [0, 1, 2, 0, 2, 3];
        for (const o of order) { const [a, b, w] = q[o]; this._v(P[a][b], N[a][b], c, w); }
      }
    }
    for (const [i, k, ci] of [[0, 1, 0], [R - 1, R - 2, R - 2]]) {            // close open ends with a flat lid
      if (!N[i][0] || N[i][0].pole) continue; const n = new V().subVectors(mid[i], mid[k]); if (n.lengthSq() < 1e-9) continue; n.normalize();
      for (let j = 0; j < seg; j++) { const a = P[i][j], b = P[i][(j + 1) % seg], w = weight?.(i), c = rgb(cc(ci, j, a, b)); du.subVectors(b, a).cross(dv.subVectors(mid[i], a)); const t = du.dot(n) > 0 ? [a, b, mid[i]] : [b, a, mid[i]]; for (const q of t) this._v(q, n, c, w); }
    }
    return this;
  }

  /** Any three.js shape, coloured, moved by a matrix. bone for people. */
  add(geo, colour, m = null, bone = null) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, p = new V(), n = new V();
    const mat = m || new THREE.Matrix4(), nm = new THREE.Matrix3().getNormalMatrix(mat), flip = mat.determinant() < 0;
    const fn = typeof colour === 'function' ? colour : null, c0 = fn ? null : rgb(colour), w = bone == null ? null : [[bone, 1]];
    const order = flip ? [0, 2, 1] : [0, 1, 2];
    for (let i = 0; i < P.count; i += 3) {
      let c = c0;
      if (fn) { p.set(0, 0, 0); for (let k = 0; k < 3; k++) { n.fromBufferAttribute(P, i + k); p.add(n); } c = rgb(fn(p.multiplyScalar(1 / 3))); }
      for (const k of order) { p.fromBufferAttribute(P, i + k).applyMatrix4(mat); n.fromBufferAttribute(N, i + k).applyMatrix3(nm).normalize(); this._v(p, n, c, w); }
    }
    return this;
  }
  box(w, h, d, x, y, z, colour, o = {}) { return this.add(o.r === 0 || this.light ? new THREE.BoxGeometry(w, h, d) : rbox(w, h, d, o.r ?? Math.min(w, h, d) * 0.18, o.s ?? 1), colour, at(x, y, z, o.rx, o.ry, o.rz), o.bone); }
  /** Round bar between two points. */
  bar(a, b, r, colour, seg = 8, bone = null, r1 = r) {
    const A = new V(...a), B = new V(...b), L = A.distanceTo(B), q = new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), B.clone().sub(A).normalize());
    return this.add(new THREE.CylinderGeometry(r1, r, L, this.light ? 4 : seg), colour, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new V(1, 1, 1)), bone);
  }
  ball(r, x, y, z, colour, o = {}) { const m = at(x, y, z, o.rx, o.ry, o.rz); if (o.scale) m.scale(new V(...o.scale)); return this.add(new THREE.SphereGeometry(r, this.light ? 6 : o.seg || 12, this.light ? 4 : o.rows || 8, 0, Math.PI * 2, 0, o.cut || Math.PI), colour, m, o.bone); }
  /** Side outline [[z, y], ...] (or a THREE.Shape drawn in z,y) given width w, centred on x. */
  slab(outline, w, x, colour, o = {}) {
    let s = outline; if (Array.isArray(s)) { s = new THREE.Shape(); outline.forEach(([z, y], i) => i ? s.lineTo(z, y) : s.moveTo(z, y)); }
    const b = o.bevel ?? 0.04, g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: o.bs ?? 2, curveSegments: o.cs ?? 8, steps: 1 });
    g.translate(0, 0, -(w - 2 * b) / 2);
    // drawn in (z, y, depth) -> turned so the outline lies along z and depth runs along x
    const m = new THREE.Matrix4().set(0, 0, -1, x, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
    if (o.warp) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const r = o.warp(P.getX(i), P.getY(i), P.getZ(i)); P.setXYZ(i, r[0], r[1], r[2]); } g.computeVertexNormals(); }
    return this.add(g, colour, m, o.bone);
  }

  /** Pour another Shape into this one, moved by m, colours kept. */
  merge(T, m = new THREE.Matrix4()) {
    const p = new V(), nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < T.p.length; i += 3) { p.set(T.p[i], T.p[i + 1], T.p[i + 2]).applyMatrix4(m); this.p.push(p.x, p.y, p.z); p.set(T.n[i], T.n[i + 1], T.n[i + 2]).applyMatrix3(nm).normalize(); this.n.push(p.x, p.y, p.z); }
    for (const k of ['c', 'si', 'sw']) for (const v of T[k]) this[k].push(v);
    return this;
  }

  get count() { return this.p.length / 3; }
  geometry(skin = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (skin) { g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); }
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat, shadow = true) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = shadow; m.receiveShadow = true; return m; }
}

export function at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new V(1, 1, 1)); }

/** Box with rounded edges. */
export function rbox(w, h, d, r, s = 1) {
  r = Math.min(r, w / 2, h / 2, d / 2); const seg = s * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg).toNonIndexed(), P = g.attributes.position, N = g.attributes.normal, n = new V(), p = new V(), half = 0.5 / seg;
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i); n.set(p.x - Math.sign(p.x) * half, p.y - Math.sign(p.y) * half, p.z - Math.sign(p.z) * half).normalize();
    P.setXYZ(i, Math.sign(p.x) * (w / 2 - r) + n.x * r, Math.sign(p.y) * (h / 2 - r) + n.y * r, Math.sign(p.z) * (d / 2 - r) + n.z * r);
    N.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

/** A level ring round (x, z) at height y: half-width rx, half-depth rz, e = squareness (2 round, 4 boxy). */
export const ring = (x, y, z, rx, rz = rx, e = 2) => ({
  c: [x, y, z], at(a) { const c = Math.cos(a), s = Math.sin(a), k = 2 / e; return [x + Math.sign(c) * Math.abs(c) ** k * rx, y, z + Math.sign(s) * Math.abs(s) ** k * rz]; },
});
/** A ring standing across the z direction (for boots, bonnets): centre y, half-width rx, half-height ry. */
export const hoop = (x, y, z, rx, ry = rx, e = 2, tilt = 0) => ({
  c: [x, y, z], at(a) { const c = Math.cos(a), s = Math.sin(a), k = 2 / e, v = Math.sign(s) * Math.abs(s) ** k * ry; return [x + Math.sign(c) * Math.abs(c) ** k * rx, y + v, z + v * tilt]; },
});

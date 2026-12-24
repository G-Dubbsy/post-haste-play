// view/builder.js — piles shapes into one big mesh. Every corner carries a colour and a
// "skin" number the paint shader turns into siding, brick, shingles and so on, so a whole
// block of houses is a single draw.
import * as THREE from 'three';
import { riseAt, onRise } from '../shared/rise.js';

export const SKIN = { plain: 0, siding: 1, brick: 2, shingle: 3, batten: 4, glass: 5, concrete: 6, asphalt: 7, boards: 8, leafy: 9, gdoor: 10, shake: 11, water: 12, paver: 13, dirt: 14, stone: 15, lawn: 16, car: 17, planks: 18, stripes: 19, field: 20, stucco: 21, flag: 22, river: 23 };

const cache = new Map(), tmp = new THREE.Color();
export function C(hex, k = 1) {
  const key = hex + k; let c = cache.get(key);
  if (!c) { tmp.set(hex); c = [tmp.r * k, tmp.g * k, tmp.b * k]; cache.set(key, c); }
  return c;
}

/** Which way a flat outline faces; copes with corners that sit on top of each other. */
function facing(pts) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
  const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
}

export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.m = []; this.i = []; this.f = { x: 0, y: 0, z: 0, c: 1, s: 0 }; this.stack = []; this.warp = null; }
  push(x, y, z, rot = 0) {
    const f = this.f, c = Math.cos(rot), s = Math.sin(rot); this.stack.push(f);
    this.f = { x: f.x + x * f.c + z * f.s, y: f.y + y, z: f.z - x * f.s + z * f.c, c: f.c * c - f.s * s, s: f.s * c + f.c * s };
    return this;
  }
  pop() { this.f = this.stack.pop(); return this; }
  vert(p, n, col, u, v, m) {
    const f = this.f; let x = f.x + p[0] * f.c + p[2] * f.s, y = f.y + p[1], z = f.z - p[0] * f.s + p[2] * f.c;
    if (this.warp) [x, y, z] = this.warp(x, y, z);
    this.p.push(x, y, z); this.n.push(n[0] * f.c + n[2] * f.s, n[1], -n[0] * f.s + n[2] * f.c);
    this.c.push(col[0], col[1], col[2]); this.u.push(u, v); this.m.push(m);
    return this.p.length / 3 - 1;
  }
  /** Flat polygon, corners counter-clockwise from outside. shade = per-corner darkening. */
  poly(pts, col, skin = 0, o = {}) {
    const n = facing(pts);
    // Skin runs level across a wall and up a slope, in feet.
    let t = Math.abs(n[1]) > 0.98 ? [1, 0, 0] : (() => { const h = Math.hypot(n[0], n[2]); return [n[2] / h, 0, -n[0] / h]; })();
    const bt = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
    const first = []; const nn = o.normal || n;
    pts.forEach((p, k) => {
      const s = o.shade ? o.shade[k] : 1, cc = s === 1 ? col : [col[0] * s, col[1] * s, col[2] * s];
      const uv = o.uv ? o.uv[k] : [p[0] * t[0] + p[1] * t[1] + p[2] * t[2], p[0] * bt[0] + p[1] * bt[1] + p[2] * bt[2]];
      first.push(this.vert(p, nn, cc, uv[0], uv[1], skin));
    });
    for (let k = 1; k < first.length - 1; k++) this.i.push(first[0], first[k], first[k + 1]);
  }
  /** Box by its two corners. o.skip: letters of faces to leave out (f b l r t d). o.ao darkens wall feet. */
  box(x0, y0, z0, x1, y1, z1, col, skin = 0, o = {}) {
    const sk = o.skip || 'd', a = o.ao ?? 0.86, sh = [a, a, 1, 1], top = o.top || col, ts = o.topSkin ?? skin;
    if (!sk.includes('f')) this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], col, skin, { shade: sh });
    if (!sk.includes('b')) this.poly([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], col, skin, { shade: sh });
    if (!sk.includes('l')) this.poly([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], col, skin, { shade: sh });
    if (!sk.includes('r')) this.poly([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], col, skin, { shade: sh });
    if (!sk.includes('t')) this.poly([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], top, ts);
    if (!sk.includes('d')) this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8], skin);
  }
  flat(x0, z0, x1, z1, y, col, skin = 0, o) { this.poly([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], col, skin, o); }
  /** Upright round: r0 at the foot, r1 at the top. */
  cyl(x, y0, z, r0, r1, h, seg, col, skin = 0, o = {}) {
    const ring = [], k0 = o.ao ?? 0.85;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), n = [c, (r0 - r1) / h, s];
      ring.push([this.vert([x + c * r0, y0, z + s * r0], n, [col[0] * k0, col[1] * k0, col[2] * k0], a * r0, 0, skin), this.vert([x + c * r1, y0 + h, z + s * r1], n, col, a * r0, h, skin)]);
    }
    for (let i = 0; i < seg; i++) { const [a, b] = ring[i], [c, d] = ring[i + 1]; this.i.push(a, b, d, a, d, c); }
    if (o.cap !== false && r1 > 0.01) { const t = o.top || col, pts = []; for (let i = seg - 1; i >= 0; i--) { const a = i / seg * Math.PI * 2; pts.push([x + Math.cos(a) * r1, y0 + h, z + Math.sin(a) * r1]); } this.poly(pts, t, o.topSkin ?? skin); }
  }
  /** Square bar between two points. */
  bar(a, b, r, col, skin = 0, seg = 4) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1; d[0] /= L; d[1] /= L; d[2] /= L;
    const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let s = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]; const sl = Math.hypot(...s); s = s.map((v) => v / sl);
    const t = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]];
    let prev = null;
    for (let i = 0; i <= seg; i++) {
      const g = (i + 0.5) / seg * Math.PI * 2, c = Math.cos(g), q = Math.sin(g), n = [s[0] * c + t[0] * q, s[1] * c + t[1] * q, s[2] * c + t[2] * q];
      const v0 = this.vert([a[0] + n[0] * r, a[1] + n[1] * r, a[2] + n[2] * r], n, col, i * r, 0, skin), v1 = this.vert([b[0] + n[0] * r, b[1] + n[1] * r, b[2] + n[2] * r], n, col, i * r, L, skin);
      if (prev) this.i.push(prev[0], prev[1], v1, prev[0], v1, v0);
      prev = [v0, v1];
    }
  }
  /** Same as poly, but turned to face `dir` whichever way the corners were listed. */
  out(pts, dir, col, skin = 0, o = {}) {
    const f = facing(pts), d = f[0] * dir[0] + f[1] * dir[1] + f[2] * dir[2];
    if (d < 0) { pts = [...pts].reverse(); o = { ...o, shade: o.shade && [...o.shade].reverse(), uv: o.uv && [...o.uv].reverse() }; }
    this.poly(pts, col, skin, o);
  }
  /** Outline (list of [z, y]) pushed out along x from x0 to x1. Works for shapes you can see all of from the middle. */
  extrude(out, x0, x1, col, skin = 0, o = {}) {
    let cz = 0, cy = 0; for (const [z, y] of out) { cz += z / out.length; cy += y / out.length; }
    for (let k = 0; k < out.length; k++) {
      const [z0, y0] = out[k], [z1, y1] = out[(k + 1) % out.length]; let n = [0, z1 - z0, -(y1 - y0)];
      if (n[1] * ((y0 + y1) / 2 - cy) + n[2] * ((z0 + z1) / 2 - cz) < 0) n = [0, -n[1], -n[2]];
      this.out([[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]], n, o.sideCol?.(k) || col, o.sideSkin?.(k) ?? skin);
    }
    if (!o.open) { this.fan(out.map(([z, y]) => [x1, y, z]), [1, 0, 0], col, skin); this.fan(out.map(([z, y]) => [x0, y, z]), [-1, 0, 0], col, skin); }
  }
  /** Flat shape drawn as a fan from its middle, for outlines that are not convex. */
  fan(pts, dir, col, skin = 0) {
    const c = [0, 0, 0]; for (const p of pts) for (let k = 0; k < 3; k++) c[k] += p[k] / pts.length;
    for (let k = 0; k < pts.length; k++) this.out([c, pts[k], pts[(k + 1) % pts.length]], dir, col, skin);
  }
  /** Lay what was drawn from corner v0 and triangle number i0 on over the hills H (gen/hills.js): long pieces are cut so they follow the ground. An edge two pieces share is cut in the same spots, so no gaps open. */
  settle(H, v0 = 0, i0 = 0, far = 30, fine = 6) {      // fine: the same on the hill of a Project (shared/rise.js), which is rounder
    if (!H) return this; const { p, n, c, u, m } = this, mids = new Map(), todo = this.i.splice(i0), done = this.i;
    const mid = (a, b) => { const k = a < b ? a * 67108864 + b : b * 67108864 + a; let q = mids.get(k); if (q === undefined) { q = p.length / 3; for (const [l, w] of [[p, 3], [n, 3], [c, 3], [u, 2]]) for (let j = 0; j < w; j++) l.push((l[a * w + j] + l[b * w + j]) / 2); m.push(m[a]); mids.set(k, q); } return q; }, gap = (a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 2] - p[b * 3 + 2]);
    while (todo.length) {
      const e = todo.pop(), b = todo.pop(), a = todo.pop(), xs = [p[a * 3], p[b * 3], p[e * 3]], zs = [p[a * 3 + 2], p[b * 3 + 2], p[e * 3 + 2]]; if (Math.min(...xs) >= H.x1 || Math.max(...xs) <= H.x0 || Math.min(...zs) >= H.v || Math.max(...zs) <= -H.v) { done.push(a, b, e); continue; }
      const g = (a, b) => gap(a, b) / (onRise(p[a * 3], p[a * 3 + 2], p[b * 3], p[b * 3 + 2]) ? fine : far), ab = g(a, b), be = g(b, e), ea = g(e, a), L = Math.max(ab, be, ea); if (L <= 1) done.push(a, b, e); else if (L === ab) { const q = mid(a, b); todo.push(a, q, e, q, b, e); } else if (L === be) { const q = mid(b, e); todo.push(a, b, q, a, q, e); } else { const q = mid(e, a); todo.push(a, b, q, q, b, e); }
    }
    for (let k = v0; k < m.length; k++) { const x = p[k * 3], z = p[k * 3 + 2]; if (x <= H.x0 || x >= H.x1) continue; const y = H.y(x, z); p[k * 3 + 1] += y; if (n[k * 3 + 1] > 0.98) { const sx = (H.y(x + 1, z) - H.y(x - 1, z) + riseAt(x + 1, z) - riseAt(x - 1, z)) / 2, sz = (H.y(x, z + 1) - H.y(x, z - 1) + riseAt(x, z + 1) - riseAt(x, z - 1)) / 2; if (sx || sz) { const l = Math.hypot(sx, 1, sz); n[k * 3] = -sx / l; n[k * 3 + 1] = 1 / l; n[k * 3 + 2] = -sz / l; } } }
    return this;
  }
  get tris() { return this.i.length / 3; }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2));
    g.setAttribute('aSkin', new THREE.BufferAttribute(new Float32Array(this.m), 1));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; return m;
  }
}

// view/leaves.js — everything that grows: one leaf picture sheet drawn in code, one
// material, trees built from leaf cards whose light runs smoothly over the whole crown.
import * as THREE from 'three';
import { dress, U } from './paint.js';
import { C } from './builder.js';
import { stream } from '../gen/rand.js';

const T = { broad: 0, broad2: 1, needle: 2, flower: 3, bark: 4, wholeTree: 5, wholeFir: 6, fine: 7, grass: 8, dense: 9, blob: 10 };
const GRID = 4, PX = 256;

function sheet(R) {
  const cv = document.createElement('canvas'); cv.width = cv.height = GRID * PX; const g = cv.getContext('2d', { willReadFrequently: true });
  const tile = (i, fn, m = 9) => { g.save(); g.translate((i % GRID) * PX, Math.floor(i / GRID) * PX); g.beginPath(); g.rect(m, m, PX - 2 * m, PX - 2 * m); g.clip(); fn(); g.restore(); };
  const leaf = (x, y, a, l, w, v) => { g.save(); g.translate(x, y); g.rotate(a); const k = Math.round(v * 255); g.fillStyle = `rgb(${k},${k},${Math.round(k * 0.9)})`; g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, -w, l / 2, 0); g.quadraticCurveTo(0, w, -l / 2, 0); g.fill(); g.strokeStyle = `rgba(255,255,235,.16)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-l / 2, 0); g.lineTo(l / 2, 0); g.stroke(); g.restore(); };
  const clump = (n, rad, l, w, lo = 0.5, ragged = 0) => { const p1 = R.range(0, 6), p2 = R.range(0, 6); for (let i = 0; i < n; i++) { const a = R.range(0, 6.283), t = i / n, r = rad * Math.pow(R.next(), 0.5 + ragged * 0.35) * (1 + ragged * (0.10 + 0.13 * Math.sin(a * 3 + p1) + 0.12 * Math.sin(a * 7 + p2))), x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 0.92; leaf(x, y, a + R.range(-0.9, 0.9), l * R.range(0.7, 1.25), w * R.range(0.8, 1.2), lo + (1 - lo) * t * R.range(0.8, 1)); } };
  tile(T.broad, () => clump(330, 92, 23, 9, 0.5, 1));
  tile(T.broad2, () => clump(300, 93, 21, 11, 0.5, 1));
  tile(T.fine, () => clump(340, 96, 15, 7, 0.6, 1));
  tile(T.dense, () => clump(420, 102, 22, 10, 0.42));
  tile(T.needle, () => { for (let k = 0; k < 16; k++) { const x0 = 128 + R.range(-8, 8), a = Math.PI / 2 + (k - 7.5) / 7.5 * 1.05, L = R.range(180, 230) * (1 - Math.abs(k - 7.5) / 30); for (let t = 0.06; t < 1; t += 0.024) { const x = x0 + Math.cos(a) * L * t, y = 16 + Math.sin(a) * L * t; for (const s of [-1, 1]) leaf(x, y, a + s * 0.75, 30 * (1.1 - t * 0.6), 6, R.range(0.5, 0.78) + t * 0.22); } } });
  tile(T.flower, () => { clump(60, 92, 24, 8, 0.35); for (let i = 0; i < 46; i++) { const a = R.range(0, 6.28), r = 98 * Math.sqrt(R.next()), x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, s = R.range(9, 14); for (let p = 0; p < 5; p++) { const b = p / 5 * 6.283 + a; g.fillStyle = p % 2 ? '#fff' : '#eee'; g.beginPath(); g.arc(x + Math.cos(b) * s * 0.6, y + Math.sin(b) * s * 0.6, s * 0.55, 0, 7); g.fill(); } g.fillStyle = '#d8c070'; g.beginPath(); g.arc(x, y, s * 0.3, 0, 7); g.fill(); } });
  tile(T.bark, () => { g.fillStyle = '#a8a09a'; g.fillRect(0, 0, PX, PX); for (let i = 0; i < 150; i++) { const v = R.int(90, 200); g.strokeStyle = `rgba(${v},${v - 6},${v - 14},.6)`; g.lineWidth = R.range(2, 7); const x = R.range(0, PX); g.beginPath(); g.moveTo(x, R.range(-20, 200)); g.lineTo(x + R.range(-8, 8), R.range(60, 280)); g.stroke(); } }, 0);
  const ball = (cx, cy, rx, ry, n, lo, hi) => { for (let i = 0; i < n; i++) { const a = R.range(0, 6.283), r = Math.sqrt(R.next()), x = cx + Math.cos(a) * r * rx, y = cy + Math.sin(a) * r * ry, up = 1 - (y - cy + ry) / (2 * ry); leaf(x, y, R.range(0, 6.28), R.range(11, 18), 8, lo + (hi - lo) * Math.min(1, up * 0.8 + R.range(0, 0.3))); } };
  tile(T.wholeTree, () => { g.fillStyle = '#6e655c'; g.fillRect(122, 170, 11, 82); for (let k = 0; k < 9; k++) ball(128 + R.range(-52, 52), 92 + R.range(-46, 44), 48, 40, 110, 0.42, 0.98); });
  tile(T.wholeFir, () => { g.fillStyle = '#5c5249'; g.fillRect(123, 225, 9, 28); for (let y = 10; y < 236; y += 6) { const w = (y - 4) * 0.34 * (0.82 + 0.18 * Math.sin(y * 0.7)); for (let k = 0; k < 16; k++) leaf(128 + R.range(-w, w), y + R.range(-3, 8), R.pick([0.5, 2.6]) + R.range(-0.2, 0.2), 24, 6, R.range(0.45, 0.95)); } });
  tile(T.blob, () => { for (let k = 0; k < 7; k++) ball(128 + R.range(-36, 36), 128 + R.range(-36, 36), 68, 62, 120, 0.45, 1); });
  tile(T.grass, () => { for (let i = 0; i < 46; i++) { const x = R.range(50, 206), h = R.range(90, 235), b = R.range(-44, 44), v = R.int(130, 250); g.fillStyle = `rgb(${v},${v},${v * 0.85 | 0})`; g.beginPath(); g.moveTo(x - 4, 254); g.quadraticCurveTo(x - 2 + b * 0.2, 254 - h * 0.6, x + b, 254 - h); g.quadraticCurveTo(x + 5 + b * 0.2, 254 - h * 0.5, x + 5, 254); g.fill(); } });
  // Give the see-through pixels a leaf colour too, so edges never fringe dark.
  const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data, out = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; out[i] = a > 8 ? d[i] : 165; out[i + 1] = a > 8 ? d[i + 1] : 165; out[i + 2] = a > 8 ? d[i + 2] : 150; out[i + 3] = a; }
  const t = new THREE.DataTexture(out, cv.width, cv.height, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const SWAY = /* glsl */`
  vec3 sway(vec3 p, vec3 w, float k, float t){
    float ph = w.x*.045 + w.z*.037; float g = .55+.45*sin(t*.45 + ph*.6);
    float big = (sin(t*1.15+ph)+.5*sin(t*2.3+ph*1.7))*g; float fl = sin(t*5.2+w.x*1.3+w.y*1.7+w.z*1.1)*.5+sin(t*7.7+w.y*2.3)*.3;
    return vec3(big*.42*k + fl*.10*k, fl*.06*k, big*.26*k + fl*.09*k);
  }`;
/** While you drive, the leaves between the camera and what you drive go thin (actors/camera.js fills this in every frame; k 0 = off).
 *  at: the machine, tail: the back end of what it tows, both in the world. k: how thin, 0..1. r: feet round them that are clear.
 *  Two numbers for the one leaf material, so every tree obeys at no cost. Trunks, hedges, flowers, grass and all the shadows stay. */
export const SEE = { uSeeAt: { value: new THREE.Vector4(0, 0, 0, 0) }, uSeeTail: { value: new THREE.Vector4(0, 0, 0, 8) } };
// the leaf's place is laid flat at the machine's distance, so "r feet" is r feet at the machine; the edge is eaten away in leaf-sized bites, never faded
const THIN = /* glsl */`if (uSeeAt.w > 0.) { int tk = int(vMapUv.x*4.) + 4*int(vMapUv.y*4.); vec3 a = uSeeAt.xyz - cameraPosition, b = uSeeTail.xyz - cameraPosition; float far = length(a); vec3 ax = a/far; float dp = dot(vRay, ax);
      if (tk != 3 && tk != 4 && tk != 8 && tk != 9 && dp > 0. && dp < far + 6.) { vec3 f = vRay*(far/dp) - a, t = b*(far/max(dot(b, ax), 4.)) - a; float d = length(f - t*clamp(dot(f, t)/max(dot(t, t), .01), 0., 1.));
        float thin = uSeeAt.w*(1. - smoothstep(uSeeTail.w, uSeeTail.w*1.9, d))*(1. - smoothstep(far - 2., far + 6., dp)); if (textureLod(uNoise, vMapUv*4., 0.).g*.98 + .01 < thin) discard; } }`;
export function makeLeafMats(R) {
  const map = sheet(R);
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, alphaToCoverage: true });
  const vertPars = `attribute float aTint, aSway; attribute vec3 iTint; varying vec3 vTint; uniform float uTime, uWind;\n${SWAY}`;
  const move = `vTint = mix(vec3(1.), iTint, aTint);
    #ifdef USE_INSTANCING
      vec3 ww = (instanceMatrix * vec4(position,1.)).xyz; transformed += inverse(mat3(instanceMatrix)) * sway(position, ww, aSway*uWind, uTime);
    #else
      transformed += sway(position, position, aSway*uWind, uTime);
    #endif`;
  dress(m, {
    out: true, vertPars, vert: move, pars: 'varying vec3 vTint; uniform vec4 uSeeAt, uSeeTail;',
    color: /* glsl */`${THIN} wxLow = .07;
      diffuseColor.rgb *= vTint; { vec2 px = vMapUv * ${GRID * PX}.; float lod = .5*log2(max(dot(dFdx(px),dFdx(px)), dot(dFdy(px),dFdy(px)))); diffuseColor.a *= 1. + max(0., lod)*.28;
      int tl = int(vMapUv.x*4.) + 4*int(vMapUv.y*4.); if (tl == 0 || tl == 1 || tl == 7 || tl == 9 || tl == 10) { vec3 gn = normalize(cross(dFdx(vRay), dFdy(vRay))); diffuseColor.a *= smoothstep(.15, .46, abs(dot(gn, normalize(vRay)))); } }`,
    normal: 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    light: /* glsl */`{ vec3 rd = normalize(vRay); float back = pow(max(dot(rd, uSunDir), 0.), 5.); outgoingLight += diffuseColor.rgb*diffuseColor.rgb*uSunCol*back*.55; }`,
  });
  const dressed = m.onBeforeCompile; m.onBeforeCompile = (sh) => { dressed(sh); Object.assign(sh.uniforms, SEE); };
  const depth = new THREE.MeshDepthMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => { sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind; sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${vertPars}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`); };
  return { leaf: m, leafDepth: depth, map };
}

export class Leaves {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.k = []; this.w = []; this.t = []; this.i = []; this.tint = [1, 1, 1]; this.m = [0, 0, 0, 1, 1, 0, 1]; }
  at(x, y, z, s = 1, rot = 0, tint, sy = 1) { this.m = [x, y, z, s, Math.cos(rot), Math.sin(rot), sy]; if (tint) this.tint = tint; return this; }
  v(p, n, sh, u, v, tint, sway) {
    const [x, y, z, s, c, q, sy] = this.m;
    this.p.push(x + (p[0] * c + p[2] * q) * s, y + p[1] * s * sy, z + (-p[0] * q + p[2] * c) * s); this.n.push(n[0] * c + n[2] * q, n[1], -n[0] * q + n[2] * c);
    this.c.push(sh[0] ?? sh, sh[1] ?? sh, sh[2] ?? sh); this.u.push(u, v); this.k.push(tint); this.w.push(sway * s); this.t.push(...this.tint); return this.p.length / 3 - 1;
  }
  uv(tile, u, v) { const e = 0.03; return [((tile % GRID) + e + u * (1 - 2 * e)) / GRID, (Math.floor(tile / GRID) + e + (1 - v) * (1 - 2 * e)) / GRID]; }
  /** A leaf card: middle, size, the way it faces, and the light direction its leaves share. */
  card(c, sx, sy, f, n, tile, sh, sway = 1, tint = 1, roll = 0, flip = false) {
    const up = Math.abs(f[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
    let a = [up[1] * f[2] - up[2] * f[1], up[2] * f[0] - up[0] * f[2], up[0] * f[1] - up[1] * f[0]]; const l = Math.hypot(...a) || 1; a = a.map((q) => q / l);
    let b = [f[1] * a[2] - f[2] * a[1], f[2] * a[0] - f[0] * a[2], f[0] * a[1] - f[1] * a[0]];
    if (roll) { const k = Math.cos(roll), s = Math.sin(roll); const a2 = a.map((q, i) => q * k + b[i] * s); b = b.map((q, i) => q * k - a[i] * s); a = a2; }
    const id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const uv = this.uv(tile, flip ? 1 - (x + 1) / 2 : (x + 1) / 2, (y + 1) / 2); return this.v([c[0] + a[0] * x * sx / 2 + b[0] * y * sy / 2, c[1] + a[1] * x * sx / 2 + b[1] * y * sy / 2, c[2] + a[2] * x * sx / 2 + b[2] * y * sy / 2], n, sh, uv[0], uv[1], tint, sway); });
    this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]);
  }
  trunk(a, b, r0, r1, seg, col, sway = 0) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); const up = Math.abs(d[1] / L) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let s = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]; const q = Math.hypot(...s); s = s.map((v) => v / q); const t = [(s[1] * d[2] - s[2] * d[1]) / L, (s[2] * d[0] - s[0] * d[2]) / L, (s[0] * d[1] - s[1] * d[0]) / L];
    let pr = null; for (let i = 0; i <= seg; i++) { const g = i / seg * 6.2832, n = [0, 1, 2].map((k) => s[k] * Math.cos(g) + t[k] * Math.sin(g)); const u0 = this.uv(T.bark, i / seg, 0), u1 = this.uv(T.bark, i / seg, 1);
      const v0 = this.v([0, 1, 2].map((k) => a[k] + n[k] * r0), n, col.map((c) => c * 0.8), ...u0, 0, sway * 0.3), v1 = this.v([0, 1, 2].map((k) => b[k] + n[k] * r1), n, col, ...u1, 0, sway); if (pr) this.i.push(pr[0], pr[1], v1, pr[0], v1, v0); pr = [v0, v1]; }
  }
  get tris() { return this.i.length / 3; }
  geometry(merged) {
    const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k));
    A('position', this.p, 3); A('normal', this.n, 3); A('color', this.c, 3); A('uv', this.u, 2); A('aTint', this.k, 1); A('aSway', this.w, 1); if (merged) A('iTint', this.t, 3);
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); g.computeBoundingSphere(); return g;
  }
}

const BARK = { maple: '#6b5a4b', oak: '#5c4f45', birch: '#d9d4c8', spruce: '#57483c', small: '#5b463c', cedar: '#6a5240' };
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
const SHAPES = {                                      // height, trunk to first branches, crown half sizes, lobes
  maple: { h: 38, trunk: 10, rx: 14.5, ry: 14, lobes: 12, r: 6.6, tile: T.broad, card: 6.6, tr: 0.85 },
  oak: { h: 42, trunk: 11, rx: 18, ry: 13, lobes: 14, r: 7.2, tile: T.broad2, card: 7.2, tr: 1.05 },
  birch: { h: 36, trunk: 11, rx: 8.5, ry: 13.5, lobes: 10, r: 4.6, tile: T.fine, card: 5.4, tr: 0.45 },
  small: { h: 17, trunk: 5, rx: 7.6, ry: 5.6, lobes: 8, r: 3.6, tile: T.fine, card: 4.2, tr: 0.35 },
};

/** A leafy tree in winter: the trunk, a limb to where each clump of leaves would be, and twigs off it. */
function bareTree(L, S, cy, R, lod, bark) {
  const lean = [R.range(-0.8, 0.8), R.range(-0.8, 0.8)], seg = lod > 1 ? 7 : 3, mid = [lean[0], S.trunk, lean[1]], top = [lean[0] * 0.4, cy + S.ry * 0.55, lean[1] * 0.4], twig = lod > 1 ? 5 : lod ? 2 : 0, n = lod ? S.lobes : Math.ceil(S.lobes / 2);
  L.trunk([0, -0.6, 0], mid, S.tr * 1.25, S.tr * 0.8, seg, bark); L.trunk(mid, top, S.tr * 0.8, 0.1, seg > 5 ? 5 : 3, bark, 0.4);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, yy = 1 - 2 * t, rr = Math.sqrt(1 - yy * yy), a = i * 2.39996 + R.range(-0.3, 0.3), k = R.range(0.6, 0.85), c = [Math.cos(a) * rr * S.rx * k, cy + yy * S.ry * 0.7, Math.sin(a) * rr * S.rx * k], y0 = Math.min(c[1] - 1.5, S.trunk * 0.9 + (1 - t) * (cy - S.trunk) * 1.05), b = [lean[0] * 0.7, y0, lean[1] * 0.7];
    L.trunk(b, c, S.tr * (lod ? 0.34 : 0.4), 0.09, lod > 1 ? 4 : 3, bark, 0.5);
    for (let j = 0; j < twig; j++) { const g = 0.45 + 0.55 * (j + 1) / twig, w = a + R.range(-1.2, 1.2), s = S.r * R.range(0.7, 1.15), p = [0, 1, 2].map((m) => b[m] + (c[m] - b[m]) * g); L.trunk(p, [p[0] + Math.cos(w) * s, p[1] + s * R.range(0.35, 1), p[2] + Math.sin(w) * s], S.tr * 0.13 + 0.03, 0.03, 3, bark, 0.8); }
  }
}

/** Build one tree standing at the origin. lod 2 close, 1 next street, 0 far. */
export function growTree(L, kind, R, lod, bare = false) {
  const bark = C(BARK[kind]);
  if (kind === 'spruce' || kind === 'cedar') {
    const h = kind === 'spruce' ? 40 : 19, rad = kind === 'spruce' ? 9.4 : 3;
    if (lod === 0) { for (let k = 0; k < 3; k++) { const a = k * 1.047 + 0.3, d = [Math.cos(a), 0, Math.sin(a)]; L.card([0, h * 0.5, 0], rad * 3.3, h * 1.16, d, norm([d[0] * 0.4, 1, d[2] * 0.4]), T.wholeFir, 0.82, 0.5); } return; }
    const rings = lod > 1 ? (kind === 'spruce' ? 17 : 9) : lod ? 7 : 4;
    if (lod > 0) L.trunk([0, -0.5, 0], [0, h * 0.8, 0], 0.7 * rad / 8.6 + 0.15, 0.1, lod > 1 ? 7 : 4, bark);
    for (let i = 0; i < rings; i++) {
      const t = i / (rings - 1), y = h * (kind === 'spruce' ? 0.10 : 0.04) + t * h * 0.84, r = rad * Math.pow(1 - t, 0.85) + (kind === 'cedar' ? 1.2 : 0.7), n = lod > 1 ? Math.max(5, Math.round(11 - t * 4)) : lod ? 5 : 4, len = r * 1.2;
      for (let k = 0; k < n; k++) { const a = (k + (i % 2) * 0.5 + R.range(-0.15, 0.15)) / n * 6.283, ca = Math.cos(a), sa = Math.sin(a), drop = kind === 'spruce' ? 0.46 : 1.9, dl = Math.hypot(1, drop);
        const out = [ca / dl, -drop / dl, sa / dl], f = norm([ca * drop, 1, sa * drop]), w = Math.max(3, r * 1.4) * (lod ? 1 : 1.35), q = [-sa, 0, ca], s = 0.8 + 0.4 * t;
        const c0 = [ca * 0.1, y + len * 0.32, sa * 0.1], nn = norm([ca, 0.55, sa]);
        const id = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([x, g]) => { const uv = L.uv(T.needle, (x + 1) / 2, 1 - g); const p = [0, 1, 2].map((m) => c0[m] + q[m] * x * w / 2 + out[m] * g * len); return L.v(p, nn, s * (0.62 + 0.5 * g), uv[0], uv[1], 1, 0.25 + t * 0.7 + g * 0.25); }); void f;
        L.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); }
    }
    L.card([0, h * 0.96, 0], 2.6, 5, [1, 0, 0], [0, 1, 0], T.needle, 1, 1, 1, Math.PI);
    return;
  }
  const S = SHAPES[kind], cy = S.h - S.ry;
  if (lod === 0) {
    L.trunk([0, -1, 0], [0, cy - S.ry * 0.3, 0], S.tr, S.tr * 0.6, 3, bark);
    for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + R.range(-0.2, 0.2), y = (k % 3 - 1) * S.ry * 0.42, d = [Math.cos(a), 0, Math.sin(a)]; L.card([d[0] * S.rx * 0.36, cy + y, d[2] * S.rx * 0.36], S.rx * 1.5, S.ry * 1.45, norm([d[0], 0.25, d[2]]), norm([d[0], 0.55 + y / S.ry, d[2]]), T.blob, 0.72 + 0.22 * (y / S.ry + 0.5), 0.6, 1, R.range(0, 6)); }
    for (const s of [-1, 1]) L.card([s * S.rx * 0.1, cy + S.ry * 0.46, 0], S.rx * 1.25, S.rx * 1.25, [s * 0.75, 0.66, 0], [s * 0.2, 1, 0], T.blob, 0.98, 0.6);
    return;
  }
  if (bare) { bareTree(L, S, cy, R, lod, bark); return; }
  const lean = [R.range(-0.8, 0.8), R.range(-0.8, 0.8)], seg = lod > 1 ? 8 : 4;
  const mid = [lean[0], S.trunk, lean[1]]; L.trunk([0, -0.6, 0], mid, S.tr * 1.25, S.tr * 0.8, seg, bark); L.trunk(mid, [lean[0] * 0.4, cy + S.ry * 0.4, lean[1] * 0.4], S.tr * 0.8, 0.12, lod > 1 ? 6 : 3, bark, 0.4);
  const n = S.lobes, per = lod > 1 ? (kind === 'small' ? 11 : 15) : 4, lobes = Array.from({ length: n }, () => [R.range(-0.3, 0.3), R.range(0.55, 0.78), R.range(0.85, 1.15)]);   // same crown at every level
  for (let i = 0; i < n; i++) {
    // Lobes spread evenly over an egg, fuller in the lower middle.
    const t = (i + 0.5) / n, yy = 1 - 2 * t, rr = Math.sqrt(1 - yy * yy), a = i * 2.39996 + lobes[i][0], k = lobes[i][1];
    const c = [Math.cos(a) * rr * S.rx * k, cy + yy * S.ry * 0.66 - (rr > 0.8 ? S.ry * 0.08 : 0), Math.sin(a) * rr * S.rx * k], lr = S.r * lobes[i][2];
    if (lod > 1 && i % 2 === 0) { const y0 = S.trunk + (i / n) * (cy - S.trunk) * 1.1; L.trunk([lean[0], y0, lean[1]], c, S.tr * 0.36, 0.08, 4, bark, 0.5); }
    for (let j = 0; j < per; j++) {
      const q = (j + 0.5) / per, y2 = 1 - 2 * q, r2 = Math.sqrt(1 - y2 * y2), b = j * 2.39996 + i, d = [Math.cos(b) * r2, y2, Math.sin(b) * r2];
      const p = [c[0] + d[0] * lr * 0.72, c[1] + d[1] * lr * 0.62, c[2] + d[2] * lr * 0.72], o = norm([p[0], (p[1] - cy) * 1.15 + 1.5, p[2]]), nn = norm([o[0] * 0.7 + d[0] * 0.5, o[1] * 0.7 + d[1] * 0.5 + 0.12, o[2] * 0.7 + d[2] * 0.5]);
      const depth = Math.min(1, Math.hypot(p[0] / S.rx, (p[1] - cy) / S.ry, p[2] / S.rx)), sh = (0.58 + 0.46 * depth) * (0.86 + 0.18 * d[1]) * (0.9 + 0.22 * ((p[1] - cy) / S.ry));
      const s = S.card * (lod > 1 ? R.range(0.7, 1.08) : 1.5); L.card(p, s, s, norm([d[0] + R.range(-0.6, 0.6), d[1] + R.range(-0.6, 0.6), d[2] + R.range(-0.6, 0.6)]), nn, S.tile, sh, 0.5 + depth * 0.7, 1, R.range(0, 6.28), R.chance(0.5));
    }
  }
}
/** lod 1: fewer, bigger cards for a bush down the street. */
export function growBush(L, kind, R, lod = 2) {
  const fl = kind === 'flower', n = lod < 2 ? 4 : fl ? 6 : kind === 'loose' ? 10 : 13, rx = fl ? 0.9 : 1.35, ry = fl ? 0.5 : 1.1, base = fl ? 0.55 : 1.0;
  for (let i = 0; i < n; i++) {
    const q = (i + 0.5) / n, y = 1 - 1.5 * q, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, d = [Math.cos(a) * r, y, Math.sin(a) * r], p = [d[0] * rx * 0.7, base + d[1] * ry * 0.7, d[2] * rx * 0.7];
    const s = lod < 2 ? 2.9 : fl ? 1.5 : 1.9, nn = norm([d[0], d[1] + 0.5, d[2]]); L.card(p, s * R.range(0.9, 1.2), s, norm([d[0] + R.range(-0.4, 0.4), d[1] + R.range(-0.2, 0.6), d[2] + R.range(-0.4, 0.4)]), nn, fl ? T.flower : kind === 'loose' ? T.fine : T.dense, 0.55 + 0.45 * (y + 0.5) / 1.5, 0.12, 1, R.range(0, 6.28));
  }
}
/** A clipped hedge between two points: leaf cards over a solid core drawn elsewhere. */
export function growHedge(L, a, b, h, w, R, y = 0, dens = 1) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, nx = -uz, nz = ux, s = 2.7;
  const put = (t, o, yy, n) => L.card([a[0] + ux * t + nx * o, y + yy, a[1] + uz * t + nz * o], s * R.range(0.85, 1.25), s, norm([n[0] + R.range(-0.5, 0.5), n[1] + R.range(-0.4, 0.5), n[2] + R.range(-0.5, 0.5)]), norm([n[0], n[1] + 0.35, n[2]]), T.dense, (0.48 + 0.5 * Math.min(1, yy / h)) * R.range(0.85, 1.1), 0.12, 1, R.range(0, 6.28));
  const step = 1.75 / dens;
  for (let t = 0; t <= len; t += step) { for (let yy = 0.8; yy < h; yy += step) for (const sd of [-1, 1]) put(t + R.range(-0.4, 0.4), sd * w * 0.46, yy + R.range(-0.4, 0.4), [nx * sd, 0.1, nz * sd]); for (let o = -w / 2 + 0.6; o < w / 2; o += step) put(t, o, h * R.range(0.97, 1.05), [0, 1, 0]); }
}
export function growForestCard(L, fir, s, R) {
  const w = (fir ? 24 : 40) * s, h = (fir ? 52 : 44) * s, a = R.range(0, 3.14);
  for (const k of [0, Math.PI / 2]) L.card([0, h / 2 - 1.5, 0], w, h, [Math.cos(a + k), 0, Math.sin(a + k)], [Math.cos(a + k) * 0.25, 1, Math.sin(a + k) * 0.25], fir ? T.wholeFir : T.wholeTree, 0.85, 0.2);
}
export function growTuft(L, R) { { const a = R.range(0, 3.14); L.card([0, 0.36, 0], 1.25, 0.85, [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], T.grass, 1, 0.1); } }
export { T as TILES, stream };

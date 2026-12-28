// view/shots/cutparts.js: what only the cut needs (view/shots/cut.js, saws.js). All sizes in feet, everything in code.
//
//   mixed(mats)                  the one material of the whole picture: { plain, rusty, dispose() }. Colour, how metal and how rough go by the point, so a pipe with its paint, its bare
//                                edge and its dark inside is one draw, and a saw with its paint, chrome and rubber is one draw. rusty: the same with blotches
//   build(ink, crease)           a bench to put shapes on: .prism .turn .sweep .quad, then .done() hands over one shape. ink: { c: colour, m: metal 0..1, r: rough 0..1, grain: 1 = streaks }
//   cutPipe({ mix })             the rail and its loose end with a real slot between them: { rail, off, size(od, black), cut(d, X, lip), Y(d) }. X(d): where along the pipe the blade was at that depth
//   steelAt(d)                   how much steel the blade is in, 0..1 of the pipe's width, at depth d (plans/NEXT-fun.md 3.4)
//   timing(d)                    0..1: how much of the whole cut's time has gone at depth d. depthAt(k) is the way back
//   stream(n)                    { obj, emit(x, y, z, k, aim), step(dt) } the sparks of a saw: long and thin, white hot to orange, thrown along `aim` (ft/s)
//   glints(n)                    { obj, put(i, x, y, z, size) } soft hot lights where steel is being cut
import * as THREE from 'three';

const { sin, cos, acos, abs, min, max, PI, hypot, sqrt, floor } = Math, TAU = PI * 2, V3 = THREE.Vector3;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ── how it goes through a pipe: the sums are the play's too, so they live there ──
export { steelAt, timing, depthAt } from '../../fence/now/cutmath.js';

// ── the material ──

function blotches(n = 128) {
  const d = new Uint8Array(n * n * 4); let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, G = [4, 9, 21, 47].map((m) => ({ m, v: Float32Array.from({ length: m * m }, rnd) }));
  const at = ({ m, v }, x, y) => { const u = x * m, w = y * m, i = floor(u), j = floor(w), a = u - i, b = w - j, q = (p, r) => v[(r % m) * m + (p % m)], f = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b); return mix(mix(q(i, j), q(i + 1, j), f), mix(q(i, j + 1), q(i + 1, j + 1), f), g); };
  const clean = [214, 214, 208], brown = [150, 78, 38], deep = [74, 38, 24]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n, k = 0.42 * at(G[0], x, y) + 0.3 * at(G[1], x, y) + 0.18 * at(G[2], x, y) + 0.1 * at(G[3], x, y), a = soft(0.42, 0.56, k), b = soft(0.56, 0.72, k), o = (j * n + i) * 4, f = 0.86 + 0.28 * rnd(); for (let c = 0; c < 3; c++) d[o + c] = clamp(mix(mix(clean[c], brown[c], a), deep[c], b) * f, 0, 255); d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
export function mixed(mats) {
  const from = mats.steel, S = (o) => { const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, metalness: 1, roughness: 1, envMap: from.envMap, envMapIntensity: 1.2, map: from.map, roughnessMap: from.roughnessMap, side: THREE.DoubleSide, ...o }); m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 stuff; varying vec2 vStuff;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStuff = stuff;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vStuff;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vStuff.y;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vStuff.x;');
  }; m.customProgramCacheKey = () => 'cut-mixed'; return m; };
  const rust = blotches(), plain = S({}), rusty = S({ map: rust }); return { plain, rusty, dispose() { plain.dispose(); rusty.dispose(); rust.dispose(); } };
}

// ── a bench to put shapes on ──

const A = new V3(), B = new V3(), C = new V3(), N = new V3(), U = new V3(), W = new V3(), T = new V3();
export function build(crease = 38) {
  const P = [], K = [], M = [], G = []; let ink = { c: new THREE.Color('#888'), m: 1, r: 0.4, grain: 1 }, m4 = null;
  const tri = (a, b, c) => { for (const p of [a, b, c]) { T.set(p[0], p[1], p[2]); if (m4) T.applyMatrix4(m4); P.push(T.x, T.y, T.z); K.push(ink.c.r, ink.c.g, ink.c.b); M.push(ink.m, ink.r); G.push(ink.grain ?? 1); } };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  const E = {
    /** The colour and stuff of what comes next. dim: how much darker (paint under this lamp goes pale). */
    ink(c, m = 1, r = 0.4, { grain = 1, dim = 1 } = {}) { const q = new THREE.Color(c).multiplyScalar(dim); ink = { c: q, m, r, grain }; return E; },
    /** Whatever comes next stands here: a Matrix4, or null. */
    at(m) { m4 = m; return E; }, tri, quad,
    /** A flat shape [[z, y], ...] (any way round) as thick as from x0 to x1, its edges taken off by e. */
    prism(poly, x0, x1, e = 0.004) {
      let area = 0; poly.forEach(([z, y], i) => { const q = poly[(i + 1) % poly.length]; area += z * q[1] - q[0] * y; }); if (area < 0) poly = [...poly].reverse(); const n = poly.length;
      const inset = poly.map(([z, y], i) => { const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n]; let ax = z - a[0], ay = y - a[1], bx = b[0] - z, by = b[1] - y; const la = hypot(ax, ay) || 1, lb = hypot(bx, by) || 1; ax /= la; ay /= la; bx /= lb; by /= lb; const nx = -(ay + by), ny = ax + bx, l = nx * nx + ny * ny || 1; return [z + nx * e * 2 / l, y + ny * e * 2 / l]; });
      const tris = THREE.ShapeUtils.triangulateShape(inset.map(([z, y]) => new THREE.Vector2(z, y)), []), s = x1 > x0 ? 1 : -1, p = (q, x) => [x, q[1], q[0]];
      for (const [x, d] of [[x0, -s], [x1, s]]) { for (const [a, b, c] of tris) { if (d > 0) tri(p(inset[a], x), p(inset[c], x), p(inset[b], x)); else tri(p(inset[a], x), p(inset[b], x), p(inset[c], x)); } for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = x - d * e; if (d > 0) quad(p(poly[i], q), p(inset[i], x), p(inset[j], x), p(poly[j], q)); else quad(p(poly[i], q), p(poly[j], q), p(inset[j], x), p(inset[i], x)); } }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(p(poly[i], x0 + s * e), p(poly[i], x1 - s * e), p(poly[j], x1 - s * e), p(poly[j], x0 + s * e)); } return E;
    },
    /** Something turned: [[how far along from a towards b, how thick], ...], round the line a-b. */
    turn(a, b, prof, sides = 14, off = 0) {
      A.set(...a); B.set(...b); const L = A.distanceTo(B); N.subVectors(B, A).normalize(); U.set(0, 1, 0); if (abs(N.y) > 0.9) U.set(1, 0, 0); U.addScaledVector(N, -U.dot(N)).normalize(); W.crossVectors(N, U); const ring = prof.map(([t, r]) => Array.from({ length: sides + 1 }, (_, i) => { const q = (i % sides) / sides * TAU + off; return [0, 1, 2].map((k) => A.getComponent(k) + N.getComponent(k) * t * L + (U.getComponent(k) * cos(q) + W.getComponent(k) * sin(q)) * r); }));
      for (let j = 0; j + 1 < ring.length; j++) for (let i = 0; i < sides; i++) { if (prof[j][1] < 1e-6) tri(ring[j][i], ring[j + 1][i + 1], ring[j + 1][i]); else if (prof[j + 1][1] < 1e-6) tri(ring[j][i], ring[j][i + 1], ring[j + 1][i]); else quad(ring[j][i], ring[j][i + 1], ring[j + 1][i + 1], ring[j + 1][i]); } return E;
    },
    /** A round bar along a line of points. */
    sweep(pts, r, sides = 8, shut = false) {
      const n = pts.length, R = []; U.set(0, 0, 0); for (let i = 0; i < n; i++) { const a = pts[shut ? (i + n - 1) % n : max(0, i - 1)], b = pts[shut ? (i + 1) % n : min(n - 1, i + 1)]; N.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (!i) { U.set(0, 0, 1); if (abs(N.z) > 0.9) U.set(1, 0, 0); } U.addScaledVector(N, -U.dot(N)).normalize(); W.crossVectors(N, U); R.push(Array.from({ length: sides + 1 }, (_, k) => { const q = (k % sides) / sides * TAU; return [0, 1, 2].map((c) => pts[i][c] + (U.getComponent(c) * cos(q) + W.getComponent(c) * sin(q)) * r); })); }
      for (let i = 0; i < (shut ? n : n - 1); i++) for (let k = 0; k < sides; k++) quad(R[i][k], R[i][k + 1], R[(i + 1) % n][k + 1], R[(i + 1) % n][k]); return E;
    },
    get count() { return P.length / 3; },
    /** One shape of all of it. Edges sharper than `crease` degrees stay sharp. scale: feet one picture of the streaks covers. */
    done(scale = 0.16) {
      const n = P.length / 3, p = new Float32Array(P), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), face = new Float32Array(n), F = [], at = new Map(), edge = cos(crease * PI / 180);
      for (let i = 0; i < n; i += 3) { A.fromArray(p, i * 3); B.fromArray(p, i * 3 + 3); C.fromArray(p, i * 3 + 6); N.crossVectors(B.sub(A), C.sub(A)); F.push(N.clone()); for (let k = 0; k < 3; k++) { const o = (i + k) * 3, key = `${Math.round(p[o] * 2e4)},${Math.round(p[o + 1] * 2e4)},${Math.round(p[o + 2] * 2e4)}`; let l = at.get(key); if (!l) at.set(key, l = []); l.push(i / 3); face[i + k] = 0; } }
      const L = F.map((f) => f.length() || 1); for (let i = 0; i < n; i++) { const o = i * 3, t = floor(i / 3), l = at.get(`${Math.round(p[o] * 2e4)},${Math.round(p[o + 1] * 2e4)},${Math.round(p[o + 2] * 2e4)}`); N.set(0, 0, 0); for (const k of l) if (F[k].dot(F[t]) / (L[k] * L[t]) > edge) N.add(F[k]); if (N.lengthSq() < 1e-20) N.set(0, 1, 0); N.normalize().toArray(nor, o);
        const f = F[t], ax = abs(f.x), ay = abs(f.y), az = abs(f.z), [a, b] = ax > ay && ax > az ? [2, 1] : ay > az ? [2, 0] : [0, 1]; if (G[i]) { uv[i * 2] = p[o + a] / scale; uv[i * 2 + 1] = p[o + b] / scale; } else { uv[i * 2] = 0.5; uv[i * 2 + 1] = 0.23; } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(K), 3)); g.setAttribute('stuff', new THREE.BufferAttribute(new Float32Array(M), 2)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeBoundingSphere(); return g;
    },
  }; return E;
}

// ── the pipe with a slot in it ──

/** HALF: points round the part that is cut, and as many round the part that is not. SLOT: how wide the blade leaves it (a real one is a third of this and could not be seen). RED: how wide the painted line is. WALL: half as thick again as the real one, to be seen. */
const HALF = 45; export const SLOT = 0.0108, RED = 0.0204, WALL = 0.0115, OFF = 0.140, RAIL = 0.62;
const LIP = 17;

/** One of the two pieces. s: -1 the rail, its cut end to the right; 1 the loose end. */
function piece(mat, s) {
  const n = HALF * 2, rows = HALF + 2, o = { skin: 0, bore: n * 2, face: n * 4, red: n * 4 + rows * 2 }, base = o.red + n * 2; o.end = base; const E = s > 0 ? 49 * 2 : LIP * 6, count = base + E, I = [];
  const strip = (a, b, m, turn) => { for (let i = 0; i < m - 1; i++) { if (turn) I.push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1); else I.push(a + i, a + i + 1, b + i, a + i + 1, b + i + 1, b + i); } };
  for (const q of [o.skin, o.bore, o.red]) strip(q, q + n, n, (s > 0) !== (q === o.bore)); strip(o.face, o.face + rows, rows, s > 0); if (s > 0) strip(o.end, o.end + 49, 49, false); else for (const k of [0, 2, 4]) strip(o.end + k * LIP, o.end + (k + 1) * LIP, LIP, k !== 2);
  const g = new THREE.BufferGeometry(), at = (name, k) => { const a = new THREE.BufferAttribute(new Float32Array(count * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; }, P = at('position', 3), Q = at('normal', 3), K = at('color', 3), M = at('stuff', 2), UV = at('uv', 2); g.setIndex(I); const obj = new THREE.Mesh(g, mat); obj.frustumCulled = false; obj.name = s < 0 ? 'rail' : 'loose';
  const set = (i, x, y, z, nx, ny, nz) => { const k = i * 3; P.array[k] = x; P.array[k + 1] = y; P.array[k + 2] = z; Q.array[k] = nx; Q.array[k + 1] = ny; Q.array[k + 2] = nz; }, streak = (i, u, v) => { UV.array[i * 2] = u; UV.array[i * 2 + 1] = v; };
  function colours(black) {
    const c = new THREE.Color(), dye = (from, m, hex, metal, rough) => { c.set(hex); for (let i = from; i < from + m; i++) { K.setXYZ(i, c.r, c.g, c.b); M.setXY(i, metal, rough); } };
    dye(o.skin, n * 2, black ? '#1d2022' : '#a4acb3', black ? 0.25 : 0.85, black ? 0.46 : 0.5); dye(o.bore, n * 2, '#3a4046', 0.4, 0.95); c.set('#0b0d0f'); for (let i = 0; i < n; i++) K.setXYZ(o.bore + (s < 0 ? 0 : n) + i, c.r, c.g, c.b); dye(o.face, rows * 2, '#f4f7f8', 0.55, 0.42); dye(o.red, n * 2, black ? '#a80a02' : '#780200', 0, 1); dye(o.end, E, s > 0 ? '#c9d0d4' : '#e2e7ea', 0.6, 0.5); K.needsUpdate = M.needsUpdate = true;
  }
  /** d: how deep. X: where along the pipe at a depth. lip: how far a torn lip sticks out, 0 none. */
  function cut(R, d, X, lip) {
    const r = R - WALL, Y = R * (1 - 2 * d), xb = X(d), deep = (y) => (R - y) / (2 * R), edge = (y) => X(min(d, deep(y))) + s * SLOT / 2, far = s * (s < 0 ? RAIL : OFF);
    const od = acos(clamp(Y / R, -1, 1)), id = acos(clamp(Y / r, -1, 1));
    for (const [q, rad, end, dir, red] of [[o.skin, R, od, 1, 0], [o.bore, r, id, -1, 0], [o.red, R + 0.0006, od, 1, 1]]) for (let i = 0; i < n; i++) {
      const open = i < HALF, a = open ? mix(-end, end, i / (HALF - 1)) : mix(end, TAU - end, (i - HALF) / (HALF - 1)), c = cos(a), e = sin(a), y = c * rad, z = e * rad; let x = (open && d > 0) || d >= 0.9999 ? edge(y) : xb, w = far; if (red) { const h = RED / 2 * (1 + 0.05 * sin(a * 5 + 1) + 0.03 * sin(a * 13)); w = s * h; x = clamp(x, -h, h); }
      set(q + i, w, y, z, 0, c * dir, e * dir); set(q + n + i, x, y, z, 0, c * dir, e * dir); const v = a / TAU * 2; streak(q + i, red ? 0.5 : w * 2.4, v); streak(q + n + i, red ? 0.5 : x * 2.4, v);
    }
    // the bare edge: from the skin to the bore, all the way round as far as it is cut. It leans the way he steered
    for (let i = 0; i < rows; i++) {
      const last = i === 0 || i === rows - 1, u = last ? (i ? 1 : -1) : mix(-1, 1, (i - 1) / (HALF - 1)), a = u * od, b = u * id, yo = cos(a) * R, zo = sin(a) * R; let yi, zi; if (Y > r) { yi = Y; zi = zo; } else if (last) { yi = Y; zi = Y < -r ? 0 : u * sqrt(max(0, r * r - Y * Y)); } else { yi = cos(b) * r; zi = sin(b) * r; }
      [[yo, zo, o.face], [yi, zi, o.face + rows]].forEach(([y, z, q]) => { const x = d > 0 ? edge(y) : xb, t = (edge(y + 0.002) - edge(y - 0.002)) / 0.004, l = hypot(1, t); set(q + i, x, y, z, -s / l, s * t / l, 0); streak(q + i, z * 9, y * 9); });
    }
    if (s < 0) { // the lip: what tore instead of being cut, bent down with the end that was on it. Three strips: its top, its underside, its torn edge
      const from = min(od, PI - 0.02); for (let i = 0; i < LIP; i++) { const u = i / (LIP - 1), a = mix(from, TAU - from, u), e = min(u, 1 - u) * 2, jag = lip * soft(0, 0.85, e) * (1 + 0.10 * sin(i * 1.9) + 0.07 * sin(i * 4.3 + 1)), dip = lip * 0.62 * soft(0, 0.9, e), on = lip > 0 ? 1 : 0, y0 = cos(a) * R * on, z0 = sin(a) * R * on, y1 = cos(a) * r * on, z1 = sin(a) * r * on, x = xb, X1 = x + jag, L = o.end, h = on * dip;
        set(L + i, x, y1, z1, 0, -cos(a), -sin(a)); set(L + LIP + i, mix(x, X1, on), y1 - h, z1, 0.5, 0.86, 0); set(L + 2 * LIP + i, x, y0, z0, 0, cos(a), sin(a)); set(L + 3 * LIP + i, mix(x, X1, on), y0 - h, z0, 0, cos(a), sin(a)); set(L + 4 * LIP + i, mix(x, X1, on), y1 - h, z1, 1, 0.2, 0); set(L + 5 * LIP + i, mix(x, X1, on), y0 - h, z0, 1, 0.2, 0); for (let k = 0; k < 6; k++) streak(L + k * LIP + i, u * 3, k * 0.13); } }
    P.needsUpdate = Q.needsUpdate = UV.needsUpdate = true;
  }
  function mouth(R) { if (s < 0) return; const r = R - WALL; for (let i = 0; i < 49; i++) { const a = i / 48 * TAU, c = cos(a), e = sin(a); set(o.end + i, OFF, c * R, e * R, 1, 0, 0); set(o.end + 49 + i, OFF, c * r, e * r, 1, 0, 0); streak(o.end + i, e, c); streak(o.end + 49 + i, e * 0.8, c * 0.8); } }
  return { obj, colours, cut, mouth };
}
export function cutPipe({ mix: mat }) {
  const rail = piece(mat, -1), off = piece(mat, 1); let R = 0.06915, was = '';
  return {
    rail: rail.obj, off: off.obj, get R() { return R; }, Y: (d) => R * (1 - 2 * d),
    size(od, black) { R = od / 2; rail.colours(black); off.colours(black); off.mouth(R); was = ''; },
    /** key: anything that changes when X does. Nothing is written when nothing moved. */
    cut(d, X, lip = 0, key = 0) { const k = d * 1e6 + lip * 977 + key * 31; if (k === was) return; was = k; rail.cut(R, d, X, lip); off.cut(R, d, X, 0); },
  };
}

// ── hot spots ──

export function glints(n = 2) {
  const s = 32, d = new Uint8Array(s * s * 4); for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const k = max(0, 1 - hypot((i + 0.5) / s * 2 - 1, (j + 0.5) / s * 2 - 1)), v = 255 * min(1, k * k * 0.6 + k ** 6 * 1.4), o = (j * s + i) * 4; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, s, s, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; const m = new THREE.MeshBasicMaterial({ map: t, color: '#ffb35a', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), g = new THREE.PlaneGeometry(1, 1), obj = new THREE.InstancedMesh(g, m, n), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new V3(), at = new V3(); obj.frustumCulled = false; obj.renderOrder = 6; obj.name = 'glints'; obj.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.addEventListener('dispose', () => { t.dispose(); m.dispose(); });
  return { obj, face: (cam) => Q.copy(cam.quaternion), put(i, x, y, z, size) { obj.setMatrixAt(i, M4.compose(at.set(x, y, z), Q, S.set(size, size, size))); obj.instanceMatrix.needsUpdate = true; } };
}

// ── sparks ──

export function stream(n = 84) {
  const g = new THREE.OctahedronGeometry(1, 0); g.scale(0.5, 0.5, 0.5); const m = new THREE.MeshBasicMaterial({ color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), obj = new THREE.InstancedMesh(g, m, n), M = new THREE.Matrix4(), off = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color(), hot = new THREE.Color('#fff0b8'), warm = new THREE.Color('#ff7a1c');
  const p = new Float32Array(n * 3), v = new Float32Array(n * 3), age = new Float32Array(n), life = new Float32Array(n), big = new Float32Array(n); let next = 0, live = 0, r = 91; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, ball = () => (rnd() + rnd() + rnd()) * 2 / 3 - 1;
  for (let i = 0; i < n; i++) { obj.setMatrixAt(i, off); obj.setColorAt(i, hot); } obj.frustumCulled = false; obj.visible = false; obj.renderOrder = 5; obj.name = 'sparks'; obj.instanceMatrix.setUsage(THREE.DynamicDrawUsage); obj.instanceColor.setUsage(THREE.DynamicDrawUsage); g.addEventListener('dispose', () => m.dispose());
  return {
    obj,
    emit(x, y, z, k, aim) { for (let q = min(n, floor(k) + (rnd() < k % 1 ? 1 : 0)); q > 0; q--) { const i = next, o = i * 3, f = 0.55 + 0.75 * rnd(), l = hypot(aim[0], aim[1], aim[2]); next = (next + 1) % n; p[o] = x; p[o + 1] = y; p[o + 2] = z; for (let a = 0; a < 3; a++) v[o + a] = aim[a] * f + ball() * l * 0.36; age[i] = 0; life[i] = 0.10 + 0.30 * rnd() * rnd(); big[i] = 0.6 + 0.8 * rnd(); live++; } obj.visible = live > 0; },
    step(dt) {
      if (!live) { obj.visible = false; return; } live = 0;
      for (let i = 0; i < n; i++) {
        if (!life[i]) continue; age[i] += dt; if (age[i] >= life[i]) { life[i] = 0; obj.setMatrixAt(i, off); continue; } live++; const o = i * 3; v[o + 1] -= 9 * dt; for (let k = 0; k < 3; k++) p[o + k] += v[o + k] * dt;
        T.set(v[o], v[o + 1], v[o + 2]); const sp = T.length() || 1, k = age[i] / life[i], len = min(0.075, sp * 0.026) * big[i], w = 0.0021 * (1 - 0.6 * k) * big[i]; T.divideScalar(sp); U.set(0, 0, 1).addScaledVector(T, -T.z); if (U.lengthSq() < 1e-6) U.set(0, 1, 0).addScaledVector(T, -T.y); U.normalize(); W.crossVectors(U, T);
        M.set(T.x * len, W.x * w, U.x * w, p[o] - T.x * len / 2, T.y * len, W.y * w, U.y * w, p[o + 1] - T.y * len / 2, T.z * len, W.z * w, U.z * w, p[o + 2] - T.z * len / 2, 0, 0, 0, 1); obj.setMatrixAt(i, M); obj.setColorAt(i, c.copy(hot).lerp(warm, soft(0, 0.75, k)).multiplyScalar(1.5 * (1 - k * k)));
      }
      obj.instanceMatrix.needsUpdate = obj.instanceColor.needsUpdate = true; obj.visible = live > 0;
    },
  };
}

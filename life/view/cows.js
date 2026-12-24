// life/view/cows.js: the cows of life/herd.js, drawn. One skin over eight bones, one draw a cow. Black and white, every one with patches of her own.
//   const V = makeCowView(M); scene.add(V.obj); V.draw(herd, dt, eye);      herd null: nothing to draw
// The Blender cow (kit model 'cow', parts body, head, tail, leg-fl, leg-fr, leg-bl, leg-br) is put on the same bones when it is there. Until then, or when
// it will not come, she is drawn in code. She faces -z, stands on y = 0 and is about 7.8 ft from nose to rump.
import * as THREE from 'three';
import { Shape, makeRig, boneIds, rgb, mix } from './shape.js';
import { bits, spot, whenKit } from '../../shared/kit.js';

const { sin, cos, abs, min, max, hypot, atan2, PI } = Math, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), ease = (t) => t * t * (3 - 2 * t);
const LEG = [['fl', -1, -1.72], ['fr', 1, -1.72], ['bl', -1, 2.28], ['br', 1, 2.28]], WHITE = '#efe9dd', BLACK = '#1c1a1b', PINK = '#d99a90', HOOF = '#3a322c';
/** Middle and size of the black patches, in feet, one list a cow: [x, y, z, r]. */
const PATCHES = [
  [[0.9, 4.3, -1.5, 1.25], [-1, 3.8, 0.7, 1.2], [0.8, 3.4, 1.9, 0.9], [-0.7, 4.5, -2.2, 0.75], [0, 4.7, 2.7, 0.7]],
  [[-0.9, 4.1, -1.3, 1.35], [0.9, 4.2, 1.1, 1.35], [-0.9, 3.5, 2.2, 0.95], [0.9, 3.0, -1.5, 0.7]],
  [[0, 4.8, -0.4, 1.6], [1, 3.2, 2.2, 0.9], [-1, 3.0, 1.7, 0.75], [0.6, 3.9, -2.3, 0.7]],
  [[-0.8, 4.2, 0.2, 1.15], [0.9, 4.0, -0.2, 1.05], [0, 4.6, 2.3, 1.05], [-0.8, 3.5, -2, 0.8], [1, 3.1, 1.3, 0.55]],
];

function codeCow(k) {
  const bones = { root: [null, 0, 0, 0], body: ['root', 0, 3.4, 0.3], neck: ['body', 0, 3.9, -1.95], head: ['neck', 0, 4.72, -3], tail: ['body', 0, 4.42, 2.98], tip: ['tail', 0, 3.1, 3.12] }; for (const [n, s, z] of LEG) bones[n] = ['body', s * 0.62, 2.45, z];
  const I = boneIds(bones), S = new Shape(), up = [0, 1, 0], spots = PATCHES[k % PATCHES.length], coat = (p) => { const w = 0.1 * sin(p[0] * 5 + p[2] * 4) + 0.08 * sin(p[1] * 6 + k); for (const [x, y, z, r] of spots) if (hypot(p[0] - x, p[1] - y, p[2] - z) + w * 1.4 < r) return rgb(BLACK); return p[1] < 2.5 ? rgb('#e2d8c8') : rgb(WHITE); };
  /** A loft with rings close enough together for the patches to have an edge. */
  const skin = (rings, o, fine, col) => { const out = []; for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1], n = max(1, Math.round(hypot(b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]) / fine)); for (let j = 0; j < n; j++) { const t = j / n, l = (p, q) => p + (q - p) * t; out.push({ at: a.at.map((v, m) => l(v, b.at[m])), r: a.r.map((v, m) => l(v, b.r[m])), n: l(a.n || 2, b.n || 2), bone: a.bone, dir: a.dir }); } } out.push(rings[rings.length - 1]); const from = S.v.length; S.loft(out, o); if (col) for (let i = from; i < S.v.length; i++) S.v[i].c = col(S.v[i].p); };
  S.set({ crease: 80, col: WHITE, bone: I.body });
  // the barrel: hips square and high, a round belly, a deep chest
  skin([{ at: [0, 3.75, 3.06], r: [0.3, 0.42], n: 2.4 }, { at: [0, 3.68, 2.9], r: [0.72, 0.8], n: 2.7 }, { at: [0, 3.6, 2.4], r: [0.94, 1.0], n: 2.8 }, { at: [0, 3.48, 1.5], r: [1.08, 1.12], n: 2.4 }, { at: [0, 3.36, 0.5], r: [1.2, 1.24], n: 2.2 }, { at: [0, 3.42, -0.6], r: [1.14, 1.18], n: 2.2 }, { at: [0, 3.48, -1.5], r: [0.95, 1.12], n: 2.3 }, { at: [0, 3.55, -2.1], r: [0.72, 0.92], n: 2.2 }, { at: [0, 3.65, -2.42], r: [0.36, 0.5] }], { seg: 26, up }, 0.17, coat);
  // the neck reaches into the shoulders
  const nk = [{ at: [0, 3.72, -1.75], r: [0.6, 0.82], bone: I.body }, { at: [0, 4.0, -2.2], r: [0.5, 0.7], bone: [I.neck, I.body, 0.35] }, { at: [0, 4.38, -2.65], r: [0.42, 0.52], bone: I.neck }, { at: [0, 4.7, -3.05], r: [0.38, 0.42], bone: [I.neck, I.head, 0.5] }].map((q) => ({ ...q, dir: [0, 0.6, -0.8] })); skin(nk, { seg: 16, up }, 0.2, k % 2 ? (p) => (p[2] < -2 && p[1] > 3.7 ? rgb(BLACK) : coat(p)) : coat);
  // the head: broad forehead, a white blaze, a big soft nose
  const dark = rgb(BLACK), white = rgb(WHITE), face = (p) => (abs(p[0]) < 0.13 + max(0, -3.6 - p[2]) * 0.22 || p[2] < -3.95 ? white : dark), hd = [0, -0.42, -0.9];
  S.set({ bone: I.head }); skin([{ at: [0, 4.92, -2.82], r: [0.24, 0.24] }, { at: [0, 4.9, -2.98], r: [0.43, 0.4], n: 2.4 }, { at: [0, 4.82, -3.3], r: [0.46, 0.44], n: 2.5 }, { at: [0, 4.62, -3.65], r: [0.36, 0.38], n: 2.4 }, { at: [0, 4.42, -4], r: [0.3, 0.31], n: 2.4 }, { at: [0, 4.3, -4.2], r: [0.33, 0.3], n: 2.5 }].map((q) => ({ ...q, dir: hd })), { seg: 18, up }, 0.09, face);
  S.set({ col: PINK, gloss: 0.35 }).loft([{ at: [0, 4.32, -4.14], r: [0.345, 0.305], n: 2.5 }, { at: [0, 4.24, -4.32], r: [0.36, 0.31], n: 2.6 }, { at: [0, 4.18, -4.48], r: [0.31, 0.26], n: 2.5 }, { at: [0, 4.15, -4.54], r: [0.17, 0.14] }].map((q) => ({ ...q, dir: hd })), { seg: 16, up });
  for (const s of [-1, 1]) {
    S.set({ col: '#7c4a45', gloss: 0 }).ball([s * 0.15, 4.29, -4.51], [0.055, 0.07, 0.05], { seg: 7, rings: 4 }); S.set({ col: '#f6f2ea', gloss: 0.6 }).ball([s * 0.385, 4.83, -3.5], [0.085, 0.115, 0.11], { seg: 9, rings: 6 }); S.set({ col: '#17100e', gloss: 1 }).ball([s * 0.43, 4.825, -3.53], [0.068, 0.092, 0.088], { seg: 9, rings: 6 }); S.set({ col: '#ffffff', gloss: 0 }).ball([s * 0.482, 4.86, -3.565], [0.018, 0.024, 0.024], { seg: 5, rings: 4 });
    S.set({ col: BLACK, gloss: 0 }).loft([{ at: [s * 0.36, 4.98, -3.02], r: [0.1, 0.08] }, { at: [s * 0.6, 5.0, -3.0], r: [0.19, 0.07] }, { at: [s * 0.86, 4.9, -2.98], r: [0.19, 0.055] }, { at: [s * 1.06, 4.78, -2.97], r: [0.06, 0.03] }].map((q) => ({ ...q, dir: [s, -0.2, 0] })), { seg: 9, up: [0, 0.2, -1].map((v) => v) });
    S.set({ col: '#c98b80' }).loft([{ at: [s * 0.5, 4.965, -3.055], r: [0.07, 0.03] }, { at: [s * 0.72, 4.93, -3.06], r: [0.12, 0.03] }, { at: [s * 0.92, 4.86, -3.03], r: [0.05, 0.02] }].map((q) => ({ ...q, dir: [s, -0.2, 0] })), { seg: 7, up: [0, 0.2, -1] });
    S.set({ col: '#d9cdb2', gloss: 0.4 }).loft([{ at: [s * 0.24, 5.18, -3.02], r: [0.08, 0.08] }, { at: [s * 0.36, 5.32, -3.04], r: [0.06, 0.06] }, { at: [s * 0.4, 5.45, -3.08], r: [0.02, 0.02] }], { seg: 7, up: [0, 0, -1] });
  }
  S.set({ col: '#f0c419', gloss: 0.3 }).box(0.72, 4.62, -3.09, 0.9, 4.86, -3.06);      // her ear tag
  S.set({ col: WHITE, gloss: 0 }).ball([0, 5.16, -3.1], [0.17, 0.13, 0.17], { seg: 8, rings: 5 });
  // udder
  S.set({ bone: I.body, col: PINK }).ball([0, 2.42, 1.62], [0.46, 0.36, 0.5], { seg: 12, rings: 7 }); for (const [x, z] of [[-0.2, 1.45], [0.2, 1.45], [-0.2, 1.82], [0.2, 1.82]]) S.loft([{ at: [x, 2.2, z], r: [0.07, 0.07] }, { at: [x, 1.98, z], r: [0.055, 0.055] }, { at: [x, 1.94, z], r: [0.02, 0.02] }], { seg: 6 });
  // legs: the knee and the hock are in the shape, the whole leg swings from the hip
  for (const [n, s, z] of LEG) {
    const back = z > 0, x = s * 0.62, c = (p) => (p[1] > 2.1 ? coat([p[0] * 1.5, p[1] + 0.7, p[2]]) : white); S.set({ bone: I[n], col: WHITE });
    skin((back ? [[3.7, 0.36, 0.5, 0], [3.0, 0.38, 0.62, 0.02], [2.35, 0.27, 0.42, 0.02], [1.75, 0.18, 0.26, 0.14], [1.4, 0.17, 0.22, 0.2], [0.8, 0.13, 0.15, 0.1], [0.42, 0.16, 0.17, 0.02], [0.3, 0.17, 0.19, 0]] : [[3.6, 0.3, 0.42, 0], [2.9, 0.33, 0.44, 0], [2.2, 0.24, 0.29, 0], [1.6, 0.17, 0.19, -0.02], [1.38, 0.18, 0.2, -0.03], [1.1, 0.14, 0.15, 0], [0.6, 0.13, 0.14, 0], [0.42, 0.16, 0.17, 0], [0.3, 0.17, 0.19, -0.02]]).map(([y, a, b, o]) => ({ at: [x * (y > 3 ? 0.95 : 1), y, z + o], r: [a, b], dir: [0, -1, 0] })), { seg: 12, up: [0, 0, -1] }, 0.2, c);
    S.set({ col: HOOF, gloss: 0.3 }).loft([{ at: [x, 0.34, z - 0.01], r: [0.175, 0.2] }, { at: [x, 0.02, z - 0.06], r: [0.21, 0.26] }].map((q) => ({ ...q, dir: [0, -1, 0] })), { seg: 10, up: [0, 0, -1] }); S.set({ gloss: 0 });
  }
  // tail with a black brush on it
  S.set({ col: WHITE }).loft([{ at: [0, 4.4, 2.8], r: [0.13, 0.12], bone: I.body }, { at: [0, 4.38, 3.04], r: [0.1, 0.1], bone: I.tail }, { at: [0, 4.05, 3.14], r: [0.075, 0.075], bone: I.tail }, { at: [0, 3.1, 3.13], r: [0.055, 0.055], bone: [I.tail, I.tip, 0.5] }, { at: [0, 2.45, 3.12], r: [0.05, 0.05], bone: I.tip }], { seg: 7, up: [0, 0, -1] }); S.set({ col: BLACK, bone: I.tip }).loft([{ at: [0, 2.6, 3.12], r: [0.05, 0.05] }, { at: [0, 2.3, 3.12], r: [0.14, 0.13] }, { at: [0, 1.95, 3.12], r: [0.12, 0.11] }, { at: [0, 1.65, 3.12], r: [0.02, 0.02] }], { seg: 8, up: [0, 0, -1] }); void mix;
  return { bones, geo: S.geometry(true), tris: S.tris, low: 0.95, neck: true, hip: 2.45 };
}

/** The kit's cow on the same bones: every part goes with one bone. Turned to face -z and stood on the ground, whichever way the file has her. */
function kitCow() {
  const parts = { body: 'body', head: 'head', tail: 'tail', 'leg-fl': 'fl', 'leg-fr': 'fr', 'leg-bl': 'bl', 'leg-br': 'br' }, got = {}; for (const p in parts) { const g = bits('cow', [p]), a = spot('cow', p); if (!g || !a) return null; got[p] = { g, a }; }
  const h = got.head.a, q = got.tail.a, yaw = atan2(h[0] - q[0], -(h[2] - q[2])), c = cos(yaw), s = sin(yaw), spin = (x, z) => [x * c + z * s, -x * s + z * c], box = [1e9, -1e9]; let low = 1e9;
  const P = [], N = [], C = [], G = [], B = [], Wt = [], X = [], bones = { root: [null, 0, 0, 0] }, names = ['root', 'body', 'head', 'tail', 'fl', 'fr', 'bl', 'br'];
  for (const p in parts) { const { g, a } = got[p], b = names.indexOf(parts[p]), [ax, az] = spin(a[0], a[2]), A = g.attributes, base = P.length / 3; bones[parts[p]] = [p === 'body' ? 'root' : 'body', ax, a[1], az]; for (let i = 0; i < A.position.count; i++) { const [x, z] = spin(A.position.getX(i), A.position.getZ(i)), y = A.position.getY(i) + a[1], [u, w] = spin(A.normal.getX(i), A.normal.getZ(i)); P.push(x + ax, y, z + az); N.push(u, A.normal.getY(i), w); C.push(A.color.getX(i), A.color.getY(i), A.color.getZ(i)); G.push(0); B.push(b, 0, 0, 0); Wt.push(1, 0, 0, 0); low = min(low, y); box[0] = min(box[0], z + az); box[1] = max(box[1], z + az); } const ix = g.index.array; for (let i = 0; i < ix.length; i++) X.push(ix[i] + base); }
  const dz = -(box[0] + box[1]) / 2 - 0.6 * 0, geo = new THREE.BufferGeometry(); for (let i = 0; i < P.length; i += 3) { P[i + 1] -= low; P[i + 2] += dz; } for (const n of names) if (bones[n] && n !== 'root') { bones[n][2] -= low; bones[n][3] += dz; } const list = Object.fromEntries(names.map((n) => [n, bones[n]]));
  const put = (n, a, k, T = Float32Array) => geo.setAttribute(n, new THREE.BufferAttribute(new T(a), k)); put('position', P, 3); put('normal', N, 3); put('color', C, 3); put('aGloss', G, 1); put('skinIndex', B, 4, Uint16Array); put('skinWeight', Wt, 4); geo.setIndex(X); geo.computeBoundingSphere();
  let reach = 0; for (let i = 0; i < P.length; i += 3) if (B[i / 3 * 4] === 2) reach = max(reach, hypot(P[i + 1] - list.head[2], P[i + 2] - list.head[3])); return { bones: list, geo, tris: X.length / 3, reach, neck: false, hip: list.fl[2] };
}

export function makeCowView(M) {
  const obj = new THREE.Group(), looks = [], made = []; obj.name = 'cows'; let kit = null, t = 0; const again = () => { for (const m of made) { m.rig.mesh.removeFromParent(); m.rig.mesh.skeleton.dispose(); } made.length = 0; }; whenKit(() => { try { kit = kitCow(); } catch (e) { console.warn('cow:', e); kit = null; } if (kit) again(); });
  const body = (i) => made[i] ||= (() => { const K = kit || (looks[i % 4] ||= codeCow(i % 4)), rig = makeRig(K.bones, K.geo, M.solid, 5.6), s = [1, 0.95, 1.03, 0.92][i % 4]; rig.mesh.scale.setScalar(s); rig.mesh.rotation.order = 'YXZ'; obj.add(rig.mesh); return { K, rig, s, chew: i * 2.1 }; })();
  function pose(c, m, dt) {
    const { K, rig } = m, B = rig.B, R = (b) => b.userData.rest, v = c.v, down = ease(1 - clamp(c.head)), run = clamp((v - 5) / 3), go = clamp(v / 0.8), A = (0.3 + run * 0.18) * go, ph = c.walk / (4 * K.hip * sin(max(0.3 + run * 0.18, 0.1))) * PI * 2, idle = sin(t * 1.3 + m.chew) * 0.012; rig.mesh.position.set(c.x, c.y || 0, c.z); rig.mesh.rotation.y = c.h;
    B.body.position.y = R(B.body).y + idle + go * abs(sin(ph)) * (0.03 + run * 0.12) - down * 0.05; B.body.rotation.set(-down * 0.05 + run * 0.05 * sin(ph), 0, go * 0.025 * sin(ph));
    // slow: one foot after the other. Hurrying: the pairs across from each other
    const off = { fl: 0, br: PI * (1 - run) * 0.5, fr: PI, bl: PI + PI * (1 - run) * 0.5 }; for (const [n] of LEG) { const a = ph + off[n], b = B[n]; b.rotation.x = sin(a) * A - B.body.rotation.x; b.rotation.z = -B.body.rotation.z; b.position.y = R(b).y + max(0, cos(a)) * 0.16 * go; }
    const chew = sin(t * 5.5 + m.chew), nod = go * 0.05 * sin(ph * 2), look = c.look * (1 - down), sway = down * 0.12 * sin(t * 0.7 + m.chew);
    if (K.neck) { B.neck.rotation.set(-down * 1.42 + nod - B.body.rotation.x + (1 - down) * 0.05, look * 0.5 + sway, 0, 'YXZ'); B.neck.position.y = R(B.neck).y - down * 0.35; B.neck.position.z = R(B.neck).z - down * 0.15; B.head.rotation.set(down * 0.5 + down * chew * 0.03, look * 0.55, chew * 0.02, 'YXZ'); B.head.position.set(0, R(B.head).y + down * 0.3, R(B.head).z - down * 0.42); }
    else { const deep = clamp((R(B.head).y + R(B.body).y - 0.2) / max(K.reach, 0.1), 0, 0.98); B.head.rotation.set(-down * Math.asin(deep) * 0.96 + nod - B.body.rotation.x, look + sway, chew * 0.015, 'YXZ'); B.head.position.y = R(B.head).y - down * clamp(R(B.head).y - K.reach - 0.25, 0.25, 0.7); }
    const q = c.flick > 0 ? sin((1.6 - c.flick) / 1.6 * PI) * sin((1.6 - c.flick) * 8) : 0; B.tail.rotation.set(0.05 + abs(q) * 0.35 + run * 0.5 + go * 0.05, 0, q * 0.75 + sin(t * 1.1 + m.chew) * 0.05); if (B.tip) B.tip.rotation.set(abs(q) * 0.25, 0, q * 0.9 + sin(t * 1.1 + m.chew - 0.6) * 0.07); void dt;
  }
  return { obj, get kit() { return !!kit; }, /** For looking at the one drawn in code (dev/cows-look.mjs). */ plain() { kit = null; again(); }, get tris() { return made[0]?.K.tris || 0; }, draw(herd, dt, eye) { t += dt; const L = herd?.cows || []; for (let i = 0; i < max(L.length, made.length); i++) { const c = L[i]; if (!c) { if (made[i]) made[i].rig.mesh.visible = false; continue; } const d = hypot(c.x - eye.x, c.z - eye.z), m = body(i); m.rig.mesh.visible = d < 620; if (m.rig.mesh.visible && (d < 200 || (herd.frame = (herd.frame || 0) + 1) % 2)) pose(c, m, dt); } } };
}

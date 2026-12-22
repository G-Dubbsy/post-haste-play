// actors/body.js — what a person looks like: bones, clothes by role, and the skin over it all.
import * as THREE from 'three';
import { Shape, ring, hoop } from './shape.js';

const { abs, max, min, sqrt, sin, cos } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ── Bones ── [name, parent, x, y, z] standing straight, arms down, facing -z, 5.9 ft tall
export const BONES = [['hips', null, 0, 3.02, 0], ['spine', 'hips', 0, 3.42, 0], ['chest', 'spine', 0, 3.95, 0], ['neck', 'chest', 0, 4.9, 0.03], ['head', 'neck', 0, 5.1, 0.0]];
for (const [s, k] of [['l', -1], ['r', 1]]) BONES.push(
  ['arm' + s, 'chest', k * 0.64, 4.58, 0.03], ['fore' + s, 'arm' + s, k * 0.64, 3.64, 0.03], ['hand' + s, 'fore' + s, k * 0.64, 2.83, 0.03], ['fing' + s, 'hand' + s, k * 0.645, 2.5, 0.03],
  ['thigh' + s, 'hips', k * 0.28, 2.98, 0], ['shin' + s, 'thigh' + s, k * 0.28, 1.6, 0], ['foot' + s, 'shin' + s, k * 0.28, 0.3, 0], ['toe' + s, 'foot' + s, k * 0.28, 0.1, -0.4]);
export const B = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
export const ARM = [0.94, 0.81], LEG = [1.38, 1.3], ANKLE = 0.3, BALL = 0.4, HEEL = 0.24;

// ── Looks ──────────────────────────────────────────────────────────────────
const SKIN = ['#f0c6a0', '#e2ad84', '#cf9468', '#a9714a', '#8f5f40', '#74492f'], HAIR = ['#2b1d14', '#4a3020', '#7a5230', '#b98a4a', '#8d8a86', '#2c2522', '#a0522d'];
const ROLES = {
  foreman: (R) => ({ top: '#2f4a63', vest: '#ff6a13', legs: '#8a6f4d', boots: '#6b4423', sole: '#231a14', hat: 'hard', hatC: '#f4f1e8', gloves: '#d9b06a', belt: '#4a2f1b', pouch: true, beard: R.chance(0.5), long: true }),
  crew: (R) => ({ top: R.pick(['#5d6b73', '#7a3b34', '#3d5a45', '#46506b']), vest: R.pick(['#d8f020', '#ff7a1a', '#d8f020']), legs: R.pick(['#3d5576', '#34435c', '#6b5a41', '#4b4a46']), boots: R.pick(['#6b4423', '#3a2a1e', '#8a5a2e']), sole: '#1c1713', hat: R.chance(0.8) ? 'hard' : 'cap', hatC: R.pick(['#f2c414', '#f2c414', '#e8541a', '#2f7bd0', '#f4f1e8']), gloves: R.pick(['#c9a05c', '#5b6168', '#d2762e']), belt: '#33241a', pouch: R.chance(0.6), beard: R.chance(0.45), long: R.chance(0.7) }),
  customer: (R) => ({ top: R.pick(['#8d3f4a', '#3f6f8d', '#c98f3a', '#59784a', '#7b5a8a', '#d9d2c3']), legs: R.pick(['#3b4a63', '#b59f7a', '#54504a', '#2d3340']), boots: R.pick(['#e9e4da', '#4a3426', '#7c8894']), sole: '#e8e2d6', shoe: true, hair: R.pick(['short', 'long', 'bun', 'short', 'bald']), beard: R.chance(0.25), long: R.chance(0.5) }),
  walker: (R) => ({ top: R.pick(['#b4523c', '#466c86', '#8aa05a', '#d7a24b', '#6a5a7c', '#c7c2b4']), legs: R.pick(['#39465a', '#6f6656', '#2e2f36', '#8c7c62']), boots: R.pick(['#d8d4ca', '#50382a', '#36393f']), sole: '#ddd6c8', shoe: true, hair: R.pick(['short', 'long', 'bun', 'short']), hat: R.chance(0.3) ? 'cap' : null, hatC: R.pick(['#324a66', '#a33b2e', '#e6dfcf']), beard: R.chance(0.25), long: R.chance(0.6) }),
  jogger: (R) => ({ top: R.pick(['#e8452f', '#25a5b5', '#f2a516', '#7a5bd0', '#e94f8a']), legs: '#23262d', shorts: true, boots: R.pick(['#f4f4f0', '#ff5a36', '#52d0c0']), sole: '#f4f2ea', shoe: true, hair: R.pick(['short', 'bun', 'bun', 'short']), hat: R.chance(0.25) ? 'cap' : null, hatC: '#f2f0ea' }),
  kid: (R) => ({ top: R.pick(['#e8452f', '#2f8fd0', '#58b04a', '#f0b41c', '#c957a5']), legs: R.pick(['#3f5a80', '#6d6a5e', '#2d3440']), shorts: R.chance(0.6), boots: R.pick(['#f0eee6', '#e04a3a', '#3a6fd0']), sole: '#f2eee2', shoe: true, hair: R.pick(['short', 'long', 'bun', 'short']), hat: R.chance(0.4) ? 'cap' : null, hatC: R.pick(['#d0372c', '#2c5fb0', '#3c8d4c']) }),
};
const tc = new THREE.Color(); export function shade(c, k) { tc.set(c); return '#' + tc.multiplyScalar(k).getHexString(); }

/** Pick clothes and build for a role. colours overrides anything: { top, vest, legs, hatC, skin, tall, wide ... }. */
export function dressUp(R, role, colours = {}) {
  const L = (ROLES[role] || ROLES.crew)(R);
  L.skin = R.pick(SKIN); L.hairC = R.pick(HAIR); L.kid = role === 'kid'; L.wide = R.range(0.92, 1.1); L.belly = max(0, R.range(-0.12, 0.16)); L.hair ||= 'short';
  L.tall = L.kid ? R.range(0.66, 0.78) : R.range(0.95, 1.05);
  if (role === 'jogger') { L.wide = R.range(0.86, 0.97); L.belly = 0; }
  if (L.kid) { L.wide = 0.9; L.belly = 0; L.beard = false; }
  if (role === 'foreman') { L.wide = 1.04; L.belly = 0.02; L.tall = 1.02; }
  if (L.hair === 'long' || L.hair === 'bun') L.beard = false;
  L.sock = L.shorts ? '#eceae2' : null; Object.assign(L, colours); L.top2 ||= shade(L.top, 0.82);
  return L;
}

/** light: about a third of the points, for someone across the yard. */
export function makeBody(L, light = false) {
  const S = Object.assign(new Shape(), { light }), w = L.wide, top = L.top, skin = L.skin;
  trunk(S, L, w, top, skin);
  for (const [s, k] of [['l', -1], ['r', 1]]) { arm(S, L, w, s, k, top, skin); leg(S, L, w, s, k, skin); }
  head(S, L, skin);
  return S;
}

// Trunk: trousers, belt, shirt or vest, shoulders, neck. Weights roll from one bone to the next.
function trunk(S, L, w, top, skin) {
  const T = [
    [2.70, 0.16, 0.16, 0.02], [2.76, 0.40, 0.30, 0.02], [2.92, 0.52, 0.385, 0.03], [3.14, 0.54, 0.40, 0.03], [3.30, 0.525, 0.385, 0.01],
    [3.30, 0.54, 0.40, 0.01], [3.42, 0.535, 0.395, 0.01],
    [3.36, 0.565, 0.425, 0], [3.50, 0.56, 0.42, 0], [3.66, 0.55, 0.415, 0], [3.79, 0.555, 0.415, 0], [3.92, 0.565, 0.415, 0], [4.10, 0.59, 0.425, 0], [4.23, 0.61, 0.43, 0],
    [4.42, 0.63, 0.42, 0.01], [4.60, 0.60, 0.39, 0.03], [4.74, 0.50, 0.335, 0.04], [4.85, 0.335, 0.265, 0.045], [4.92, 0.215, 0.215, 0.04],
    [4.95, 0.185, 0.195, 0.035], [5.16, 0.175, 0.185, 0.02], [5.26, 0.15, 0.15, 0],
  ];
  const wt = (y) => { const k = smooth(3.2, 3.6, y), j = smooth(3.65, 4.15, y), n = smooth(4.84, 5.0, y); return n > 0 ? [[B.chest, 1 - n], [B.neck, n]] : j > 0 ? [[B.spine, 1 - j], [B.chest, j]] : [[B.hips, 1 - k], [B.spine, k]]; };
  const seg = 26, belly = L.belly, refl = '#f3f3e6', trim = L.vest === '#d8f020' ? '#ff7a1a' : '#e6ff3a';
  S.loft(T.map(([y, rx, rz, z]) => { const b = belly * smooth(3.1, 3.5, y) * (1 - smooth(4.0, 4.5, y)); return ring(0, y, z - b * 0.5, rx * w + b * 0.3, rz * (0.6 + w * 0.4) + b, y > 4.8 ? 2 : 2.5); }), seg, (i, j) => {
    const y = (T[i][0] + T[i + 1][0]) / 2, a = (j + 0.5) / seg, front = a > 0.5, offMid = abs(a - 0.75), open = front && offMid < 0.021 + max(0, y - 4.2) * 0.14;
    if (i >= 18) return skin; if (i < 5) return L.legs; if (i < 7) return L.belt || L.legs;
    if (!L.vest) return i >= 17 ? L.top2 : top;
    if (open) return i >= 12 ? (i >= 17 ? L.top2 : top) : shade(L.vest, 0.42);
    if (i === 9 || i === 12) return refl; if (i === 8 || i === 10) return trim;
    const band = min(abs(a - 0.25), offMid); if (i > 12 && band > 0.085 && band < 0.125) return refl;
    return i >= 17 ? L.top2 : L.vest;
  }, (i) => wt(T[i][0]));
  if (L.vest) {                                                           // radio in the chest pocket
    const z = -0.43 - belly * 0.3;
    S.box(0.2, 0.26, 0.05, -0.3 * w, 4.28, z, '#2a2a28', { bone: B.chest, rx: 0.08 }); S.box(0.11, 0.3, 0.07, -0.3 * w, 4.40, z - 0.03, '#151515', { bone: B.chest, rx: 0.08 }); S.bar([-0.33 * w, 4.5, z - 0.03], [-0.33 * w, 4.75, z - 0.03], 0.014, '#151515', 5, B.chest);
  }
  if (L.pouch) {                                                          // tool pouches on the belt
    const b = B.hips;
    S.box(0.2, 0.34, 0.32, 0.585 * w, 3.14, -0.05, '#8a5a2f', { bone: b, r: 0.05 }); S.box(0.16, 0.3, 0.26, -0.58 * w, 3.16, 0.02, '#7c4f28', { bone: b, r: 0.05 });
    S.bar([0.62 * w, 3.2, 0], [0.64 * w, 3.48, 0.02], 0.03, '#d8412c', 6, b); S.bar([0.6 * w, 3.2, -0.12], [0.62 * w, 3.46, -0.14], 0.022, '#b9bec2', 6, b); S.ball(0.1, -0.52 * w, 3.3, -0.26, '#f2c414', { bone: b, scale: [0.7, 1, 1] });
  }
}

// Arm: ball of the shoulder, sleeve, elbow, cuff, glove. Palm faces the thigh, thumb forward, one curl for the fingers.
function arm(S, L, w, s, k, top, skin) {
  const ar = B['arm' + s], fo = B['fore' + s], ha = B['hand' + s], fi = B['fing' + s], sx = k * 0.64, bare = L.long ? top : skin, lg = L.long;
  const A = [[4.83, 0.02], [4.82, 0.09], [4.76, 0.175], [4.66, 0.212], [4.52, 0.21], [4.36, 0.195], [4.18, lg ? 0.185 : 0.188], [4.1, lg ? 0.178 : 0.19], [4.1, lg ? 0.176 : 0.15], [3.9, lg ? 0.168 : 0.142], [3.74, 0.155], [3.64, 0.15], [3.54, 0.15], [3.38, lg ? 0.15 : 0.142], [3.16, lg ? 0.135 : 0.118], [2.98, lg ? 0.125 : 0.1], [2.92, lg ? 0.13 : 0.098], [2.9, 0.06]];
  S.loft(A.map(([y, r]) => ring(sx, y, 0.03, r * (0.75 + 0.25 * w), r * (0.8 + 0.2 * w))), 14, (i) => i < 8 ? top : bare, (i) => { const e = 1 - smooth(3.5, 3.78, A[i][0]); return [[ar, 1 - e], [fo, e]]; });
  const gl = L.gloves || skin, gk = L.gloves ? 1.12 : 0.94;
  if (L.gloves) S.loft([[3.06, 0.125], [3.05, 0.155], [2.88, 0.135], [2.84, 0.11]].map(([y, r]) => ring(sx, y, 0.03, r, r)), 12, shade(gl, 0.75), () => [[fo, 1]]);
  S.loft([[2.9, 0.085, 0.1], [2.8, 0.085, 0.125], [2.64, 0.085, 0.15], [2.5, 0.08, 0.152], [2.44, 0.06, 0.13]].map(([y, a, b]) => ring(sx, y, 0.03, a * gk, b * gk, 2.8)), 12, gl, () => [[ha, 1]]);
  for (let f = 0; f < 4; f++) {
    const z = 0.03 - 0.112 + f * 0.075, len = [0.25, 0.28, 0.265, 0.215][f];
    S.loft([[2.55, 0.03], [2.52, 0.043], [2.5 - len * 0.5, 0.042], [2.5 - len * 0.9, 0.037], [2.5 - len, 0.015]].map(([y, r]) => ring(sx + k * 0.006, y, z, r * gk * 1.05, r * gk)), 7, gl, () => [[fi, 1]]);
  }
  S.bar([sx - k * 0.03, 2.74, -0.1], [sx - k * 0.085, 2.55, -0.185], 0.048 * gk, gl, 8, ha, 0.04 * gk); S.ball(0.042 * gk, sx - k * 0.085, 2.55, -0.185, gl, { bone: ha, seg: 8, rows: 6 });
}

function leg(S, L, w, s, k, skin) {
  const th = B['thigh' + s], sh = B['shin' + s], ft = B['foot' + s], toe = B['toe' + s], lx = k * 0.28, b = L.shorts;
  const lr = [[3.08, 0.2, -0.02], [2.96, 0.285, 0.01], [2.74, 0.29, 0.015], [2.4, 0.262, 0.01], [2.02, 0.232, -0.005], [1.86, 0.222, -0.01], [1.86, b ? 0.175 : 0.218, -0.01], [1.7, b ? 0.168 : 0.205, -0.02], [1.6, b ? 0.162 : 0.2, -0.02], [1.48, b ? 0.155 : 0.197, -0.005], [1.2, b ? 0.17 : 0.198, 0.035], [0.9, b ? 0.14 : 0.19, 0.03], [0.62, b ? 0.105 : 0.188, 0.01], [0.42, b ? 0.095 : 0.195, 0], [0.4, 0.1, 0]];
  S.loft(lr.map(([y, r, z]) => ring(lx + k * (y > 2.6 ? 0.01 : 0), y, z, r * (0.7 + 0.3 * w), r * 1.03)), 14, (i) => i >= 5 && b ? (i >= 11 && L.sock ? L.sock : skin) : L.legs,
    (i) => { const y = lr[i][0], e = 1 - smooth(1.44, 1.76, y), h = smooth(2.75, 3.05, y); return h > 0 ? [[th, 1 - h * 0.6], [B.hips, h * 0.6]] : [[th, 1 - e], [sh, e]]; });
  const bt = L.boots, hi = L.shoe ? 0.4 : 0.62, fat = L.shoe ? 0.93 : 1.06;
  S.loft([[hi + 0.02, 0.1], [hi, 0.168], [hi - 0.1, 0.165], [0.3, 0.16], [0.2, 0.15]].map(([y, r]) => ring(lx, y, 0.02, r * fat, r * 1.12 * fat)), 12, (i) => i === 0 ? shade(bt, 0.6) : bt, (i) => [[sh, [1, 1, 0.75, 0.2, 0][i]], [ft, [0, 0, 0.25, 0.8, 1][i]]]);
  const F = [[0.275, 0.05, 0.1, 0.12], [0.25, 0.13, 0.155, 0.17], [0.16, 0.158, 0.2, 0.2], [0, 0.163, 0.215, 0.215], [-0.18, 0.165, 0.185, 0.185], [-0.34, 0.182, 0.15, 0.15], [-0.42, 0.186, 0.138, 0.14], [-0.56, 0.178, 0.12, 0.125], [-0.68, 0.14, 0.095, 0.1], [-0.74, 0.05, 0.06, 0.07]];
  const tw = (z) => { const q = smooth(-0.32, -0.46, z); return [[ft, 1 - q], [toe, q]]; };
  S.loft(F.map(([z, rx, ry, cy]) => hoop(lx, 0.055 + cy * 0.95, z, rx * fat, ry * 0.95, 2.4)), 14, (i) => i === 7 || i === 8 ? shade(bt, 0.88) : bt, (i) => tw(F[i][0]));
  S.loft(F.map(([z, rx]) => hoop(lx, 0.05, z * 1.02, rx * fat + 0.014, 0.05, 5)), 12, L.sole, (i) => tw(F[i][0]));
}

function head(S, L, skin) {
  const H = B.head, hw = L.kid ? 1.12 : 1, on = () => [[H, 1]], hy = (y) => 5.1 + (y - 5.1) * hw, fz = (z) => z * hw, beard = L.beard ? L.hairC : null;
  const HR = [[5.10, 0.1, 0.12, 0], [5.14, 0.17, 0.2, -0.04], [5.22, 0.235, 0.275, -0.045], [5.34, 0.272, 0.315, -0.03], [5.48, 0.29, 0.335, -0.01], [5.62, 0.292, 0.34, 0.005], [5.75, 0.268, 0.31, 0.015], [5.85, 0.2, 0.235, 0.02], [5.91, 0.11, 0.13, 0.02], [5.93, 0.01, 0.01, 0.02]];
  S.loft(HR.map(([y, a, b, z]) => ring(0, hy(y), z, a * hw, b * hw, 2.25)), 20, (i, j) => { const f = abs((j + 0.5) / 20 - 0.75); return beard && i < 3 && f < 0.24 ? beard : skin; }, on);
  S.ball(0.052, 0, hy(5.47), fz(-0.345), shade(skin, 0.95), { bone: H, scale: [0.85, 1.25, 1.1], seg: 8, rows: 6 });
  for (const k of [-1, 1]) {
    S.ball(0.048, k * 0.108 * hw, hy(5.545), fz(-0.302), '#f4efe6', { bone: H, scale: [1, 0.85, 0.5], seg: 10, rows: 6 }); S.ball(0.027, k * 0.104 * hw, hy(5.545), fz(-0.319), '#1c1512', { bone: H, scale: [1, 1.15, 0.6], seg: 8, rows: 6 });
    S.box(0.13, 0.032, 0.04, k * 0.11 * hw, hy(5.63), fz(-0.318), L.hairC, { bone: H, rz: -k * 0.12 });
    S.ball(0.075, k * 0.285 * hw, hy(5.5), 0.02, shade(skin, 0.94), { bone: H, scale: [0.5, 1.15, 0.85], seg: 8, rows: 6 });
  }
  S.box(0.13, 0.022, 0.03, 0, hy(5.335), fz(-0.335), shade(skin, 0.62), { bone: H });
  if (beard) for (const k of [-1, 1]) S.ball(0.075, k * 0.055, hy(5.385), fz(-0.315), beard, { bone: H, scale: [1, 0.42, 0.5], rz: -k * 0.3, seg: 8, rows: 6 });

  const hair = L.hat ? 'under' : L.hair, hc = L.hairC;
  if (hair && hair !== 'bald') {
    const low = hair === 'long' ? 4.95 : 5.3, HH = [[low, hair === 'long' ? 0.24 : 0.23, 0.1], [low + 0.06, 0.3, 0.1], [5.5, 0.312, 0.07], [5.66, 0.322, 0.04], [5.8, 0.30, 0.03], [5.92, 0.225, 0.03], [5.99, 0.1, 0.03], [6.0, 0.01, 0.03]];
    S.loft((hair === 'under' ? HH.slice(0, 4) : HH).map(([y, r, z]) => { const g = ring(0, hy(y), z, r * hw, (r + 0.02) * hw, 2.2), f = g.at, lim = y < 5.72 ? -0.02 : -0.4; g.at = (a) => { const p = f(a); if (p[2] - z < lim) p[2] = z + lim; return p; }; return g; }), 18, hc, on); // clipped flat at the front so the face shows
    if (hair === 'bun') S.ball(0.15, 0, hy(5.82), 0.34 * hw, hc, { bone: H });
  }
  if (L.hat === 'hard') {
    S.loft([[5.63, 0.35, 0.40], [5.68, 0.352, 0.402], [5.8, 0.34, 0.385], [5.93, 0.285, 0.325], [6.02, 0.19, 0.22], [6.06, 0.08, 0.1], [6.065, 0.005, 0.005]].map(([y, a, b]) => ring(0, y, 0.02, a, b, 2.15)), 24, (i) => i === 0 ? shade(L.hatC, 0.82) : L.hatC, on);
    S.loft([[5.66, 0.33, 0.39, 0.02], [5.665, 0.41, 0.50, -0.03], [5.64, 0.425, 0.53, -0.05], [5.625, 0.41, 0.50, -0.03], [5.62, 0.32, 0.36, 0.02]].map(([y, a, b, z]) => { const g = ring(0, y, z, a, b, 2.1), f = g.at; g.at = (t) => { const p = f(t), q = clamp((p[2] + 0.1) / 0.5, 0, 1); p[0] *= 1 - 0.1 * q; p[2] *= 1 - 0.14 * q; p[1] -= 0.045 * clamp(-p[2] / 0.5, 0, 1); return p; }; return g; }), 26, L.hatC, on);
    for (const x of [-0.1, 0, 0.1]) S.loft([-0.3, -0.2, -0.05, 0.12, 0.27, 0.34].map((z) => hoop(x, 5.66 + 0.385 * sqrt(max(0, 1 - (z / 0.405) ** 2)) * (x ? 0.965 : 1), z + 0.02, 0.026, 0.035, 2)), 8, L.hatC, on);
    S.box(0.14, 0.09, 0.02, 0, 5.8, -0.375, '#ff6a13', { bone: H, rx: 0.25, r: 0.008 });
  } else if (L.hat === 'cap') {
    S.loft([[5.64, 0.315, 0.36], [5.76, 0.318, 0.358], [5.9, 0.265, 0.30], [5.98, 0.15, 0.17], [6.0, 0.01, 0.01]].map(([y, a, b]) => ring(0, hy(y), 0.02, a * hw, b * hw, 2.1)), 20, L.hatC, on);
    S.loft([[-0.28, 0.24], [-0.42, 0.235], [-0.55, 0.19], [-0.6, 0.08]].map(([z, r]) => { const g = hoop(0, hy(5.665) + (z + 0.28) * 0.16, z * hw, r * hw, 0.018, 2), f = g.at; g.at = (t) => { const p = f(t); p[1] -= p[0] * p[0] * 0.7; return p; }; return g; }), 12, shade(L.hatC, 0.82), on);
  }
}

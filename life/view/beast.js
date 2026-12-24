// life/view/beast.js — everything with four legs: the dog, other people's dogs and the cat. One
// skin over bones, one draw. Feet are placed on the ground first and the legs reach for them.
import * as THREE from 'three';
import { Shape, makeRig, boneIds, reach2, mix, rgb } from './shape.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2;

// Proportions in feet for a job-site dog, 2 ft at the shoulder. Others are scaled from these.
const DOG = { size: 1, hip: 1.6, hz: 0.66, chest: 1.6, cz: -0.6, fat: 1.14, limb: 1.28, head: 1.16, leg: 1, neck: 1, muzzle: 1, ears: 'flop', tail: 'plume', wide: 0.26 };
export const COATS = {
  gold: { back: '#8a4f1c', side: '#b8722c', belly: '#e6c48a', ear: '#7c4517', sock: '#dcb274', nose: '#231a18' },
  black: { back: '#1d1c1f', side: '#26252a', belly: '#3a3030', ear: '#161518', sock: '#8c5a30', nose: '#101012', brow: '#8c5a30' },
  brown: { back: '#5d3a22', side: '#734a2c', belly: '#c9a884', ear: '#4a2c19', sock: '#eee4d2', nose: '#231a18' },
  beagle: { back: '#2b211c', side: '#a8632c', belly: '#f6f0e4', ear: '#8c4f24', sock: '#f7f2e8', nose: '#1c1514' },
  patch: { back: '#efe8da', side: '#f1ebde', belly: '#f7f3ea', ear: '#7a4f2c', sock: '#f3ede0', nose: '#2a2020', patch: '#80532f' },
};

export function beastParts(spec = {}, coat = COATS.gold, extra = {}) {
  const K = { ...DOG, ...spec }, w = K.wide, h = K.hip, nk = (K.neck - 1) * 0.58, nz = -(K.neck - 1) * 0.4, f = K.fat, L = K.leg;
  const bones = {
    root: [null, 0, h, 0], rump: ['root', 0, h, K.hz], chest: ['root', 0, h, K.cz], neck: ['chest', 0, h + 0.28 * f, K.cz - 0.32], head: ['neck', 0, h + 0.86 + nk, K.cz - 0.72 + nz], jaw: ['head', 0, h + 0.8 + nk, K.cz - 0.86 + nz], earL: ['head', -0.21, h + 1.1 + nk, K.cz - 0.62 + nz], earR: ['head', 0.21, h + 1.1 + nk, K.cz - 0.62 + nz],
    tail1: ['rump', 0, h + 0.22 * f, K.hz + 0.34], tail2: ['tail1', 0, h + 0.22 * f, K.hz + 0.74], tail3: ['tail2', 0, h + 0.22 * f, K.hz + 1.12],
  };
  const hipY = h - 0.05, shY = h - 0.1, seg = { h1: hipY * 0.42, h2: hipY * 0.43, hk: 0.46 * L, f1: shY * 0.47, f2: shY * 0.5 };
  for (const [s, q] of [[-1, 'L'], [1, 'R']]) {
    bones[`th${q}`] = ['rump', s * w, hipY, K.hz]; bones[`sh${q}`] = [`th${q}`, s * w, hipY - seg.h1, K.hz]; bones[`hk${q}`] = [`sh${q}`, s * w, hipY - seg.h1 - seg.h2, K.hz]; bones[`hp${q}`] = [`hk${q}`, s * w, hipY - seg.h1 - seg.h2 - seg.hk, K.hz];
    bones[`ua${q}`] = ['chest', s * w * 0.92, shY, K.cz]; bones[`fa${q}`] = [`ua${q}`, s * w * 0.92, shY - seg.f1, K.cz]; bones[`fp${q}`] = [`fa${q}`, s * w * 0.92, shY - seg.f1 - seg.f2, K.cz];
  }
  const I = boneIds(bones), S = new Shape(), bk = rgb(coat.back), sd = rgb(coat.side), be = rgb(coat.belly), pt = coat.patch ? rgb(coat.patch) : null;
  const fur = (c = sd) => (C, s2) => (s2 > 0.15 ? mix(c, bk, Math.min(1, (s2 - 0.15) * 1.5)) : s2 < -0.35 ? mix(c, be, (-s2 - 0.35) * 1.5) : c), saddle = pt ? (C, s2) => (s2 > 0.05 ? pt : be) : fur();
  S.set({ crease: 80 }); const thick = (q) => ({ ...q, r: q.r.map((v) => v * K.limb) });
  // Trunk from the rump to the throat. Rings run back to front, "deep" is up.
  const up = [0, 1, 0], y = h; S.loft([
    { at: [0, y + 0.02, K.hz + 0.42], r: [0.07 * f, 0.08 * f], bone: I.rump }, { at: [0, y, K.hz + 0.34], r: [0.22 * f, 0.25 * f], bone: I.rump }, { at: [0, y, K.hz + 0.08], r: [0.33 * f, 0.35 * f], bone: I.rump, paint: saddle }, { at: [0, y + 0.02, K.hz - 0.28], r: [0.31 * f, 0.32 * f], bone: [I.rump, I.root, 0.4] },
    { at: [0, y + 0.02, 0.1], r: [0.31 * f, 0.33 * f], bone: I.root }, { at: [0, y - 0.03, -0.35], r: [0.36 * f, 0.4 * f], bone: [I.chest, I.root, 0.45] }, { at: [0, y - 0.07, K.cz], r: [0.37 * f, 0.47 * f], bone: I.chest }, { at: [0, y + 0.06, K.cz - 0.3], r: [0.28 * f, 0.36 * f], bone: [I.chest, I.neck, 0.35] },
    { at: [0, y + 0.36 + nk * 0.2, K.cz - 0.5 + nz * 0.2], r: [0.235 * f, 0.29 * f], bone: [I.neck, I.chest, 0.15], dir: [0, 0.75, -0.65] }, { at: [0, y + 0.66 + nk * 0.7, K.cz - 0.64 + nz * 0.7], r: [0.21 * f, 0.24 * f], bone: I.neck, dir: [0, 0.8, -0.6] }, { at: [0, y + 0.9 + nk, K.cz - 0.72 + nz], r: [0.17, 0.18], bone: [I.neck, I.head, 0.6], dir: [0, 0.8, -0.6] },
  ].map((q) => ({ paint: fur(), ...q })), { seg: 10, up });
  // Head: skull, stop, muzzle, nose, jaw, eyes.
  const hy = h + 1.0 + nk, hz = K.cz - 0.74 + nz, m = K.muzzle, mz = hz - 0.28; const face = pt ? be : sd;
  S.loft([{ at: [0, hy, hz + 0.24], r: [0.1, 0.12] }, { at: [0, hy + 0.02, hz + 0.16], r: [0.2, 0.2] }, { at: [0, hy + 0.04, hz - 0.02], r: [0.235, 0.225] }, { at: [0, hy + 0.01, hz - 0.2], r: [0.2, 0.18] }, { at: [0, hy - 0.06, mz - 0.04], r: [0.125, 0.12], col: mix(face, be, 0.5) }, { at: [0, hy - 0.075, mz - 0.26 * m], r: [0.108, 0.1], col: be }, { at: [0, hy - 0.07, mz - 0.4 * m], r: [0.085, 0.08], col: be }, { at: [0, hy - 0.06, mz - 0.45 * m], r: [0.03, 0.03], col: be }].map((q) => ({ bone: I.head, paint: q.col ? undefined : (C, s2) => (pt && C > 0.1 ? pt : s2 > 0.4 ? mix(face, bk, 0.55) : face), ...q })), { seg: 9, up });
  S.set({ bone: I.head, col: coat.nose, gloss: 0.8 }).ball([0, hy - 0.015, mz - 0.43 * m], [0.06, 0.045, 0.045], { seg: 6, rings: 4 }); for (const s of [-1, 1]) { S.set({ col: '#1a1210', gloss: 1 }).ball([s * 0.125, hy + 0.075, hz - 0.215], [0.034, 0.038, 0.03], { seg: 6, rings: 4 }); if (coat.brow) S.set({ col: coat.brow, gloss: 0 }).ball([s * 0.1, hy + 0.15, hz - 0.19], [0.035, 0.02, 0.03], { seg: 5, rings: 3 }); }
  S.set({ gloss: 0, bone: I.jaw, col: be }).loft([{ at: [0, hy - 0.16, hz - 0.14], r: [0.11, 0.045] }, { at: [0, hy - 0.175, mz - 0.12 * m], r: [0.095, 0.045] }, { at: [0, hy - 0.17, mz - 0.33 * m], r: [0.07, 0.035] }, { at: [0, hy - 0.165, mz - 0.38 * m], r: [0.03, 0.02] }], { seg: 7, up });
  S.set({ col: '#d2686c', gloss: 0.4 }).loft([{ at: [0, hy - 0.128, hz - 0.18], r: [0.06, 0.012] }, { at: [0, hy - 0.126, mz - 0.22 * m], r: [0.062, 0.014] }, { at: [0, hy - 0.13, mz - 0.36 * m], r: [0.05, 0.012] }], { seg: 6, up });
  S.set({ gloss: 0 });
  for (const [s, q] of [[-1, 'L'], [1, 'R']]) {
    const ex = s * 0.2, ey = hy + 0.17, ez = hz + 0.06; S.set({ bone: I[`ear${q}`], col: coat.ear });
    if (K.ears === 'flop') S.loft([{ at: [ex - s * 0.04, ey + 0.02, ez], r: [0.09, 0.04] }, { at: [ex + s * 0.07, ey - 0.03, ez - 0.02], r: [0.13, 0.035] }, { at: [ex + s * 0.115, ey - 0.18, ez - 0.05], r: [0.14, 0.03] }, { at: [ex + s * 0.1, ey - 0.34, ez - 0.07], r: [0.09, 0.025] }, { at: [ex + s * 0.09, ey - 0.4, ez - 0.07], r: [0.03, 0.015] }].map((r) => ({ ...r, dir: [s * 0.3, -1, 0] })), { seg: 6, up: [s, 0, 0] });
    else { S.loft([{ at: [ex - s * 0.03, ey - 0.05, ez - 0.02], r: [0.1, 0.04] }, { at: [ex + s * 0.005, ey + 0.07, ez - 0.02], r: [0.07, 0.025] }, { at: [ex + s * 0.03, ey + 0.2, ez], r: [0.012, 0.01] }], { seg: 6, up: [0, 0, -1] }); }
    // Legs, straight down at rest.
    const x = s * w, xf = s * w * 0.92, sock = rgb(coat.sock), a = hipY, t = hipY - seg.h1, k = t - seg.h2, g = k - seg.hk, sc = f * 0.5 + 0.5;
    S.set({ col: sd }).loft([{ at: [x * 0.8, a + 0.16, K.hz], r: [0.06, 0.12], bone: [I.rump, I[`th${q}`], 0.5] }, { at: [x * 0.95, a, K.hz], r: [0.15 * sc, 0.25 * sc], bone: [I[`th${q}`], I.rump, 0.25] }, { at: [x, a - seg.h1 * 0.5, K.hz], r: [0.135 * sc, 0.2 * sc], bone: I[`th${q}`] }, { at: [x, t, K.hz], r: [0.1, 0.13], bone: [I[`th${q}`], I[`sh${q}`], 0.5] }, { at: [x, t - seg.h2 * 0.5, K.hz], r: [0.075, 0.09], bone: I[`sh${q}`] }, { at: [x, k, K.hz], r: [0.058, 0.07], bone: [I[`sh${q}`], I[`hk${q}`], 0.5], col: mix(sd, sock, 0.4) }, { at: [x, k - seg.hk * 0.6, K.hz], r: [0.055, 0.055], bone: I[`hk${q}`], col: sock }, { at: [x, g + 0.05, K.hz], r: [0.06, 0.06], bone: [I[`hk${q}`], I[`hp${q}`], 0.6], col: sock }].map(thick), { seg: 8 });
    const paw = (b, px, pz, py) => S.set({ bone: b, col: sock }).loft([{ at: [px, py + 0.01, pz + 0.09], r: [0.06, 0.045] }, { at: [px, py + 0.02, pz], r: [0.09, 0.06] }, { at: [px, py + 0.005, pz - 0.12], r: [0.1, 0.055] }, { at: [px, py - 0.012, pz - 0.2], r: [0.07, 0.035] }].map((q) => ({ ...q, r: q.r.map((v) => v * (0.5 + K.limb / 2)) })), { seg: 7, up }); paw(I[`hp${q}`], x, K.hz, g);
    const e = shY - seg.f1, p = e - seg.f2; S.set({ col: sd }).loft([{ at: [xf * 0.85, shY + 0.2, K.cz], r: [0.05, 0.1], bone: I.chest }, { at: [xf * 1.02, shY, K.cz], r: [0.13 * sc, 0.19 * sc], bone: [I[`ua${q}`], I.chest, 0.3] }, { at: [xf * 1.02, shY - seg.f1 * 0.55, K.cz], r: [0.1, 0.13], bone: I[`ua${q}`] }, { at: [xf, e, K.cz], r: [0.08, 0.095], bone: [I[`ua${q}`], I[`fa${q}`], 0.5] }, { at: [xf, e - seg.f2 * 0.5, K.cz], r: [0.065, 0.072], bone: I[`fa${q}`], col: mix(sd, sock, 0.5) }, { at: [xf, p + 0.05, K.cz], r: [0.06, 0.062], bone: [I[`fa${q}`], I[`fp${q}`], 0.6], col: sock }].map(thick), { seg: 8 }); paw(I[`fp${q}`], xf, K.cz, p);
  }
  // Tail, straight back at rest.
  const ty = h + 0.22 * f, tz = K.hz + 0.34, T = { plume: [0.07, 0.1, 0.12, 0.09], thin: [0.06, 0.055, 0.045, 0.03], stub: [0.07, 0.06, 0.04, 0.02] }[K.tail], tl = K.tail === 'stub' ? 0.35 : 1;
  S.set({ col: bk }).loft([{ at: [0, ty - 0.03, tz - 0.12], r: T[0], bone: I.rump }, { at: [0, ty, tz], r: T[0], bone: [I.rump, I.tail1, 0.5] }, { at: [0, ty, tz + 0.2 * tl], r: T[1], bone: I.tail1 }, { at: [0, ty, tz + 0.4 * tl], r: T[2], bone: [I.tail1, I.tail2, 0.5] }, { at: [0, ty, tz + 0.6 * tl], r: T[2], bone: I.tail2 }, { at: [0, ty, tz + 0.78 * tl], r: T[3], bone: [I.tail2, I.tail3, 0.5], col: K.tail === 'plume' ? mix(bk, be, 0.5) : bk }, { at: [0, ty, tz + 1.02 * tl], r: T[3] * 0.8, bone: I.tail3, col: K.tail === 'plume' ? be : bk }, { at: [0, ty, tz + 1.12 * tl], r: 0.012, bone: I.tail3, col: K.tail === 'plume' ? be : bk }], { seg: 7, up });
  if (extra.collar) { S.set({ bone: I.neck, col: extra.collar, gloss: 0.15 }).loft([{ at: [0, y + 0.44, K.cz - 0.54], r: [0.24 * f, 0.285 * f] }, { at: [0, y + 0.54, K.cz - 0.59], r: [0.235 * f, 0.275 * f] }].map((r) => ({ ...r, dir: [0, 0.75, -0.65] })), { seg: 10, up, cap: false }); if (extra.scarf) S.set({ crease: 20 }).face([[-0.2, y + 0.42, K.cz - 0.68], [0.2, y + 0.42, K.cz - 0.68], [0, y + 0.02, K.cz - 0.78]], [0, 0.2, -1]).face([[-0.2, y + 0.42, K.cz - 0.67], [0.2, y + 0.42, K.cz - 0.67], [0, y + 0.02, K.cz - 0.77]], [0, -0.2, 1]); S.set({ col: '#d8b04a', gloss: 1, crease: 60 }).ball([0, y + 0.33, K.cz - 0.82], [0.035, 0.045, 0.015], { seg: 6, rings: 3 }); }
  return { K, bones, seg, hipY, shY, geo: S.geometry(true), tris: S.tris };
}

const PH = { walk: { hL: 0, fL: 0.25, hR: 0.5, fR: 0.75 }, trot: { hL: 0, fL: 0.5, hR: 0.5, fR: 0 }, run: { hL: 0, hR: 0.1, fL: 0.52, fR: 0.4 } };
/** draw(p, dt): p is the plain dog or cat: x,y,z,h,v and how much it is sitting, sniffing and so on. */
export function makeBeast(parts, mat) {
  const { K, bones, seg, hipY, shY } = parts, rig = makeRig(bones, parts.geo, mat, 3.4), B = rig.B, obj = new THREE.Group(), z = K.size; obj.add(rig.mesh); obj.scale.setScalar(z); B.head.scale.setScalar(K.head); if (K.muzzle < 0.3) B.jaw.scale.setScalar(0.55); let ph = Math.random(), t = 0, ear = 0, lastH = 0, lean = 0, breathe = Math.random() * 9; const r = {}, st = { v: 0 };
  const feet = { hL: { b: 'L', s: -1 }, hR: { b: 'R', s: 1 }, fL: { b: 'L', s: -1, f: 1 }, fR: { b: 'R', s: 1, f: 1 } };
  function draw(p, dt) {
    t += dt; breathe += dt * (1.6 + (p.pant || 0) * 11); const v = p.v / z; st.v += (v - st.v) * Math.min(1, dt * 8); const V = st.v, sit = sm(p.sit || 0), lie = sm((p.lie || 0) || (p.sleep || 0)), up = sm(p.up || 0), arch = p.arch || 0, leg = sm(p.leg || 0), kick = p.kick || 0, shake = p.shake || 0, nose = (p.nose || 0) * (1 - lie * 0.6), still = 1 - clamp(V / 1.2, 0, 1);
    const dh = dt > 0 ? clamp((((p.h - lastH + Math.PI * 3) % TAU) - Math.PI) / dt, -4, 4) : 0; lastH = p.h; lean += (dh * V * 0.006 - lean) * Math.min(1, dt * 6);
    obj.position.set(p.x, p.y || 0, p.z); obj.rotation.set(0, p.h, 0);
    const run = clamp((V - 11) / 4, 0, 1), trot = clamp((V - 4.6) / 2, 0, 1) * (1 - run), walk = 1 - run - trot, stride = walk * (1.7 + V * 0.28) + trot * (2.2 + V * 0.28) + run * (4 + V * 0.3), duty = walk * 0.64 + trot * 0.46 + run * 0.26; ph = (ph + V * dt / stride) % 1;
    const go = clamp(V / 1.2, 0, 1), bob = go * (walk * 0.025 * Math.sin(ph * TAU * 2) + trot * 0.06 * Math.sin(ph * TAU * 2) + run * 0.16 * Math.sin(ph * TAU + 2.2)), gallop = run * 0.17 * Math.sin(ph * TAU + 0.9);
    // Where hips and shoulders are, in body feet.
    let hY = hipY + bob - 0.02, sY = shY + bob - 0.02 - nose * 0.34, hZ = K.hz, pitch, roll = -lean + Math.sin(t * 34) * 0.42 * shake;
    const crouch = p.stalk || 0; hY -= crouch * 0.3; sY -= crouch * 0.4; hY = lerp(hY, 0.5 * K.leg, sit); hZ = lerp(hZ, 0.5, sit); sY = lerp(sY, shY * 1.06, sit); hY = lerp(hY, 0.36, lie); sY = lerp(sY, 0.46, lie); hZ = lerp(hZ, K.hz, lie); sY = lerp(sY, shY + 1.5, up); hY = lerp(hY, hipY * 0.98, up); hY += arch * 0.12; roll += leg * 0.16 * -1; hY += leg * 0.06; const breath = Math.sin(breathe) * (0.004 + (p.pant || 0) * 0.008);
    const span = K.hz - K.cz; pitch = Math.asin(clamp((sY - hY) / span, -0.95, 0.95)) + gallop * 1.1; const cp = Math.cos(pitch), sp = Math.sin(pitch), rz = hZ - K.hz * cp, ry = hY + 0.05 + K.hz * sp;      // the middle of the back
    B.root.position.set(0, ry + breath, rz); B.root.rotation.set(pitch, 0, roll); B.rump.rotation.x = arch * 0.55 - run * 0.22 * Math.sin(ph * TAU + 0.5) - sit * 0.1; B.chest.rotation.x = -arch * 0.5 + run * 0.2 * Math.sin(ph * TAU + 0.5); const wagR = Math.sin(t * (9 + 5 * (p.wag || 0))) * (p.wag || 0); B.rump.rotation.y = wagR * 0.09 * still;
    const hipJ = [rz + K.hz * cp, ry - 0.05 - K.hz * sp], shJ = [rz + K.cz * cp, ry - 0.1 - K.cz * sp];
    for (const k in feet) {
      const q = feet[k], set = PH[run > 0.5 ? 'run' : trot > 0.5 ? 'trot' : 'walk'], a = (ph + set[k]) % 1, trv = Math.min(stride * duty, 2.5), J = q.f ? shJ : hipJ, rest = q.f ? K.cz - 0.02 : K.hz + 0.06; let fz, fy = 0.05, out = 0;
      if (a < duty) fz = rest - trv / 2 + trv * a / duty; else { const s = (a - duty) / (1 - duty); fz = rest + trv / 2 - trv * sm(s); fy += Math.sin(Math.PI * s) * (walk * 0.2 + trot * 0.32 + run * 0.5); } fz = lerp(rest, fz, go); fy = lerp(0.05, fy, go);
      if (q.f) { fz = lerp(fz, K.cz + 0.1, sit); fz = lerp(fz, K.cz - 0.62, lie); fz = lerp(fz, K.cz + 0.02, up); fy = lerp(fy, shY + 1.15 + Math.sin(t * 5 + q.s) * 0.05, up); if (up > 0.01) fz = lerp(fz, shJ[0] - 0.55, up); fz -= (p.groom && q.s > 0 ? p.groom : 0) * 0.15; if (p.groom && q.s > 0) fy += p.groom * (0.95 + Math.sin(t * 9) * 0.1); fy += crouch * 0; }
      else { fz = lerp(fz, hZ - 0.42, sit); fz = lerp(fz, hZ - 0.3, lie); out = (sit * 0.1 + lie * 0.14); if (leg > 0 && q.s < 0) { fy = lerp(fy, 1.5, leg); fz = lerp(fz, hZ + 0.15, leg); out = lerp(out, 1.0, leg); } if (kick > 0) { const c = Math.sin(t * 17 + (q.s > 0 ? Math.PI : 0)); fz += (0.15 + c * 0.5) * kick; fy += Math.max(0, Math.cos(t * 17 + (q.s > 0 ? Math.PI : 0))) * 0.3 * kick; } }
      const roll2 = -roll + q.s * out;
      if (q.f) { reach2(-(fz - J[0]), J[1] - (fy + 0.02), seg.f1, seg.f2, -1, r); const A = B[`ua${q.b}`], F = B[`fa${q.b}`]; A.rotation.set(r.top - pitch - B.chest.rotation.x, 0, roll2, 'ZXY'); F.rotation.x = r.low; const lift = fy > 0.12 && up < 0.5 ? -0.6 : 0; B[`fp${q.b}`].rotation.x = lerp(-(r.top + r.low), lift, fy > 0.12 ? 0.7 : 0) + up * 0.9; }
      else { const tilt = lerp(0.5, 1.45, Math.max(sit, lie)) * (1 - leg * 0.6), hx = fz + Math.sin(tilt) * seg.hk, hy = fy + Math.cos(tilt) * seg.hk; reach2(-(hx - J[0]), J[1] - hy, seg.h1, seg.h2, 1, r); B[`th${q.b}`].rotation.set(r.top - pitch - B.rump.rotation.x, 0, roll2 - B.rump.rotation.y * 0, 'ZXY'); B[`sh${q.b}`].rotation.x = r.low; B[`hk${q.b}`].rotation.x = tilt - (r.top + r.low); B[`hp${q.b}`].rotation.x = -tilt; }
    }
    // Head last: the neck undoes the body's tilt, then looks where it looks.
    const look = (p.look || 0), lu = p.lookUp || 0, bark = p.bark || 0, nod = Math.sin(ph * TAU * (walk > 0.5 ? 2 : 1)) * 0.05 * go; let n = -pitch * 0.9 - nose * 1.15 - run * 0.5 - trot * 0.14 - crouch * 0.5 + lu * 0.35 + lie * 0.15 - (p.sleep || 0) * 0.9 - (p.groom || 0) * 0.5 + bark * 0.12 + sit * 0.08; B.neck.rotation.set(n - B.chest.rotation.x, look * 0.45 + Math.sin(t * 34 + 1) * 0.3 * shake, 0, 'YXZ');
    B.head.rotation.set(-nose * 0.35 + (nose > 0.5 ? Math.sin(t * 11) * 0.05 : 0) + run * 0.42 + lu * 0.5 + bark * 0.28 + nod + (p.sleep || 0) * 0.5 - (p.groom || 0) * (0.35 + 0.2 * Math.sin(t * 9)) + crouch * 0.45, look * 0.55, (p.tilt || 0) * 0.3 + Math.sin(t * 34 + 2) * 0.5 * shake, 'YXZ'); B.jaw.rotation.x = -(bark * 0.55 + (p.pant || 0) * (0.2 + 0.05 * Math.sin(breathe)));
    ear += ((-bob * 5 + run * 0.5 + shake * Math.sin(t * 34)) - ear) * Math.min(1, dt * 14); B.earL.rotation.set(0, 0, -ear * 0.9 - (K.ears === 'flop' ? 0 : arch * 0.9)); B.earR.rotation.set(0, 0, ear * 0.9 + (K.ears === 'flop' ? 0 : arch * 0.9));
    const ta = K.tail === 'thin' ? 0.5 : 0.35, tu = (p.tailUp ?? 0.4) * (1 - lie) * (1 - sit * 0.9); const cat = K.tail === 'thin' ? Math.sin(p.flick || 0) : 0;
    B.tail1.rotation.set(tu * 1.1 + ta * 0.4 - sit * 0.3 - pitch * (sit + up) * 0.9 - lie * 0.5 + arch * 1.5 - run * 0.2, wagR * 0.7 + cat * 0.25 + lie * 0.7, 0); B.tail2.rotation.set(tu * 0.5 + arch * 0.1 - 0.05 + ear * 0.1, wagR * 0.5 + cat * 0.45 + lie * 0.6, 0); B.tail3.rotation.set(tu * 0.4 + (K.tail === 'thin' ? 0.5 * (1 - arch) : 0.1), wagR * 0.4 + cat * 0.6 + lie * 0.5, 0);
  }
  return { obj, draw, mesh: rig.mesh, B };
}
export const PETS = {
  cat: { spec: { size: 0.6, limb: 1, head: 1.42, neck: 0.32, hip: 1.22, hz: 0.72, cz: -0.6, fat: 0.92, muzzle: 0.12, ears: 'up', tail: 'thin', wide: 0.2 }, coat: { back: '#8f4a18', side: '#bf7530', belly: '#eedcc0', ear: '#a85f26', sock: '#efe4d2', nose: '#b06a60' } },
  beagle: { size: 0.6, hip: 1.3, fat: 1.22, head: 1.2, muzzle: 0.85, ears: 'flop', tail: 'thin' },
  small: { size: 0.5, hip: 1.35, fat: 1.2, head: 1.35, muzzle: 0.6, ears: 'up', tail: 'plume' }, long: { size: 0.62, hip: 1.0, hz: 1.0, cz: -0.95, fat: 0.95, ears: 'flop', tail: 'thin' }, curly: { size: 0.66, hip: 1.6, fat: 1.2, muzzle: 0.75, ears: 'flop', tail: 'stub' },
};

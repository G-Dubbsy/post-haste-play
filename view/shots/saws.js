// view/shots/saws.js: the two saws of the cut, as near as they are seen there. Everything in code: at this size the kit's band saw is too plain (its blade is a strip, its housing five flat faces).
// The kit is not needed, so the cut never waits for it. Colours and finish of each tool level: shared/skins.js, the same as the saw in his hands.
//
//   bandSaw({ mix, lv })  hackSaw({ mix })      { obj, tall, run(dt, speed, stroke), dispose() }
//   obj      the middle of its cutting edge at 0,0,0. The blade runs along z, teeth down. +z is the side he stands on
//   run      speed 0..1: how fast the blade goes by. stroke 0..1: where the hacksaw is in its stroke (forward, -z, on the first half)
import * as THREE from 'three';
import { SKINS } from '../../shared/skins.js';
import { build } from './cutparts.js';

const { sin, cos, PI, round } = Math;
/** How each finish takes the light: [paint, steel, dark metal], each [metal, rough, how dark]. Paint goes pale under this lamp, so it is laid on darker. */
const FINISH = { cloth: [[0, 0.95, 0.62], [0.7, 0.75, 0.9], [0.55, 0.8, 0.9]], satin: [[0.1, 0.55, 0.62], [0.85, 0.5, 1], [0.6, 0.6, 1]], gloss: [[0.05, 0.24, 0.66], [0.9, 0.36, 1], [0.6, 0.42, 1]], chrome: [[0.1, 0.16, 1.7], [0.9, 0.18, 1], [0.86, 0.15, 1]], gold: [[0.55, 0.26, 1.55], [0.8, 0.24, 1.3], [0.6, 0.28, 1.25]] };
const RUSTY = { mat: 'cloth', paint: '#7d5a48', steel: '#a98f7c', frame: '#7b6656', rubber: '#2a2522' };

/** A strip with teeth along its under side: from z -len/2 to len/2, its teeth at y 0. Every `mark` teeth there is a dark tick, so it can be seen to run. */
function blade({ len, high, thick, pitch, mark, steel, edge, mat, fin }) {
  const b = build(20), n = round(len / pitch), g = pitch * 0.62, x = thick / 2, z0 = -n * pitch / 2, [m, r, dim] = fin;
  for (let i = 0; i < n; i++) {
    const a = z0 + i * pitch, c = a + pitch, tip = a + pitch * 0.16, tick = i % mark < 1; b.ink(edge, 0.9, 0.3);
    for (const s of [1, -1]) { const T = [[s * x, g, a], [s * x, 0, tip], [s * x, g * 0.72, a + pitch * 0.5], [s * x, g, c]]; if (s > 0) { b.tri(T[0], T[2], T[1]); b.tri(T[0], T[3], T[2]); } else { b.tri(T[0], T[1], T[2]); b.tri(T[0], T[2], T[3]); } }
    b.quad([-x, g, a], [-x, 0, tip], [x, 0, tip], [x, g, a]); b.quad([-x, 0, tip], [-x, g, c], [x, g, c], [x, 0, tip]);
    const h1 = g + (high - g) * 0.30, h2 = high; for (const [lo, hi, ink] of [[g, h1, edge], [h1, h2, tick ? '#30363b' : steel]]) { b.ink(ink, m, tick && hi === h2 ? 0.8 : r, { dim }); b.quad([x, lo, a], [x, hi, a], [x, hi, c], [x, lo, c]); b.quad([-x, lo, a], [-x, lo, c], [-x, hi, c], [-x, hi, a]); }
    b.ink(steel, m, r, { dim }); b.quad([-x, high, a], [-x, high, c], [x, high, c], [x, high, a]);
  }
  const o = new THREE.Mesh(b.done(0.2), mat); o.name = 'blade'; o.frustumCulled = false; return o;
}
const free = (obj) => () => { obj.traverse((o) => o.geometry?.dispose()); obj.removeFromParent(); };

export function bandSaw({ mix, lv = 5 }) {
  const old = !lv, S = old ? RUSTY : SKINS[lv] || SKINS[5], F = FINISH[S.mat], mat = old ? mix.rusty : mix.plain, obj = new THREE.Group(), g = old ? 1 : 0;
  const PAINT = (b) => b.ink(S.paint, F[0][0], F[0][1], { grain: g, dim: F[0][2] }), STEEL = (b) => b.ink(S.steel, F[1][0], F[1][1], { grain: 1, dim: F[1][2] }), FRAME = (b) => b.ink(S.frame, F[2][0], F[2][1], { grain: g, dim: F[2][2] }), RUBBER = (b) => b.ink(S.rubber, 0, 0.95, { grain: g });
  const b = build(34), arc = (z, y, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * PI / 180; return [z + cos(a) * r, y + sin(a) * r]; });
  // the housing: an upside down U. The pipe goes up between its two legs
  const IN = 0.176, TOP = 0.178, throat = [...arc(-IN + 0.05, TOP - 0.05, 0.05, 180, 90, 5), ...arc(IN - 0.05, TOP - 0.05, 0.05, 90, 0, 5)];
  PAINT(b).prism([[-0.50, 0.004], [-IN - 0.012, 0.004], [-IN, 0.016], ...throat, [IN, 0.016], [IN + 0.012, 0.004], [0.50, 0.004], [0.50, 0.46], [-0.50, 0.46]], -0.085, 0.036, 0.009);
  // a dark lip all round the throat, and the panel that covers the wheels
  const lip = (o) => [...arc(-IN + 0.05, TOP - 0.05, 0.05 + o, 180, 90, 5), ...arc(IN - 0.05, TOP - 0.05, 0.05 + o, 90, 0, 5)], inner = [[-IN - 0.002, 0.026], ...lip(0.002), [IN + 0.002, 0.026]], outer = [[-IN - 0.022, 0.026], ...lip(0.022), [IN + 0.022, 0.026]];
  FRAME(b); b.prism([...outer, ...inner.reverse()], 0.030, 0.044, 0.0035);
  for (const s of [1, -1]) { PAINT(b).prism([[s * 0.222, 0.05], [s * 0.46, 0.05], [s * 0.46, 0.38], [s * 0.26, 0.38], [s * 0.222, 0.33]], 0.034, 0.050, 0.006); for (const [z, y] of [[0.212, 0.014 + 0.016], [0.150, 0.215], [0.236, 0.352]]) { STEEL(b).turn([0.034, y, s * z], [0.054, y, s * z], [[0, 0.0098], [0.72, 0.0098], [1, 0.0075], [1, 0]], 6); } }
  FRAME(b); for (let i = 0; i < 4; i++) b.prism([[-0.085 + i * 0.05, 0.232], [-0.058 + i * 0.05, 0.232], [-0.040 + i * 0.05, 0.262], [-0.067 + i * 0.05, 0.262]], 0.032, 0.0385, 0.002);
  // the two guides: an arm down each side of the throat, a block, and rollers that hold the blade by its back and both its sides
  for (const s of [1, -1]) {
    FRAME(b).prism([[s * 0.118, 0.034], [s * 0.128, 0.026], [s * 0.160, 0.026], [s * 0.186, 0.05], [s * 0.186, 0.20], [s * 0.150, 0.20], [s * 0.118, 0.085]], -0.046, -0.014, 0.005);
    STEEL(b); b.turn([-0.040, 0.0595, s * 0.137], [0.016, 0.0595, s * 0.137], [[0, 0], [0, 0.0125], [0.93, 0.0125], [1, 0.0105], [1, 0.005], [0.985, 0]], 16);      // behind its back
    b.turn([0.0138, 0.020, s * 0.137], [0.0138, 0.0455, s * 0.137], [[0, 0], [0, 0.0085], [0.1, 0.0105], [0.9, 0.0105], [1, 0.0085], [1, 0]], 14); FRAME(b).turn([0.0138, 0.043, s * 0.137], [0.0138, 0.052, s * 0.137], [[0, 0.005], [1, 0.005], [1, 0]], 8);      // the near side one, on its pin
    b.prism([[s * 0.126, 0.046], [s * 0.150, 0.046], [s * 0.150, 0.0525], [s * 0.126, 0.0525]], -0.016, 0.022, 0.0015); STEEL(b).turn([-0.016, 0.115, s * 0.155], [-0.004, 0.115, s * 0.155], [[0, 0.0135], [0.7, 0.0135], [1, 0.011], [1, 0]], 6);
  }
  RUBBER(b).prism([[-0.10, 0.30], [0.10, 0.30], [0.12, 0.46], [-0.12, 0.46]], 0.032, 0.062, 0.008);
  const body = new THREE.Mesh(b.done(old ? 0.42 : 0.2), mat); body.name = 'housing'; body.frustumCulled = false;
  const P = 0.0128, MARK = 9, bl = blade({ len: 0.55, high: 0.047, thick: 0.0046, pitch: P, mark: MARK, steel: old ? '#9a8878' : '#b4bdc3', edge: old ? '#c3b3a2' : '#e6edf1', mat, fin: old ? [0.75, 0.8, 0.9] : [0.8, 0.42, 1] }); let at = 0;
  obj.add(body, bl); return { obj, tall: 0.46, run(dt, speed) { at = (at + dt * 60 * P * 0.42 * speed) % (P * MARK); bl.position.z = at - P * MARK / 2; }, dispose: free(obj) };
}

export function hackSaw({ mix }) {
  const obj = new THREE.Group(), b = build(34), mat = mix.plain, L = 0.29, UP = 0.166, bend = (z, y, r, a0, a1) => Array.from({ length: 6 }, (_, i) => { const a = (a0 + (a1 - a0) * i / 5) * PI / 180; return [-0.004, y + sin(a) * r, z + cos(a) * r]; });
  const paint = () => b.ink('#1f5fbf', 0.05, 0.34, { grain: 0, dim: 0.6 }), steel = () => b.ink('#c9d1d6', 0.95, 0.36), grip = () => b.ink('#1c1d1f', 0, 0.85, { grain: 0 });
  paint().sweep([[-0.004, 0.055, -L - 0.03], [-0.004, 0.10, -L - 0.03], ...bend(-L + 0.02, UP - 0.05, 0.05, 180, 90), ...bend(L - 0.02, UP - 0.05, 0.05, 90, 0), [-0.004, 0.10, L + 0.03], [-0.004, 0.03, L + 0.03]], 0.0145, 10);
  for (const s of [1, -1]) {      // the ends: a square stud with the blade's pin through it, and a wing nut in front
    steel().prism([[s * (L - 0.012), 0.006], [s * (L + 0.052), 0.006], [s * (L + 0.052), 0.05], [s * (L - 0.012), 0.05]], -0.022, -0.0025, 0.003).turn([-0.02, 0.024, s * (L + 0.004)], [0.010, 0.024, s * (L + 0.004)], [[0, 0.007], [0.9, 0.007], [1, 0.005], [1, 0]], 10);
    if (s < 0) steel().turn([-0.012, 0.028, -L - 0.05], [-0.012, 0.028, -L - 0.12], [[0, 0.008], [0.5, 0.008], [0.5, 0.016], [0.8, 0.016], [0.8, 0]], 10).prism([[-L - 0.088, -0.014], [-L - 0.104, -0.014], [-L - 0.104, 0.07], [-L - 0.088, 0.07]], -0.016, -0.008, 0.002);
  }
  grip().prism([[L + 0.045, 0.06], [L + 0.045, -0.02], [L + 0.13, -0.17], [L + 0.24, -0.17], [L + 0.17, 0.05], [L + 0.12, 0.10]], -0.05, 0.035, 0.016);
  const body = new THREE.Mesh(b.done(0.2), mat); body.name = 'frame'; body.frustumCulled = false; const bl = blade({ len: 0.60, high: 0.042, thick: 0.0044, pitch: 0.0095, mark: 11, steel: '#4f78b4', edge: '#c9d4dc', mat, fin: [0.75, 0.5, 1] });
  obj.add(body, bl); return { obj, tall: UP, /** Forward (away from him) on the first half of the stroke, back on the other. */ run(dt, speed, stroke = 0.25) { obj.position.z = 0.16 * cos(stroke * 2 * PI); }, dispose: free(obj) };
}


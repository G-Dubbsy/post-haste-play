// actors/props.js — things people hold. Tools run along their own Y (the bar in the glove); shoulder loads run along Z.
import { RUST, lookOf, onRust } from '../shared/rust.js';
import { SKINS } from '../shared/skins.js';
import { stock } from '../shared/stock.js';
import * as THREE from 'three';
import { Shape, ring, at } from './shape.js';
import { mats } from './mats.js';
import { kitHere, whenKit, whole, bits, join, pile, repeat, LONG } from '../shared/kit.js';
import { HOLD, makeHandTool } from './handtools.js';
import { drivenHeld } from '../fence/drivenlook.js';

const GALV = '#b9c0c4';
const cache = new Map();

/** Hollow pipe along z, middle at z. */
export function pipe(S, x, y, len, r, z = 0, c = GALV) {
  S.add(new THREE.CylinderGeometry(r, r, len, 12, 1, true), c, at(x, y, z, Math.PI / 2));
  for (const k of [-1, 1]) {
    const turn = k > 0 ? 0 : Math.PI;
    S.add(new THREE.RingGeometry(r * 0.78, r, 12), '#dfe4e6', at(x, y, z + k * len / 2, 0, turn));
    S.add(new THREE.CircleGeometry(r * 0.78, 12), '#20262a', at(x, y, z + k * (len / 2 - 0.01), 0, turn));
  }
  return S;
}

/** A roll of chain link: coiled wire read as a ribbed drum. axis = which way it lies. */
export function meshRoll(S, x, y, z, r, len, c = '#a9b2b6', axis = 'z') {
  const seg = 22, rings = [], n = Math.round(len / 0.16), T = new Shape();
  const m = axis === 'z' ? at(x, y, z) : axis === 'x' ? at(x, y, z, 0, Math.PI / 2) : at(x, y, z, Math.PI / 2);
  for (let i = 0; i <= n; i++) {
    const q = r * (i % 2 ? 1 : 0.955), zz = -len / 2 + i / n * len;
    rings.push({ c: [0, 0, zz], at: (a) => [Math.cos(a) * q * (1 + 0.02 * Math.sin(a * 3 + i)), Math.sin(a) * q, zz] });
  }
  T.loft(rings, seg, (i, j) => (i + j) % 2 ? c : '#848e93');
  for (const k of [-1, 1]) for (let j = 0; j < 4; j++) T.add(new THREE.RingGeometry(r * (0.2 + j * 0.2), r * (0.36 + j * 0.2), seg), j % 2 ? '#6d777c' : '#9aa4a9', at(0, 0, k * (len / 2 + 0.004 * j), 0, k > 0 ? 0 : Math.PI));
  for (const t of [-0.3, 0.3]) T.add(new THREE.TorusGeometry(r * 1.005, 0.018, 5, 24), '#d9822b', at(0, 0, t * len));
  return S.merge(T, m);
}

/** One filled sandbag, tied at one end, lying along x: 1.4 long, 0.34 high, 0.8 wide, its middle at zero. */
function sandbag() {
  const B = new Shape(), Q = []; for (let j = 0; j <= 8; j++) { const t = j / 8 * 2 - 1, f = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 4)); Q.push({ c: [t * 0.62, 0, 0], at: (a) => [t * 0.62, Math.sin(a) * 0.17 * (0.2 + 0.8 * f), Math.cos(a) * 0.4 * (0.7 + 0.3 * f)] }); }
  B.loft(Q, 14, (n) => (n === 0 ? '#a58c55' : '#c2a96f')); B.bar([0.58, 0, 0], [0.8, 0.03, 0], 0.06, '#c2a96f', 8, null, 0.14); return B.bar([0.62, 0.01, 0], [0.68, 0.01, 0], 0.085, '#7a3f22', 8);
}
let bagShape = null; export const sandbagGeo = () => (bagShape ||= sandbag().geometry());

const MAKE = {
  post() { return [pipe(new Shape(), 0, 0, 9, 0.1, -0.4), 'metal', { seat: [0.06, 0.1, 0], tilt: [0.06, 0.04, 0] }]; },
  posts() { const S = new Shape(); pipe(S, 0, 0, 9, 0.1, -0.5); pipe(S, 0.21, 0, 9, 0.1, -0.1); pipe(S, 0.1, 0.18, 9, 0.1, -0.3); return [S, 'metal', { seat: [-0.02, 0.1, 0], tilt: [0.06, 0.04, 0] }]; },
  rail() { return [pipe(new Shape(), 0, 0, stock.rail, 0.07, stock.rail > 12 ? -0.8 : -0.3), 'metal', { seat: [0.06, 0.07, 0], tilt: [0.03, 0.02, 0] }]; },
  sticks() { const S = new Shape(); [[0, 0], [0.15, 0], [0.3, 0], [0.07, 0.13], [0.22, 0.13]].forEach(([x, y], i) => pipe(S, x - 0.08, y, stock.rail, 0.07, (stock.rail > 12 ? -0.8 : -0.3) + (i % 3) * 0.15)); return [S, 'metal', { seat: [0, 0.07, 0], tilt: [0.03, 0.02, 0] }]; },
  // wood fence (fence/wood.js): 4x4 posts, 2x4 stringers, a bundle of boards; the nailer and the saw
  twoby() { const S = new Shape(); S.box(0.125, 0.29, 8, 0, 0, -0.3, '#c9a170', { r: 0 }); return [S, 'cloth', { seat: [0.06, 0.1, 0], tilt: [0.03, 0.02, 0] }]; },
  teepost() { return [drivenHeld('tee', 7), 'cloth', { seat: [0.06, 0.1, 0], tilt: [0.06, 0.04, 0] }]; },      // posts that are driven: fence/driven.js
  stepladder() { const S = new Shape(); for (const [y, c] of [[0, '#e3b21c'], [0.2, '#d6a616']]) { for (const x of [-0.62, 0.62]) S.box(0.09, 0.13, 7, x * (y ? 0.94 : 1), y, -0.4, c, { r: 0 }); for (let i = 0; i < 6; i++) S.box(1.2, y ? 0.05 : 0.26, y ? 0.09 : 0.1, 0, y, 2.6 - i * 1.05, '#aeb6ba', { r: 0 }); } S.box(1.4, 0.36, 0.42, 0, 0.1, -3.95, '#e3b21c', { r: 0.03 }); return [S, 'cloth', { seat: [0.1, 0.66, 0], tilt: [0.05, 0.04, 1.35] }]; },      // folded, on his shoulder (play/driveview.js draws it standing)
  roundpost() { return [drivenHeld('round', 7.5), 'cloth', { seat: [0.06, 0.16, 0], tilt: [0.06, 0.04, 0] }]; },
  post4() { const S = new Shape(); S.box(0.29, 0.29, 9, 0, 0, -0.4, '#b98a5c', { r: 0 }); return [S, 'cloth', { seat: [0.06, 0.12, 0], tilt: [0.06, 0.04, 0] }]; },
  posts4() { const S = new Shape(); [[0, 0, -0.5], [0.31, 0, -0.1], [0.15, 0.3, -0.3]].forEach(([x, y, z], i) => S.box(0.29, 0.29, 9, x - 0.08, y, z, i === 1 ? '#c49565' : '#b98a5c', { r: 0 })); return [S, 'cloth', { seat: [-0.02, 0.12, 0], tilt: [0.06, 0.04, 0] }]; },
  lumber() { const S = new Shape(); [[0, 0], [0.13, 0], [0.26, 0], [0.06, 0.3], [0.19, 0.3]].forEach(([x, y], i) => S.box(0.125, 0.29, 8, x - 0.12, y, -0.3 + (i % 3) * 0.12, i % 2 ? '#d2ad7c' : '#c9a170', { r: 0 })); return [S, 'cloth', { seat: [0, 0.1, 0], tilt: [0.03, 0.02, 0] }]; },
  boards() { const S = new Shape(); for (let i = 0; i < 6; i++) S.box(0.46, 0.065, 6, (i % 3) * 0.47 - 0.47, Math.floor(i / 3) * 0.066, -0.2, i % 2 ? '#c99a6b' : '#bf8f60', { r: 0 }); S.box(1.5, 0.15, 0.05, 0, 0.03, -1.8, '#2f6fb8', { r: 0 }); S.box(1.5, 0.15, 0.05, 0, 0.03, 1.4, '#2f6fb8', { r: 0 }); return [S, 'cloth', { seat: [0.06, 0.16, 0], tilt: [0.05, 0.06, 0] }]; },
  nailer() { const S = new Shape(); S.box(0.13, 0.42, 0.1, 0, 0.05, 0, '#2b2e31'); S.box(0.16, 0.12, 0.62, 0, 0.3, 0.22, '#c8321f'); S.box(0.07, 0.36, 0.07, 0, 0.12, 0.5, '#3b4044'); S.box(0.05, 0.3, 0.16, 0, 0.16, 0.36, '#9aa3a8'); S.bar([0, -0.15, 0], [0.05, -0.6, -0.15], 0.025, '#e0a020', 6); return [S, 'cloth', {}]; },
  saw() { const S = new Shape(); S.box(0.14, 0.4, 0.12, 0, 0.05, 0, '#2b2e31'); S.box(0.22, 0.26, 0.34, 0.02, 0.28, 0.18, '#e7b416'); S.add(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 20), '#c9cfd2', at(-0.1, 0.26, 0.26, 0, 0, Math.PI / 2)); S.box(0.04, 0.05, 0.62, 0.12, 0.12, 0.26, '#8d959b'); return [S, 'cloth', {}]; },
  fposts() { const S = new Shape(); [[0, 0, -0.5], [0.63, 0, -0.1], [0.3, 0.54, -0.3]].forEach(([x, y, z], i) => S.bar([x - 0.1, y, z - 4], [x - 0.1, y, z + 4], 0.3, i === 1 ? '#a08a5c' : '#8f7a50', 9)); return [S, 'cloth', { seat: [0.05, 0.27, 0], tilt: [0.06, 0.04, 0] }]; },
  tposts() { const S = new Shape(); [[0, 0], [0.19, 0], [0.38, 0], [0.09, 0.16], [0.28, 0.16]].forEach(([x, y], i) => { const z = -0.4 + (i % 3) * 0.15; S.box(0.13, 0.13, 6.4, x - 0.1, y, z - 0.3, '#33553d', { r: 0 }); S.box(0.13, 0.13, 0.6, x - 0.1, y, z + 3.2, '#f2f2ee', { r: 0 }); }); return [S, 'cloth', { seat: [0, 0.09, 0], tilt: [0.03, 0.02, 0] }]; },
  frails() { const S = new Shape(); [[0, 0], [0.37, 0], [0.19, 0.32]].forEach(([x, y], i) => S.bar([x - 0.04, y, -4.1 + i * 0.1], [x - 0.04, y, 3.5 + i * 0.1], 0.18, i === 1 ? '#a08a5c' : '#8f7a50', 8)); return [S, 'cloth', { seat: [0, 0.18, 0], tilt: [0.04, 0.02, 0] }]; },
  fmesh() { return [meshRoll(new Shape(), 0, 0, 0, 0.6, 4, '#a3adb1'), 'cloth', { seat: [0.1, 0.56, 0], tilt: [0.04, 0.05, 0] }]; },
  // temp fence (play/tempload.js): bases, sandbags, braces, a bucket of clamps. ends: how much to draw for 1, 2, 3 ... of them (play/armful.js)
  tfeet() { const S = new Shape(), ends = []; for (let i = 0; i < 8; i++) { const x = (i % 2) * 0.1 - 0.05, y = -0.12 + i * 0.13, z = (i % 3) * 0.03; S.box(2.5, 0.09, 0.36, x, y, z, i % 2 ? '#aeb8bd' : '#c9d0d4', { r: 0 }); for (const k of [-0.16, 0.16]) S.bar([x + k, y, z], [x + k, y + 0.3, z], 0.05, '#8f999e', 8); ends.push(S.p.length / 3); } return [S, 'cloth', { lap: true, ends }]; },
  tbag() {
    const S = new Shape(), ends = []; for (let i = 0; i < 4; i++) { const k = i % 2 ? -1 : 1; S.merge(sandbag(), at(0.03 * k, -0.04 + i * 0.29, (i % 3) * 0.04, 0, k > 0 ? 0.06 : Math.PI - 0.08)); ends.push(S.p.length / 3); } return [S, 'cloth', { lap: true, ends }];
  },
  tbrace() { const S = new Shape(), ends = []; for (let i = 0; i < 2; i++) { const x = i * 0.2 - 0.04, z = -0.3 + i * 0.25; S.bar([x, 0, z - 3.35], [x, 0, z + 3.35], 0.065, '#b9c2c6', 9); S.box(0.3, 0.05, 0.62, x, -0.03, z + 3.2, '#8f999e', { r: 0 }); S.bar([x, 0, z - 3.5], [x, 0, z - 3.24], 0.11, '#8f999e', 9); ends.push(S.p.length / 3); } return [S, 'cloth', { seat: [0.06, 0.09, 0], tilt: [0.06, 0.04, 0], ends }]; },
  tbucket() {
    const S = new Shape(); S.loft([[-1.3, 0.02], [-1.3, 0.33], [-0.42, 0.42], [-0.4, 0.45], [-0.36, 0.45], [-0.36, 0.4], [-0.55, 0.38], [-0.55, 0.01]].map(([y, r]) => ring(0, y, 0, r)), 18, (i) => (i > 4 ? '#7d3a10' : '#e06a1c'));
    for (let i = 0; i < 7; i++) { const a = i * 2.4, r = i ? 0.2 : 0; S.box(0.24, 0.13, 0.1, Math.cos(a) * r, -0.45 + (i % 3) * 0.07, Math.sin(a) * r, i % 2 ? '#c9d0d4' : '#98a3a8', { r: 0, ry: a, rz: 0.4 * ((i % 3) - 1) }); S.bar([Math.cos(a) * r, -0.45 + (i % 3) * 0.07, Math.sin(a) * r], [Math.cos(a) * r, -0.3 + (i % 3) * 0.07, Math.sin(a) * r], 0.03, '#7b868b', 6); }
    S.add(new THREE.TorusGeometry(0.42, 0.018, 5, 16, Math.PI), '#555555', at(0, -0.38, 0)); return [new Shape().merge(S, at(0, 0, 0, Math.PI / 2)), 'cloth', {}];
  },
  // the slow way: a claw hammer and a hand saw, and the come-along wound up for carrying
  hammer() { const S = new Shape(); S.bar([0, -0.42, 0], [0, 0.5, 0], 0.042, '#c79a5b', 8); S.bar([0, -0.42, 0], [0, -0.02, 0], 0.052, '#23282c', 8); S.box(0.085, 0.1, 0.2, 0, 0.55, -0.06, '#59636a'); S.bar([0, 0.55, -0.15], [0, 0.55, -0.25], 0.052, '#8b959b', 8); S.bar([0, 0.56, 0.02], [0, 0.5, 0.26], 0.034, '#59636a', 6, null, 0.014); return [S, 'cloth', {}]; },
  handsaw() { const S = new Shape(); S.box(0.09, 0.42, 0.2, 0, 0.02, 0.02, '#c98a45'); S.box(0.016, 0.3, 1.0, 0, 0.06, -0.6, '#c3cace', { r: 0 }); S.box(0.016, 0.16, 0.7, 0, 0.0, -1.4, '#c3cace', { r: 0 }); return [S, 'cloth', {}]; },
  hacksaw() { const S = new Shape(), c = '#c8321f'; S.bar([0, -0.2, 0.04], [0, 0.22, 0.0], 0.055, '#23282c', 8); S.bar([0, 0.22, 0], [0, 0.34, -0.1], 0.03, c, 6); S.bar([0, 0.34, -0.1], [0, 0.34, -1.05], 0.03, c, 6); S.bar([0, 0.34, -1.05], [0, -0.06, -1.1], 0.03, c, 6); S.box(0.012, 0.05, 1.08, 0, -0.06, -0.54, '#aeb6ba', { r: 0 }); return [S, 'cloth', {}]; },
  winch() { const S = new Shape(); S.bar([0, -2.3, 0], [0, 2.3, 0], 0.05, '#9aa4a9', 8); S.box(0.3, 0.8, 0.2, 0.25, -0.2, 0, '#c8321f'); return [S, 'cloth', {}]; },
  mesh() { return [meshRoll(new Shape(), 0, 0, 0, 0.42, 4.2), 'cloth', { seat: [0.06, 0.4, -0.1], tilt: [0.05, 0.08, 0] }]; },
  bag() {
    const S = new Shape(), R = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10 * 2 - 1, k = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 5)); R.push({ c: [t * 0.82, 0, 0], at: (a) => [t * 0.82, Math.sin(a) * 0.2 * (0.25 + 0.75 * k), Math.cos(a) * 0.5 * (0.8 + 0.2 * k)] }); }
    S.loft(R, 16, (i) => i === 4 || i === 5 ? '#c43d2a' : i === 3 || i === 6 ? '#efe9dc' : '#cbb893'); return [S, 'cloth', {}];
  },
  bucket() {
    const S = new Shape();
    S.loft([[-1.3, 0.02], [-1.3, 0.36], [-0.35, 0.44], [-0.33, 0.46], [-0.31, 0.42], [-0.5, 0.39], [-0.5, 0.01]].map(([y, r]) => ring(0, y, 0, r)), 18, (i) => i > 4 ? '#8d8a84' : '#e9e7e0');
    S.add(new THREE.TorusGeometry(0.42, 0.018, 5, 16, Math.PI), '#777777', at(0, -0.36, 0));
    return [new Shape().merge(S, at(0, 0, 0, Math.PI / 2)), 'cloth', {}];
  },
  shovel() {                                                              // blade at +y, the end away from the top hand
    const S = new Shape(); S.bar([0, -2, 0], [0, 2.4, 0], 0.052, '#c79a5b', 8); S.bar([0, 1.7, 0], [0, 2.5, 0], 0.062, '#3c4247', 8); S.bar([-0.16, -2.02, 0], [0.16, -2.02, 0], 0.045, '#b5402c', 8);
    S.loft([[2.4, 0.06, 0.05], [2.55, 0.28, 0.06], [2.9, 0.33, 0.05], [3.15, 0.27, 0.035], [3.38, 0.04, 0.02]].map(([y, a, b]) => { const g = ring(0, y, 0, a, b, 2.4), f = g.at; g.at = (t) => { const p = f(t); p[2] -= (1 - (p[0] / 0.34) ** 2) * 0.07; return p; }; return g; }), 14, '#6b747a');
    return [S, 'cloth', { dig: 1.15, carry: 0.2 }];
  },
  pliers() {
    const S = new Shape(); for (const k of [-1, 1]) { S.bar([k * 0.03, -0.18, 0], [k * 0.01, 0.16, 0], 0.028, '#d8412c', 6); S.bar([k * 0.015, 0.22, 0], [k * 0.005, 0.4, 0], 0.026, '#5d666c', 6, null, 0.012); }
    S.box(0.1, 0.12, 0.05, 0, 0.2, 0, '#5d666c'); return [S, 'cloth', {}];
  },
  ties() { const [S] = MAKE.pliers(); for (let i = 0; i < 7; i++) S.bar([0.06 + i * 0.012, -0.5, 0.03], [0.05 + (i % 3) * 0.015, 0.1, 0.05], 0.008, '#c6ced2', 4); return [S, 'cloth', {}]; },
  stick() {
    const S = new Shape();
    S.bar([0, -0.5, 0], [0.05, 0.9, 0.02], 0.055, '#7a5230', 7);
    S.bar([0.05, 0.9, 0.02], [-0.04, 1.85, -0.04], 0.045, '#6b4728', 7);
    S.bar([0.04, 1.05, 0.01], [0.34, 1.55, 0.08], 0.028, '#6b4728', 6);
    return [S, 'cloth', {}];
  },
};
// The same things out of the Blender kit, once it is in (shared/kit.js): pieces of the bundles, held the same way.
const at3 = (l) => l.map(([x, y, z]) => [x, y, z]), M4 = (s, r = [0, 0, 0], p = [0, 0, 0]) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
let wash = null; const railZ = stock.rail > 12 ? -0.8 : -0.3, KITMAKE = {
  post: () => [pile('pipe-bundle', LONG, [[0, 0, -0.4]], { len: 9, key: 'held1', wash }), 'metal'],
  posts: () => [pile('pipe-bundle', LONG, at3([[0, 0, -0.5], [0.21, 0, -0.1], [0.1, 0.18, -0.3]]), { len: 9, key: 'held3', wash }), 'metal'],
  rail: () => [pile('top-rail', LONG, [[0, 0, railZ]], { len: stock.rail, key: 'held1', wash }), 'metal'],
  sticks: () => [pile('top-rail', LONG, [[0, 0], [0.15, 0], [0.3, 0], [0.07, 0.13], [0.22, 0.13]].map(([x, y], i) => [x - 0.08, y, railZ + (i % 3) * 0.15]), { len: stock.rail, key: 'held5', wash }), 'metal'],
  twoby: () => [pile('stringers-2x4', LONG, [[0, 0, -0.3, 0, Math.PI / 2]], { key: 'held1', wash }), 'cloth'],
  post4: () => [pile('posts-4x4', LONG, [[0, 0, -0.4]], { key: 'held1', wash }), 'cloth'],
  posts4: () => [pile('posts-4x4', LONG, [[-0.08, 0, -0.5], [0.23, 0, -0.1], [0.07, 0.3, -0.3]], { key: 'held3', wash }), 'cloth'],
  lumber: () => [pile('stringers-2x4', LONG, [[0, 0], [0.13, 0], [0.26, 0], [0.06, 0.3], [0.19, 0.3]].map(([x, y], i) => [x - 0.12, y, -0.3 + (i % 3) * 0.12, 0, Math.PI / 2]), { key: 'held5', wash }), 'cloth'],
  boards: () => [pile('fence-boards', LONG, Array.from({ length: 6 }, (_, i) => [(i % 3) * 0.47 - 0.47, Math.floor(i / 3) * 0.066, -0.2]), { key: 'held6', wash }), 'cloth'],
  mesh: () => [whole('mesh-roll-lying', { key: 'held', wash, m: M4([0.56, 0.56, 0.84], [0, 0, 0], [0, -0.42, 0]) }), 'cloth'],
  bag: () => [whole('concrete-bag', { key: 'held', m: M4([0.8, 0.8, 0.8], [0, Math.PI / 2, 0], [0, -0.18, 0]) }), 'cloth'],
  winch: () => { const N = RUST.has('winch') && bits('come-along-rusty', ['pull']) ? 'come-along-rusty' : 'come-along', lv = lookOf('winch') || 0, skin = lv || null, a = bits(N, ['pull'], { skin }); if (!a) return [null, 'cloth']; a.computeBoundingBox(); const b = a.boundingBox; return [join(`${N} held ${lv}`, [[a, M4([1, 1, 1], [0, 0, 0], [-b.max.x + 0.07, 0, 0])], [whole(N, { not: ['cable', 'pull'], key: 'held', skin }), M4([1, 1, 1], [0, 0, -Math.PI / 2], [0.22, 0.35, 0.12])]]), SKINS[lv].mat || 'cloth']; },
  // farm fence (play/farmload.js): round wood posts, T-posts, brace rails, a roll of page wire. They stand up in the kit, so they are laid along z here
  fposts: () => [repeat('farm-post-big', [[-0.1, 0, -4.5], [0.53, 0, -4.1], [0.2, 0.54, -4.3]].map((p) => M4([1, 1, 1], [Math.PI / 2, 0, 0], p)), { key: 'held' }), 'cloth'],
  tposts: () => [repeat('t-post', [[0, 0], [0.19, 0], [0.38, 0], [0.09, 0.16], [0.28, 0.16]].map(([x, y], i) => M4([1, 1, 1], [Math.PI / 2, 0, 0], [x - 0.1, y, -3.9 + (i % 3) * 0.15])), { key: 'held' }), 'paint'],
  frails: () => [repeat('farm-rail', [[-0.04, 0, -0.4], [0.33, 0, -0.2], [0.15, 0.32, -0.3]].map((p) => M4([1, 1, 1], [0, Math.PI / 2, 0], p)), { key: 'held' }), 'cloth'],
  fmesh: () => [whole('farm-wire-roll', { key: 'held', m: M4([1, 0.62, 0.62], [0, Math.PI / 2, 0]) }), 'cloth'],
  bucket: () => [whole('bucket', { key: 'held', m: M4([1, 1, 1], [Math.PI / 2, 0, 0], [0, 0, -1.3]) }), 'cloth'],
};
let live = []; const redo = () => { live = live.filter(([ref]) => ref.deref()); for (const [ref, kind] of live) { const o = ref.deref(), e = o && held(kind); if (e) { o.geometry = e[0]; o.material = mats[e[1]]; } } }; whenKit(redo); onRust(() => { if (kitHere()) redo(); });
/** Black or green pipe and mesh, brown lumber: what he holds is this Project's own (play/cargo.js says it once per Project). */
export function washProps(hex) { if (hex === wash) return; wash = hex; if (kitHere()) redo(); }
function held(kind) { if (!kitHere() || !KITMAKE[kind]) return null; const key = `kit ${kind} ${wash || ''} ${lookOf(kind) ?? ''}`; if (!cache.has(key)) { const [g, m] = KITMAKE[kind](); cache.set(key, g ? [g, m] : null); } return cache.get(key); }
/** A fresh mesh of a held thing. The shapes are shared, so a whole crew can carry the same kind. */
/** Stand-ins while a wood fence is on (fence/woodview.js): the post the set pass hands you is a 4x4. */
export const ALIAS = {};
/** Before the kit is in, or without it: the nearest thing drawn in code. */
const LIKE = { hammer: 'hammer', twiststick: 'stick', ratchet: 'pliers', twister: 'pliers', hogrings: 'pliers', impact: 'nailer', bandsaw: 'saw', drill: 'nailer', bar: 'shovel', clamshell: 'shovel', pounder: 'bucket', driver: 'bucket', paint: 'bucket', tape: 'bucket' };
export function makeProp(kind, plain = false) {
  kind = ALIAS[kind] || kind; if (HOLD[kind] && !plain) return makeHandTool(kind, () => makeProp(LIKE[kind] || kind, true));
  if (!MAKE[kind]) { console.warn('no prop', kind); return null; }
  if (!cache.has(kind)) { const [S, m, u] = MAKE[kind](); cache.set(kind, [S.geometry(), m, u]); }
  const [g0, m0, u] = cache.get(kind), [g, m] = held(kind) || [g0, m0], o = new THREE.Mesh(g, mats[m]); live.push([new WeakRef(o), kind]); o.castShadow = true; o.receiveShadow = true; Object.assign(o.userData, u); return o;
}
export const PROPS = [...new Set([...Object.keys(MAKE), ...Object.keys(HOLD)])];

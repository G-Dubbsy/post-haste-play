// actors/loader.js — a compact track loader (skid steer) with pallet forks or an auger on the front.
//
//   const loader = makeLoader({ x, z, heading, world, surface });
//   loader.update(dt, input)  fixed step, input = null when nobody is in it.   loader.draw(dt, alpha)  once a frame.
// state: { x, z, heading, speed, turn, rate, load }
// forks: { y, up, load: { k, n } | null, tip(), onSlide(side), toss }
//   Space puts the forks up or down. What is on them slides off in a hard turn or a bump: forks.onSlide(side) is called,
//   side +1 = off the right. forks.toss is set for one step when anybody standing on them is thrown: { side, v }.
// tool: 'forks', 'auger' or 'pounder'. wear(k, slow) puts another one on; play/gear.js moves the pieces (gear.forks, gear.auger, the pounder's from play/poundview.js) and says when.
//   With the pounder on the arms follow the top of the post by themselves (cup, actors/cup.js), and a frame slides out between the plate and the piece, so the post stays as far ahead whatever the arms do.
//   With the auger on, bit is the same as actors/auger.js { x, z, depth, spin, lean, load }, so fence/passes/dig.js bores with it unchanged, and digs is true.
// It has the same outside as actors/auger.js (kind, state, solid, seat, doorsAt, at, place, follow), so the player, the
// camera, the physics and the link treat it as one more machine.
import { sitOn } from './slope.js';
import * as THREE from 'three';
import { Shape, at } from './shape.js';
import { fork, lay, showN, themeKey } from '../play/cargo.js';
import { kitHere } from '../shared/kit.js';
import { mats, blob } from './mats.js';
import { emit } from '../shared/bus.js';
import { stock } from '../shared/stock.js';
import { buildBit } from './auger.js';
import { leanSeen } from '../fence/look.js';

import { KNOCKED } from './collide.js';
import { makeCup } from './cup.js';
const { sin, cos, abs, min, max, hypot, PI, exp, asin, sign } = Math;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, near = (v, to, s) => v < to ? min(to, v + s) : max(to, v - s), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(sin(a), cos(a)), ease = (dt, k) => 1 - exp(-dt * k);
const WHITE = '#e6e3da', ORANGE = '#e2601a', BLACK = '#1d1f20', STEEL = '#a7afb3', GREY = '#4a5054', DARK = '#2b2e30';
export const LOADS = ['posts', 'concrete', 'pipe', 'mesh', 'gate', 'panel'];      // the same order as play/spots.js KINDS: it goes down the link as a number
export const FORK = { hx: 3.1, hz: 4.3, gauge: 2.5, low: 0.3, high: 6.6, mid: 7.3 };      // half sizes, track centres, fork heights, how far ahead the middle of the forks is
const BITLEN = 4.7, HEAD = 0.9, CARRY = 0.6, AHEAD = 8.1;      // the auger's length, its drive head above the heel of the plate, how far off the ground it is carried, how far ahead of the middle it comes down
const PIVOT = [2.95, 5.9, 2.7], ARM = 8.75, HOOK = 1.1;      // where the lift arms hang, how long they are, how far above the forks they hold the carriage

function buildBody() {
  const P = new Shape(), M = new Shape(), C = new Shape();
  P.box(3.9, 2.1, 7.4, 0, 2.15, 0.3, WHITE, { r: 0.12 });                                                              // the tub between the tracks
  P.slab([[1.5, 3.1], [4.0, 3.1], [4.0, 4.7], [3.5, 5.2], [1.5, 5.3]], 3.9, 0, WHITE, { bevel: 0.12, bs: 3 });           // engine at the back
  P.box(3.3, 1.5, 0.08, 0, 4.0, 4.03, BLACK, { r: 0 }); for (let i = 0; i < 6; i++) P.box(3.1, 0.07, 0.06, 0, 3.4 + i * 0.24, 4.08, '#3c4144', { r: 0 });
  for (const k of [-1, 1]) { P.box(0.5, 0.26, 0.1, k * 1.5, 4.95, 4.02, '#c22a1c', { r: 0.03 }); P.box(0.05, 0.5, 2.6, k * 1.96, 4.2, 2.7, ORANGE, { r: 0 }); P.slab([[1.9, 3.1], [3.6, 3.1], [3.3, 6.2], [2.3, 6.2]], 0.42, k * PIVOT[0], WHITE, { bevel: 0.05 }); }
  // the cab: four posts, a roof, screens down the sides, the seat and the two sticks
  for (const [x, z] of [[-1.75, -2.5], [1.75, -2.5], [-1.75, 1.35], [1.75, 1.35]]) M.bar([x, 3.1, z], [x, 7.3, z], 0.13, BLACK, 8);
  P.box(3.9, 0.2, 4.3, 0, 7.38, -0.6, WHITE, { r: 0.06 }); C.box(3.5, 3.9, 0.1, 0, 5.2, 1.4, '#22272a', { r: 0 });
  for (const k of [-1, 1]) { for (let i = 0; i < 4; i++) M.bar([k * 1.75, 3.9 + i * 0.85, -2.5], [k * 1.75, 3.9 + i * 0.85, 1.35], 0.035, BLACK, 6); for (let i = 1; i < 5; i++) M.bar([k * 1.75, 3.1, -2.5 + i * 0.77], [k * 1.75, 7.3, -2.5 + i * 0.77], 0.03, BLACK, 6); }
  C.box(1.7, 0.34, 1.6, 0, 4.2, 0.35, '#1c1d1f', { r: 0.08 }); C.box(1.7, 1.9, 0.34, 0, 5.25, 1.1, '#1c1d1f', { r: 0.08 }); C.box(3.4, 0.12, 3.6, 0, 2.95, -0.6, '#2a2d2f', { r: 0 });
  for (const k of [-1, 1]) { M.bar([k * 1.05, 3.1, -1.1], [k * 1.05, 4.9, -1.25], 0.05, '#2b2f31', 8); C.ball(0.13, k * 1.05, 4.95, -1.26, BLACK); P.box(0.34, 0.2, 0.16, k * 1.3, 7.2, -2.72, '#fdf6d8', { r: 0.04 }); }
  P.add(new THREE.CylinderGeometry(0.17, 0.2, 0.3, 10), '#f08a1c', at(1.3, 7.62, 0.9));
  M.bar([-1.4, 4.2, 3.2], [-1.4, 5.9, 3.2], 0.09, '#6b7276', 10);                                                         // stack
  // track frames: rollers, idler, driver
  for (const k of [-1, 1]) { const x = k * FORK.gauge; C.box(0.7, 0.8, 5.6, x, 1.05, 0.2, '#33383a'); for (const z of [-2.2, -1.2, -0.2, 0.8, 1.8]) C.add(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 14), '#5a6165', at(x, 0.42, z, 0, 0, PI / 2)); for (const [z, y, r] of WHEELS) { C.add(new THREE.CylinderGeometry(r - 0.1, r - 0.1, 0.95, 18), '#4a5054', at(x, y, z, 0, 0, PI / 2)); C.add(new THREE.CylinderGeometry(0.2, 0.2, 1.1, 12), STEEL, at(x, y, z, 0, 0, PI / 2)); } }
  return [P, M, C];
}
// Track: one loop of rubber lugs, each an instance slid round the path
const LUGS = 46, WHEELS = [[-3.0, 0.72, 0.72], [3.1, 1.0, 0.95]];
const loopPath = (() => {
  const [[z0, y0, r0], [z1, y1, r1]] = WHEELS, pts = []; for (let i = 0; i <= 12; i++) { const a = -PI / 2 - i / 12 * PI; pts.push([z0 + cos(a) * r0, y0 + sin(a) * r0]); } for (let i = 0; i <= 12; i++) { const a = PI / 2 - i / 12 * PI; pts.push([z1 + cos(a) * r1, y1 + sin(a) * r1]); } pts.push(pts[0]);
  const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, d, len: d[d.length - 1] };
})();
function onLoop(s) { const { pts, d, len } = loopPath; s = ((s % len) + len) % len; let i = 1; while (d[i] < s) i++; const t = (s - d[i - 1]) / (d[i] - d[i - 1] || 1), a = pts[i - 1], b = pts[i]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), Math.atan2(b[1] - a[1], b[0] - a[0])]; }

function buildArms() {                                                       // the arms run ahead along -z from the pivot
  const O = new Shape(), K = new Shape();
  for (const k of [-1, 1]) { O.box(0.36, 0.62, ARM, k * PIVOT[0], 0, -ARM / 2, WHITE, { r: 0.08 }); O.add(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 14), STEEL, at(k * PIVOT[0], 0, 0, 0, 0, PI / 2)); O.box(0.37, 0.14, 2.2, k * PIVOT[0], 0, -3.2, ORANGE, { r: 0 }); }
  O.bar([-PIVOT[0], 0, -ARM + 0.2], [PIVOT[0], 0, -ARM + 0.2], 0.17, GREY, 10);
  K.add(new THREE.CylinderGeometry(0.13, 0.13, 1, 12), BLACK, at(0, 0.5, 0)); return [O, K];
}
function buildCarriage() {                                                   // origin: the heel of the forks, on the ground when they are down
  const S = new Shape();
  for (const y of [0.25, 2.4]) S.box(4.7, 0.3, 0.24, 0, y, 0, DARK, { r: 0.04 }); for (const x of [-2.2, -0.75, 0.75, 2.2]) S.box(0.2, 2.2, 0.2, x, 1.3, 0, DARK, { r: 0.03 });
  for (const y of [3.0, 3.6]) S.box(4.4, 0.12, 0.12, 0, y, 0.02, DARK, { r: 0 }); for (const x of [-2.1, 2.1]) S.box(0.14, 1.4, 0.14, x, 3.0, 0.02, DARK, { r: 0 });
  for (const x of [-1.05, 1.05]) { S.box(0.44, 2.3, 0.2, x, 1.2, -0.2, '#33373a', { r: 0.03 }); S.box(0.44, 0.17, 4.0, x, 0.085, -2.25, '#33373a', { r: 0.03 }); S.box(0.44, 0.09, 0.5, x, 0.05, -4.4, '#33373a', { r: 0.02, rx: 0.1 }); }
  return S;
}
/** The auger for the front: a plate like the forks have, a boom, and the drive with the bit hanging from it. fold(k, side): 1 lies flat ahead of the plate, or across it with side 1; 0 hangs. */
function buildDrill() {
  const g = new THREE.Group(), P = new Shape(), M = new Shape(), B = new Shape();
  for (const y of [0.25, 2.2]) P.box(4.0, 0.3, 0.24, 0, y, 0, DARK, { r: 0.04 }); for (const x of [-1.9, -0.7, 0.7, 1.9]) P.box(0.2, 2.1, 0.2, x, 1.22, 0, DARK, { r: 0.03 });
  P.slab([[-0.95, 0.75], [0.1, 0.3], [0.1, 2.2], [-0.95, 1.5]], 0.2, -0.5, ORANGE, { bevel: 0.03 }); P.slab([[-0.95, 0.75], [0.1, 0.3], [0.1, 2.2], [-0.95, 1.5]], 0.2, 0.5, ORANGE, { bevel: 0.03 }); M.bar([-0.75, 1.15, -0.8], [0.75, 1.15, -0.8], 0.14, STEEL, 10);
  B.box(0.62, 0.42, 1, 0, 0, -0.5, ORANGE, { r: 0 }); const boom = B.mesh(mats.paint), tool = new THREE.Group(), [S, H] = buildBit(), bit = S.mesh(mats.metal); tool.rotation.order = 'YXZ'; tool.add(H.mesh(mats.paint), bit); g.add(P.mesh(mats.paint), M.mesh(mats.metal), boom, tool);
  const join = () => { const y = tool.position.y + 0.5 * cos(tool.rotation.x) - 1.15, z = tool.position.z + 0.8, x = tool.position.x, l = max(0.2, hypot(x, y, z)); boom.position.set(0, 1.15, -0.8); boom.rotation.set(Math.atan2(y, hypot(x, z)), Math.atan2(-x, -z), 0, 'YXZ'); boom.scale.z = l; };
  const fold = (k, side = 0) => { tool.position.set(-1.9 * side * k, lerp(HEAD, 0.6, k), lerp(-2.06, lerp(-1.6, -0.9, side), k)); tool.rotation.set(k * PI / 2 * (1 - side), 0, k * PI / 2 * side); join(); };
  fold(1); return { g, tool, bit, fold, join };
}
/** The steel between the plate and the post pounder: the higher the arms, the further back the plate goes, and this slides out as far. out(feet). */
function buildSlide() {
  const g = new THREE.Group(), R = new Shape(), B = new Shape(), S = new Shape();
  for (const x of [-1.15, 1.15]) for (const y of [0.62, 2.3]) { R.box(0.2, 0.24, 1, x, y, -0.5, STEEL, { r: 0 }); S.box(0.34, 0.38, 0.5, x, y, -0.2, DARK, { r: 0.03 }); }
  for (const x of [-1.15, 1.15]) B.box(0.16, 1.9, 0.16, x, 1.46, 0, DARK, { r: 0.02 }); for (const y of [0.62, 2.3]) B.box(2.4, 0.16, 0.16, 0, y, 0, DARK, { r: 0.02 });
  const rails = R.mesh(mats.metal), brace = B.mesh(mats.paint); g.add(rails, brace, S.mesh(mats.paint)); g.visible = false;
  return { g, out(s) { g.visible = s > 0.12; rails.scale.z = max(0.05, s); brace.visible = s > 1.3; brace.position.z = -s / 2; } };
}
/** What rides on the forks, one little heap per kind. show(k, n) picks one. */
function buildLoads(parent) {
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c }), G = {}, add = (k, geo, mat, n, put) => { const g = new THREE.Group(), list = []; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; put(m, i); g.add(m); list.push(m); } g.visible = false; parent.add(g); G[k] = { g, list }; };
  const pal = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.4, 3.6), lam('#b08a55')); pal.position.set(0, 0.37, -2.3); pal.castShadow = true;
  add('posts', new THREE.CylinderGeometry(0.13, 0.13, 9, 8).rotateZ(PI / 2), lam('#c5cbce'), 24, (m, i) => m.position.set(((i * 7) % 5 - 2) * 0.05, 0.31 + Math.floor(i / 8) * 0.27, -0.8 - (i % 8) * 0.36));
  add('concrete', new THREE.BoxGeometry(1.5, 0.36, 1.0), lam('#c8b48a'), 12, (m, i) => { m.position.set((i % 2) * 1.7 - 0.85, 0.76 + Math.floor(i / 4) * 0.38, -1.6 - (Math.floor(i / 2) % 2) * 1.3); m.rotation.y = (i % 3) * 0.08; }); G.concrete.g.add(pal);
  add('pipe', new THREE.CylinderGeometry(0.085, 0.085, stock.rail, 8).rotateZ(PI / 2), lam('#b9c0c4'), 12, (m, i) => m.position.set(((i * 5) % 3 - 1) * 0.12, 0.27 + Math.floor(i / 6) * 0.19, -1.0 - (i % 6) * 0.3));
  add('mesh', new THREE.CylinderGeometry(0.62, 0.62, 5, 16).rotateZ(PI / 2), lam('#a9b2b6'), 4, (m, i) => m.position.set(0, 0.8 + Math.floor(i / 3) * 1.1, -1.0 - (i % 3) * 1.3 - Math.floor(i / 3) * 0.65));
  add('gate', new THREE.BoxGeometry(9.6, 0.16, 5.2), new THREE.MeshLambertMaterial({ color: '#9aa4a9', transparent: true, opacity: 0.88 }), 2, (m, i) => m.position.set(0, 0.28 + i * 0.2, -2.6));
  add('panel', new THREE.BoxGeometry(8, 0.12, 4.8), lam('#25282a'), 6, (m, i) => m.position.set(0, 0.3 + i * 0.14, -2.6));      // V5: black panels, flat on the forks
  // the kit's own bundles, once they are in (play/cargo.js)
  const kit = {}; let as = '';
  return (k, n) => { if (k && n > 0 && kitHere()) { if (as !== themeKey()) { as = themeKey(); for (const q in kit) { kit[q]?.removeFromParent(); delete kit[q]; } } if (!(k in kit)) { kit[k] = lay(fork(k)); if (kit[k]) parent.add(kit[k]); } } for (const q in kit) if (kit[q]) { if (q === k && n > 0) showN(kit[q], n); else kit[q].visible = false; } if (kit[k]) k = null;
    for (const q of LOADS) { const o = G[q], on = q === k && n > 0; o.g.visible = on; if (on) { const f = q === 'concrete' ? Math.ceil(n / 2) : n; o.list.forEach((m, i) => { m.visible = i < min(o.list.length, max(1, f)); }); } } };
}

function buildLoader() {
  const obj = new THREE.Group(), body = new THREE.Group(); obj.add(body); obj.rotation.order = 'YXZ';
  const [P, M, C] = buildBody(); body.add(P.mesh(mats.paint), M.mesh(mats.metal), C.mesh(mats.cloth));
  const lug = new Shape().box(1.06, 0.12, 0.3, 0, 0, 0, '#1a1b1c', { r: 0.03 }).box(0.96, 0.12, 0.11, 0, -0.09, 0, '#2a2c2d', { r: 0.02 }).geometry();
  const tracks = [-1, 1].map((k) => { const m = new THREE.InstancedMesh(lug, mats.cloth, LUGS); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.position.x = k * FORK.gauge; body.add(m); return m; });
  const [O, K] = buildArms(), arms = new THREE.Group(); arms.position.set(0, PIVOT[1], PIVOT[2]); arms.add(O.mesh(mats.paint)); body.add(arms);
  const rams = [-1, 1].map((k) => { const g = new THREE.Group(), tube = K.mesh(mats.paint), rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 10).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#dfe5e8', roughness: 0.2, metalness: 0.8 })); rod.castShadow = true; g.add(tube, rod); body.add(g); g.userData = { tube, rod, k }; return g; });
  const carriage = new THREE.Group(), forks = new THREE.Group(), hook = new Shape(); hook.box(3.4, 1.5, 0.16, 0, 1.3, 0.24, GREY, { r: 0.04 }); for (const k of [-1, 1]) hook.box(0.3, 1.9, 0.3, k * 1.5, 1.3, 0.3, DARK, { r: 0.04 }); const slide = buildSlide(); carriage.add(hook.mesh(mats.paint), forks, slide.g); forks.add(buildCarriage().mesh(mats.metal)); body.add(carriage); const show = buildLoads(forks), drill = buildDrill();
  const soft = blob(8.2, 12, 0.6); obj.add(soft); const seat = new THREE.Object3D(); seat.position.set(0, 2.95, 0.35); body.add(seat);
  return { obj, body, tracks, arms, rams, carriage, forks, drill, show, seat, slide };
}

/** With the post pounder on: how far ahead of the middle the post stands, how high the cup rides with nothing in it and when it is hooked up off the grass, how fast it goes up (feet a second), how high the arms go at most then, and how fast it drives (back: 0.7 of it). off: where the cup is on the piece. */
export const POUND = { ahead: 6.9, side: 0, carry: 1.2, rest: 0.4, up: 6, high: 13, top: 9, off: [0, 0.1, -0.98] };
export function makeLoader({ x = 0, z = 0, heading = 0, world = null, surface = () => 'grass' } = {}) {
  const G = buildLoader(), st = { x, z, heading, speed: 0, turn: 0, rate: 0, load: 0, surface: 'grass', hit: 0, left: 0, right: 0, on: false, steer: 0, gas: 0, along: 0 }, prev = { ...st };
  const solid = { x, z, hx: FORK.hx, hz: FORK.hz, rot: heading, top: 7.4, tag: 'loader' }; if (world) world.add(solid);
  const bit = { x: 0, z: 0, depth: -CARRY, spin: 0, lean: 0, load: 0 }, bp = { x: 0, z: 0 }; let fold = 0, shown = -CARRY, spin = 0, leanS = 0;      // with the forks on it has none: here for whoever asks every machine about its bit
  const spot = (lx, lz) => { const s = sin(st.heading), c = cos(st.heading); return { x: st.x + lx * c + lz * s, z: st.z - lx * s + lz * c }; };
  /** Where the arms put the carriage for a fork height: [tilt of the arms, z of the heel]. */
  const reach = (y) => { const a = asin(clamp((y + HOOK - PIVOT[1]) / ARM, -0.95, 0.95)); return [a, PIVOT[2] - cos(a) * ARM]; };
  const follow = () => { bit.x = st.x - sin(st.heading) * AHEAD; bit.z = st.z - cos(st.heading) * AHEAD; }, drilling = () => api.tool === 'auger' && bit.depth > 0.05;
  /** How high the plate has to be for the bit to be where it is. */
  const lift = () => clamp(BITLEN - bit.depth - HEAD, 0.05, FORK.high);
  const F = { y: FORK.low, up: false, load: null, slip: 0, toss: null, onSlide: null, /** The middle of the forks: where a load sits and a rider stands. */ tip() { const [, hz] = reach(F.y), p = spot(0, hz - 2.2); return { x: p.x, z: p.z, y: F.y + 0.2 }; }, get high() { return (F.y - FORK.low) / (FORK.high - FORK.low); } };
  let t = 0, rock = 0, rockV = 0, tilt = 0, tiltV = 0, bob = 0, gy = 0, shownY = FORK.low, sag = 0, sagV = 0;
  // the pounder's cup (actors/cup.js); still: the work holds the machine where it is, for STILL seconds after it last said so
  let stillT = 0; const STILL = 0.1;
  const past = (s) => s === solid || s.light || KNOCKED.test(s.tag || '') || (s.tag === 'yardpile' && api.tool === 'forks') || !!api.over?.(s), touch = new Map(); let tock = 0;

  /** What a turn, a stop or a bump does to what is on the forks. lat: sideways pull, ft/s2. bump: 0..1. */
  function shake(dt, lat, bump, side) {
    const grip = lerp(7, 4.5, F.high); F.slip = max(0, F.slip + (lat > grip ? (lat - grip) * 0.5 : -0.8) * dt) + bump * 2.5; F.toss = null;
    if (lat > grip + 1 || bump > 0.15) F.toss = { side, v: abs(st.speed), q: clamp(max((lat - grip) / 5, bump * 2), 0.2, 1) };
    if (F.slip >= 1) { F.slip = 0.2; if (F.load) { sagV += 2; F.onSlide?.(side); } }
  }
  function update(dt, input) {
    Object.assign(prev, st); { const r = !input && api.ride?.(); if (r) { st.x = r.x; st.z = r.z; st.heading = r.heading; st.speed = r.speed || 0; st.turn = 0; st.on = false; st.hit = 0; F.toss = null; if (api.pounds) { cup.step(dt); F.y = plate(); } bp.x = bit.x; bp.z = bit.z; follow(); if (world && (st.x !== solid.x || st.z !== solid.z || st.heading !== solid.rot)) { world.remove(solid); solid.x = st.x; solid.z = st.z; solid.rot = st.heading; world.add(solid); } return; } }      // Career: tied down on the trailer, it goes where the trailer goes
    Object.assign(prev, st); bp.x = bit.x; bp.z = bit.z; const held = api.hold > 0, deep = drilling(); api.hold = max(0, api.hold - dt); const on = !!input, mx = on && !held && !deep ? input.mx : 0, my = on && !held && !deep ? input.my : 0, v0 = st.speed, au = api.tool === 'auger', po = api.pounds, stop = stillT > 0; stillT = stillT > dt + 1e-9 ? stillT - dt : 0; if (po) cup.step(dt); st.on = on; st.hit = 0; st.surface = surface(st.x, st.z);
    if (on && !au && !po && !held && input.act?.pressed) { F.up = !F.up; emit('forks', { who: 'loader', up: F.up, x: st.x, y: 3, z: st.z }); }
    F.y = held ? near(F.y, FORK.low, dt * 7) : au ? near(F.y, lift(), dt * (deep ? 9 : 4.5)) : po ? plate() : near(F.y, F.up ? FORK.high : FORK.low, dt * (F.up ? 2.9 : 3.8));
    const slow = po ? 1 : 1 - 0.28 * F.high - (F.load ? 0.1 : 0), top = (po ? POUND.top : on && input.run ? 15 : 11) * (1 - 0.3 * abs(mx)) * slow * api.fine * api.mire, want = my > 0 ? my * top : my * top * 0.7;
    st.speed = near(st.speed, want, dt * (held || deep ? 50 : abs(want) < abs(st.speed) || want * st.speed < 0 ? 24 : po ? 15 : 13));
    const tw = api.aim != null ? clamp(wrap(api.aim - st.heading) * 6, -1.9, 1.9) : -mx * min(1, api.mire * 1.6) * lerp(1.9, 1.25, min(1, abs(st.speed) / 12)) * (au ? (api.fine > 0 ? lerp(0.25, 1, api.fine) : 0) : 1) * api.fineT + (au && !deep ? api.nudge : 0); st.turn = near(st.turn, tw, dt * (abs(tw) < abs(st.turn) ? 14 : 8)); if (stop) st.speed = st.turn = 0; st.heading += st.turn * dt;
    st.x -= sin(st.heading) * st.speed * dt; st.z -= cos(st.heading) * st.speed * dt; api.fine = api.fineT = 1; api.nudge = 0;
    if (world) {
      tock += dt; if (touch.size > 12) touch.clear(); solid.off = true; const [, hz] = reach(F.y);
      for (const [o, r] of [[1.6, 3.0], [-1.5, 3.0], au ? [-7, 1.7] : [hz - 2.2, 2.0]]) { if (deep || stop || (po && o < -3)) break;
        const cx = st.x + sin(st.heading) * o, cz = st.z + cos(st.heading) * o, h = world.slide(cx, cz, r, past); if (!h.hit) continue; const fresh = !(tock - (touch.get(h.hit) ?? -9) < 0.6); touch.set(h.hit, tock); st.x += h.x - cx; st.z += h.z - cz;
        const into = (sin(st.heading) * h.nx + cos(st.heading) * h.nz) * st.speed + (h.hit.vx || 0) * h.nx + (h.hit.vz || 0) * h.nz;
        if (into > 0) { if (into > 4 && fresh) { st.hit = into / 14; tiltV += 0.4; emit('bump', { who: 'loader', x: cx - h.nx * r, y: 1, z: cz - h.nz * r, q: min(1, into / 14), tag: h.hit.tag, v: into, nx: h.nx, nz: h.nz }); } st.speed *= 1 - min(1, into / max(0.01, abs(st.speed))) * 0.5; }
        if (o < -3) st.heading -= clamp((cos(st.heading) * h.nx - sin(st.heading) * h.nz) * 0.015, -0.02, 0.02);
      }
      solid.off = false; if (st.x !== solid.x || st.z !== solid.z || st.heading !== solid.rot) { world.remove(solid); solid.x = st.x; solid.z = st.z; solid.rot = st.heading; world.add(solid); }
    }
    if (!deep) { follow(); if (bit.depth === 0) bit.depth = -CARRY; } if (!au) { bit.depth = -CARRY; bit.spin = bit.lean = bit.load = 0; }
    shake(dt, abs(st.speed * st.turn), st.hit, sign(st.speed * st.turn) || 1);
    st.left += (st.speed + st.turn * FORK.gauge) * -dt; st.right += (st.speed - st.turn * FORK.gauge) * -dt; st.gas += (clamp(st.speed / 11, -1, 1) - st.gas) * ease(dt, 10); st.steer += (clamp(-st.turn / 1.5, -1, 1) - st.steer) * ease(dt, 10);
    const up = abs(F.y - (au ? lift() : po ? F.y : F.up ? FORK.high : FORK.low)) > 0.05 ? 0.5 : 0, lifts = deep ? 0.5 + bit.spin * 0.25 + bit.load * 0.3 : up, rpm = on ? max(0.22 + abs(st.speed) / 15 * 0.45 + abs(st.turn) * 0.1, lifts) : 0; st.rate += (rpm - st.rate) * ease(dt, 6); st.load += ((0.2 + abs(st.speed) / 15 * 0.4 + lifts * 0.6 + (F.load ? 0.15 : 0)) - st.load) * ease(dt, 8);
    tiltV -= clamp((st.speed - v0) / dt, -40, 40) * 0.006 * dt * 60 * 0.1;
    if (on) emit('engine', { who: 'loader', rate: st.rate, load: st.load, speed: st.speed, x: st.x, y: 3, z: st.z });
  }
  /** Somebody else's computer has it: go where they say. b: { fy, up, lk, ln } the forks and what is on them, and bit. */
  function led(dt, lx, lz, h, v, on, b) {
    Object.assign(prev, st); bp.x = bit.x; bp.z = bit.z; api.hold = max(0, api.hold - dt); const turn = wrap(h - st.heading) / dt, jerk = (abs(st.speed) - abs(v)) / dt; st.turn = turn; st.x = lx; st.z = lz; st.heading = h; st.speed = v; st.on = on; st.hit = 0;
    if (b && b.fy !== undefined) { F.y = b.fy; F.up = !!b.up; F.load = b.ln > 0 && LOADS[b.lk] ? { k: LOADS[b.lk], n: b.ln } : null; }
    if (api.pounds) { cup.step(dt); F.y = plate(); } if (b?.bit) Object.assign(bit, b.bit); else follow();
    if (world && (lx !== solid.x || lz !== solid.z || h !== solid.rot)) { world.remove(solid); solid.x = lx; solid.z = lz; solid.rot = h; world.add(solid); }
    const lat = abs(v * clamp(turn, -3, 3)), grip = lerp(7, 4.5, F.high); F.toss = lat > grip + 1 || jerk > 70 ? { side: sign(v * turn) || 1, v: abs(v), q: 0.6 } : null;
    st.left += (v + st.turn * FORK.gauge) * -dt; st.right += (v - st.turn * FORK.gauge) * -dt; st.gas += (clamp(v / 11, -1, 1) - st.gas) * ease(dt, 10); st.steer += (clamp(-st.turn / 1.5, -1, 1) - st.steer) * ease(dt, 10); const deep = drilling(), rpm = on ? max(0.22 + abs(v) / 15 * 0.45, deep ? 0.5 + bit.spin * 0.25 + bit.load * 0.3 : 0) : 0; st.rate += (rpm - st.rate) * ease(dt, 6); st.load += ((deep ? 0.4 + bit.load * 0.6 : 0.2 + abs(v) / 15 * 0.4) - st.load) * ease(dt, 8);
    if (on) emit('engine', { who: 'loader', rate: st.rate, load: st.load, speed: v, x: lx, y: 3, z: lz });
  }

  const dir = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), ex = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
  /** The pounder: its cup is where the post ends, plumb or as the post leans, whatever the machine under it does. The arms go as high as that takes, and the slide makes up the rest. */
  const inB = new THREE.Vector3(), qB = new THREE.Quaternion();
  function pinned(dt, px, pz, h, base) { cup.pose(dt, px, pz, h, base, POUND.off); G.obj.updateWorldMatrix(true, false); G.body.updateWorldMatrix(false, false); G.body.worldToLocal(inB.copy(cup.V)); shownY = clamp(inB.y, 0, POUND.high); G.body.getWorldQuaternion(qB).invert(); }
  function hang(hz) { G.carriage.position.y = shownY; G.carriage.rotation.set(0, 0, 0); api.piece.g.position.set(inB.x, inB.y - shownY, inB.z - hz); api.piece.g.quaternion.copy(qB).multiply(cup.Q); G.slide.out(hz - inB.z); }
  function draw(dt, a = 1) {
    t += dt; const px = lerp(prev.x, st.x, a), pz = lerp(prev.z, st.z, a), h = prev.heading + wrap(st.heading - prev.heading) * a, sp = abs(st.speed) + abs(st.turn) * 1.4, up = api.lift?.(px, pz), y = up ?? (world?.y ? world.y(px, pz) : 0); gy += (y - gy) * (dt ? min(1, dt * (up != null ? 30 : 10)) : 1); G.obj.position.set(px, gy - (st.low || 0), pz); G.obj.rotation.set(0, h, 0); sitOn(G.obj, world, px, pz, h);
    const au = api.tool === 'auger', dig = au && bit.depth > 0 ? bit.spin * (0.005 + bit.load * 0.025) : 0, n = min(4, Math.ceil(dt / 0.008)), k = dt / n, buzz = st.on ? 0.005 + st.load * 0.007 : 0, rough = min(1, sp / 9) * 0.014, od = (st.left + st.right) * 0.5, rT = sin(od * 0.9) * rough + sin(t * 31) * dig * 0.5 + (dig ? bit.lean * 0.0018 : 0), tT = sin(od * 1.4 + 1) * rough * 0.8 + (dig ? 0.015 + bit.load * 0.03 : 0) + (F.load ? 0.012 : 0) * (1 + F.high);
    for (let i = 0; i < n; i++) { rockV += ((rT - rock) * 150 - rockV * 10) * k; rock += rockV * k; tiltV += ((tT - tilt) * 140 - tiltV * 10) * k; tilt += tiltV * k; sagV += (-sag * 220 - sagV * 14) * k; sag += sagV * k; }
    G.body.rotation.set(-tilt, 0, -rock); bob = sin(t * 71) * buzz; G.body.position.set(sin(t * 53) * buzz * 0.6, bob, 0);
    [st.left, st.right].forEach((d, i) => { const T = G.tracks[i], d0 = i ? lerp(prev.right, st.right, a) : lerp(prev.left, st.left, a); for (let j = 0; j < LUGS; j++) { const [lz, ly, an] = onLoop(j / LUGS * loopPath.len + d0); q.setFromEuler(ex.set(-an + PI, 0, 0)); T.setMatrixAt(j, m4.compose(p3.set(0, ly, lz), q, one)); } T.instanceMatrix.needsUpdate = true; });
    const po = api.pounds && !!api.piece && !(api.hold > 0) && api.piece.g.parent === G.carriage; if (po) pinned(dt, px, pz, h, up != null ? G.obj.position.y : null); else shownY += (F.y - shownY) * ease(dt, 18); const [an, hz] = reach(shownY); G.arms.rotation.set(an, 0, 0); G.carriage.position.set(0, shownY + sag * 0.08, hz); G.carriage.rotation.set(-0.03 - sag * 0.02, 0, 0); if (po) hang(hz); else G.slide.out(0); G.show(F.bare && F.load?.k === 'gate' ? null : F.load?.k, F.load?.n || 0);      // bare: it is drawn elsewhere (fence/slideview.js)
    if (au && G.drill.g.parent === G.carriage) {                              // the bit: where the pass wants it, and the boom reaches to suit. Just hooked up it swings down from lying flat as the arms come up
      const D = G.drill, want = bit.depth > 0 ? bit.depth : min(-0.35, bit.depth); shown += (want - shown) * ease(dt, want > shown ? 16 : 9); leanS += (leanSeen(bit.lean) - leanS) * ease(dt, 14); spin -= bit.spin * 9 * dt; fold = min(fold, clamp(1 - clamp((shownY - FORK.low) / 3.4, 0, 1) ** 1.6)); const f = fold < 0.02 ? 0 : fold;
      if (f) D.fold(f); else { const bx = lerp(bp.x, bit.x, a) - px, bz = lerp(bp.z, bit.z, a) - pz, c = cos(h), s = sin(h), lx = bx * c - bz * s, lz = bx * s + bz * c, headY = BITLEN - shown, lean = -leanS * PI / 180; G.carriage.rotation.x = 0; D.tool.position.set(lx + sin(lean) * -headY, headY - G.carriage.position.y + (dig ? sin(t * 47) * dig * 0.8 : 0), lz - hz); D.tool.rotation.set(shown <= 0 ? sin(t * 2.3) * 0.012 + clamp(-st.gas * 0.05, -0.05, 0.05) : 0, 0, lean); D.join(); }
      D.bit.rotation.y = spin;
    }
    for (const r of G.rams) { const { tube, rod, k: side } = r.userData, A = [side * 2.55, 3.3, 1.6], B = [side * 2.55, PIVOT[1] + sin(an) * 3.4 - 0.3, PIVOT[2] - cos(an) * 3.4]; dir.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); const l = dir.length(); r.position.set(...A); r.quaternion.setFromUnitVectors(UP, dir.normalize()); tube.scale.y = 1.5; rod.scale.y = l; }
  }
  const api = {
    /** What is on the front, and is it something that digs. drill: how it bores next to the walk-behind auger (fence/passes/dig.js). */
    tool: 'forks', get digs() { return api.tool === 'auger'; }, drill: { feed: 1.5, grab: 0.72, help: 0.6 }, get view() { return api.pounds ? 'mast' : api.tool === 'auger' ? 'drill' : 'loader'; }, gear: { forks: G.forks, auger: G.drill.g, carriage: G.carriage, fold: G.drill.fold }, hold: 0,
    /** What it wears, by the name both machines use: 'forks', 'auger' or 'pounder'. */ get wears() { return api.tool; }, /** The post pounder is on. */ get pounds() { return api.tool === 'pounder'; },
    /** With the pounder on: where the post stands and how high the underside of the cup is over the ground there. null without it. */ get cup() { return api.pounds ? cup.at() : null; }, /** How high the cup should be, in feet; null: as it drives about. */ cupWant: null, /** The post under it (play/gear.js). */ cupOn: null, /** The picture of the pounder while it is on this machine (play/gear.js, play/poundview.js). */ piece: null, /** It sits on the end of a post. */ get cupSits() { return api.pounds && cup.sits; },
    /** Set every step while a post is set, driven or pulled: it does not drive, turn or get pushed. Runs out by itself. */ get still() { return stillT > 0; }, set still(on) { stillT = on ? STILL : 0; },
    /** Put the other one on. slow: play/gear.js brings it over first. */
    wear(k, slow = false) { api.tool = k; F.up = false; F.toss = null; cup.reset(slow); api.cupWant = null; stillT = 0; bit.depth = -CARRY; bit.spin = bit.lean = bit.load = 0; shown = -CARRY; fold = k === 'auger' ? 1 : 0; follow(); bp.x = bit.x; bp.z = bit.z; if (!slow && k === 'auger') { F.y = shownY = lift(); fold = 0; } }, /** How far behind the middle the heel of the plate is (less than 0: ahead of it). */ heel: () => reach(F.y)[1], /** Where a piece is that hangs on it right now, in the world: V its middle, Q its turn (play/gear.js). */ grip(k, V, Q) { G.carriage.updateWorldMatrix(true, false); G.carriage.matrixWorld.decompose(V, Q, p3); if (k === 'pounder') { inB.set(0, 0, -POUND.ahead - POUND.off[2] - reach(shownY)[1]).applyQuaternion(Q); V.add(inB); } }, /** Where the piece has to lie for it: the plate. */ hook: () => spot(0, reach(FORK.low)[1]),
    /** What the camera keeps in sight. */ tip: () => (api.pounds ? { ...spot(POUND.side, -POUND.ahead), y: 1 } : api.tool === 'auger' ? { x: bit.x, y: 1, z: bit.z } : F.tip()), REACH: AHEAD, surfaceAt: surface,
    kind: 'loader', name: 'skid steer', obj: G.obj, body: G.body, state: st, bit, forks: F, aim: null, fine: 1, /** As fine, for the turning by itself. */ fineT: 1, nudge: 0, mire: 1, solid, seat: G.seat, update, follow: led, draw, at: spot, pose: 'drive', carriage: G.carriage, reach: 4.6, gauge: FORK.gauge, lift: null, over: null, ride: null,
    clear() { api.aim = null; bit.spin = bit.load = bit.lean = 0; }, send() {}, get sent() { return false; }, jolt(k) { tiltV += k; rockV += k * (Math.random() - 0.5) * 2; st.speed *= 0.8; }, get shake() { return bob; },
    /** Off it: a front corner first, then the sides. */ offAt: () => [-1, 1].map((k) => ({ side: k, ...spot(k * 4.6, -4.4) })), doorsAt: () => [{ side: -1, ...spot(-4.5, -1.2) }, { side: 1, ...spot(4.5, -1.2) }, { side: 0, ...spot(0, 6.4) }], door() {},
    place(nx, nz, hd) { st.x = nx; st.z = nz; st.heading = hd ?? st.heading; st.speed = st.turn = 0; follow(); bp.x = bit.x; bp.z = bit.z; Object.assign(prev, st); if (world) { world.remove(solid); solid.x = nx; solid.z = nz; solid.rot = st.heading; world.add(solid); } draw(0); },
    dispose() { if (world) world.remove(solid); G.obj.removeFromParent(); },
  };
  const cup = makeCup(POUND, { spot, world, api }), /** How high the plate is for the cup to be where it is. */ plate = () => clamp(cup.at().y - POUND.off[1], 0, POUND.high);
  draw(0); return api;
}

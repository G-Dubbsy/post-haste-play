// actors/truck.js — the crew truck: ladder rack, pipe, mesh rolls, and easy driving with some weight to it.
//
//   const truck = makeTruck({ x, z, heading, world, surface, id });      id: which truck (actors/trucks.js has them all, how they look and how they drive)
//   truck.id                  which truck is in use, the same on every player's screen      truck.become(id)   another one, where it stands
//   scene.add(truck.obj);
//   truck.update(dt, input)   fixed step. input = null when nobody is driving: it rolls to a stop.
//   truck.draw(dt, alpha)     once per drawn frame. alpha = how far between the last two steps (default 1).
// state: { x, z, heading, speed, steer, side, brake, reverse, rate, surface, slip, hit }   x, z is the middle of the truck.
// world is a makeCollider(); the truck keeps its own box in it, so people bump into it wherever it is.
// Space (act) is the handbrake.
// Drawn from models/truck.glb (actors/bodywork.js) when shared/models.js has it, else by the code below. Driving never knows which.
// truck.wear: its damage and dirt as a plain object (actors/wear.js): read it to save it, set it to put it back. truck.wash(), truck.repair().
import { stock } from '../shared/stock.js';
import * as THREE from 'three';
import { Shape, at, ring, hoop } from './shape.js';
import { mats, blob } from './mats.js';
import { pipe, meshRoll } from './props.js';
import { emit, on } from '../shared/bus.js';
import { makeWear } from './wear.js';
import { truckModel } from './bodywork.js';
import { truckOf, words } from './trucks.js';
import { has } from '../shared/models.js';
import { WX, WEATHER } from '../play/weather.js';

const { sin, cos, abs, min, max, hypot, PI, sign, exp } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, near = (v, to, s) => v < to ? min(to, v + s) : max(to, v - s), lerp = (a, b, t) => a + (b - a) * t;
const FRONT = -6.3, REAR = 5.9, BASE = REAR - FRONT, R = 1.36, HALF = 3.3, SEAT = [-1.5, 2.45, -0.85];
const CREAM = '#efe6d2', ORANGE = '#e2581c', BLACK = '#1b1d1f', DARK = '#2c3033', STEEL = '#aeb6ba';

// ── The truck itself ───────────────────────────────────────────────────────
function arch(z) { return (s) => s.absarc(z, 1.36, 1.76, PI - 0.22, 0.22, true); }   // the wheel opening, cut from rear to front
function buildBody() {
  const P = new Shape(), M = new Shape(), C = new Shape();                  // paint, metal, dull
  // front end with the wheel openings
  let s = new THREE.Shape(); s.moveTo(-9.45, 1.95); s.lineTo(FRONT - 1.72, 1.74); arch(FRONT)(s); s.lineTo(-3.15, 1.74); s.lineTo(-3.15, 4.72); s.lineTo(-3.9, 4.74); s.lineTo(-8.7, 4.46); s.quadraticCurveTo(-9.5, 4.38, -9.58, 3.9); s.lineTo(-9.62, 2.5); s.closePath();
  P.slab(s, 6.6, 0, CREAM, { bevel: 0.1, bs: 3 });
  P.slab([[-9.25, 4.36], [-8.9, 4.55], [-4.3, 4.86], [-3.8, 4.72], [-4, 4.5]], 3.9, 0, CREAM, { bevel: 0.09 });             // hood bulge
  P.box(1.5, 0.1, 0.8, 0, 4.82, -6.4, DARK, { rx: -0.058 });
  // cab tub, sills, back wall
  P.slab([[-3.3, 1.8], [2, 1.8], [2, 3.9], [-3.3, 3.9]], 6.0, 0, DARK, { bevel: 0.05 });
  for (const k of [-1, 1]) { P.box(0.5, 0.32, 5.3, k * 3.06, 1.9, -0.62, CREAM); M.box(0.5, 0.1, 4.4, k * 3.32, 1.42, -0.7, '#3a3f43'); for (const z of [-2.6, 1.2]) M.bar([k * 2.9, 1.8, z], [k * 3.3, 1.42, z], 0.06, '#3a3f43', 6); }
  P.box(6.5, 3.0, 0.34, 0, 3.2, 1.86, CREAM, { r: 0.08 });
  P.box(6.3, 0.5, 0.5, 0, 4.5, -3.1, DARK);                                  // cowl
  // roof and pillars
  P.slab([[-1.95, 6.86], [-1.5, 7.04], [-0.4, 7.12], [1.2, 7.1], [1.75, 7.0], [1.9, 6.8], [1.4, 6.82], [-1.6, 6.82]], 5.5, 0, CREAM, { bevel: 0.07, bs: 3 });
  for (const k of [-1, 1]) {
    P.bar([k * 3.02, 4.68, -3.55], [k * 2.62, 6.88, -1.78], 0.13, CREAM, 6); P.bar([k * 3.05, 4.66, -0.42], [k * 2.64, 6.9, -0.3], 0.1, BLACK, 6); P.bar([k * 3.06, 4.66, 1.8], [k * 2.62, 6.9, 1.62], 0.19, CREAM, 6);
    P.slab([[-0.5, 1.98], [1.72, 1.98], [1.72, 4.68], [-0.5, 4.68]], 0.24, k * 3.16, CREAM, { bevel: 0.05 });                                        // back doors
    P.box(0.05, 0.1, 0.5, k * 3.3, 4.2, -0.1, BLACK); P.box(0.03, 0.46, 2.2, k * 3.285, 3.2, 0.61, ORANGE, { r: 0 }); P.box(0.03, 0.46, 1.26, k * 3.305, 3.2, -3.8, ORANGE, { r: 0 });
  }
  P.box(0.03, 0.46, 1.1, 3.305, 3.4, -8.6, ORANGE, { r: 0 }); P.box(0.03, 0.46, 1.1, -3.305, 3.4, -8.6, ORANGE, { r: 0 });
  // face
  P.box(4.3, 1.35, 0.14, 0, 3.45, -9.6, BLACK); for (let i = 0; i < 4; i++) M.box(4.1, 0.09, 0.1, 0, 2.96 + i * 0.32, -9.68, '#c9ced0'); M.box(4.5, 0.12, 0.14, 0, 4.16, -9.62, '#d7dbdd');
  for (const k of [-1, 1]) { P.box(1.06, 0.9, 0.18, k * 2.72, 3.62, -9.56, BLACK); P.box(0.34, 0.3, 0.1, k * 2.95, 2.96, -9.6, '#e88a1d'); }
  M.slab([[-10.1, 1.75], [-9.5, 1.65], [-9.4, 2.55], [-10.05, 2.5]], 6.8, 0, '#cfd4d6', { bevel: 0.1 }); P.box(1.6, 0.4, 0.05, 0, 2.1, -10.1, BLACK); P.box(1.3, 0.32, 0.03, 0, 2.1, -10.13, '#f1f0e6', { r: 0.02 });
  for (const k of [-1, 1]) { M.bar([k * 1.35, 1.8, -10.02], [k * 1.35, 1.45, -10.1], 0.1, '#c23a1c', 8); }
  // mirrors
  for (const k of [-1, 1]) { P.bar([k * 3.05, 4.8, -2.95], [k * 3.75, 5.0, -2.9], 0.05, BLACK, 6); P.box(0.42, 0.72, 0.2, k * 3.88, 5.2, -2.9, BLACK, { r: 0.08 }); M.box(0.34, 0.6, 0.02, k * 3.88, 5.2, -2.795, '#9fb4c2', { r: 0 }); }
  // box: sides with wheel openings, floor, ends
  for (const k of [-1, 1]) {
    s = new THREE.Shape(); s.moveTo(2.18, 1.95); s.lineTo(REAR - 1.72, 1.74); arch(REAR)(s); s.lineTo(10.1, 1.95); s.lineTo(10.1, 4.95); s.lineTo(2.18, 4.95); s.closePath();
    P.slab(s, 0.3, k * 3.16, CREAM, { bevel: 0.07 }); P.box(0.03, 0.46, 1.9, k * 3.31, 3.4, 3.2, ORANGE, { r: 0 }); P.box(0.03, 0.46, 2.3, k * 3.31, 3.4, 8.85, ORANGE, { r: 0 }); P.box(0.36, 0.1, 7.8, k * 3.15, 4.98, 6.14, BLACK);
    P.box(0.8, 1.3, 3.5, k * 2.65, 3.2, REAR, DARK, { r: 0.2 });
    C.box(0.06, 1.1, 1.0, k * 2.85, 1.15, 7.95, '#141516', { rx: 0.06 });
  }
  P.box(6.2, 0.2, 7.9, 0, 2.9, 6.14, '#3b3f42', { r: 0.02 }); P.box(6.1, 2.0, 0.2, 0, 3.9, 2.28, CREAM); P.box(6.16, 2.0, 0.26, 0, 3.93, 10.0, CREAM, { r: 0.07 }); P.box(2.2, 0.2, 0.06, 0, 4.4, 10.15, BLACK); P.box(4.2, 0.5, 0.04, 0, 3.6, 10.13, ORANGE, { r: 0 });
  M.box(6.3, 0.5, 0.6, 0, 1.95, 10.35, '#c4cacd', { r: 0.1 }); P.box(1.3, 0.36, 0.04, 0, 2.5, 10.14, '#f1f0e6', { r: 0.02 }); M.bar([0, 1.6, 9.8], [0, 1.6, 10.9], 0.13, DARK, 8); M.ball(0.16, 0, 1.82, 10.85, '#c9ced0');
  // frame, axles, tank
  for (const k of [-1, 1]) C.box(0.34, 0.6, 18.4, k * 1.4, 1.75, 0.3, '#17191a', { r: 0.03 }); for (const z of [FRONT, REAR]) { C.bar([-2.5, 1.36, z], [2.5, 1.36, z], 0.2, '#1d1f20', 8); } C.ball(0.55, 0, 1.36, REAR, '#1d1f20'); C.bar([-1.9, 1.5, 3], [-1.9, 1.35, 9.4], 0.11, '#6a6f72', 8);
  // rack
  for (const k of [-1, 1]) { for (const z of [2.5, 6.2, 9.8]) M.bar([k * 3.12, 4.95, z], [k * 3.0, 7.7, z], 0.085, DARK, 8); M.bar([k * 3, 7.72, -3.4], [k * 3, 7.72, 10.2], 0.1, DARK, 8); M.bar([k * 3.0, 7.7, -3.3], [k * 2.75, 7.05, -1.6], 0.07, DARK, 8); M.bar([k * 3.05, 6.3, 2.5], [k * 3.05, 6.3, 9.8], 0.06, DARK, 8); }
  for (const z of [-3.3, 0.4, 2.5, 6.2, 9.8]) M.bar([-3, 7.72, z], [3, 7.72, z], 0.085, DARK, 8);
  for (const z of [-3.3, 9.8]) for (const x of [-0.2, 2.6]) M.bar([x, 7.7, z], [x, 8.35, z], 0.05, '#c23a1c', 6);
  // what's on it: pipe and a ladder up top, mesh rolls, tool box, bags, cones in the box
  const row = [[0, 7.9], [0.27, 7.9], [0.54, 7.9], [0.81, 7.9], [1.08, 7.9], [1.35, 7.9], [0.135, 8.13], [0.405, 8.13], [0.675, 8.13], [0.945, 8.13]]; row.forEach(([x, y], i) => pipe(M, x + 0.1, y, stock.rail, 0.13, 0.4 + (i * 37 % 7) * 0.09 - 0.3, i % 3 ? '#b9c0c4' : '#a9b1b6'));
  for (const x of [1.85, 2.35]) pipe(M, x, 7.88, stock.rail, 0.1, 0.2, '#b9c0c4');
  for (const z of [-1.2, 7.6]) C.box(1.75, 0.5, 0.07, 0.78, 8.02, z, '#e8a01c', { r: 0.03 });
  for (const x of [-2.5, -1.2]) M.box(0.12, 0.28, 13.5, x, 7.95, 2.6, '#e9a21f', { r: 0.02 }); for (let i = 0; i < 13; i++) M.bar([-2.5, 7.95, -3.6 + i * 1.02], [-1.2, 7.95, -3.6 + i * 1.02], 0.055, '#d6dadb', 6);
  M.box(5.7, 1.35, 1.7, 0, 4.75, 3.4, '#c7cdd0', { r: 0.08 }); M.box(5.8, 0.14, 1.8, 0, 5.46, 3.4, '#d9dee0', { r: 0.05 }); for (const k of [-1, 1]) M.box(0.4, 0.24, 0.06, k * 1.8, 5.1, 4.28, BLACK);
  meshRoll(C, 0, 3.62, 9.2, 0.6, 5.2, '#b3bcc0', 'x'); meshRoll(C, 0.15, 3.6, 7.95, 0.58, 5, '#a9b2b6', 'x'); meshRoll(C, -0.1, 4.6, 8.58, 0.58, 5, '#b3bcc0', 'x');
  for (let i = 0; i < 6; i++) C.box(1.5, 0.34, 1.0, -1.55 + (i % 2) * 0.06, 3.2 + i * 0.33, 5.6 + (i % 3) * 0.04, i === 5 ? '#cbb893' : '#bfae8a', { r: 0.14, ry: (i % 2 - 0.5) * 0.08 });
  for (const [i, y] of [3.1, 3.3, 3.5].entries()) cone(C, 1.7, y, 5.9, i === 2);
  return [P, M, C];
}
export function cone(S, x, y, z, full = true) {
  S.box(1.15, 0.12, 1.15, x, y + 0.06, z, '#1c1d1e', { r: 0.05 }); const c = '#ff5a14', w = '#f6f3ea';
  S.loft([[0.1, 0.43], [0.75, 0.31], [0.75, 0.315], [1.25, 0.225], [1.25, 0.22], [1.5, 0.18], [1.5, 0.185], [1.75, 0.14], [1.75, 0.135], [2.25, 0.06], [2.27, 0.01]].map(([h, r]) => ring(x, y + h, z, r)), 16, (i) => i === 2 || i === 6 ? w : c); return S;
}
/** A wheel lying along x, outside face toward +x. */
function buildWheel() {
  const S = new Shape(), T = [[-0.42, 0.7], [-0.46, 0.95], [-0.45, 1.22], [-0.36, 1.33], [-0.1, 1.36], [0.1, 1.36], [0.36, 1.33], [0.45, 1.22], [0.47, 0.95], [0.4, 0.78]];
  const turn = (x, r) => ({ c: [x, 0, 0], at: (a) => [x, cos(a) * r, sin(a) * r] });
  S.loft(T.map(([x, r]) => turn(x, r)), 40, (i, j) => i >= 3 && i <= 5 ? ((j + (i === 4 ? 1 : 0)) % 2 ? '#101112' : '#2a2c2d') : i === 2 || i === 6 ? (j % 2 ? '#141516' : '#232526') : '#1b1c1d');
  const rim = '#cfd3d4'; S.loft([[0.4, 0.8], [0.42, 0.74], [0.3, 0.7], [0.14, 0.62], [0.2, 0.36], [0.34, 0.28], [0.36, 0.2], [0.36, 0.001]].map(([x, r]) => turn(x, r)), 32, (i, j) => i === 3 && j % 4 < 2 ? '#222425' : i >= 5 ? '#8f979b' : rim);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; S.bar([0.22, cos(a) * 0.44, sin(a) * 0.44], [0.3, cos(a) * 0.44, sin(a) * 0.44], 0.045, '#6f777b', 6); }
  return S.geometry();
}
function buildDoor() {                                                      // hinge at the origin, door runs back along +z, outside is -x
  const S = new Shape(); S.slab([[0.04, 1.98], [2.58, 1.98], [2.58, 4.68], [0.04, 4.68]], 0.24, 0, CREAM, { bevel: 0.05 }); S.box(0.03, 0.46, 2.5, -0.13, 3.2, 1.3, ORANGE, { r: 0 }); S.box(0.05, 0.1, 0.5, -0.14, 4.2, 2.2, BLACK); S.box(0.1, 2.2, 2.2, 0.13, 3.4, 1.3, '#4b4a46'); S.box(0.2, 0.12, 1.2, 0.2, 3.9, 1.3, '#2a2a2a');
  return S;
}
/** The company's name for the doors, in the two inks that show on this truck. */
function logo([ORANGE, NAVY] = ['#e2581c', '#25313a']) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = ORANGE; g.textAlign = 'center';
  g.font = 'italic 900 92px "Arial Black", Impact, sans-serif'; g.fillText('POST HASTE', 256, 108, 490); g.fillStyle = NAVY; g.font = '700 44px Arial, sans-serif'; g.fillText('FENCE CO.', 256, 168);
  g.strokeStyle = NAVY; g.lineWidth = 8; g.beginPath(); for (let i = 0; i < 9; i++) { g.moveTo(96 + i * 40, 226); g.lineTo(96 + i * 40, 190); } g.moveTo(84, 200); g.lineTo(428, 200); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshLambertMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
}
function pane(...pts) { const g = new THREE.BufferGeometry(), v = []; for (let i = 1; i < pts.length - 1; i++) v.push(...pts[0], ...pts[i], ...pts[i + 1]); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; }
const join = (list) => { const v = []; for (const g of list) v.push(...g.attributes.position.array); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; };

function buildTruck() {
  const obj = new THREE.Group(), body = new THREE.Group(); obj.add(body); obj.rotation.order = body.rotation.order = 'YXZ';
  const [P, M, C] = buildBody(); body.add(P.mesh(mats.paint), M.mesh(mats.metal), C.mesh(mats.cloth));
  const glass = new THREE.Mesh(join([
    pane([-2.92, 4.72, -3.5], [2.92, 4.72, -3.5], [2.5, 6.84, -1.86], [-2.5, 6.84, -1.86]), pane([2.9, 4.72, 1.84], [-2.9, 4.72, 1.84], [-2.5, 6.8, 1.7], [2.5, 6.8, 1.7]),
    pane([-3.05, 4.7, -0.35], [-3.05, 4.7, 1.7], [-2.64, 6.82, 1.55], [-2.64, 6.82, -0.25]), pane([3.05, 4.7, 1.7], [3.05, 4.7, -0.35], [2.64, 6.82, -0.25], [2.64, 6.82, 1.55]),
    pane([3.05, 4.7, -0.5], [3.05, 4.7, -3.3], [2.64, 6.82, -1.8], [2.64, 6.82, -0.36]), pane([-3.05, 4.7, -3.3], [-3.05, 4.7, -0.5], [-2.64, 6.82, -0.36], [-2.64, 6.82, -1.8]),
  ]), mats.glass); glass.material.side = THREE.DoubleSide; glass.renderOrder = 3; body.add(glass);
  // seats, dash, wheel
  const I = new Shape(); for (const x of [-1.5, 1.5]) { I.box(1.7, 0.5, 1.7, x, 3.75, -0.8, '#5a5148'); I.box(1.6, 2.1, 0.45, x, 4.85, 0.12, '#5a5148', { rx: -0.14, r: 0.15 }); I.box(0.9, 0.55, 0.3, x, 6.1, 0.3, '#4b443c', { r: 0.1 }); } I.box(5.6, 0.7, 0.9, 0, 4.4, -2.75, '#26282a', { r: 0.2 }); body.add(I.mesh(mats.cloth, false));
  const wheel = new THREE.Group(); wheel.position.set(SEAT[0], 4.46, SEAT[2] - 1.24); wheel.rotation.order = 'YXZ'; const sw = new Shape(); sw.add(new THREE.TorusGeometry(0.58, 0.05, 6, 24), '#151515'); sw.bar([-0.55, 0, 0], [0.55, 0, 0], 0.05, '#151515', 6); sw.bar([0, 0, 0], [0, -0.55, 0], 0.05, '#151515', 6); sw.ball(0.13, 0, 0, 0, '#222222'); const rim = sw.mesh(mats.cloth, false), tilt = new THREE.Group(); tilt.rotation.x = -0.5; tilt.add(rim); wheel.add(tilt); body.add(wheel);
  // doors
  const doorG = buildDoor(), doors = []; for (const k of [-1, 1]) { const d = new THREE.Group(), m = k < 0 ? doorG.mesh(mats.paint) : new Shape().merge(doorG, new THREE.Matrix4().makeScale(-1, 1, 1)).mesh(mats.paint); if (k > 0) flip(m.geometry); d.add(m); d.position.set(k * 3.16, 0, -3.1); body.add(d); doors.push(d); const l = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), logo.m ||= logo()); l.position.set(k * 0.135, 3.92, 1.05); l.rotation.y = k * PI / 2; d.add(l); }
  // lamps
  const lamp = (list, color) => { const S = new Shape(); for (const [w, h, d, x, y, z] of list) S.box(w, h, d, x, y, z, '#ffffff', { r: 0.04 }); const m = new THREE.Mesh(S.geometry(), new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.15 })); body.add(m); return m.material; };
  const tail = lamp([[0.34, 0.8, 0.14, -3.02, 4.1, 10.08], [0.34, 0.8, 0.14, 3.02, 4.1, 10.08], [1.3, 0.12, 0.06, 0, 6.95, 1.9]], '#c9160c'), back = lamp([[0.34, 0.26, 0.14, -3.02, 3.5, 10.08], [0.34, 0.26, 0.14, 3.02, 3.5, 10.08]], '#e8e6dc'), heads = lamp([[0.8, 0.56, 0.12, -2.72, 3.66, -9.66], [0.8, 0.56, 0.12, 2.72, 3.66, -9.66]], '#fff3d6'), beacon = lamp([[0.8, 0.3, 0.42, -1.4, 7.26, -0.6]], '#ffa014');
  heads.emissiveIntensity = 0.5;
  const wg = buildWheel(), wheels = []; for (const [x, z] of [[-1, FRONT], [1, FRONT], [-1, REAR], [1, REAR]]) { const p = new THREE.Group(), m = new THREE.Mesh(wg, mats.cloth); m.castShadow = m.receiveShadow = true; const t = new THREE.Group(); t.rotation.y = x < 0 ? PI : 0; t.add(m); p.add(t); p.position.set(x * 2.86, R, z); obj.add(p); wheels.push({ p, m, x, z }); }
  const soft = blob(9.4, 23, 0.62); obj.add(soft);
  return { obj, body, wheels, doors, rim, tail, back, heads, beacon };
}
function flip(g) { for (const k of ['position', 'normal', 'color']) { const a = g.attributes[k].array; for (let i = 0; i < a.length; i += 9) for (let j = 0; j < 3; j++) { const t = a[i + 3 + j]; a[i + 3 + j] = a[i + 6 + j]; a[i + 6 + j] = t; } } }

// ── Driving ────────────────────────────────────────────────────────────────
const GRIP = { road: 1, concrete: 1, gravel: 0.72, grass: 0.74, dirt: 0.7 };
const words2 = () => { const t = new THREE.CanvasTexture(words()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false }); };
/** Just the look of one, for a truck that nobody here drives (play/outview.js): { obj, wheels, spec }. No sound, no dents, nothing to bump into. */
export function truckShell(id) { const P = truckOf(id), g = truckModel(P.decal === 'words' ? (words2.m ||= words2()) : ((logo.by ||= {})[P.id] ||= logo(P.decal)), P) || buildTruck(); g.show?.(makeWear('truck'), 0.016); return { obj: g.obj, wheels: g.wheels, spec: P }; }
/** id: which truck it is (actors/trucks.js). truck.id says which one is in use, on both players' screens; truck.become(id) makes it another one where it stands. */
import { SLOPE, climb, coast } from './slope.js';      // hills
export function makeTruck({ x = 0, z = 0, heading = 0, world = null, surface = () => 'road', id = 'crew' } = {}) {
  // the shell stays the same whatever truck it is, so what others hung on it (the load, the seat) stays put; the model goes in and out of it
  const obj = new THREE.Group(), body = new THREE.Group(), seat = new THREE.Object3D(); obj.add(body); body.add(seat); obj.rotation.order = body.rotation.order = 'YXZ'; const built = new Map(), kept = {}; let P = truckOf(id), D = P.drive, BASE = P.rear - P.front, G = null;
  function dressAs(to) {
    if (G) for (const o of G.all) o.removeFromParent(); P = truckOf(to); D = P.drive; BASE = P.rear - P.front; const own = has(P.model) ? P.model : 'code';
    if (!built.has(own)) { const g = truckModel(P.decal === 'words' ? (words2.m ||= words2()) : ((logo.by ||= {})[P.id] ||= logo(P.decal)), P) || buildTruck(); g.obj.remove(g.body); g.all = [...g.obj.children, g.body]; built.set(own, g); }
    G = built.get(own); for (const o of G.all) (o === G.body ? body : obj).add(o); seat.position.set(...P.seat);
  }
  dressAs(id); const wear = makeWear('truck'), st = { x, z, heading, speed: 0, steer: 0, side: 0, yawRate: 0, brake: false, reverse: false, rate: 0, surface: 'road', slip: 0, hit: 0, odo: 0, door: 0, on: false, /** The trailer behind it: how far round it is, and where it stops (actors/trailer.js). */ tow: 0, knife: 9, /** What the trailer takes off how quickly it gets going. */ drag: 0, /** What is loaded on it all, 0 to 1 (play/haul.js). Only a hill feels it. */ heavy: 0, /** The hand brake is on. Only a hill cares. */ park: true, /** It rolls away with nobody in it. */ loose: false };
  const prev = { x, z, heading, odo: 0 }, solid = { x, z, hx: P.hx, hz: P.hz, rot: heading, top: P.top, tag: 'truck' }; if (world) world.add(solid);
  let gr = 0, waits = 0, rests = 0, roll = 0, rollV = 0, pitch = 0, pitchV = 0, heave = 0, heaveV = 0, lat = 0, long = 0, t = 0, gf = 0, gb = 0, doorOpen = [0, 0], doorWant = [0, 0], shake = 0, back = 0, backWant = 0, dusk = 0;

  function update(dt, input) {
    prev.x = st.x; prev.z = st.z; prev.heading = st.heading; prev.odo = st.odo;
    const drive = !!input, gas = drive ? input.my : 0, turn = drive ? input.mx : 0, hand = drive && input.act?.down, run = drive && input.run, v0 = st.speed; st.on = drive; st.hit = 0;
    st.surface = surface(st.x, st.z); const soft = (GRIP[st.surface] ?? 0.8) < 0.8, grip = max(D.grip, GRIP[st.surface] ?? 0.8) * (1 - (soft ? WEATHER.truck : WEATHER.road) * WX.slick), g = world?.grade ? world.grade(st.x, st.z, st.heading, 6) : 0, hill = abs(g) > SLOPE.flat, load = min(1, st.drag + st.heavy), up = hill && gas ? climb(gas > 0 ? g : -g, load, soft) : 1, top = D.top[run ? 1 : 0] * (soft ? D.off : 1) * api.mire * up;
    if (drive) { if (hand && abs(st.speed) < 1.5) st.park = true; else if (abs(gas) > 0.02) st.park = false; st.loose = false; waits = 0; } else if (!st.loose && !st.park && abs(g) > SLOPE.loose && abs(st.speed) < 1) { if ((waits += dt) > SLOPE.wait) { st.loose = true; rests = 0; emit('loose', { who: 'truck', x: st.x, y: 3, z: st.z }); } }
    let v = st.speed, brake = hand;
    if (hand) v = near(v, 0, 25 * dt);
    else if (gas > 0.02 && v < -0.5 || gas < -0.02 && v > 0.8) { v = near(v, 0, 38 * abs(gas) * dt); brake = true; }
    else if (gas > 0.02) { const want = top * min(1, gas * 1.15); if (v < want) v = min(want, v + (D.pull * (1 - st.drag) * (1.15 - max(0, v / (top || 1)) ** 1.6) * grip ** 0.5 * gas - (hill ? 32.2 * g * SLOPE.pull : 0)) * dt); else v = near(v, want, 12 * dt); }
    else if (gas < -0.02) v = max(-17 * -gas * api.mire * up, v - 13 * -gas * dt);
    else if (st.loose) { v = coast(v, g, dt, true); rests = abs(v) < 0.7 ? rests + dt : 0; if (rests > 1.2) { st.loose = false; st.park = true; v = 0; emit('atrest', { who: 'truck', x: st.x, y: 2, z: st.z }); } }
    else if (hill && drive && !st.park) v = coast(v, g, dt);
    else v = near(v, 0, (drive ? 4 + abs(v) * 0.22 : 16) * dt);
    if (soft && abs(v) > 45 && abs(v) > top) v = near(v, max(45, top) * sign(v), 10 * dt);
    st.brake = brake || (drive && abs(v) < 0.4 && gas === 0); st.reverse = v < -0.3 || (gas < 0 && v <= 0.8);
    // steering: full lock at a crawl, gentle at speed so it never snaps round
    // going forward with a trailer: the wheel eases off before the trailer comes right round against the truck. Backing up it does not: that is his to learn
    const ease = v > 0.5 && turn * st.tow < 0 ? clamp((st.knife - 0.09 - abs(st.tow)) / 0.14, 0.25, 1) : 1;
    const lim = ease * min(D.lock, 27 * (D.hold || 1) * grip * BASE / max(1, v * v)), want = turn * lim, rate = abs(want) < abs(st.steer) || want * st.steer < 0 ? 4.6 : 2.5 * (D.quick || 1); st.steer = near(st.steer, want, rate * dt * (0.35 + 0.65 * min(1, lim / 0.3)));
    const yaw = v * Math.tan(st.steer) / BASE * (hand && abs(v) > 12 ? 1.55 : 1); st.yawRate += (yaw - st.yawRate) * (1 - exp(-dt * 12)); st.heading -= st.yawRate * dt;
    if (hill && soft && !st.park) { const o = world.grade(st.x, st.z, st.heading - PI / 2, 4); if (abs(o) > SLOPE.side) st.side += o * 32.2 * SLOPE.slide * dt; }      // across a steep field it slides down as it goes
    // the back steps out a little when you push it
    const push = v * st.yawRate, hold = (hand ? 1.9 : 7.5) * grip; st.side += (push * 0.14 * (hand ? 3.2 : 1) - st.side * hold) * dt; st.side = clamp(st.side, -14, 14); st.slip = clamp((abs(st.side) - 1.6) / 4 + (brake && abs(v) > 22 ? 0.5 : 0) + (gas > 0.8 && v > 0 && v < 9 && grip < 0.9 ? 0.5 : 0), 0, 1);
    const s = sin(st.heading), c = cos(st.heading), across = P.rear * st.yawRate - st.side;   // turns about the back axle
    st.x += (-s * v + c * across) * dt; st.z += (-c * v - s * across) * dt; st.speed = v;
    if (world) { solid.off = true; bump(dt); solid.off = false; if (st.x !== solid.x || st.z !== solid.z || st.heading !== solid.rot) { world.remove(solid); solid.x = st.x; solid.z = st.z; solid.rot = st.heading; world.add(solid); } }
    wear.tick(dt); muddy(st.speed * dt, st.slip); st.odo += st.speed * dt; lat += (st.speed * st.yawRate - lat) * (1 - exp(-dt * 10)); long += (clamp((st.speed - v0) / dt, -45, 45) - long) * (1 - exp(-dt * 12));
    const rpm = drive ? clamp(0.16 + abs(v) % 17 / 17 * 0.42 + abs(v) / 64 * 0.3 + max(0, gas) * 0.16, 0, 1) : 0; st.rate += (rpm - st.rate) * (1 - exp(-dt * 7));
    if (drive) { emit('engine', { who: 'truck', rate: st.rate, load: 0.25 + max(0, gas) * 0.75, speed: v, x: st.x, y: 3, z: st.z }); if (input.honk?.pressed) emit('horn', { who: 'player', x: st.x, y: 4, z: st.z }); }
  }
  const past = (s) => s === solid || s.light || s.tow || s.tag === 'yardleaf', touch = new Map(); let now = 0;      // mailboxes and signs don't stop a truck
  function bump(dt) {
    now += dt; if (touch.size > 12) touch.clear(); const e = P.hz - 3, n = e > 7.8 ? 4 : 3, wide = P.hx - 0.15;      // round spots from the nose to the tail, as wide as this truck
    for (let i = 0; i <= n; i++) { const o = e * (2 * i / n - 1);
      const s = sin(st.heading), c = cos(st.heading), cx = st.x + s * o, cz = st.z + c * o, r = world.slide(cx, cz, wide, past); if (!r.hit) continue;
      const px = r.x - cx, pz = r.z - cz; st.x += px; st.z += pz; const q = r.hit, f = -(s * r.nx + c * r.nz), into = -((-s * st.speed - (q.vx || 0)) * r.nx + (-c * st.speed - (q.vz || 0)) * r.nz), fresh = !(now - (touch.get(q) ?? -9) < 0.6); touch.set(q, now);   // leaning on it is one bump, not sixty
      st.heading += clamp((c * r.nx - s * r.nz) * o * 0.012 * min(1, abs(st.speed) / 10), -0.05, 0.05);           // a glancing hit swings the nose round
      if (into > 0) { const along = abs(f); st.speed += into * f * (q.give ?? (into > 6 ? 1 : 0.6)); if (into > 4 && fresh) { st.hit = max(st.hit, into / 40); rollV += (c * r.nx - s * r.nz) * into * 0.012; pitchV += into * along * 0.02; emit('bump', { who: 'truck', x: cx - r.nx * wide, y: 2, z: cz - r.nz * wide, q: min(1, into / 40), tag: q.tag, v: into, nx: r.nx, nz: r.nz, lx: 3.2 * (r.nz * s - r.nx * c), lz: (o - wide * (r.nx * s + r.nz * c)) * 10.1 / P.hz }); } if (along < 0.5) st.speed *= 1 - 0.9 * dt; }
    }
  }
  const wrap = (a) => Math.atan2(sin(a), cos(a));
  /** Dirt comes from under each wheel, the same places view/marks.js cuts the ruts: two wheels on the lawn is half the mud. */
  const muddy = (feet, slip = 0) => { for (const w of G.wheels) { const p = world2(w.x * P.wx, w.z); wear.roll(feet / 4, surface(p.x, p.z), slip); } };
  // ── What it all does to the truck ── its own hits, the light things it sweeps away (mayhem/crash.js), and whatever runs into it. In its own feet, so a friend's hit lands on the same corner here.
  const deaf = on('bump', (d) => {
    const mine = d.who === 'truck'; if (!mine && (d.tag !== 'truck' || d.who === 'trailer')) return; let { lx, lz } = d; if (!mine || lx === undefined) { const dx = d.x - st.x, dz = d.z - st.z, s = sin(st.heading), c = cos(st.heading); lx = clamp(dx * c - dz * s, -3.3, 3.3); lz = clamp((dx * s + dz * c) * 10.1 / P.hz, -10, 10.2); }      // dents are kept on the first truck's measures (actors/wear.js)
    if (mine && d.nx === undefined && (d.far || abs(lz) > 7)) lz = st.speed < 0 ? 10.2 : -10; wear.hit(lx, lz, mine ? d.v : d.v * 1.7, d.tag);
  });
  /** Somebody else's computer drives it: go where they say. */
  function follow(dt, x, z, h, v, steer, on, gas, brake) {
    prev.x = st.x; prev.z = st.z; prev.heading = st.heading; prev.odo = st.odo; const v0 = st.speed; st.yawRate = -wrap(h - st.heading) / dt; st.x = x; st.z = z; st.heading = h; st.speed = v; st.steer = steer; st.on = on; st.brake = brake; st.park = true; st.loose = false; st.reverse = v < -0.3; st.hit = st.slip = st.side = 0; st.surface = surface(x, z); wear.tick(dt); muddy(v * dt); st.odo += v * dt; lat += (v * st.yawRate - lat) * (1 - exp(-dt * 10)); long += (clamp((v - v0) / dt, -45, 45) - long) * (1 - exp(-dt * 12));
    if (world && (x !== solid.x || z !== solid.z || h !== solid.rot)) { world.remove(solid); solid.x = x; solid.z = z; solid.rot = h; world.add(solid); } st.rate += ((on ? clamp(0.16 + abs(v) % 17 / 17 * 0.42 + abs(v) / 64 * 0.3, 0, 1) : 0) - st.rate) * (1 - exp(-dt * 7));
    if (on) emit('engine', { who: 'truck', rate: st.rate, load: 0.25 + max(0, gas) * 0.75, speed: v, x, y: 3, z });
  }
  function draw(dt, a = 1) {
    t += dt; const x = lerp(prev.x, st.x, a), z = lerp(prev.z, st.z, a), h = prev.heading + wrap(st.heading - prev.heading) * a, odo = lerp(prev.odo, st.odo, a), v = abs(st.speed), rough = st.surface === 'road' || st.surface === 'concrete' ? 0.12 : D.rough, FRONT = P.front, REAR = P.rear, R = P.r;
    { const y = world?.y, s = sin(h), c = cos(h), f = y ? y(x + s * FRONT, z + c * FRONT) : 0, b = y ? y(x + s * REAR, z + c * REAR) : 0, k = dt ? min(1, dt * 12) : 1; gf += (f - gf) * k; gb += (b - gb) * k; } obj.position.set(x, gf + (gb - gf) * FRONT / (FRONT - REAR) - (st.low || 0), z); { const H = world?.hill, s = sin(h), c = cos(h), o = H ? H(x + c * 3, z - s * 3) - H(x - c * 3, z + s * 3) : 0; gr += (o - gr) * (dt ? min(1, dt * 12) : 1); if (!o && abs(gr) < 1e-4) gr = 0; } obj.rotation.set(Math.atan2(gf - gb, REAR - FRONT), h, Math.atan2(gr, 6));
    // body on its springs: rolls out of turns, squats and dives, jiggles on rough ground
    const n = min(4, Math.ceil(dt / 0.008)), k = dt / n, j = (f, p) => sin(odo * f + p) * sin(odo * f * 0.37 + p * 2); shake = st.on ? 0.0035 + st.rate * 0.004 : 0;
    const rT = clamp(lat * 0.0042, -0.1, 0.1) * D.lean + j(0.43, 1) * 0.02 * rough * min(1, v / 14), pT = clamp(long * 0.0021, -0.062, 0.05) + j(0.31, 4) * 0.014 * rough * min(1, v / 14), hT = j(0.7, 2) * 0.09 * rough * min(1, v / 14);
    for (let i = 0; i < n; i++) { rollV += ((rT - roll) * 88 - rollV * 6.6) * k; roll += rollV * k; pitchV += ((pT - pitch) * 104 - pitchV * 7.6) * k; pitch += pitchV * k; heaveV += ((hT - heave) * 120 - heaveV * 8) * k; heave += heaveV * k; }
    body.rotation.set(pitch, 0, roll); body.position.set(sin(t * 71) * shake, heave + sin(t * 93) * shake, 0);
    for (const w of G.wheels) { w.m.rotation.x = (w.x < 0 ? 1 : -1) * odo / R; if (w.m2) w.m2.rotation.x = -w.m.rotation.x; w.p.rotation.y = w.z === FRONT ? -st.steer : 0; w.p.position.y = R + j(0.9, w.x + w.z) * 0.05 * rough * min(1, v / 10); }
    G.rim.rotation.z = -st.steer * 3.2;
    for (let i = 0; i < 2; i++) { doorOpen[i] += (doorWant[i] - doorOpen[i]) * (1 - exp(-dt * 13)); G.doors[i].rotation.y = (i ? 1 : -1) * doorOpen[i] * 1.12; }
    if (G.hatch) { back += (backWant - back) * (1 - exp(-dt * 6)); G.hatch.rotation.x = -1.5 * min(1, back * 1.5); G.gate.rotation.x = PI / 2 * clamp(back * 1.6 - 0.6, 0, 1); }
    else if (G.gate) { back += (backWant - back) * (1 - exp(-dt * 2.5)); G.gate.rotation.x = PI / 2 * min(1, back * 1.02); }      // the liftgate comes down flat, level with the deck
    const dim = clamp(dusk * 1.6, 0, 1); G.tail.emissiveIntensity = st.brake && st.on ? 3.2 : st.on ? 0.5 + dim * 0.9 : 0.1; G.back.emissiveIntensity = st.reverse && st.on ? 2 : 0.1; G.heads.emissiveIntensity = st.on ? 1.3 + dim * 2.2 : 0.35; G.beacon.emissiveIntensity = st.on && abs(v) < 8 ? max(0, sin(t * 7)) * 2.4 : 0.15; G.show?.(wear, dt);
  }
  const world2 = (lx, lz) => { const s = sin(st.heading), c = cos(st.heading); return { x: st.x + lx * c + lz * s, z: st.z - lx * s + lz * c }; };
  /** Where you stand to get in: left door first, then the right. */
  const doorsAt = () => [-1, 1].map((k) => ({ side: k, ...world2(k * P.door[0], P.door[1]) }));
  draw(0);
  const api = {
    get wear() { return wear.state; }, set wear(v) { wear.set(v); }, wearing: wear, wash: () => wear.wash(), repair: () => wear.repair(),
    kind: 'truck', /** Soft ground (play/bog.js): 1 as always, near 0 bogged down. */ mire: 1, /** Which truck it is (actors/trucks.js), and its numbers. */ get id() { return P.id; }, get spec() { return P; }, get rackpipe() { return G.rackpipe || null; },
    /** Another truck, right where this one stands. Each keeps its own dents and mud for the day. */
    become(to) { if (truckOf(to) === P) return false; kept[P.id] = wear.state; dressAs(to); wear.set(kept[P.id]); if (world) world.remove(solid); Object.assign(solid, { hx: P.hx, hz: P.hz, top: P.top }); if (world) world.add(solid); draw(0); return true; },
    /** The tailgate and the glass over it, on a truck with a cover on its box. */
    openBack(open) { backWant = open ? 1 : 0; }, /** How dark it is, 0..1: its lamps shine brighter. */ set dusk(v) { dusk = v; },
    obj, body, state: st, solid, seat, update, follow, draw, at: world2, doorsAt, pose: 'drive', reach: 4.2,
    door(side, open) { doorWant[side < 0 ? 0 : 1] = open ? 1 : 0; }, wheels: () => G.wheels.map((w) => ({ ...world2(w.x * P.wx, w.z), rear: w.z === P.rear })),
    place(nx, nz, h) { st.x = prev.x = nx; st.z = prev.z = nz; st.heading = prev.heading = h ?? st.heading; st.speed = st.side = st.yawRate = 0; st.park = true; st.loose = false; if (world) { world.remove(solid); solid.x = nx; solid.z = nz; solid.rot = st.heading; world.add(solid); } draw(0); },
    dispose() { deaf(); if (world) world.remove(solid); obj.removeFromParent(); },
  };
  return api;
}

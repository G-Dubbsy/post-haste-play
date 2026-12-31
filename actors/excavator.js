// actors/excavator.js — a mini excavator with an auger drive hung on the end of the stick.
//
//   const ex = makeExcavator({ x, z, heading, world, surface });
//   ex.update(dt, input)  fixed step, input = null when nobody is in it.   ex.draw(dt, alpha)  once a frame.
// state: { x, z, heading, speed, turn, swing, swingV, reach, rate, load }
//   The tracks drive like the auger's (forward / back, turn on the spot). The house swings on top of them: looking left and
//   right swings it (input.lookX), looking up and down reaches the stick out and in (input.lookY). Holding input.eye looks round instead. swing is radians from
//   straight ahead, + to the left like heading; reach is feet from the swing centre to the bit.
// bit: the same as actors/auger.js { x, z, depth, spin, lean, load }, so fence/passes/dig.js bores with it unchanged. While it
//   is in the ground the tracks and the house hold still.
// whip(): where the auger is and how fast it is going sideways, for knocking people over with it. null while it is in the ground.
// wears: 'auger' or 'pounder'. wear(k, slow) puts the other one on; play/gear.js moves the pieces (gear.auger, the pounder's from play/poundview.js) and says when.
//   With the pounder on the house stands straight and the reach is fixed, it drives as fast and turns as the skid steer does, and the boom follows the top of the post by itself (actors/cup.js).
// The outside is the auger's (kind, state, bit, aim, fine, nudge, solid, seat, doorsAt, at, place, follow, clear, send).
import { sitOn } from './slope.js';
import * as THREE from 'three';
import { Shape, at } from './shape.js';
import { mats, blob } from './mats.js';
import { emit } from '../shared/bus.js';
import { buildBit } from './auger.js';
import { leanSeen } from '../fence/look.js';

import { KNOCKED } from './collide.js';
import { makeCup } from './cup.js';
const { sin, cos, abs, min, max, hypot, PI, exp, acos } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, near = (v, to, s) => v < to ? min(to, v + s) : max(to, v - s), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(sin(a), cos(a)), ease = (dt, k) => 1 - exp(-dt * k);
const WHITE = '#e6e3da', ORANGE = '#e2601a', BLACK = '#1d1f20', STEEL = '#a7afb3', GREY = '#4a5054', DARK = '#2b2e30';
export const EX = { hx: 2.8, hz: 3.7, gauge: 2.15, rMin: 6.5, rMax: 12.5, rPark: 8.2, slew: 1.5 };      // half sizes, track centres, how near and far the bit goes, how fast the house turns
const FOOT = [0.55, 3.45, -1.9], L1 = 7.8, L2 = 5.6, BITLEN = 4.7, HANG = 0.62;      // boom foot pin in the house, boom and stick lengths, the auger's length, how far the stick's pin is above the drive head

function buildUnder() {                                                      // tracks, frame and blade: this part does not swing
  const P = new Shape(), M = new Shape(), C = new Shape();
  C.box(3.3, 0.75, 3.8, 0, 1.2, 0, DARK, { r: 0.08 }); C.add(new THREE.CylinderGeometry(1.55, 1.7, 0.42, 22), '#3a3f42', at(0, 1.78, 0));
  for (const k of [-1, 1]) { const x = k * EX.gauge; C.box(0.8, 0.62, 5.4, x, 0.92, 0, '#33383a'); for (const z of [-1.9, -0.95, 0, 0.95, 1.9]) C.add(new THREE.CylinderGeometry(0.27, 0.27, 0.95, 14), '#5a6165', at(x, 0.36, z, 0, 0, PI / 2)); for (const [z, y, r] of WHEELS) { C.add(new THREE.CylinderGeometry(r - 0.1, r - 0.1, 1.0, 18), '#4a5054', at(x, y, z, 0, 0, PI / 2)); C.add(new THREE.CylinderGeometry(0.18, 0.18, 1.14, 12), STEEL, at(x, y, z, 0, 0, PI / 2)); } }
  P.box(5.7, 1.2, 0.2, 0, 0.82, -4.5, DARK, { r: 0.04, rx: -0.12 }); M.box(5.7, 0.16, 0.24, 0, 0.2, -4.44, STEEL, { r: 0 });      // the blade
  for (const k of [-1, 1]) M.bar([k * 1.15, 1.15, -1.9], [k * 1.15, 0.8, -4.4], 0.13, DARK, 8); M.bar([0, 1.5, -1.9], [0, 1.2, -4.38], 0.09, '#dfe5e8', 8);
  return [P, M, C];
}
const LUGS = 48, WHEELS = [[-2.95, 0.68, 0.68], [2.95, 0.68, 0.68]];
const loopPath = (() => {
  const [[z0, y0, r0], [z1, y1, r1]] = WHEELS, pts = []; for (let i = 0; i <= 12; i++) { const a = -PI / 2 - i / 12 * PI; pts.push([z0 + cos(a) * r0, y0 + sin(a) * r0]); } for (let i = 0; i <= 12; i++) { const a = PI / 2 - i / 12 * PI; pts.push([z1 + cos(a) * r1, y1 + sin(a) * r1]); } pts.push(pts[0]);
  const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, d, len: d[d.length - 1] };
})();
function onLoop(s) { const { pts, d, len } = loopPath; s = ((s % len) + len) % len; let i = 1; while (d[i] < s) i++; const t = (s - d[i - 1]) / (d[i] - d[i - 1] || 1), a = pts[i - 1], b = pts[i]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), Math.atan2(b[1] - a[1], b[0] - a[0])]; }

function buildHouse() {                                                      // everything above the slew ring. Origin: on the swing axis, on the ground
  const P = new Shape(), M = new Shape(), C = new Shape(), sx = -1.32;
  P.box(5.2, 0.55, 5.3, 0, 2.25, 0.25, WHITE, { r: 0.14 });                                                               // the deck
  P.slab([[0.95, 2.5], [2.85, 2.5], [2.85, 4.15], [2.45, 4.75], [0.95, 4.9]], 5.2, 0, WHITE, { bevel: 0.14, bs: 3 });       // engine and counterweight
  P.box(4.4, 1.2, 0.08, 0, 3.5, 2.87, BLACK, { r: 0 }); for (let i = 0; i < 5; i++) P.box(4.2, 0.07, 0.06, 0, 3.05 + i * 0.22, 2.92, '#3c4144', { r: 0 });
  for (const k of [-1, 1]) { P.box(0.5, 0.24, 0.1, k * 2.1, 4.35, 2.86, '#c22a1c', { r: 0.03 }); P.box(0.05, 0.42, 3.4, k * 2.62, 2.3, 0.6, ORANGE, { r: 0 }); }
  P.box(2.2, 1.75, 2.9, 1.45, 3.35, -0.75, WHITE, { r: 0.14 }); P.box(1.9, 0.07, 0.9, 1.45, 4.26, -0.75, '#2a2d2f', { r: 0 });        // tank and valves, right of the boom
  // the canopy over the seat, on the left
  for (const [x, z] of [[-2.4, -2.2], [-0.25, -2.2], [-2.4, 0.9], [-0.25, 0.9]]) M.bar([x, 2.5, z], [x, 7.55, z], 0.11, BLACK, 8);
  P.box(2.55, 0.18, 3.5, sx, 7.62, -0.65, WHITE, { r: 0.06 }); C.box(2.1, 2.6, 0.08, sx, 6.2, 0.92, '#22272a', { r: 0 });
  C.box(2.15, 0.1, 3.1, sx, 2.5, -0.65, '#2a2d2f', { r: 0 }); C.box(1.5, 0.3, 1.4, sx, 3.77, 0.2, '#1c1d1f', { r: 0.08 }); C.box(1.5, 1.8, 0.3, sx, 4.75, 0.82, '#1c1d1f', { r: 0.08 });
  for (const k of [-1, 1]) { C.box(0.34, 0.9, 1.0, sx + k * 0.92, 3.6, -0.35, '#26292b', { r: 0.06 }); M.bar([sx + k * 0.92, 4.0, -0.6], [sx + k * 0.92, 4.55, -0.72], 0.045, '#2b2f31', 8); C.ball(0.12, sx + k * 0.92, 4.6, -0.73, BLACK); }
  for (const x of [sx - 0.38, sx + 0.38]) { M.bar([x, 2.55, -1.75], [x, 4.3, -1.95], 0.045, '#2b2f31', 8); C.ball(0.1, x, 4.34, -1.96, BLACK); }      // travel levers
  P.add(new THREE.CylinderGeometry(0.17, 0.2, 0.3, 10), '#f08a1c', at(-0.6, 7.86, 0.4)); for (const x of [-2.1, -0.55]) P.box(0.36, 0.2, 0.16, x, 7.45, -2.42, '#fdf6d8', { r: 0.04 });
  M.bar([2.2, 4.3, 2.2], [2.2, 5.6, 2.2], 0.09, '#6b7276', 10);                                                            // stack
  for (const k of [-1, 1]) P.slab([[-2.75, 2.5], [-1.5, 2.5], [-1.45, 3.75], [-2.1, 4.05], [-2.7, 3.6]], 0.16, FOOT[0] + k * 0.42, GREY, { bevel: 0.03 });      // boom foot
  return [P, M, C];
}
function buildBoom() {                                                       // boom: foot pin at the origin, elbow pin L1 out along -z, a knee on top. Stick: elbow at the origin, L2 along -z
  const B = new Shape(), S = new Shape(), K = new Shape();
  B.box(0.52, 0.66, 3.95, 0, 0.46, -1.85, ORANGE, { r: 0.09, rx: 0.2385 }); B.box(0.5, 0.6, 4.35, 0, 0.46, -5.75, ORANGE, { r: 0.09, rx: -0.216 });
  for (const z of [0, -L1]) B.add(new THREE.CylinderGeometry(0.3, 0.3, 0.74, 14), STEEL, at(0, 0, z, 0, 0, PI / 2)); B.add(new THREE.CylinderGeometry(0.36, 0.36, 0.56, 14), ORANGE, at(0, 0.9, -3.7, 0, 0, PI / 2));
  B.box(0.54, 0.2, 1.7, 0, 0.5, -5.7, WHITE, { r: 0, rx: -0.216 });
  S.box(0.42, 0.56, L2 + 0.9, 0, 0, -(L2 - 0.9) / 2, ORANGE, { r: 0.08 }); S.add(new THREE.CylinderGeometry(0.24, 0.24, 0.62, 12), STEEL, at(0, 0, -L2, 0, 0, PI / 2));
  for (const k of [-1, 1]) S.slab([[-L2 - 0.28, -0.75], [-L2 + 0.34, -0.3], [-L2 + 0.34, 0.3], [-L2 - 0.28, 0.28]], 0.08, k * 0.27, GREY, { bevel: 0.02 });
  K.add(new THREE.CylinderGeometry(0.12, 0.12, 1, 12), BLACK, at(0, 0.5, 0)); return [B, S, K];
}

function buildExcavator() {
  const obj = new THREE.Group(), body = new THREE.Group(), house = new THREE.Group(); obj.add(body); body.add(house); obj.rotation.order = 'YXZ';
  const [P, M, C] = buildUnder(); body.add(P.mesh(mats.paint), M.mesh(mats.metal), C.mesh(mats.cloth));
  const lug = new Shape().box(1.05, 0.1, 0.27, 0, 0, 0, '#1a1b1c', { r: 0.03 }).box(0.95, 0.1, 0.1, 0, -0.08, 0, '#2a2c2d', { r: 0.02 }).geometry();
  const tracks = [-1, 1].map((k) => { const m = new THREE.InstancedMesh(lug, mats.cloth, LUGS); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.position.x = k * EX.gauge; body.add(m); return m; });
  const [HP, HM, HC] = buildHouse(); house.add(HP.mesh(mats.paint), HM.mesh(mats.metal), HC.mesh(mats.cloth));
  const arm = new THREE.Group(), [B, S, K] = buildBoom(), boom = B.mesh(mats.paint), stick = S.mesh(mats.paint); arm.position.set(...FOOT); arm.rotation.order = 'YXZ'; arm.add(boom, stick); house.add(arm);
  const rod = new THREE.MeshStandardMaterial({ color: '#dfe5e8', roughness: 0.2, metalness: 0.8 });
  const rams = [0, 1].map(() => { const g = new THREE.Group(), tube = K.mesh(mats.paint), r = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 10).translate(0, 0.5, 0), rod); r.castShadow = true; g.add(tube, r); arm.add(g); g.userData = { tube, rod: r }; return g; });
  const tool = new THREE.Group(), [TS, TH] = buildBit(), bit = TS.mesh(mats.metal); tool.rotation.order = 'YXZ'; tool.add(TH.mesh(mats.paint), bit); obj.add(tool);
  obj.add(blob(7.6, 9.6, 0.6)); const seat = new THREE.Object3D(); seat.position.set(-1.32, 2.5, 0.2); house.add(seat);
  return { obj, body, house, tracks, arm, boom, stick, rams, tool, bit, seat };
}

/** With the post pounder on: how far ahead of the middle and how far to the right the post stands, how high the cup rides with nothing in it and when it is hooked up off the grass, how fast it goes up (feet a second), and how fast it drives (back: 0.7 of it).
 *  off: where the cup is on the piece, whose middle is the pin at the end of the stick. low: how high that pin is while a piece is changed. */
export const POUND = { ahead: 8.2, side: 0.55, carry: 1.2, rest: 0.1, up: 6, top: 9, off: [0, -0.62, -2.1], low: 0.72 };
export function makeExcavator({ x = 0, z = 0, heading = 0, world = null, surface = () => 'grass' } = {}) {
  const G = buildExcavator(), st = { x, z, heading, speed: 0, turn: 0, swing: 0, swingV: 0, reach: EX.rPark, rate: 0, load: 0, surface: 'grass', hit: 0, left: 0, right: 0, on: false, steer: 0, gas: 0, along: 0 }, prev = { ...st };
  const bit = { x: 0, z: 0, depth: -0.6, spin: 0, lean: 0, load: 0 }, solid = { x, z, hx: EX.hx, hz: EX.hz, rot: heading, top: 8, tag: 'ex' }; if (world) world.add(solid);
  let t = 0, spin = 0, shown = -0.6, leanS = 0, rock = 0, rockV = 0, tilt = 0, tiltV = 0, bob = 0, gy = 0, want = 0, reachWant = EX.rPark, go = 0, goT = 0, dest = null, destT = 0, tock = 0; const bp = { x: 0, z: 0 }, wv = { x: 0, z: 0 }, touch = new Map();
  const follow = () => { const f = st.heading + st.swing, s = sin(f), c = cos(f); bit.x = st.x - s * st.reach + c * FOOT[0]; bit.z = st.z - c * st.reach - s * FOOT[0]; }; follow(); bp.x = bit.x; bp.z = bit.z;
  // the pounder's cup (actors/cup.js); still: the work holds the machine where it is, for STILL seconds after it last said so
  let wears = 'auger', stillT = 0; const STILL = 0.1;
  const past = (s) => s === solid || s.light || KNOCKED.test(s.tag || '') || !!api.over?.(s);
  const moved = () => { if (world && (st.x !== solid.x || st.z !== solid.z || st.heading !== solid.rot)) { world.remove(solid); solid.x = st.x; solid.z = st.z; solid.rot = st.heading; world.add(solid); } };

  function update(dt, input) {
    Object.assign(prev, st); bp.x = bit.x; bp.z = bit.z; let alone = false;
    { const r = !input && api.ride?.(); if (r) { st.x = r.x; st.z = r.z; st.heading = r.heading; st.speed = r.speed || 0; st.turn = 0; st.on = false; st.hit = 0; dest = null; goT = 0; follow(); if (world && (st.x !== solid.x || st.z !== solid.z || st.heading !== solid.rot)) { world.remove(solid); solid.x = st.x; solid.z = st.z; solid.rot = st.heading; world.add(solid); } return; } }      // Career: tied down on the trailer
    const held = api.hold > 0, stop = stillT > 0 || held; api.hold = max(0, api.hold - dt); stillT = stillT > dt + 1e-9 ? stillT - dt : 0; if (api.pounds) cup.step(dt); if (input || stop) { goT = 0; dest = null; } else if (goT > 0) { goT -= dt; alone = true; const d = wrap(go - st.heading); input = { mx: goT < 3 ? clamp(-d * 2, -1, 1) : 0, my: goT > 0.4 && goT < 3 ? clamp(1.2 - abs(d), 0, 0.75) : 0 }; if (bit.depth > 0) bit.depth = max(0, bit.depth - 4.6 * dt); }      // nobody in it: it trundles clear
    else if (dest) {                                                          // somebody's bringing it round
      alone = true; destT += dt; const dx = dest.x - st.x, dz = dest.z - st.z, l = hypot(dx, dz), close = l < 1.6 || dest.there, w = close ? dest.h : Math.atan2(-dx, -dz), d = wrap(w - st.heading); if (close) dest.there = true;
      input = { mx: clamp(-d * 2, -1, 1), my: close ? 0 : clamp(1.15 - abs(d) * 1.2, 0, 1) * clamp(l / 5 + 0.2, 0, 0.85) }; if (close && abs(d) < 0.05) { dest = null; input = null; } else if (destT > 26) { api.place(dest.x, dest.z, dest.h); dest = null; input = null; }
    }
    const on = !!input, mx = on ? input.mx || 0 : 0, my = on ? input.my || 0 : 0, v0 = st.speed, inGround = bit.depth > 0.05, fine = alone ? 1 : api.fine, slow = fine > 0 ? lerp(0.25, 1, fine) : 0; st.on = on; st.hit = 0; st.surface = surface(st.x, st.z);
    if (stop) { st.speed = st.turn = st.swingV = 0; if (held && api.pounds) { st.swing = near(st.swing, 0, dt * 2.4); st.reach = near(st.reach, POUND.ahead, dt * 5); } want = st.swing; reachWant = st.reach; }
    else if (inGround) { st.speed = near(st.speed, 0, 50 * dt); st.turn = near(st.turn, 0, 12 * dt); st.swingV = near(st.swingV, 0, 20 * dt); want = st.swing; reachWant = st.reach; }
    else {
      const po = api.pounds && !alone, top = (po ? POUND.top : on && input.run ? 9 : 6.5) * (1 - 0.3 * abs(mx)) * fine * (alone ? 1 : api.mire), go2 = my > 0 ? my * top : my * top * (po ? 0.7 : 0.8); st.speed = near(st.speed, go2, dt * (abs(go2) < abs(st.speed) || go2 * st.speed < 0 ? (po ? 24 : 22) : po ? 15 : 12));      // with the pounder on it goes the way the skid steer does: the same to drive up to a mark, whichever carries it
      const tw = api.aim != null ? clamp(wrap(api.aim - st.heading) * 6, -1.6, 1.6) : -mx * (po ? min(1, api.mire * 1.6) * lerp(1.9, 1.25, min(1, abs(st.speed) / 12)) : lerp(1.55, 1.1, min(1, abs(st.speed) / 8)) * slow) * api.fineT; st.turn = near(st.turn, tw, dt * (abs(tw) < abs(st.turn) ? (po ? 14 : 12) : po ? 8 : 7)); st.heading += st.turn * dt;
      st.x -= sin(st.heading) * st.speed * dt; st.z -= cos(st.heading) * st.speed * dt;
      // the house and the stick: looking round says where, the slew ring gets there in its own time
      if (!on) { want = st.swing; reachWant = st.reach; } else if (alone || api.pounds) { want = near(want, 0, dt * 0.9); reachWant = near(reachWant, EX.rPark, dt * 2.5); }
      else { want += -(input.lookX || 0) + api.nudge * dt * 0.9; reachWant = clamp(reachWant + (input.lookY || 0) * 9, EX.rMin, EX.rMax); }
      want = st.swing + clamp(want - st.swing, -2.6, 2.6); const sv = clamp((want - st.swing) * 7, -EX.slew, EX.slew) * (alone || !on ? 0.5 : slow); st.swingV = near(st.swingV, sv, dt * (abs(sv) < abs(st.swingV) ? 14 : 8)); st.swing += st.swingV * dt;
      st.reach = near(st.reach, reachWant, dt * 5.5 * max(0.3, fine));
    }
    api.fine = api.fineT = 1; api.nudge = 0;                                              // a pass asks for these every step
    if (world) {
      tock += dt; if (touch.size > 12) touch.clear(); solid.off = true;
      if (!inGround && !stop) for (const [o, r] of [[1.0, 2.9], [-1.0, 2.9], [-3.6, 1.5]]) { const cx = st.x + sin(st.heading) * o, cz = st.z + cos(st.heading) * o, h = world.slide(cx, cz, r, past); if (!h.hit) continue; const fresh = !(tock - (touch.get(h.hit) ?? -9) < 0.6); touch.set(h.hit, tock); st.x += h.x - cx; st.z += h.z - cz; const into = (sin(st.heading) * h.nx + cos(st.heading) * h.nz) * st.speed + (h.hit.vx || 0) * h.nx + (h.hit.vz || 0) * h.nz; if (into > 0) { if (into > 3.5 && fresh) { st.hit = into / 12; tiltV += 0.4; emit('bump', { who: 'ex', x: cx - h.nx * r, y: 1, z: cz - h.nz * r, q: min(1, into / 12), tag: h.hit.tag, v: into, nx: h.nx, nz: h.nz }); } st.speed *= 1 - min(1, into / max(0.01, abs(st.speed))) * 0.5; } }
      solid.off = false; moved();
    }
    if (!inGround) { follow(); if (bit.depth === 0) bit.depth = -0.6; }
    tail(dt, on, inGround, v0);
  }
  /** What both update and follow end with: track travel, the engine note, how fast the auger is going sideways. */
  function tail(dt, on, inGround, v0) {
    wv.x = (bit.x - bp.x) / dt; wv.z = (bit.z - bp.z) / dt;
    st.left += (st.speed + st.turn * EX.gauge) * -dt; st.right += (st.speed - st.turn * EX.gauge) * -dt; st.gas += (clamp(st.speed / 6.5, -1, 1) - st.gas) * ease(dt, 10); st.steer += (clamp(-st.turn / 1.4, -1, 1) - st.steer) * ease(dt, 10);
    const work = inGround ? 0.45 + bit.spin * 0.25 + bit.load * 0.3 : 0, rpm = on ? max(0.22 + abs(st.speed) / 9 * 0.4 + abs(st.turn) * 0.1 + abs(st.swingV) * 0.14, work) : 0; st.rate += (rpm - st.rate) * ease(dt, 6); st.load += ((inGround ? 0.4 + bit.load * 0.6 : 0.2 + abs(st.speed) / 9 * 0.35 + abs(st.swingV) * 0.3) - st.load) * ease(dt, 8);
    tiltV -= clamp((st.speed - v0) / dt, -40, 40) * 0.006 * dt * 60 * 0.1; rockV += clamp(st.swingV - prev.swingV, -0.2, 0.2) * 0.5;
    if (on) emit('engine', { who: 'ex', rate: st.rate, load: st.load, speed: st.speed, x: st.x, y: 3, z: st.z });
  }
  /** Somebody else's computer has it: go where they say. b: the bit { x, z, depth, spin, lean, load } and { swing, reach }. */
  function led(dt, x, z, h, v, on, b) {
    if (api.pounds) cup.step(dt); api.hold = max(0, api.hold - dt);
    Object.assign(prev, st); bp.x = bit.x; bp.z = bit.z; const v0 = st.speed; st.turn = wrap(h - st.heading) / dt; st.x = x; st.z = z; st.heading = h; st.speed = v; st.on = on; st.hit = 0; goT = 0; dest = null;
    if (b) { const { swing, reach, ...rest } = b; Object.assign(bit, rest); if (swing != null) { st.swingV = clamp((swing - st.swing) / dt, -3, 3); st.swing = swing; want = swing; } if (reach != null) { st.reach = reach; reachWant = reach; } if (rest.x == null && !(bit.depth > 0)) follow(); }
    moved(); tail(dt, on, bit.depth > 0.05, v0);
  }

  const dir = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), ee = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
  const ram = (g, ay, az, by, bz, tube) => { dir.set(0, by - ay, bz - az); const l = dir.length(); g.position.set(0, ay, az); g.quaternion.setFromUnitVectors(UP, dir.normalize()); g.userData.tube.scale.y = tube; g.userData.rod.scale.y = l; };
  /** The pounder: its cup is where the post ends, plumb or as the post leans. The pin at the end of the stick goes where that takes it, and the boom and the stick reach for the pin. */
  let low = 0, soft = 0; const pin = new THREE.Vector3(), pinQ = new THREE.Quaternion(), slowPin = new THREE.Vector3(), hangs = new THREE.Vector3(), turned = new THREE.Euler(), qs = new THREE.Quaternion();
  function pinned(dt, x, z, h, sw, held) {
    const up = api.lift?.(x, z); cup.pose(dt, x, z, h, up != null ? G.obj.position.y : null, POUND.off); G.obj.updateWorldMatrix(true, false); G.obj.worldToLocal(pin.copy(cup.V)); if (held) pin.y = POUND.low; pinQ.copy(G.obj.getWorldQuaternion(qs).invert()).multiply(cup.Q); if (sw) { pin.applyAxisAngle(UP, sw); pinQ.premultiply(qs.setFromAxisAngle(UP, sw)); }      // the house still turns to straight ahead while it is hooked up
  }
  function draw(dt, a = 1) {
    t += dt; const x = lerp(prev.x, st.x, a), z = lerp(prev.z, st.z, a), h = prev.heading + wrap(st.heading - prev.heading) * a, sw = lerp(prev.swing, st.swing, a), sp = abs(st.speed) + abs(st.turn) * 1.4;
    { const up = api.lift?.(x, z); gy += ((up ?? (world?.y ? world.y(x, z) : 0)) - gy) * (dt ? min(1, dt * (up != null ? 30 : 10)) : 1); } G.obj.position.set(x, gy - (st.low || 0), z); G.obj.rotation.set(0, h, 0); sitOn(G.obj, world, x, z, h);
    const n = min(4, Math.ceil(dt / 0.008)), k = dt / n, buzz = st.on ? 0.005 + st.load * 0.007 : 0, dig = bit.depth > 0 ? bit.spin * (0.005 + bit.load * 0.022) : 0, rough = min(1, sp / 6) * 0.012;
    const od = (st.left + st.right) * 0.5, rT = sin(od * 1.1) * rough + sin(t * 31) * dig * 0.5, tT = sin(od * 1.7 + 1) * rough * 0.8 - (bit.depth > 0 ? 0.012 + bit.load * 0.02 : 0);
    for (let i = 0; i < n; i++) { rockV += ((rT - rock) * 140 - rockV * 9) * k; rock += rockV * k; tiltV += ((tT - tilt) * 130 - tiltV * 9) * k; tilt += tiltV * k; }
    G.body.rotation.set(tilt, 0, -rock); bob = sin(t * 83) * buzz; G.body.position.set(sin(t * 61) * buzz * 0.6, bob, 0); G.house.rotation.y = sw;
    [st.left, st.right].forEach((d, i) => { const T = G.tracks[i], d0 = i ? lerp(prev.right, st.right, a) : lerp(prev.left, st.left, a); for (let j = 0; j < LUGS; j++) { const [lz, ly, an] = onLoop(j / LUGS * loopPath.len + d0); q.setFromEuler(ee.set(-an + PI, 0, 0)); T.setMatrixAt(j, m4.compose(p3.set(0, ly, lz), q, one)); } T.instanceMatrix.needsUpdate = true; });
    // the auger: where the pass wants it. Then the boom and the stick reach to hold it
    const wantD = bit.depth > 0 ? bit.depth : min(-0.35, bit.depth); shown += (wantD - shown) * ease(dt, wantD > shown ? 16 : 11); leanS += (leanSeen(bit.lean) - leanS) * ease(dt, 14); spin -= bit.spin * 11 * dt;
    const bx = lerp(bp.x, bit.x, a) - x, bz = lerp(bp.z, bit.z, a) - z, c = cos(h), s = sin(h), lx = bx * c - bz * s, lz = bx * s + bz * c, headY = BITLEN - shown, lean = -leanS * PI / 180, off = sin(lean) * -headY, cw = cos(sw), sn = sin(sw);
    let tx = lx + off * cw, tz = lz - off * sn, ty = headY + (dig ? sin(t * 47) * dig * 0.8 : bob); G.bit.rotation.y = spin;
    // while a piece is changed the end of the stick is down on the grass (low); then it comes up with the new one, the auger swinging down from lying flat
    const held = api.hold > 0; low += ((held ? 1 : 0) - low) * ease(dt, 7); if (low < 0.004) low = 0; if (low) ty = lerp(ty, 0.6, low); const flat = low ? acos(clamp((ty - 0.1) / BITLEN, 0.02, 1)) : 0;
    if (api.pounds) { pinned(dt, x, z, h, sw, held); tx = pin.x; ty = pin.y - HANG; tz = pin.z; } if (soft > 0 || held) { soft = held ? 1 : max(0, soft - dt * 3); slowPin.lerp(p3.set(tx, ty, tz), ease(dt, 8)); tx = lerp(tx, slowPin.x, soft); ty = lerp(ty, slowPin.y, soft); tz = lerp(tz, slowPin.z, soft); } else slowPin.set(tx, ty, tz);
    hangs.set(tx, ty, tz); turned.set((shown <= 0 ? sin(t * 2.1) * 0.014 : 0) + flat, sw, lean + (shown <= 0 ? clamp(-st.swingV * 0.06, -0.1, 0.1) : 0), 'YXZ'); if (!api.pounds && G.tool.parent === G.obj) { G.tool.position.copy(hangs); G.tool.rotation.copy(turned); }
    const hx = tx * cw - tz * sn - FOOT[0], hz = tx * sn + tz * cw - FOOT[2], D = max(1.5, hypot(hx, hz)), py = ty + HANG - FOOT[1], d = clamp(hypot(py, D), abs(L1 - L2) + 0.15, L1 + L2 - 0.05);
    const al = Math.atan2(py, D) + acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), ey = L1 * sin(al), ez = -L1 * cos(al), be = Math.atan2(py - ey, D + ez);
    G.arm.rotation.set(0, Math.atan2(-hx, -hz), 0); G.boom.rotation.x = al; G.stick.position.set(0, ey, ez); G.stick.rotation.x = be;
    const ca = cos(al), sa = sin(al), cb = cos(be), sb = sin(be);
    if (api.pounds && api.piece?.g.parent === G.obj) { const P = api.piece, dy = -sb * 1.25 - 0.823, dz = cb * 1.25 + 0.475; P.g.position.set(tx, ty + HANG, tz); P.g.quaternion.copy(pinQ); if (P.link) { P.link.visible = true; P.link.rotation.set(Math.atan2(dz, dy), 0, 0); P.link.scale.y = hypot(dy, dz) / 1.2; } }      // its two bars go from its second pin to the stick
    ram(G.rams[0], -0.8, -0.6, 0.15 * ca + 3.3 * sa, 0.15 * sa - 3.3 * ca, 2.3); ram(G.rams[1], 1.3 * ca + 3.9 * sa, 1.3 * sa - 3.9 * ca, ey + 0.25 * cb - 0.8 * sb, ez + 0.25 * sb + 0.8 * cb, 2.0);
  }
  const spot = (lx, lz) => { const s = sin(st.heading), c = cos(st.heading); return { x: st.x + lx * c + lz * s, z: st.z - lx * s + lz * c }; };
  const api = {
    /** Roll off the line by itself when a pass is finished with it. */
    clear(p) { const L = hypot(p.bx - p.ax, p.bz - p.az) || 1, k = (p.side || 1) < 0 ? -1 : 1; go = Math.atan2(k * (p.bz - p.az) / L, -k * (p.bx - p.ax) / L); goT = 3.4; api.aim = null; bit.spin = bit.load = bit.lean = 0; },
    /** Drive itself to a spot and face h. */
    send(nx, nz, h) { dest = { x: nx, z: nz, h }; destT = 0; }, get sent() { return !!dest; },
    fine: 1, /** As fine, for the turning by itself. */ fineT: 1, nudge: 0, mire: 1, surfaceAt: surface, lift: null, over: null, ride: null, jolt(k) { tiltV += k; rockV += k * (Math.random() - 0.5) * 2; st.speed *= 0.8; },
    /** What hangs on the stick, by the name both machines use: 'auger' or 'pounder' (tool is the picture of the auger). */ get wears() { return wears; }, get digs() { return wears === 'auger'; }, /** The post pounder is on. */ get pounds() { return wears === 'pounder'; }, /** How the camera looks at it (actors/machineview.js). */ get view() { return api.pounds ? 'mast' : 'ex'; },
    /** Put the other one on. slow: play/gear.js brings it over first. With the pounder on the house stands straight and the reach is fixed: looking round only looks round. */
    wear(k, slow = false) { wears = k; cup.reset(slow); api.cupWant = null; stillT = 0; goT = 0; dest = null; bit.depth = -0.6; bit.spin = bit.lean = bit.load = 0; if (k === 'pounder' && !slow) api.swingTo(0, POUND.ahead); },
    /** With the pounder on: where the post stands and how high the underside of the cup is over the ground there. null without it. */ get cup() { return api.pounds ? cup.at() : null; }, /** How high the cup should be, in feet; null: as it drives about. */ cupWant: null, /** The post under it (play/gear.js). */ cupOn: null, /** The picture of the pounder while it is on this machine (play/gear.js, play/poundview.js). */ piece: null, /** It sits on the end of a post. */ get cupSits() { return api.pounds && cup.sits; }, /** Seconds it still stands still because a piece is being changed (play/gear.js). */ hold: 0,
    /** Its pieces, for play/gear.js. obj: what a piece hangs on. */ gear: { auger: G.tool, obj: G.obj }, /** Where the piece has to lie for it: under the end of the stick. */ hook: () => (api.pounds ? spot(POUND.side, -POUND.ahead - POUND.off[2]) : { x: bit.x, z: bit.z }),
    /** Where a piece is that hangs on it right now, in the world: V its middle, Q its turn. */ grip(k, V, Q) { G.obj.updateWorldMatrix(true, false); G.obj.getWorldQuaternion(Q); V.copy(hangs); if (k === 'pounder') { V.y += HANG; Q.multiply(api.pounds ? pinQ : qs.setFromAxisAngle(UP, st.swing)); } else { V.y = max(0.6, V.y); Q.multiply(qs.setFromEuler(turned)); } G.obj.localToWorld(V); },
    /** Set every step while a post is set, driven or pulled: it does not drive, turn, swing or get pushed. Runs out by itself. */ get still() { return stillT > 0; }, set still(on) { stillT = on ? STILL : 0; },
    kind: 'ex', name: 'mini excavator', boom: true, obj: G.obj, body: G.body, state: st, bit, aim: null, solid, seat: G.seat, update, follow: led, draw, at: spot, pose: 'drive', tool: G.tool, reach: 5.2, gauge: EX.gauge, get shake() { return bob; },
    /** Which way the house faces, and so which way is "ahead" for whoever is in it. */
    face: () => st.heading + st.swing,
    /** The auger on the end of the stick, for whoever it swings into. */
    whip: () => (bit.depth > 0 || api.pounds ? null : { x: bit.x, z: bit.z, vx: wv.x, vz: wv.z }),
    /** Put the house and the stick somewhere, now. */
    swingTo(a, r = st.reach) { st.swing = want = a; st.swingV = 0; st.reach = reachWant = clamp(r, EX.rMin, EX.rMax); if (!(bit.depth > 0)) { follow(); bp.x = bit.x; bp.z = bit.z; } Object.assign(prev, st); },
    /** Off it: a front corner first, then the sides. */ offAt: () => [-1, 1].map((k) => ({ side: k, ...spot(k * 4.5, -3) })), doorsAt: () => [{ side: -1, ...spot(-4.5, 0.2) }, { side: 1, ...spot(4.5, 0.2) }, { side: 0, ...spot(0, 5.6) }], door() {},
    place(nx, nz, hd) { st.x = nx; st.z = nz; st.heading = hd ?? st.heading; st.speed = st.turn = st.swingV = 0; follow(); Object.assign(prev, st); bp.x = bit.x; bp.z = bit.z; if (world) { world.remove(solid); solid.x = nx; solid.z = nz; solid.rot = st.heading; world.add(solid); } draw(0); },
    dispose() { if (world) world.remove(solid); G.obj.removeFromParent(); },
  };
  const cup = makeCup(POUND, { spot, world, api });
  draw(0); return api;
}

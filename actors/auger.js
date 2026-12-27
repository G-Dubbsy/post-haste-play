// actors/auger.js — a stand-on mini track loader with an auger on the front.
//
//   const auger = makeAuger({ x, z, heading, world, surface });
//   auger.update(dt, input)  fixed step, input = null when nobody is on it.   auger.draw(dt, alpha)  once a frame.
// state: { x, z, heading, speed, turn, rate, load }
// bit:   { x, z, depth, spin, lean, load }   the passes own depth, spin, lean (degrees, + to the right) and load.
//   depth > 0 is feet in the ground; 0 or less is carried clear. While it is out of the ground x, z follow the machine
//   (REACH ft ahead); while it is in the ground they stay where the pass put them and the machine holds still.
// aim:   a heading to turn to, or null to steer by hand.
// path:  set through player.path; the machine keeps `side` ft to the right of the line and forward/back moves along it.
import { sitOn } from './slope.js';
import * as THREE from 'three';
import { Shape, at, ring } from './shape.js';
import { mats, blob } from './mats.js';
import { emit } from '../shared/bus.js';
import { leanSeen } from '../fence/look.js';

import { KNOCKED } from './collide.js';
const { sin, cos, abs, min, max, hypot, PI, exp } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, near = (v, to, s) => v < to ? min(to, v + s) : max(to, v - s), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(sin(a), cos(a)), ease = (dt, k) => 1 - exp(-dt * k);
export const REACH = 5.5;
const ORANGE = '#ef7a12', BLACK = '#1d1f20', STEEL = '#a7afb3', GREY = '#4a5054', BITLEN = 4.7, PIVOT = [1.02, 3.35, 1.0];

function buildBody() {
  const P = new Shape(), M = new Shape(), C = new Shape();
  P.slab([[-2.0, 1.15], [1.75, 1.0], [1.9, 1.7], [1.5, 3.0], [0.9, 3.35], [-1.7, 2.85], [-2.15, 2.4]], 1.75, 0, ORANGE, { bevel: 0.12, bs: 3 });   // hood
  P.slab([[-2.14, 1.5], [-2.0, 1.5], [-1.92, 2.5], [-2.12, 2.42]], 1.45, 0, BLACK, { bevel: 0.03 }); for (let i = 0; i < 5; i++) P.box(1.3, 0.06, 0.05, 0, 1.65 + i * 0.17, -2.19, '#3c4144', { r: 0 });
  for (const k of [-1, 1]) { P.box(0.03, 0.7, 1.5, k * 0.885, 2.2, -0.6, BLACK, { r: 0 }); for (let i = 0; i < 5; i++) P.box(0.05, 0.05, 1.4, k * 0.9, 1.95 + i * 0.13, -0.6, '#4a5054', { r: 0 }); P.box(0.03, 0.34, 0.9, k * 0.885, 2.55, 0.95, '#f7efe0', { r: 0 }); }
  // console, levers, rail to hold, platform
  P.slab([[1.15, 2.9], [1.75, 2.6], [1.95, 4.05], [1.45, 4.35]], 1.6, 0, BLACK, { bevel: 0.07 }); P.box(1.3, 0.06, 0.5, 0, 4.27, 1.66, '#33383b', { rx: 0.52 }); for (const x of [-0.45, -0.2, 0.45]) P.ball(0.05, x, 4.33, 1.62, x > 0 ? '#e2361c' : '#f2c414');
  M.bar([-0.98, 4.1, 1.75], [0.98, 4.1, 1.75], 0.05, '#2b2f31', 8); for (const k of [-1, 1]) M.bar([k * 0.98, 4.1, 1.75], [k * 0.9, 3.0, 1.6], 0.05, '#2b2f31', 8);
  C.box(1.9, 0.14, 1.35, 0, 0.72, 2.85, '#2a2d2f', { r: 0.03 }); for (let i = 0; i < 5; i++) C.box(1.7, 0.03, 0.05, 0, 0.805, 2.4 + i * 0.22, '#55595c', { r: 0 }); for (const k of [-1, 1]) C.box(0.12, 0.2, 1.4, k * 0.8, 0.95, 2.0, BLACK);
  M.bar([0.55, 3.0, 0.35], [0.55, 3.85, 0.35], 0.07, '#6b7276', 10); M.bar([0.55, 3.85, 0.35], [0.62, 4.0, 0.5], 0.07, '#6b7276', 10);                       // stack
  // towers the arms hang from
  for (const k of [-1, 1]) P.slab([[0.5, 2.4], [1.45, 2.2], [1.3, 3.5], [0.75, 3.55]], 0.16, k * PIVOT[0], GREY, { bevel: 0.03 });
  // track frames: idlers, rollers, driver
  for (const k of [-1, 1]) { const x = k * 1.34; C.box(0.36, 0.5, 3.0, x, 0.78, 0, '#33383a'); for (const z of [-1.25, -0.62, 0, 0.62, 1.25]) C.add(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 14), '#5a6165', at(x, 0.34, z, 0, 0, PI / 2)); for (const [z, y, r] of [[-1.75, 0.55, 0.42], [1.7, 0.62, 0.48]]) { C.add(new THREE.CylinderGeometry(r, r, 0.52, 18), '#4a5054', at(x, y, z, 0, 0, PI / 2)); C.add(new THREE.CylinderGeometry(0.16, 0.16, 0.66, 12), '#a7afb3', at(x, y, z, 0, 0, PI / 2)); } C.box(0.3, 0.12, 2.4, x, 1.3, 0.1, '#33383a'); }
  return [P, M, C];
}
// Track: one loop of rubber lugs, each lug an instance slid round the path
const LUGS = 40, WHEELS = [[-1.75, 0.55, 0.5], [1.7, 0.62, 0.56]];
const loopPath = (() => {                                                    // points round the outside: flat bottom, two ends, sloping top
  const [[z0, y0, r0], [z1, y1, r1]] = WHEELS, pts = []; for (let i = 0; i <= 12; i++) { const a = -PI / 2 - i / 12 * PI; pts.push([z0 + cos(a) * r0, y0 + sin(a) * r0]); } for (let i = 0; i <= 12; i++) { const a = PI / 2 - i / 12 * PI; pts.push([z1 + cos(a) * r1, y1 + sin(a) * r1]); } pts.push(pts[0]);
  const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, d, len: d[d.length - 1] };
})();
function onLoop(s) { const { pts, d, len } = loopPath; s = ((s % len) + len) % len; let i = 1; while (d[i] < s) i++; const t = (s - d[i - 1]) / (d[i] - d[i - 1] || 1), a = pts[i - 1], b = pts[i]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), Math.atan2(b[1] - a[1], b[0] - a[0])]; }

export function buildBit() {                                                        // hangs down from the drive head at the origin
  const S = new Shape(), H = new Shape(), L = BITLEN, r = 0.5, turns = 5.5, n = 110;
  S.bar([0, -0.2, 0], [0, -L + 0.25, 0], 0.085, '#8f989c', 10); S.bar([0, -L + 0.3, 0], [0, -L, 0], 0.1, '#c9b037', 8, null, 0.015);
  const top = -0.75, bot = -L + 0.28, pos = (i, k, dy) => { const a = i / n * turns * PI * 2, q = k ? r * min(1, 0.55 + (n - i) / 14) : 0.07; return [cos(a) * q, top + (bot - top) * i / n + dy, sin(a) * q]; }, v = [], tri = (a, b, c) => v.push(...a, ...b, ...c);
  for (let i = 0; i < n; i++) for (const [dy, up] of [[0.025, 1], [-0.025, 0]]) { const a = pos(i, 0, dy), b = pos(i, 1, dy), c = pos(i + 1, 1, dy), d = pos(i + 1, 0, dy); if (up) { tri(a, c, b); tri(a, d, c); } else { tri(a, b, c); tri(a, c, d); } }
  for (let i = 0; i < n; i++) { const a = pos(i, 1, 0.025), b = pos(i, 1, -0.025), c = pos(i + 1, 1, -0.025), d = pos(i + 1, 1, 0.025); tri(a, d, c); tri(a, c, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); S.add(g, (p) => hypot(p.x, p.z) > 0.3 ? '#c3cacd' : '#8d8372');
  for (const a of [0, PI]) S.box(0.3, 0.16, 0.09, cos(a) * 0.3, bot - 0.02, sin(a) * 0.3, '#c9b037', { ry: -a, r: 0.02 });
  H.add(new THREE.CylinderGeometry(0.3, 0.34, 0.8, 18), ORANGE, at(0, 0.25, 0)); H.add(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 14), BLACK, at(0, 0.78, 0)); H.add(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 14), STEEL, at(0, -0.22, 0)); H.bar([-1.0, 0.42, 0], [1.0, 0.42, 0], 0.09, GREY, 10);
  for (const k of [-1, 1]) H.slab([[-0.2, 0.1], [0.2, 0.1], [0.2, 0.7], [-0.2, 0.7]], 0.07, k * 0.36, GREY, { bevel: 0.02 }); H.bar([0.14, 0.85, 0.2], [0.3, 1.3, 0.9], 0.035, BLACK, 6); H.bar([-0.14, 0.85, 0.2], [-0.3, 1.3, 0.9], 0.035, BLACK, 6);
  return [S, H];
}
function buildArms() {                                                       // outer arms run ahead along -z from the pivot, the inner piece slides in them
  const O = new Shape(), I = new Shape(), K = new Shape();
  for (const k of [-1, 1]) { O.box(0.2, 0.42, 4.7, k * PIVOT[0], 0, -2.1, ORANGE, { r: 0.05 }); O.add(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 14), STEEL, at(k * PIVOT[0], 0, 0, 0, 0, PI / 2)); O.box(0.21, 0.12, 1.4, k * PIVOT[0], 0.0, -1.7, '#f7efe0', { r: 0 }); I.box(0.13, 0.3, 3.2, k * PIVOT[0], 0, -3.25, STEEL, { r: 0.03 }); I.slab([[-4.75, -0.16], [-4.6, 0.2], [-5.05, 0.2], [-5.1, -0.1]], 0.16, k * PIVOT[0], GREY, { bevel: 0.02 }); }
  O.bar([-PIVOT[0], 0, -3.6], [PIVOT[0], 0, -3.6], 0.12, GREY, 10); I.bar([-PIVOT[0], 0, -4.85], [PIVOT[0], 0, -4.85], 0.11, GREY, 10);
  K.add(new THREE.CylinderGeometry(0.11, 0.11, 1, 12), BLACK, at(0, 0.5, 0)); return [O, I, K];
}

function buildAuger() {
  const obj = new THREE.Group(), body = new THREE.Group(); obj.add(body); obj.rotation.order = 'YXZ';
  const [P, M, C] = buildBody(); body.add(P.mesh(mats.paint), M.mesh(mats.metal), C.mesh(mats.cloth));
  const lug = new Shape().box(0.74, 0.1, 0.27, 0, 0, 0, '#1a1b1c', { r: 0.03 }).box(0.66, 0.1, 0.1, 0, -0.08, 0, '#2a2c2d', { r: 0.02 }).geometry();
  const tracks = [-1, 1].map((k) => { const m = new THREE.InstancedMesh(lug, mats.cloth, LUGS); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.position.x = k * 1.34; body.add(m); return m; });
  const [O, I, K] = buildArms(), arms = new THREE.Group(), inner = I.mesh(mats.metal); arms.position.set(0, PIVOT[1], PIVOT[2]); arms.add(O.mesh(mats.paint), inner); body.add(arms);
  const rams = [-1, 1].map((k) => { const g = new THREE.Group(), tube = K.mesh(mats.paint), rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 10).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#dfe5e8', roughness: 0.2, metalness: 0.8 })); rod.castShadow = true; g.add(tube, rod); body.add(g); g.userData = { tube, rod, k }; return g; });
  const tool = new THREE.Group(), [S, H] = buildBit(), bit = S.mesh(mats.metal); tool.rotation.order = 'YXZ'; tool.add(H.mesh(mats.paint), bit); obj.add(tool);
  const soft = blob(5.2, 7.4, 0.6); obj.add(soft); const seat = new THREE.Object3D(); seat.position.set(0, 0.8, 2.82); body.add(seat);
  return { obj, body, tracks, arms, inner, rams, tool, bit, seat };
}

export function makeAuger({ x = 0, z = 0, heading = 0, world = null, surface = () => 'grass' } = {}) {
  const G = buildAuger(), st = { x, z, heading, speed: 0, turn: 0, rate: 0, load: 0, surface: 'grass', hit: 0, left: 0, right: 0, on: false, steer: 0, gas: 0, along: 0 }, prev = { ...st };
  const bit = { x: 0, z: 0, depth: -0.6, spin: 0, lean: 0, load: 0 }, solid = { x, z, hx: 1.75, hz: 2.6, rot: heading, top: 4.5, tag: 'auger' }; if (world) world.add(solid);
  let t = 0, spin = 0, shown = -0.6, leanS = 0, rock = 0, rockV = 0, tilt = 0, tiltV = 0, bob = 0; const bp = { x: 0, z: 0 };
  let go = 0, goT = 0, dest = null, destT = 0, gy = 0; const follow = () => { bit.x = st.x - sin(st.heading) * REACH; bit.z = st.z - cos(st.heading) * REACH; }; follow(); bp.x = bit.x; bp.z = bit.z;

  const past = (s) => s === solid || s.light || KNOCKED.test(s.tag || '') || !!api.over?.(s), touch = new Map(); let tock = 0;     // light things don't stop it, and leaning on something is one bump
  function update(dt, input, player = null) {
    Object.assign(prev, st); bp.x = bit.x; bp.z = bit.z; let alone = false;
    const r = !input && api.ride?.(); if (r) { st.x = r.x; st.z = r.z; st.heading = r.heading; st.speed = r.speed || 0; st.turn = 0; st.on = false; st.hit = 0; follow(); if (world && (st.x !== solid.x || st.z !== solid.z || st.heading !== solid.rot)) { world.remove(solid); solid.x = st.x; solid.z = st.z; solid.rot = st.heading; world.add(solid); } return; }      // chained down on the trailer: goes where it goes
    if (input) { goT = 0; dest = null; } else if (goT > 0) { goT -= dt; alone = true; const d = wrap(go - st.heading); input = { mx: goT < 3 ? clamp(-d * 2, -1, 1) : 0, my: goT > 0.4 && goT < 3 ? clamp(1.2 - abs(d), 0, 0.75) : 0 }; if (bit.depth > 0) bit.depth = max(0, bit.depth - 4.6 * dt); }   // nobody on it: it trundles clear
    else if (dest) {                                                          // somebody's bringing it round to the next side
      alone = true; destT += dt; const dx = dest.x - st.x, dz = dest.z - st.z, l = hypot(dx, dz), close = l < 1.3 || dest.there, w = close ? dest.h : Math.atan2(-dx, -dz), d = wrap(w - st.heading); if (close) dest.there = true;
      input = { mx: clamp(-d * 2, -1, 1), my: close ? 0 : clamp(1.15 - abs(d) * 1.2, 0, 1) * clamp(l / 5 + 0.2, 0, 0.85) }; if (close && abs(d) < 0.05) { dest = null; input = null; } else if (destT > 22) { api.place(dest.x, dest.z, dest.h); dest = null; input = null; }
    }
    const on = !!input, mx = on ? input.mx : 0, my = on ? input.my : 0, path = on && !alone ? player?.path : null, v0 = st.speed; st.on = on; st.hit = 0; st.surface = surface(st.x, st.z);
    const inGround = bit.depth > 0.05;
    if (path) {                                                               // along the string
      const L = hypot(path.bx - path.ax, path.bz - path.az) || 1, ux = (path.bx - path.ax) / L, uz = (path.bz - path.az) / L, rx = -uz, rz = ux, want = (path.auto ? 1 : my > 0 ? my : my * 0.6) * path.max;
      let s = (st.x - path.ax) * ux + (st.z - path.az) * uz, r = (st.x - path.ax) * rx + (st.z - path.az) * rz; st.speed = near(st.speed, want, dt * (path.max === 0 ? 40 : abs(want) < abs(st.speed) ? 26 : 14));
      const s1 = clamp(s + st.speed * dt, min(s, 0), max(s, L)); if (abs(s1 - s) < 1e-6 && abs(st.speed) > 0.1) st.speed = near(st.speed, 0, 60 * dt); s = s1; st.along = s;
      r += clamp((path.side - r) * min(1, dt * 4.5), -7 * dt, 7 * dt); st.x = path.ax + ux * s + rx * r; st.z = path.az + uz * s + rz * r;
      const h = api.aim ?? Math.atan2(-ux, -uz), d = wrap(h - st.heading); st.turn += (clamp(d * 7, -3, 3) - st.turn) * ease(dt, 16); st.heading += st.turn * dt;
    } else if (inGround) { st.speed = near(st.speed, 0, 50 * dt); st.turn = near(st.turn, 0, 12 * dt); }
    else {                                                                    // free: tracks pull against each other, turns on the spot
      const fine = alone ? 1 : api.fine, top = (on && input.run ? 13 : 9.5) * (1 - 0.35 * abs(mx)) * fine * (alone ? 1 : api.mire), want = my > 0 ? my * top : my * top * 0.75; st.speed = near(st.speed, want, dt * (abs(want) < abs(st.speed) || want * st.speed < 0 ? 26 : 17));
      const tw = api.aim != null ? clamp(wrap(api.aim - st.heading) * 6, -2.1, 2.1) : -mx * lerp(2.05, 1.35, min(1, abs(st.speed) / 10)) * (fine > 0 ? lerp(0.2, 1, fine) : 0) + (alone ? 0 : api.nudge); st.turn = near(st.turn, tw, dt * (abs(tw) < abs(st.turn) ? 15 : 9)); st.heading += st.turn * dt;
      st.x -= sin(st.heading) * st.speed * dt; st.z -= cos(st.heading) * st.speed * dt;
    }
    api.fine = 1; api.nudge = 0;                                              // a pass asks for these every step
    if (world) {
      tock += dt; if (touch.size > 12) touch.clear(); solid.off = true; if (!path && !inGround) for (const [o, r] of [[1.1, 1.8], [-1, 1.8], [-4.4, 0.8]]) { const cx = st.x + sin(st.heading) * o, cz = st.z + cos(st.heading) * o, h = world.slide(cx, cz, r, past); if (!h.hit) continue; const fresh = !(tock - (touch.get(h.hit) ?? -9) < 0.6); touch.set(h.hit, tock); st.x += h.x - cx; st.z += h.z - cz; const into = (sin(st.heading) * h.nx + cos(st.heading) * h.nz) * st.speed + (h.hit.vx || 0) * h.nx + (h.hit.vz || 0) * h.nz; if (into > 0) { if (into > 4 && fresh) { st.hit = into / 14; tiltV += 0.5; emit('bump', { who: 'auger', x: cx - h.nx * r, y: 1, z: cz - h.nz * r, q: min(1, into / 14), tag: h.hit.tag, v: into, nx: h.nx, nz: h.nz }); } st.speed *= 1 - min(1, into / max(0.01, abs(st.speed))) * 0.5; } if (o < -3) st.heading -= clamp((cos(st.heading) * h.nx - sin(st.heading) * h.nz) * 0.02, -0.03, 0.03); }
      solid.off = false; if (st.x !== solid.x || st.z !== solid.z || st.heading !== solid.rot) { world.remove(solid); solid.x = st.x; solid.z = st.z; solid.rot = st.heading; world.add(solid); }
    }
    if (!inGround) { if (path) { const k = min(1, dt * 14); bit.x += (st.x - sin(st.heading) * REACH - bit.x) * k; bit.z += (st.z - cos(st.heading) * REACH - bit.z) * k; } else follow(); if (bit.depth === 0) bit.depth = -0.6; }
    st.left += (st.speed + st.turn * 1.34) * -dt; st.right += (st.speed - st.turn * 1.34) * -dt; st.gas += (clamp(st.speed / 9, -1, 1) - st.gas) * ease(dt, 10); st.steer += (clamp(-st.turn / 1.6, -1, 1) - st.steer) * ease(dt, 10);
    const work = inGround ? 0.45 + bit.spin * 0.25 + bit.load * 0.3 : 0, rpm = on ? max(0.2 + abs(st.speed) / 13 * 0.4 + abs(st.turn) * 0.1, work) : 0; st.rate += (rpm - st.rate) * ease(dt, 6); st.load += ((inGround ? 0.4 + bit.load * 0.6 : 0.2 + abs(st.speed) / 13 * 0.4) - st.load) * ease(dt, 8);
    tiltV -= clamp((st.speed - v0) / dt, -40, 40) * 0.006 * dt * 60 * 0.12;
    if (on) emit('engine', { who: 'auger', rate: st.rate, load: st.load, speed: st.speed, x: st.x, y: 2, z: st.z });
  }

  /** Somebody else's computer has it: go where they say. b: the bit, { x, z, depth, spin, lean, load }. */
  function led(dt, x, z, h, v, on, b) {
    Object.assign(prev, st); bp.x = bit.x; bp.z = bit.z; st.turn = wrap(h - st.heading) / dt; st.x = x; st.z = z; st.heading = h; st.speed = v; st.on = on; st.hit = 0; Object.assign(bit, b); goT = 0; dest = null;
    if (world && (x !== solid.x || z !== solid.z || h !== solid.rot)) { world.remove(solid); solid.x = x; solid.z = z; solid.rot = h; world.add(solid); }
    st.left += (v + st.turn * 1.34) * -dt; st.right += (v - st.turn * 1.34) * -dt; st.gas += (clamp(v / 9, -1, 1) - st.gas) * ease(dt, 10); st.steer += (clamp(-st.turn / 1.6, -1, 1) - st.steer) * ease(dt, 10); const deep = bit.depth > 0.05, rpm = on ? max(0.2 + abs(v) / 13 * 0.4, deep ? 0.45 + bit.spin * 0.25 + bit.load * 0.3 : 0) : 0; st.rate += (rpm - st.rate) * ease(dt, 6); st.load += ((deep ? 0.4 + bit.load * 0.6 : 0.2 + abs(v) / 13 * 0.4) - st.load) * ease(dt, 8);
    if (on) emit('engine', { who: 'auger', rate: st.rate, load: st.load, speed: v, x, y: 2, z });
  }

  const dir = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), ex = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
  function draw(dt, a = 1) {
    t += dt; const x = lerp(prev.x, st.x, a), z = lerp(prev.z, st.z, a), h = prev.heading + wrap(st.heading - prev.heading) * a, sp = abs(st.speed) + abs(st.turn) * 1.4; let pitch = 0; { const L = api.lift, up = L?.(x, z), y = up ?? (world?.y ? world.y(x, z) : 0); gy += (y - gy) * (dt ? min(1, dt * (up != null ? 30 : 10)) : 1); if (up != null || L?.(x - sin(h) * 1.7, z - cos(h) * 1.7) != null) { const f = L(x - sin(h) * 1.7, z - cos(h) * 1.7) ?? 0, b = L(x + sin(h) * 1.7, z + cos(h) * 1.7) ?? 0; pitch = Math.atan2(f - b, 3.4); } } G.obj.position.set(x, gy - (st.low || 0), z); G.obj.rotation.set(pitch, h, 0); if (api.lift?.(x, z) == null) sitOn(G.obj, world, x, z, h, 1.7, 1.3);      // on the deck or the ramps: their height and slope
    // engine buzz, lurch on the throttle, and the drill working back through the frame
    const n = min(4, Math.ceil(dt / 0.008)), k = dt / n, buzz = st.on ? 0.006 + st.load * 0.008 : 0, dig = bit.depth > 0 ? bit.spin * (0.006 + bit.load * 0.03) : 0, rough = min(1, sp / 8) * 0.016;
    const od = (st.left + st.right) * 0.5, rT = sin(od * 1.1) * rough + sin(t * 31) * dig * 0.5 + bit.lean * 0.0022 * (bit.depth > 0 ? 1 : 0), tT = sin(od * 1.7 + 1) * rough * 0.8 - (bit.depth > 0 ? 0.02 + bit.load * 0.035 : 0);
    for (let i = 0; i < n; i++) { rockV += ((rT - rock) * 160 - rockV * 10) * k; rock += rockV * k; tiltV += ((tT - tilt) * 150 - tiltV * 10) * k; tilt += tiltV * k; }
    G.body.rotation.set(tilt, 0, -rock); bob = sin(t * 83) * buzz; G.body.position.set(sin(t * 61) * buzz * 0.6, bob, 0);
    [st.left, st.right].forEach((d, i) => { const T = G.tracks[i], d0 = i ? lerp(prev.right, st.right, a) : lerp(prev.left, st.left, a); for (let j = 0; j < LUGS; j++) { const [lz, ly, an] = onLoop(j / LUGS * loopPath.len + d0); q.setFromEuler(ex.set(-an + PI, 0, 0)); T.setMatrixAt(j, m4.compose(p3.set(0, ly, lz), q, one)); } T.instanceMatrix.needsUpdate = true; });
    // the bit: where the pass wants it, then the arms reach to suit
    const want = bit.depth > 0 ? bit.depth : min(-0.35, bit.depth); shown += (want - shown) * ease(dt, want > shown ? 16 : 11); leanS += (leanSeen(bit.lean) - leanS) * ease(dt, 14); spin -= bit.spin * 11 * dt;
    const bx = lerp(bp.x, bit.x, a) - x, bz = lerp(bp.z, bit.z, a) - z, c = cos(h), s = sin(h), lx = bx * c - bz * s, lz = bx * s + bz * c, headY = BITLEN - shown, lean = -leanS * PI / 180;
    G.tool.position.set(lx + sin(lean) * -headY * 1, headY + (dig ? sin(t * 47) * dig * 0.8 : bob), lz); G.tool.rotation.set(shown <= 0 ? sin(t * 2.3) * 0.012 + clamp(-st.gas * 0.05, -0.05, 0.05) : 0, 0, lean); G.bit.rotation.y = spin;
    dir.set(0, headY + 0.42 - PIVOT[1], lz - PIVOT[2]); const len = hypot(dir.y, dir.z), an = Math.atan2(dir.y, -dir.z); G.arms.rotation.set(an, clamp(-lx / len, -0.16, 0.16), 0, 'YXZ'); G.inner.position.z = -(len - 4.85);
    for (const r of G.rams) { const { tube, rod, k: side } = r.userData, A = [side * 0.88, 1.75, 0.2], B2 = [side * 0.9, PIVOT[1] + sin(an) * 2.1 - cos(an) * 0.16, PIVOT[2] - cos(an) * 2.1]; dir.set(B2[0] - A[0], B2[1] - A[1], B2[2] - A[2]); const l = dir.length(); r.position.set(...A); r.quaternion.setFromUnitVectors(UP, dir.normalize()); tube.scale.y = 1.15; rod.scale.y = l; }
  }
  const spot = (lx, lz) => { const s = sin(st.heading), c = cos(st.heading); return { x: st.x + lx * c + lz * s, z: st.z - lx * s + lz * c }; };
  const api = {
    /** Roll off the line by itself when a pass is finished with it. */
    clear(p) { const L = hypot(p.bx - p.ax, p.bz - p.az) || 1, k = (p.side || 1) < 0 ? -1 : 1; go = Math.atan2(k * (p.bz - p.az) / L, -k * (p.bx - p.ax) / L); goT = 3.4; api.aim = null; bit.spin = bit.load = bit.lean = 0; },
    /** Drive itself to a spot and face h. */
    send(x, z, h) { dest = { x, z, h }; destT = 0; }, get sent() { return !!dest; },
    /** fine: 0..1 of full throttle, for lining up. nudge: a little turn of its own. */
    fine: 1, nudge: 0, /** Soft ground (play/bog.js): 1 as always, near 0 bogged down. */ mire: 1, surfaceAt: surface, /** lift(x, z): a deck under it, or null. over(solid): drive over this one. ride(): pinned, { x, z, heading, speed } or null. */ lift: null, over: null, ride: null, jolt(k) { tiltV += k; rockV += k * (Math.random() - 0.5) * 2; st.speed *= 0.8; },
    kind: 'auger', digs: true, obj: G.obj, body: G.body, state: st, bit, aim: null, solid, seat: G.seat, update, follow: led, draw, at: spot, pose: 'operate', reach: 3.6, REACH, get shake() { return bob; },
    doorsAt: () => [{ side: 0, ...spot(0, 4.6) }, { side: -1, ...spot(-3.3, 2.6) }, { side: 1, ...spot(3.3, 2.6) }], door() {},
    place(nx, nz, hd) { st.x = nx; st.z = nz; st.heading = hd ?? st.heading; st.speed = st.turn = 0; Object.assign(prev, st); follow(); if (world) { world.remove(solid); solid.x = nx; solid.z = nz; solid.rot = st.heading; world.add(solid); } draw(0); },
    dispose() { if (world) world.remove(solid); G.obj.removeFromParent(); },
  };
  draw(0); return api;
}

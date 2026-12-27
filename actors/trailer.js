// actors/trailer.js — the equipment trailer behind the truck: low deck, tandem axles, two fold-down ramps.
//
//   const trailer = makeTrailer({ truck, world, surface, id });      id: which one (actors/trailers.js). trailer.id, trailer.spec, trailer.become(id) as on the truck
//   trailer.hold              what rides on the deck hangs in here, on the first trailer's measures (deck at DECK_Y); trailer.spot(lx, lz) and trailer.deckY say where that is
//   scene.add(trailer.obj);
//   trailer.step(dt)          fixed step, straight after the truck's own: follows the hitch for real
//   trailer.draw(dt, alpha)   once per drawn frame
// state: { x, z, heading, speed, angle, ramps }   x, z is the middle of the two axles. angle: truck heading minus ours.
// Drawn from models/trailer.glb (actors/bodywork.js) when shared/models.js has it, else by the code below. trailer.wear as on the truck.
// It cuts corners and backs up the wrong way until you learn it. Jackknife stops at about 70 degrees with a clunk.
// lift(x, z): the deck or ramp height there, or null when that spot is not on it. local(x, z) / world(lx, lz) convert.
import * as THREE from 'three';
import { Shape } from './shape.js';
import { mats, blob } from './mats.js';
import { meshRoll } from './props.js';
import { emit, on } from '../shared/bus.js';
import { makeWear } from './wear.js';
import { trailerModel } from './bodywork.js';
import { trailerOf } from './trailers.js';

const { sin, cos, abs, min, max, PI, atan2, sign, exp } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => atan2(sin(a), cos(a));
export const DECK_Y = 2.0; const TONGUE = 12.6, FRONT = -8.6, BACK = 7.4, HALF = 3.25, RAMP = 5.5;      // the first one, as it is drawn in code
const HITCH = 10.85, WR = 1.12, AXLES = [-1.45, 1.45], WX = 3.62;
const FRAME = '#26292b', RUST = '#6e4529', WOOD = ['#8a6a48', '#7c5e3f', '#937255', '#6f5338'], PLATE = '#a7aeb1', AMBER = '#e88a1d';

function buildBody() {
  const P = new Shape(), M = new Shape(), C = new Shape();
  // deck: planks across a steel frame, worn and patched
  for (let i = 0, z = FRONT; z < BACK - 0.01; i++, z += 0.8) C.box(2 * HALF - 0.1, 0.16, 0.76, 0, DECK_Y - 0.08, z + 0.4, WOOD[(i * 7 + (i >> 1)) % 4], { r: 0.02 });
  for (const k of [-1, 1]) { P.box(0.32, 0.5, BACK - FRONT, k * (HALF + 0.02), DECK_Y - 0.3, (FRONT + BACK) / 2, FRAME, { r: 0.03 }); for (let z = FRONT + 0.9; z < BACK; z += 2.3) { P.box(0.36, 0.42, 0.3, k * (HALF + 0.2), DECK_Y - 0.1, z, FRAME, { r: 0.02 }); C.box(0.2, 0.06, 0.22, k * (HALF + 0.2), DECK_Y + 0.12, z, '#141516', { r: 0 }); } }   // rails and stake pockets
  for (let z = FRONT + 0.4; z < BACK; z += 2.6) P.box(2 * HALF, 0.3, 0.22, 0, DECK_Y - 0.4, z, FRAME, { r: 0.02 });   // cross members under the boards
  P.box(2 * HALF + 0.3, 0.42, 0.3, 0, DECK_Y - 0.25, BACK - 0.1, FRAME, { r: 0.03 });
  for (const [x, z, w] of [[-2.1, -4.2, 0.9], [1.6, 3.1, 0.7], [2.9, -7.4, 0.5], [-3.2, 5.6, 0.6]]) C.box(w, 0.03, w * 0.6, x, DECK_Y + 0.01, z, RUST, { r: 0 });     // rust and oil, it has had a life
  // fenders over the wheels, diamond plate
  for (const k of [-1, 1]) {
    const s = new THREE.Shape(); s.moveTo(-3.2, 0); s.quadraticCurveTo(-3.1, 1.5, -1.6, 1.6); s.lineTo(1.6, 1.6); s.quadraticCurveTo(3.1, 1.5, 3.2, 0); s.lineTo(2.95, 0); s.quadraticCurveTo(2.85, 1.3, 1.55, 1.38); s.lineTo(-1.55, 1.38); s.quadraticCurveTo(-2.85, 1.3, -2.95, 0); s.closePath();
    M.slab(s, 1.15, k * WX, PLATE, { bevel: 0.03 }); M.box(1.2, 0.05, 3.2, k * WX, DECK_Y + 0.96, 0, '#bfc5c8', { r: 0 });
    for (const z of [-2.9, 2.9]) C.box(0.1, 0.2, 0.3, k * (WX + 0.58), DECK_Y + 0.42, z, AMBER, { r: 0.02 });                 // side markers
  }
  // headboard with the rolls and the gate against it
  for (const k of [-1, -0.33, 0.33, 1]) P.bar([k * (HALF - 0.1), DECK_Y, FRONT + 0.12], [k * (HALF - 0.1), DECK_Y + 4.1, FRONT + 0.12], 0.09, FRAME, 8);
  for (const y of [1.6, 3, 4.1]) P.bar([-HALF + 0.1, DECK_Y + y, FRONT + 0.12], [HALF - 0.1, DECK_Y + y, FRONT + 0.12], 0.08, FRAME, 8);
  for (let x = -HALF + 0.5; x < HALF; x += 0.55) M.bar([x, DECK_Y + 1.6, FRONT + 0.12], [x, DECK_Y + 3, FRONT + 0.12], 0.025, '#6f777b', 4);
  // tongue: an A-frame to the coupler, the jack, chains, the spare
  for (const k of [-1, 1]) P.bar([k * (HALF - 0.2), DECK_Y - 0.35, FRONT + 0.2], [k * 0.2, 1.75, -TONGUE + 0.8], 0.17, FRAME, 8);
  P.bar([0, 1.75, -TONGUE + 0.8], [0, 1.75, FRONT], 0.14, FRAME, 8); P.box(0.55, 0.45, 1.2, 0, 1.78, -TONGUE + 0.4, FRAME, { r: 0.08 }); M.ball(0.24, 0, 1.68, -TONGUE + 0.06, '#7d8589'); M.box(0.12, 0.3, 0.5, 0, 2.08, -TONGUE + 0.55, '#c23a1c', { r: 0.03 });
  M.bar([0.55, 0.2, -TONGUE + 2.6], [0.55, 2.7, -TONGUE + 2.6], 0.13, '#3b3f42', 8); M.bar([0.55, 2.7, -TONGUE + 2.6], [0.95, 2.95, -TONGUE + 2.6], 0.05, '#3b3f42', 6); M.box(0.5, 0.08, 0.5, 0.55, 0.1, -TONGUE + 2.6, '#3b3f42', { r: 0.02 }); M.bar([0.24, 1.8, -TONGUE + 2.6], [0.55, 1.8, -TONGUE + 2.6], 0.08, FRAME, 6);
  for (const k of [-1, 1]) for (let i = 0; i < 7; i++) { const t = i / 6, x = lerp(k * 0.26, k * 0.12, t), z = lerp(-TONGUE + 1.5, -TONGUE - 0.15, t), y = 1.55 - sin(t * PI) * 0.6; M.ball(0.075, x, y, z, '#9aa0a3', { scale: [1, 0.7, 1.6] }); }
  const tire = (x, y, z, r, w) => { C.add(new THREE.CylinderGeometry(r, r, w, 22), '#151617', new THREE.Matrix4().makeRotationZ(PI / 2).setPosition(x, y, z)); M.add(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.04, 16), '#c9cdcf', new THREE.Matrix4().makeRotationZ(PI / 2).setPosition(x, y, z)); };
  tire(0, DECK_Y + 0.18, FRONT - 1.4, WR, 0.7); C.box(0.25, 0.25, 0.25, 0, DECK_Y + 0.18, FRONT - 0.95, FRAME, { r: 0.03 });       // the spare, flat on the tongue
  // springs and axles
  for (const z of AXLES) { C.bar([-WX + 0.3, WR, z], [WX - 0.3, WR, z], 0.13, '#1d1f20', 8); for (const k of [-1, 1]) C.box(0.22, 0.18, 2.4, k * (HALF - 0.3), WR + 0.35, z, '#33383a', { r: 0.04 }); }
  // tail lights, plate
  for (const k of [-1, 1]) C.box(0.5, 0.28, 0.12, k * (HALF - 0.1), DECK_Y - 0.25, BACK + 0.1, '#5a0d08', { r: 0.03 });
  P.box(1.0, 0.5, 0.04, -1.9, DECK_Y - 0.75, BACK + 0.05, '#f1f0e6', { r: 0.02 }); P.box(0.8, 0.16, 0.02, -1.9, DECK_Y - 0.75, BACK + 0.08, '#2a3a5a', { r: 0 });
  return [P, M, C];
}
function buildRamp() {                                                      // hinged at the origin, runs along +z when down
  const S = new Shape(); for (const k of [-1, 1]) S.box(0.12, 0.3, RAMP, k * 0.66, -0.1, RAMP / 2, FRAME, { r: 0.02 });
  for (let z = 0.25; z < RAMP; z += 0.42) S.box(1.3, 0.08, 0.14, 0, 0.02, z, '#7d8589', { r: 0.02 }); S.box(1.4, 0.12, 0.3, 0, -0.05, RAMP - 0.1, '#5d6468', { r: 0.03 }); return S;
}
function buildWheel() { const S = new Shape(); S.add(new THREE.CylinderGeometry(WR, WR, 0.72, 24), '#161718', new THREE.Matrix4().makeRotationZ(PI / 2)); S.add(new THREE.CylinderGeometry(WR * 0.58, WR * 0.58, 0.76, 18), '#bfc4c6', new THREE.Matrix4().makeRotationZ(PI / 2)); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; S.ball(0.06, 0.39, cos(a) * 0.3, sin(a) * 0.3, '#6f777b'); } return S.geometry(); }

/** The code-drawn one: used when the model file is not there. */
function drawn() {
  const body = new THREE.Group(), [P, M, C] = buildBody(); body.add(P.mesh(mats.paint), M.mesh(mats.metal), C.mesh(mats.cloth));
  const rg = buildRamp(), ramps = [-1, 1].map((k) => { const g = new THREE.Group(); g.position.set(k * 1.34, DECK_Y, BACK + 0.12); g.add(rg.mesh(mats.paint)); g.rotation.x = -PI / 2; body.add(g); return g; });
  const wg = buildWheel(), wheels = []; for (const z of AXLES) for (const k of [-1, 1]) { const m = new THREE.Mesh(wg, mats.cloth); m.castShadow = m.receiveShadow = true; m.position.set(k * WX, WR, z); body.add(m); wheels.push(m); }
  const tail = new THREE.MeshLambertMaterial({ color: '#c9160c', emissive: '#c9160c', emissiveIntensity: 0.1 }); for (const k of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 0.06), tail); l.position.set(k * (HALF - 0.1), DECK_Y - 0.25, BACK + 0.18); body.add(l); }
  return { body, ramps, wheels, tail };
}

export function makeTrailer({ truck, world = null, surface = () => 'road', id = 'crew' } = {}) {
  // the shell stays, whatever trailer it is, with what rides on it in hold; the model goes in and out
  const obj = new THREE.Group(), body = new THREE.Group(), hold = new THREE.Group(), built = new Map(), kept = {}, wear = makeWear('trailer'); body.add(hold); obj.add(body); obj.rotation.order = body.rotation.order = 'YXZ'; let P = null, G = null, JACK = 1;
  function dressAs(to) {
    if (G) { G.body.removeFromParent(); G.under.removeFromParent(); } P = trailerOf(to); JACK = P.jack * PI / 180;
    if (!built.has(P.id)) { const g = trailerModel(P) || drawn(); g.under = blob(...P.blob, 0.55); g.under.position.z = (P.front + P.back) / 2; built.set(P.id, g); }
    G = built.get(P.id); body.add(G.body); obj.add(G.under); hold.position.set(0, P.deck - DECK_Y, P.shift);
  }
  dressAs(id);
  // what rides on it: rolls standing at the front, the gate on the headboard (load() says how many)
  const rolls = [], gate = new THREE.Group(); for (let i = 0; i < 6; i++) { const S = new Shape(); meshRoll(S, 0, 0, 0, 0.62, 5, '#b3bcc0', 'y'); const m = S.mesh(mats.cloth); m.position.set(-2.4 + (i % 4) * 1.32, DECK_Y + 2.5, FRONT + 1.0 + Math.floor(i / 4) * 1.35); m.visible = false; hold.add(m); rolls.push(m); }
  { const S = new Shape(); for (const [a, b] of [[[-2, 0, 0], [2, 0, 0]], [[-2, 4, 0], [2, 4, 0]], [[-2, 0, 0], [-2, 4, 0]], [[2, 0, 0], [2, 4, 0]], [[0, 0, 0], [0, 4, 0]]]) S.bar(a, b, 0.09, '#b9c0c4', 8); for (let x = -1.9; x < 2; x += 0.3) S.bar([x, 0.05, 0], [x, 3.95, 0], 0.012, '#9aa4a9', 3); gate.add(S.mesh(mats.metal)); gate.position.set(0, DECK_Y + 0.05, FRONT + 0.4); gate.rotation.x = -0.18; gate.visible = false; hold.add(gate); }

  const st = { x: 0, z: 0, heading: 0, speed: 0, angle: 0, ramps: 0, on: false }, prev = { x: 0, z: 0, heading: 0 };
  const parts = [{ tag: 'trailer', tow: true }, { hx: 0.9, hz: 1.6, top: 2.5, tag: 'trailer', tow: true }], sizes = () => { Object.assign(parts[0], { hx: P.wide, hz: (P.back - P.front) / 2 + 0.1, lz: (P.front + P.back) / 2, top: P.deck + 2 }); parts[1].lz = -P.tongue + 1.7; }; sizes();
  const solid = parts[0]; let hitchP = null, clunk = 0, rampWant = 0, rampV = 0, rampA = -PI / 2, sway = 0, swayV = 0, shake = 0, t = 0, bang = 0;
  const hitch = () => truck.at(0, truck.spec?.ball ?? HITCH);
  const world2 = (lx, lz) => { const s = sin(st.heading), c = cos(st.heading); return { x: st.x + lx * c + lz * s, z: st.z - lx * s + lz * c }; };
  const local = (x, z) => { const dx = x - st.x, dz = z - st.z, s = sin(st.heading), c = cos(st.heading); return { lx: dx * c - dz * s, lz: dx * s + dz * c }; };
  function sit(anyway = false) { if (!anyway && parts[0].at === st.x + st.z * 7 + st.heading * 13) return; parts[0].at = st.x + st.z * 7 + st.heading * 13; for (const p of parts) { const w = world2(0, p.lz); if (world) world.remove(p); p.x = w.x; p.z = w.z; p.rot = st.heading; if (world) world.add(p); } }
  /** Straight behind the truck, wherever it is now. */
  function hookUp() { const h = hitch(), s = sin(truck.state.heading), c = cos(truck.state.heading); st.heading = prev.heading = truck.state.heading; st.x = prev.x = h.x + s * P.tongue; st.z = prev.z = h.z + c * P.tongue; hitchP = h; st.angle = 0; sit(); }
  /** The other player has the truck: stand the way it stands on his screen. */
  function aim(h) { const d = wrap(h - st.heading), k = abs(d) > 0.5 ? 1 : 0.25, p = hitch(); if (abs(d) < 0.002) return; st.heading = wrap(st.heading + d * k); st.x = p.x + sin(st.heading) * P.tongue; st.z = p.z + cos(st.heading) * P.tongue; st.angle = wrap(truck.state.heading - st.heading); if (k === 1) { prev.x = st.x; prev.z = st.z; prev.heading = st.heading; } hitchP = p; sit(); }
  const past = (s) => s.tow || s === truck.solid || s.light || s.tag === 'yardleaf' || s.tag === 'auger' || (s.tag === 'loader' || s.tag === 'ex') && api.lift(s.x, s.z) != null;      // its own load
  const deaf = on('bump', (d) => { const mine = d.who === 'trailer'; if (!mine && (d.tag !== 'trailer' || d.who === 'truck')) return; let { lx, lz } = d; if (!mine || lx === undefined) ({ lx, lz } = local(d.x, d.z)); wear.hit(lx, lz, d.v * (mine ? 0.8 : 1.7), d.tag); });      // dents: actors/wear.js
  function step(dt) {
    wear.tick(dt); for (const k of [-P.wx, P.wx]) { const p = world2(k, 0); wear.roll(st.speed * dt / 2, surface(p.x, p.z)); }      // what is under each side, as the ruts have it
    prev.x = st.x; prev.z = st.z; prev.heading = st.heading; t += dt; clunk -= dt; bang -= dt;
    const h = hitch(); if (!hitchP) hitchP = h; const dx = h.x - hitchP.x, dz = h.z - hitchP.z; hitchP = h;
    // the axles only roll along the way the trailer points: that is all a trailer is
    const ux = -sin(st.heading), uz = -cos(st.heading), go = dx * ux + dz * uz; let ax = st.x + ux * go, az = st.z + uz * go;
    let hd = atan2(-(h.x - ax), -(h.z - az)); const rel = wrap(truck.state.heading - hd);
    if (abs(rel) > JACK) { hd = truck.state.heading - sign(rel) * JACK; if (clunk <= 0) { clunk = 0.8; emit('clang', { who: 'trailer', what: 'hitch', x: h.x, y: 2, z: h.z, q: 0.8 }); truck.state.speed *= 0.35; } }   // jackknife: a clunk, never a break
    st.heading = hd; st.x = h.x + sin(hd) * P.tongue; st.z = h.z + cos(hd) * P.tongue; st.angle = wrap(truck.state.heading - hd); st.speed = truck.state.speed * cos(st.angle); st.on = truck.state.on; truck.state.tow = st.angle; truck.state.knife = JACK; truck.state.drag = P.weight;
    if (world) {                                                              // what it hits gives the truck a tug
      for (const o of [P.front + 1.6, (P.front + P.back) / 2 - 0.9, P.back - 2.9]) { const p = world2(0, o), r = world.slide(p.x, p.z, P.half + 0.6, past); if (!r.hit) continue; const into = abs(st.speed); if (into > 3 && bang <= 0 && !r.hit.tow) { bang = 0.6; truck.state.speed *= 0.4; truck.state.x += (r.x - p.x) * 0.5; truck.state.z += (r.z - p.z) * 0.5; emit('bump', { who: 'trailer', x: p.x, y: 2, z: p.z, q: min(1, into / 30), tag: r.hit.tag, v: into, nx: r.nx, nz: r.nz, lx: (P.half + 0.6) * (r.nz * sin(st.heading) - r.nx * cos(st.heading)), lz: o - (P.half + 0.6) * (r.nx * sin(st.heading) + r.nz * cos(st.heading)) }); } break; }
      sit();
    }
    rampA = clamp(rampA + rampV * dt, -PI / 2, P.down); const want = rampWant ? P.down : -PI / 2; rampV += ((want - rampA) * 40 - rampV * 5) * dt * (rampWant ? 1.6 : 1); if (rampA >= P.down && rampV > 0) { if (rampV > 2) { emit('clang', { who: 'trailer', what: 'ramp', x: world2(0, P.end).x, y: 0.3, z: world2(0, P.end).z, q: 1 }); emit('thud', { x: world2(0, P.end).x, y: 0.2, z: world2(0, P.end).z, q: 0.9 }); } rampV = -rampV * 0.25; }
    st.ramps = (rampA + PI / 2) / (P.down + PI / 2);
    const fast = abs(st.speed) > P.from ? (abs(st.speed) - P.from) / 26 * P.sway : 0, ground = surface(st.x, st.z); shake += (abs(st.speed) * dt * (ground === 'road' || ground === 'concrete' ? 0.05 : 1) * P.rattle - shake * dt * 9); swayV += (-sway * 30 - swayV * 2.2 + sin(t * 2.7) * fast * 2.4) * dt; sway += swayV * dt;
  }
  let gy = 0, odo = 0, tilt = 0, side = 0; const FLAT = () => 0, hill = () => world?.hill || FLAT;
  function draw(dt, a = 1) {
    const x = lerp(prev.x, st.x, a), z = lerp(prev.z, st.z, a), hd = prev.heading + wrap(st.heading - prev.heading) * a, y = world?.y ? world.y(x, z) : 0; gy += (y - gy) * (dt ? min(1, dt * 12) : 1);
    { const H = hill(), s = sin(hd), c = cos(hd), T = P.tongue, k = dt ? min(1, dt * 12) : 1, u = H(x - s * T, z - c * T) - H(x + s * 4, z + c * 4), o = H(x + c * 3, z - s * 3) - H(x - c * 3, z + s * 3); tilt += (Math.atan2(u, T + 4) - tilt) * k; side += (Math.atan2(o, 6) - side) * k; if (!u && !o && abs(tilt) + abs(side) < 1e-4) tilt = side = 0; }
    obj.position.set(x, gy, z); obj.rotation.set(tilt, hd + sway * 0.04, side); body.rotation.set(sin(t * 17) * shake * 0.006, 0, sway * 0.02 + sin(t * 11.3) * shake * 0.008 + sin(t * 23) * (truck.state.on ? 0.0015 : 0));
    odo += st.speed * dt; for (const w of G.wheels) w.rotation.x = (w.userData.way || -1) * odo / P.r; for (const r of G.ramps) r.rotation.x = rampA;
    G.tail.emissiveIntensity = truck.state.on ? (truck.state.brake ? 3.2 : 0.5) : 0.1; G.show?.(wear);
  }
  const api = {
    get wear() { return wear.state; }, set wear(v) { wear.set(v); }, wearing: wear, wash: () => wear.wash(), repair: () => wear.repair(),
    get id() { return P.id; }, get spec() { return P; }, hold,
    /** Another one on the hook, straight behind the truck. False when it is that one already. */
    become(to) { if (trailerOf(to) === P) return false; kept[P.id] = wear.state; dressAs(to); wear.set(kept[P.id] || {}); sizes(); hookUp(); sit(true); draw(0); return true; },
    /** Where something riding at lx, lz on the first trailer's measures is on this one, and how high the boards are. */
    spot: (lx, lz) => world2(lx, lz + P.shift), get deckY() { return P.deck; },
    kind: 'trailer', obj, body, state: st, solid, parts, step, draw, update() {}, hookUp, aim, local, at: world2,
    /** The deck or ramp height here, or null when this spot is not on the trailer. */
    /** The ground line the trailer stands on, at that spot: what the deck's height is counted from on a hill. */ floor(x, z) { const { lx, lz } = local(x, z); return gy - Math.tan(tilt) * lz + Math.tan(side) * lx; },
    lift(x, z) { const { lx, lz } = local(x, z); if (abs(lx) < P.half + 0.25 && lz > P.front - 0.2 && lz < P.back + 0.15) return P.deck; if (st.ramps > 0.97 && abs(lx) < P.rampX && lz >= P.back && lz < P.end + 0.4) return max(0, P.deck * (1 - (lz - P.back) / (P.end - P.back))); return null; },
    /** Down for the machine, up to drive. */
    ramps(down) { rampWant = down ? 1 : 0; if (down) rampV = max(rampV, 1.5); }, get rampsDown() { return st.ramps > 0.97; }, get rampsUp() { return st.ramps < 0.03; },
    /** Where you stand to work the ramps: just behind the middle. */
    rear() { return world2(0, P.back + 3.2); },
    /** How many rolls stand at the front and whether the gate is on. */
    load({ rolls: n = 0, gate: g = 0 } = {}) { if (api.kitLoad) n = g = 0; rolls.forEach((m, i) => { m.visible = i < n; }); gate.visible = g > 0; },
    get deckFront() { return P.front; }, get deckBack() { return P.back; }, get tongue() { return P.tongue; },
    dispose() { deaf(); if (world) for (const p of parts) world.remove(p); obj.removeFromParent(); },
  };
  hookUp(); draw(0); return api;
}

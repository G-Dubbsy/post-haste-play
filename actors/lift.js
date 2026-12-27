// actors/lift.js — a small scissor lift: he drives it to a tall fence and works from its platform.
//
//   const lift = makeLift({ x, z, heading, world, surface });
//   lift.update(dt, input, his state)  fixed step, input = null when nobody drives it.   lift.draw(dt, alpha)  once a frame.
// W S A D drive it. R goes up one height, Q goes down one (input.choose). On a controller the buttons that stand for R and Q (play/keys.js: LB and X) and RB or the d-pad; on a touch screen jump is up and the second button is down.
// state: { x, z, heading, speed, turn, up, stop, settling, gone }
//   up    how high the platform's floor is, in feet: 0 when it is down (it really stands LIFT.deck over the grass then), 11 and 19 at the stops.   floor  the same, with the deck in it
//   stop  the height it is at or on its way to: 0, 1, 2.   lift.moving  true on the way
// lift.tall: how many heights the fence has (fence.tall), so how many stops there are. 1: it only stays down.
// lift.hold: seconds it stands still whatever the keys say (for the work from it).
// NOBODY EVER FALLS OFF IT. Driven too fast, steered too hard, bumped or on soft ground while it is up, it wobbles, says something, and goes down by itself. He holds the rail.
// He gets on over the back, walks to the controls in front, and walks back to get off. While he works (his state.pose, from fence/passes) he turns to the fence: lift.toward() says where that is (play/liftplay.js), or his state.face, a heading, when the work knows better.
// It has the same outside as actors/loader.js (kind, state, solid, seat, doorsAt, at, place, follow), but no bit: nothing on it goes into the ground.
import * as THREE from 'three';
import { Shape, at } from './shape.js';
import { mats, blob } from './mats.js';
import { emit, on } from '../shared/bus.js';

/** THE DIALS. */
export const LIFT = {
  stops: [0, 11, 19],                    // the heights, feet from the grass to the platform's floor
  deck: 3,                               // where the floor is when it is down
  rate: 3.5,                             // feet a second up and down
  fast: 7, run: 9, back: 0.75,           // feet a second when it is down, with Shift, and that much of it backwards
  creep: 3.2, dare: 6,                   // when it is up, and what it does with Shift until it wobbles
  turn: 1.5, slow: 0.8,                  // how quick it turns, down and up
  shift: 0.45,                           // seconds of Shift while it is up before it wobbles
  lean: 3.6,                             // speed times turn it does not like while it is up
  bump: 2.3,                             // feet a second into something that it does not like while it is up
  soft: 0.5,                             // ground this soft (play/bog.js), driven onto while it is up
  settle: 2,                             // seconds to come down by itself after a wobble
  sway: 0.055,                           // the most it leans, seen
};
const HALF = { hx: 2.2, hz: 4 }, LEVELS = 4, ARM = 6.4, HINGE = 3.05, BASE = 1.78, UNDER = 0.34, R = 0.95, TRACK = 1.82, AXLE = 2.7;      // half sizes, scissor levels, one arm from pin to pin, the fixed pins behind the middle, how high the lowest pin is, the top pin under the floor, the wheels
const FRONT = -2.62, REAR = 2.95, ASIDE = 1.15;      // where he stands: at the controls, where he steps on, and how far toward the rail he works over
const WOBBLE = ['Easy! It goes down by itself', 'That wobbled. Down we go', 'Whoa. Hold the rail, it comes down', 'It does not like that up here. Down it goes'], SOFT = 'Soft ground under the wheels. Down it goes';

import { KNOCKED } from './collide.js';
const { sin, cos, abs, min, max, hypot, PI, exp, asin } = Math;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, near = (v, to, s) => v < to ? min(to, v + s) : max(to, v - s), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(sin(a), cos(a)), ease = (dt, k) => 1 - exp(-dt * k);
const WHITE = '#e6e3da', ORANGE = '#e2601a', BLACK = '#1d1f20', STEEL = '#a7afb3', DARK = '#2b2e30', GREY = '#4a5054';
const WORKS = (p) => !!p && !['idle', 'walk', 'run', 'carry', 'drive', 'operate'].includes(p);
/** From `up` to the platform's floor over the grass. */
export const floorOf = (up) => (up >= LIFT.stops[1] ? up : LIFT.deck + up * (1 - LIFT.deck / LIFT.stops[1]));

function buildBase() {
  const P = new Shape(), M = new Shape();
  P.box(2.7, 0.8, 7.3, 0, 1.12, 0, ORANGE, { r: 0.08 }); for (const k of [-1, 1]) { P.box(0.72, 0.86, 3.1, k * 1.66, 1.2, 0, WHITE, { r: 0.08 }); P.box(0.03, 0.16, 2.6, k * 2.03, 1.42, 0, ORANGE, { r: 0 }); for (let i = 0; i < 5; i++) M.box(0.03, 0.34, 0.1, k * 2.03, 1.06, -1.05 + i * 0.22, BLACK, { r: 0 }); }      // the frame, and the two boxes between the wheels
  for (const z of [-3.68, 3.68]) P.box(2.5, 0.6, 0.12, 0, 1.12, z, WHITE, { r: 0.03 });
  for (const k of [-1, 1]) for (const z of [-AXLE, AXLE]) M.bar([k * 1.2, R, z], [k * 1.7, R, z], 0.2, DARK, 10);
  for (const k of [-1, 1]) { M.box(0.16, 0.12, 6.7, k * 1.25, 1.58, 0, DARK, { r: 0 }); P.box(0.3, 0.16, 0.06, k * 0.95, 1.3, 3.76, '#c22a1c', { r: 0 }); }      // the rails the feet of the arms run in, and two lamps
  for (const k of [-1, 1]) M.bar([k * 0.5, 0.5, 3.95], [k * 0.5, 1.5, 3.8], 0.05, DARK, 6); for (const y of [0.56, 1.1]) M.box(1.06, 0.08, 0.26, 0, y, 3.94 - (y - 0.5) * 0.12, STEEL, { r: 0 });      // the step at the back
  return [P, M];
}
/** Platform, rails and the control box. y 0 is the floor he stands on. */
function buildDeck() {
  const P = new Shape(), M = new Shape(), x = 2.02, z = 3.85;
  P.box(4.24, 0.26, 7.9, 0, -0.17, 0, WHITE, { r: 0.03 }); M.box(4.0, 0.05, 7.6, 0, -0.025, 0, GREY, { r: 0 }); for (let i = 0; i < 9; i++) M.box(3.9, 0.012, 0.05, 0, 0.004, -3.4 + i * 0.85, STEEL, { r: 0 });
  for (const k of [-1, 1]) { P.box(0.06, 0.42, 7.76, k * x, 0.2, 0, WHITE, { r: 0 }); P.box(0.065, 0.1, 7.78, k * x, 0.32, 0, ORANGE, { r: 0 }); } P.box(4.04, 0.42, 0.06, 0, 0.2, -z, WHITE, { r: 0 });
  for (const k of [-1, 1]) { for (const y of [1.85, 3.5]) M.bar([k * x, y, -z], [k * x, y, z], y > 2 ? 0.075 : 0.055, ORANGE, 8); for (const q of [-z, -z / 3, z / 3, z]) M.bar([k * x, 0, q], [k * x, 3.5, q], 0.065, ORANGE, 8); }
  for (const y of [1.85, 3.5]) M.bar([-x, y, -z], [x, y, -z], y > 2 ? 0.075 : 0.055, ORANGE, 8); M.bar([0, 0, -z], [0, 3.5, -z], 0.055, ORANGE, 8);
  for (const k of [-1, 1]) { M.bar([k * 0.85, 0, z], [k * 0.85, 3.5, z], 0.055, ORANGE, 8); for (const y of [1.85, 3.5]) M.bar([k * x, y, z], [k * 0.85, y, z], 0.055, ORANGE, 8); } M.bar([-0.85, 3.4, z], [0.85, 3.4, z], 0.06, DARK, 8); M.bar([-0.85, 1.8, z], [0.85, 1.8, z], 0.03, STEEL, 6);      // the way in at the back, a bar and a chain across it
  P.box(1.5, 0.6, 0.42, 0, 3.15, -3.62, DARK, { r: 0.06 }); P.box(1.52, 0.1, 0.44, 0, 3.0, -3.62, ORANGE, { r: 0 }); for (const k of [-1, 1]) { M.bar([k * 0.42, 3.42, -3.62], [k * 0.42, 3.68, -3.6], 0.05, BLACK, 8); M.ball(0.09, k * 0.42, 3.7, -3.6, BLACK, { seg: 8, rows: 6 }); } M.add(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), '#c22a1c', at(0, 3.47, -3.56));
  return [P, M];
}
function buildWheel() {
  const S = new Shape(); S.add(new THREE.CylinderGeometry(R - 0.07, R - 0.07, 0.72, 20), '#232526', at(0, 0, 0, 0, 0, PI / 2)); for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; for (const k of [-1, 1]) S.box(0.36, 0.1, 0.17, k * 0.19, cos(a + k * 0.11) * (R - 0.04), sin(a + k * 0.11) * (R - 0.04), BLACK, { r: 0, rx: a + k * 0.11 }); }
  S.add(new THREE.CylinderGeometry(0.52, 0.52, 0.75, 14), WHITE, at(0, 0, 0, 0, 0, PI / 2)); S.add(new THREE.CylinderGeometry(0.2, 0.2, 0.8, 10), ORANGE, at(0, 0, 0, 0, 0, PI / 2)); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; S.box(0.79, 0.09, 0.09, 0, cos(a) * 0.35, sin(a) * 0.35, GREY, { r: 0 }); } return S;
}
function buildLift() {
  const obj = new THREE.Group(), body = new THREE.Group(), mast = new THREE.Group(), deck = new THREE.Group(), seat = new THREE.Object3D(); obj.rotation.order = 'YXZ'; obj.add(body); body.add(mast); mast.position.y = BASE; mast.add(deck); deck.add(seat);
  const [P, M] = buildBase(), [Q, N] = buildDeck(); body.add(P.mesh(mats.paint), M.mesh(mats.paint)); deck.add(Q.mesh(mats.paint), N.mesh(mats.paint));
  const tyre = buildWheel().geometry(), wheels = []; for (const z of [-AXLE, AXLE]) for (const k of [-1, 1]) { const hub = new THREE.Group(), w = new THREE.Mesh(tyre, mats.cloth); w.castShadow = w.receiveShadow = true; hub.position.set(k * TRACK, R, z); hub.add(w); body.add(hub); wheels.push({ hub, w, k, front: z < 0 }); }
  const many = (geo, n) => { const m = new THREE.InstancedMesh(geo, mats.cloth, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; mast.add(m); return m; };
  const arm = new Shape().box(0.13, 0.21, ARM + 0.24, 0, 0, 0, ORANGE, { r: 0 }).add(new THREE.CylinderGeometry(0.13, 0.13, 0.18, 10), STEEL, at(0, 0, 0, 0, 0, PI / 2)).geometry(), pin = new Shape().add(new THREE.CylinderGeometry(0.06, 0.06, 2.86, 8), DARK, at(0, 0, 0, 0, 0, PI / 2)).geometry();
  const arms = many(arm, LEVELS * 4), pins = many(pin, LEVELS * 3 + 2), tube = new Shape().add(new THREE.CylinderGeometry(0.17, 0.17, 1, 12), BLACK, at(0, 0.5, 0)).mesh(mats.paint), rod = new Shape().add(new THREE.CylinderGeometry(0.1, 0.1, 1, 10), '#dfe5e8', at(0, 0.5, 0)).mesh(mats.metal), ram = new THREE.Group(); ram.add(tube, rod); mast.add(ram);
  obj.add(blob(6.6, 10.4, 0.6)); return { obj, body, mast, deck, seat, wheels, arms, pins, ram, tube, rod };
}

export function makeLift({ x = 0, z = 0, heading = 0, world = null, surface = () => 'grass' } = {}) {
  const G = buildLift(), st = { x, z, heading, speed: 0, turn: 0, up: 0, stop: 0, settling: false, gone: false, rate: 0, load: 0, surface: 'grass', hit: 0, /** somebody drives it */ live: false, /** always off: it runs on batteries, so no smoke comes out of it (view/fx.js) */ on: false, steer: 0, gas: 0, along: 0, odo: 0, rel: 0, walk: 0, get floor() { return st.gone ? 0 : floorOf(st.up); } }, prev = { x, z, heading, up: 0, odo: 0, rel: 0, walk: 0 };
  const solid = { x, z, ...HALF, rot: heading, top: 6.4, tag: 'yardlift' }; let inWorld = false;
  const wall = () => { if (!world) return; if (inWorld) world.remove(solid); solid.x = st.x; solid.z = st.z; solid.rot = st.heading; inWorld = !st.gone; if (inWorld) world.add(solid); };
  const spot = (lx, lz) => { const s = sin(st.heading), c = cos(st.heading); return { x: st.x + lx * c + lz * s, z: st.z - lx * s + lz * c }; };
  const keep = () => { for (const k in prev) prev[k] = st[k]; }, last = { x, z, h: heading };
  let t = 0, rock = 0, rockV = 0, tilt = 0, tiltV = 0, gy = 0, dared = 0, fall = null, ground = 0, over = 0, said = -9, clock = 0, afar = 0; const touch = new Map();
  const past = (s) => s === solid || s.light || KNOCKED.test(s.tag || '') || !!api.over?.(s), top = () => clamp(Math.round(api.tall) || 1, 1, LIFT.stops.length) - 1;

  /** It wobbles and comes down by itself. Nobody falls: he holds the rail. */
  function wobble(k = 1, words = null) {
    tiltV += 0.9 * k * (Math.random() < 0.5 ? -1 : 1); rockV += 0.8 * k * (Math.random() < 0.5 ? -1 : 1); if (st.settling || st.up <= 0.3) return false;
    st.settling = true; st.stop = 0; fall = { from: st.up, t: 0 }; dared = 0; emit('clang', { what: 'lift', x: st.x, y: st.floor, z: st.z, q: 0.35 }); if (st.live && clock - said > 1) { said = clock; api.say?.(words || WOBBLE[Math.floor(Math.random() * WOBBLE.length)]); } return true;
  }
  /** One height up (1) or down (-1). False: it stays where it is. */
  function go(d) {
    if (st.settling || st.gone) return false; const n = clamp(st.stop + d, 0, top()); if (n === st.stop) { if (d > 0) api.say?.(top() ? 'That is as high as this fence goes' : 'This fence needs no lift: it is low enough'); return false; }
    st.stop = n; emit('forks', { who: 'lift', up: d > 0, x: st.x, y: 3, z: st.z }); return true;
  }
  function raise(dt) {
    if (st.stop > top()) st.stop = top(); const was = st.up;
    if (st.settling) { fall ||= { from: st.up, t: 0 }; fall.t += dt; const k = clamp(fall.t / LIFT.settle); st.up = fall.from * (1 - k * k * (3 - 2 * k)); if (k >= 1) { st.up = 0; st.settling = false; fall = null; } }
    else if (abs(st.speed) < LIFT.creep + 0.3 || st.stop === 0) st.up = near(st.up, LIFT.stops[st.stop], LIFT.rate * dt);      // it slows down first, then it goes up
    st.along = 0; return abs(st.up - was) > 1e-6;
  }
  /** Where he stands on it: over the back when he comes and goes, else at the controls, or turned to the fence. */
  function stand(dt, his) {
    const who = api.rider, works = WORKS(his?.pose), face = his?.face ?? (works || over > 0 ? api.toward?.() : null); let rel = 0; over = works ? 1.2 : max(0, over - dt); if (face != null && (works || (over > 0 && !st.settling))) rel = wrap(face - st.heading);
    st.walk = near(st.walk, who === 2 && !api.leaving ? 1 : 0, (who > 0 ? 1.45 : 9) * dt); st.rel += wrap(rel * (api.leaving ? 0 : 1) - st.rel) * ease(dt, 7); if (abs(st.rel) < 0.002) st.rel = 0;
  }
  function update(dt, input, his = null) {
    clock += dt; keep(); if (st.gone) { st.live = false; return; } const act = !!input, held = api.hold > 0; api.hold = max(0, api.hold - dt); st.live = act; st.hit = 0; st.surface = surface(st.x, st.z);
    if (act && !held) { const dv = input.device, d = dv === 'touch' ? (input.leap?.pressed ? 1 : input.alt?.pressed ? -1 : 0) : dv === 'pad' && (input.swap?.pressed || input.alt?.pressed) ? (input.swap.pressed ? 1 : -1) : input.choose || 0; if (d) { if (d > 0) api.leaving = false; go(d); } }
    if (!act && !(api.rider > 0) && st.up > 0 && !st.settling) st.stop = 0; if (api.leaving) st.stop = 0;      // nobody on it: it comes down
    const up = st.up > 0.3, run = act && (input.runOnly ?? input.run), can = act && !held && !st.settling && !api.leaving, mx = can ? input.mx : 0, my = can ? input.my : 0, v0 = st.speed, tall = st.up / LIFT.stops[LIFT.stops.length - 1];
    const most = (up || st.stop > 0 ? (run ? LIFT.dare : LIFT.creep) : run ? LIFT.run : LIFT.fast) * (1 - 0.2 * abs(mx)) * api.mire, want = my > 0 ? my * most : my * most * LIFT.back;
    st.speed = near(st.speed, want, dt * (st.settling || held ? 30 : abs(want) < abs(st.speed) || want * st.speed < 0 ? 15 : up ? 6 : 9));
    const tw = -mx * min(1, api.mire * 1.6) * (up ? LIFT.slow : LIFT.turn); st.turn = near(st.turn, tw, dt * (abs(tw) < abs(st.turn) ? 10 : 5)); st.heading += st.turn * dt; st.x -= sin(st.heading) * st.speed * dt; st.z -= cos(st.heading) * st.speed * dt; let bang = 0;
    if (world) {
      if (touch.size > 12) touch.clear(); solid.off = true;
      for (const o of [1.85, -1.85]) {
        const cx = st.x + sin(st.heading) * o, cz = st.z + cos(st.heading) * o, h = world.slide(cx, cz, HALF.hx, past); if (!h.hit) continue; const fresh = !(clock - (touch.get(h.hit) ?? -9) < 0.6); touch.set(h.hit, clock); st.x += h.x - cx; st.z += h.z - cz;
        const into = (sin(st.heading) * h.nx + cos(st.heading) * h.nz) * st.speed + (h.hit.vx || 0) * h.nx + (h.hit.vz || 0) * h.nz; if (into <= 0) continue;
        if (fresh) { if (into > LIFT.bump) bang = max(bang, into); if (into > 4) { st.hit = into / 14; tiltV += 0.3; emit('bump', { who: 'lift', x: cx - h.nx * HALF.hx, y: 1, z: cz - h.nz * HALF.hx, q: min(1, into / 14), tag: h.hit.tag, v: into, nx: h.nx, nz: h.nz }); } } st.speed *= 1 - min(1, into / max(0.01, abs(st.speed))) * 0.6;
      }
      solid.off = false; if (st.x !== solid.x || st.z !== solid.z || st.heading !== solid.rot) wall();
    }
    // what it does not like up there
    const soft = api.soft?.(st.x, st.z) || 0; if (up && act) { dared = run && abs(my) > 0.3 && abs(st.speed) > LIFT.creep ? dared + dt : max(0, dared - dt); if (dared > LIFT.shift || abs(st.speed * st.turn) > LIFT.lean) wobble(1); else if (soft > LIFT.soft && ground <= LIFT.soft && abs(st.speed) > 0.3) wobble(0.8, SOFT); if (dared > 0.1) rockV += sin(clock * 9) * dt * 2.2; } else dared = 0; if (bang && up) wobble(clamp(bang / 4, 0.6, 1.4)); ground = soft;
    api.moving = raise(dt); st.odo += st.speed * dt; stand(dt, his);
    st.gas += (clamp(st.speed / LIFT.fast, -1, 1) - st.gas) * ease(dt, 10); st.steer += (clamp(-st.turn / 1.2, -1, 1) - st.steer) * ease(dt, 10); hum(dt, act); tiltV -= clamp((st.speed - v0) / dt, -30, 30) * 0.004 * (0.3 + tall) * dt * 6;
  }
  /** The pump: it works to lift, a little to drive, and hardly to come down. */
  function hum(dt, act) { const busy = api.moving ? (st.settling || LIFT.stops[st.stop] < st.up ? 0.45 : 0.95) : 0, go1 = act ? abs(st.speed) / LIFT.run * 0.5 + abs(st.turn) * 0.12 : 0, k = max(busy, go1); st.rate += (k - st.rate) * ease(dt, 8); st.load += (k - st.load) * ease(dt, 8); if (act || api.moving) emit('engine', { who: 'hydraulic', rate: st.rate, load: st.load, speed: st.speed, x: st.x, y: 2, z: st.z }); }
  /** Somebody else's computer has it: go where they say. b: { up, stop, rel, walk, settling, gone, tall }, or null: it stands as it stands. */
  function led(dt, lx, lz, h, v, act, b = null) {
    clock += dt; keep(); if (b) { const away = b.gone > 0.02; if (away !== st.gone) { st.gone = away; G.obj.visible = !away; if (!away) { st.x = lx; st.z = lz; st.heading = h; keep(); } } if (away) { st.x = 0; st.z = -9999; st.live = false; st.up = 0; st.stop = 0; wall(); return; } if (b.settling && !st.settling) wobbleSeen(); st.up = b.up; st.stop = b.stop; st.rel = b.rel; st.walk = b.walk; st.settling = !!b.settling; api.tall = b.tall; }
    st.turn = wrap(h - st.heading) / dt; st.x = lx; st.z = lz; st.heading = h; st.speed = v; st.live = act; st.hit = 0; st.odo += v * dt; if (world && (lx !== solid.x || lz !== solid.z || h !== solid.rot || !inWorld)) wall(); if (abs(st.up - prev.up) > 1e-4) afar = 0.12; else afar = max(0, afar - dt); api.moving = afar > 0;
    st.gas += (clamp(v / LIFT.fast, -1, 1) - st.gas) * ease(dt, 10); st.steer += (clamp(-st.turn / 1.2, -1, 1) - st.steer) * ease(dt, 10); hum(dt, act);
  }
  const wobbleSeen = () => { tiltV += 0.8; rockV -= 0.7; };
  /** Is it this computer that says what it does? With a friend the one who drives it does, else the host. */
  const mine = () => api.rider > 0 || !api.puppet;
  /** Somebody or something ran into it. */
  const off = on('bump', (e) => { if (e.tag === 'yardlift' && e.who !== 'lift' && !st.gone && hypot((e.x ?? 1e9) - st.x, (e.z ?? 1e9) - st.z) < 9) { if (st.up > 0.3 && mine()) wobble(clamp((e.v || 6) / 8, 0.6, 1.4), 'Something ran into it. Down we go'); else tiltV += 0.25; } });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), ex = new THREE.Euler(), dir = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0); let shown = -1;
  /** The arms for a floor this high. Only when it changed. */
  function fold(floor) {
    if (abs(floor - shown) < 1e-4) return; shown = floor; const H = max(0.4, floor - UNDER - BASE), h = H / LEVELS, a = asin(clamp(h / ARM, 0, 0.98)), span = ARM * cos(a), mid = HINGE - span / 2; let i = 0, j = 0; const bolt = (y, z) => G.pins.setMatrixAt(j++, m4.compose(p3.set(0, y, z), q.identity(), one));
    for (let n = 0; n < LEVELS; n++) { const y = h * (n + 0.5); for (const s of [-1, 1]) for (const d of [-1, 1]) G.arms.setMatrixAt(i++, m4.compose(p3.set(s * (1.25 + d * 0.075), y, mid), q.setFromEuler(ex.set(d * a, 0, 0)), one)); bolt(y, mid); bolt(h * n, HINGE); bolt(h * n, HINGE - span); }
    bolt(H, HINGE); bolt(H, HINGE - span); G.arms.instanceMatrix.needsUpdate = G.pins.instanceMatrix.needsUpdate = true; G.deck.position.y = floor - BASE;
    const A = [0, 0.02, HINGE - 0.5], by = h * 1.5; dir.set(0, by - A[1], mid - A[2]); const l = dir.length(); G.ram.position.set(...A); G.ram.quaternion.setFromUnitVectors(UP, dir.normalize()); G.tube.scale.y = min(2.3, l); G.rod.scale.y = l;
  }
  function draw(dt, a = 1) {
    t += dt; if (st.gone) { G.obj.visible = false; return; } G.obj.visible = true; const px = lerp(prev.x, st.x, a), pz = lerp(prev.z, st.z, a), h = prev.heading + wrap(st.heading - prev.heading) * a, y = world?.y ? world.y(px, pz) : 0; gy += (y - gy) * (dt ? min(1, dt * 10) : 1); G.obj.position.set(px, gy - (st.low || 0), pz); G.obj.rotation.set(0, h, 0);
    const up = lerp(prev.up, st.up, a), tall = up / LIFT.stops[2], n = min(4, Math.ceil(dt / 0.008)), k = n ? dt / n : 0, stiff = lerp(90, 34, tall), damp = lerp(9, 3.4, tall), busy = api.moving ? 0.25 : 0; for (let i = 0; i < n; i++) { rockV += (-rock * stiff - rockV * damp) * k; rock = clamp(rock + rockV * k, -0.3, 0.3); tiltV += (-tilt * stiff - tiltV * damp) * k; tilt = clamp(tilt + tiltV * k, -0.3, 0.3); }
    const sway = LIFT.sway * (0.25 + 0.75 * tall), od = st.odo, rough = min(1, abs(st.speed) / 7) * 0.007; G.mast.rotation.set(clamp(tilt, -1, 1) * sway * 5 * 0.7 + sin(t * 1.3) * 0.0016 * tall, 0, clamp(rock, -1, 1) * sway * 5 * 0.7 + sin(od * 1.1) * rough + sin(t * 23) * busy * 0.002); G.body.rotation.set(sin(od * 1.7) * rough, 0, sin(od * 1.1 + 1) * rough);
    fold(floorOf(up)); const roll = lerp(prev.odo, st.odo, a) / R, turn = st.turn * 0.35; for (const w of G.wheels) { w.w.rotation.x = -roll - w.k * h * TRACK / R * 0.5; w.hub.rotation.y = w.front ? clamp(turn * (st.speed < -0.3 ? -1 : 1), -0.5, 0.5) : 0; }
    const rel = prev.rel + wrap(st.rel - prev.rel) * a, w = lerp(prev.walk, st.walk, a), e = w * w * (3 - 2 * w); G.seat.position.set(-sin(rel) * ASIDE, 0, lerp(REAR, FRONT * max(0, cos(rel)) - 0.2 * abs(sin(rel)), e)); G.seat.rotation.set(0, rel, 0);
  }
  const api = {
    kind: 'lift', name: 'scissor lift', obj: G.obj, body: G.body, state: st, bit: null, solid, seat: G.seat, update, follow: led, draw, at: spot, pose: 'operate', reach: 4.2, gauge: TRACK, mire: 1, over: null, puppet: null, taken: false,
    /** How big it is, for the bodies of the knocks (mayhem/world.js). */ spec: { hx: HALF.hx, hz: HALF.hz, top: 3.8, seat: [0, LIFT.deck, 0] }, /** () the heading from the platform to the fence, or null. */ toward: null, tall: 1, hold: 0, moving: false, leaving: false, /** 0 nobody, 1 getting on, 2 on it, -1 getting off (actors/player.js). */ rider: 0, /** (words) what it says to who drives it. */ say: null, /** (x, z) how soft the ground is, 0 to 1 and more. */ soft: null, wobble, go,
    get gone() { return st.gone; }, /** Where it stood last, when it is put away. */ last,
    /** Is he where he can step off, with the platform down? */ get ready() { return st.up <= 0.02 && !st.settling && st.walk < 0.05 && abs(st.speed) < 0.5; },
    /** What his body does up there. his: { pose, carry }, from the work (fence/passes). Without work he holds the controls, and he walks there and back. */
    act(his) { const s = st, w = !s.settling && WORKS(his?.pose), walks = s.walk > 0.02 && s.walk < 0.93, c = his?.carry || his?.prop; return w ? { pose: his.pose, carry: his.carry || his.prop, speed: 0, steer: his.steer || 0, gas: his.gas || 0, shake: 0 } : walks || s.walk <= 0.02 ? { pose: 'idle', carry: 'none', speed: 0, steer: 0, gas: 0, shake: 0 } : c && c !== 'none' && !s.settling ? { pose: 'carry', carry: c, speed: 0, steer: 0, gas: 0, shake: 0 } : { pose: 'operate', carry: 'none', steer: s.steer, gas: s.gas, shake: 0 }; },
    /** Does the platform itself go somewhere this moment? Then his feet stay on it instead of walking (actors/player.js, duo/puppet.js). */ get glides() { return abs(st.speed) > 0.02 || abs(st.turn) > 0.01 || hypot(st.x - prev.x, st.z - prev.z) > 1e-4; },
    clear() {}, send() {}, get sent() { return false; }, jolt(k) { if (abs(k) > 0.25 && st.up > 0.3 && mine()) wobble(1); else tiltV += k * 0.6; }, get shake() { return 0; }, tip: () => ({ x: st.x, y: st.floor + 3, z: st.z }),
    offAt: () => [spot(0, 5.4), spot(-3.6, 2.6), spot(3.6, 2.6)].map((p, i) => ({ side: i ? (i === 1 ? -1 : 1) : 0, ...p })), doorsAt: () => (st.gone ? [] : [{ side: 0, ...spot(0, 5.4) }, { side: -1, ...spot(-3.6, 1.8) }, { side: 1, ...spot(3.6, 1.8) }, { side: -1, ...spot(-3.6, -2.4) }, { side: 1, ...spot(3.6, -2.4) }]), door() {},
    /** Here it stands, down, for whoever wants it. */
    place(nx, nz, hd) { st.gone = false; st.x = last.x = nx; st.z = last.z = nz; st.heading = last.h = hd ?? st.heading; st.speed = st.turn = st.up = st.stop = st.rel = st.walk = 0; st.settling = api.leaving = api.moving = false; fall = null; dared = 0; st.low = 0; ground = api.soft?.(nx, nz) || 0; keep(); wall(); draw(0); },
    /** Put away: not in the way, not to be seen. */
    away() { if (!st.gone) Object.assign(last, { x: st.x, z: st.z, h: st.heading }); st.gone = true; st.live = st.settling = api.leaving = api.moving = false; st.speed = st.turn = st.up = st.stop = st.walk = st.rel = 0; fall = null; st.x = 0; st.z = -9999; keep(); wall(); G.obj.visible = false; },
    /** The platform down at once: he is taken off it from outside (play/main.js switchTo). */ drop() { st.up = prev.up = st.stop = st.walk = prev.walk = 0; st.settling = api.leaving = false; fall = null; },
    dispose() { off(); if (world && inWorld) world.remove(solid); inWorld = false; G.obj.removeFromParent(); },
  };
  wall(); draw(0); return api;
}

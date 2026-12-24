// mayhem/world.js — the physics world: ground, house walls, trees, the truck and auger as moving solids, and loose things.
// Walking people are NOT in here (actors/player.js and crew.js own that); they only show up as moving posts that push
// loose things aside. Knocked-down people are ragdoll.js. Feet, 1/60 s steps, no three.js, same inputs = same result.
//
//   await loadPhysics();                         fetches the engine (1.6 MB zipped) the first time only
//   const W = makeWorld({ solids, ground, bounds, rng });
//   const t = W.add('gnome', { x, z, heading }); t.body, t.cur [x, y, z, qx, qy, qz, qw], t.prev
//   W.step();  W.remove(t);
import { hasRise, slopeAt } from '../shared/rise.js';
import { stock } from '../shared/stock.js';
let R = null;
let coming = null;                                                          // two askers at once must share one copy: starting the engine twice breaks it
export function loadPhysics() { return coming ||= (async () => { const m = (await import('../vendor/rapier/rapier.js')).default; await m.init(); return R = m; })(); }
export const engine = () => R;

const { sin, cos, abs, min, max, hypot, PI, SQRT1_2 } = Math;
export const H = 1 / 60, G = 32.2;
export const GRP = { SOLID: 1, LOOSE: 2, DOLL: 4, MACHINE: 8, ROLL: 16, STAND: 32, LITE: 64 };
const groups = (me, hits) => (me << 16) | hits, { SOLID, LOOSE, DOLL, MACHINE, ROLL, STAND, LITE } = GRP;
export const G_DOLL = groups(DOLL, SOLID | MACHINE | LOOSE), G_LOOSE = groups(LOOSE, SOLID | LOOSE | DOLL | MACHINE | ROLL | STAND), G_ROLL = groups(ROLL, SOLID | LOOSE | MACHINE), G_LITE = groups(LITE, SOLID | MACHINE);
const ALONG_Z = { x: SQRT1_2, y: 0, z: 0, w: SQRT1_2 };                       // turns an upright capsule or cylinder to lie along z

// r: how wide it is to a swung pipe or a boot. h: how tall. hold: what a person carries it as. trip: you can catch a boot on it.
/** What rolls down a hill by itself, from how steep, how hard the hill pulls it, and how fast it goes at most, ft/s. */
const ROUND = new Set(['pipe', 'post', 'roundpost', 'can', 'bucket']), ROLL_DOWN = { from: 0.05, pull: 30, top: 11 };
export const KINDS = {
  pipe:    { get long() { return stock.rail; }, rad: 0.09, mass: 42, h: 0.25, hold: 'rail', trip: true, rest: 0.3, fric: 0.5, ring: true, roll: 1.2 },
  post:    { long: 9, rad: 0.11, mass: 22, h: 0.25, hold: 'post', trip: true, rest: 0.3, fric: 0.5, ring: true, roll: 1.2 },
  shovel:  { long: 4.8, rad: 0.09, mass: 5, h: 0.25, hold: 'shovel', trip: true, rest: 0.2, fric: 0.7, roll: 3 },
  roll:    { r: 0.95, h: 1.9, mass: 120, hold: 'mesh', rest: 0.12, fric: 0.95 },
  gnome:   { cyl: [0.42, 1.2], r: 0.6, h: 2.4, mass: 9, rest: 0.35, fric: 0.6, breaks: 25 },
  can:     { cyl: [0.82, 1.5], r: 1.0, h: 3.0, mass: 14, rest: 0.35, fric: 0.5, ring: true },
  lid:     { cyl: [0.9, 0.1], r: 0.9, h: 0.25, mass: 3, rest: 0.45, fric: 0.4, ring: true },
  trash:   { ball: 0.95, r: 1.1, h: 1.9, mass: 11, rest: 0.02, fric: 1.2, soft: 2.5 },
  chair:   { boxes: [[0.95, 0.1, 0.85, 0, 1.25, 0], [0.95, 0.85, 0.1, 0, 2.2, 0.8], [0.95, 0.62, 0.08, 0, 0.62, -0.6], [0.95, 0.62, 0.08, 0, 0.62, 0.6]], r: 1.15, h: 3.0, mass: 8, rest: 0.25, fric: 0.6, foot: true },
  toolbox: { boxes: [[0.9, 0.42, 0.45, 0, 0, 0]], r: 0.8, h: 0.9, half: 0.42, mass: 26, trip: true, rest: 0.15, fric: 0.8, hold: 'toolbox', ring: true },
  sack:    { boxes: [[0.8, 0.18, 0.48, 0, 0, 0]], r: 0.7, h: 0.4, half: 0.18, mass: 40, hold: 'bag', rest: 0, fric: 1, soft: 2, trip: true },
  bucket:  { cyl: [0.42, 0.5], r: 0.5, h: 1.0, mass: 6, hold: 'bucket', rest: 0.4, fric: 0.5 },
  hat:     { cyl: [0.42, 0.2], r: 0.4, h: 0.4, mass: 1.2, rest: 0.45, fric: 0.6, lite: true, soft: 0.8 },
  bit:     { ball: 0.22, r: 0.2, h: 0.4, mass: 0.8, rest: 0.4, fric: 0.7, lite: true },
  barrow:  { boxes: [[1.02, 0.46, 1.3, 0, 1.32, -0.55], [0.28, 0.56, 0.56, 0, 0.56, -2.05], [0.84, 0.44, 0.28, 0, 0.44, 0.55], [0.9, 0.14, 0.85, 0, 1.5, 1.55]], r: 1.6, h: 2.0, mass: 85, hold: 'barrow', rest: 0.14, fric: 0.85, ring: true, foot: true },
  gate:    { boxes: [[1.95, 0.14, 2.35, 0, 0, 0]], r: 2.0, h: 0.35, half: 0.14, mass: 78, hold: 'gate', trip: true, rest: 0.18, fric: 0.75, ring: true },
  teepost: { long: 7, rad: 0.09, mass: 9, h: 0.25, hold: 'teepost', trip: true, rest: 0.25, fric: 0.6, ring: true, roll: 2.4 },
  roundpost: { long: 7.5, rad: 0.18, mass: 30, h: 0.38, hold: 'roundpost', trip: true, rest: 0.15, fric: 0.7, roll: 1.2 },
  stick:   { long: 2.5, rad: 0.06, mass: 2.2, h: 0.16, hold: 'stick', rest: 0.25, fric: 0.7, roll: 2 },
};

export function makeWorld({ solids = [], ground = null, bounds = [-200, -200, 200, 200] } = {}) {
  const W = new R.World({ x: 0, y: -G, z: 0 }); W.lengthUnit = 3.28; W.timestep = H; W.numSolverIterations = 6; W.maxCcdSubsteps = 2;
  const gy = ground || (() => 0), things = new Map(); let nextId = 1;
  const fixed = W.createRigidBody(R.RigidBodyDesc.fixed());
  const solid = (d) => W.createCollider(d.setFriction(0.9).setRestitution(0.1).setCollisionGroups(groups(SOLID, LOOSE | DOLL | ROLL | LITE)), fixed);
  if (ground) {                                                               // hilly: a grid of heights, one every 2 ft
    const [x0, z0, x1, z1] = bounds, nx = Math.ceil((x1 - x0) / 2), nz = Math.ceil((z1 - z0) / 2), h = new Float32Array((nx + 1) * (nz + 1));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) h[i * (nz + 1) + j] = gy(x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz);
    solid(R.ColliderDesc.heightfield(nz, nx, h, { x: x1 - x0, y: 1, z: z1 - z0 }).setTranslation((x0 + x1) / 2, 0, (z0 + z1) / 2));
    solid(R.ColliderDesc.cuboid(2000, 2, 2000).setTranslation(0, -2.6, 0));   // and something to land on past the edge of the grid
  } else solid(R.ColliderDesc.cuboid(2000, 2, 2000).setTranslation(0, -2, 0));
  function wall(s) {
    const top = s.top ?? 9, y = gy(s.x, s.z); if (top < 0.6) return null;
    return solid((s.r != null ? R.ColliderDesc.cylinder(top / 2 + 1, s.r) : R.ColliderDesc.cuboid(s.hx, top / 2 + 1, s.hz).setRotation({ x: 0, y: sin((s.rot || 0) / 2), z: 0, w: cos((s.rot || 0) / 2) })).setTranslation(s.x, y + top / 2 - 1, s.z));
  }
  /** wall() gives back what this takes away: a stretch of fence that came down again. */
  const unwall = (c) => { if (c) W.removeCollider(c, true); };
  for (const s of solids) wall(s);

  // ── Loose things ──
  function add(kind, { x = 0, y = null, z = 0, heading = 0, q = null, v = null, w = null, data = {} } = {}) {
    const K = KINDS[kind], mid = K.long ? K.rad : K.cyl ? K.cyl[1] : K.ball ?? K.half ?? (kind === 'roll' ? 0.75 : 0); y ??= gy(x, z) + mid + 0.02;
    const rot = q || { x: 0, y: sin(heading / 2), z: 0, w: cos(heading / 2) };
    const d = R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(rot).setCcdEnabled(!!(K.long || K.lite || kind === 'gnome')).setAngularDamping(K.soft ?? 0.35).setLinearDamping(0.05);
    const body = W.createRigidBody(d), cs = K.long ? [R.ColliderDesc.capsule(K.long / 2 - K.rad, K.rad).setRotation(ALONG_Z)] : K.cyl ? [R.ColliderDesc.cylinder(K.cyl[1], K.cyl[0])] : K.ball ? [R.ColliderDesc.ball(K.ball)] : kind === 'roll' ? [R.ColliderDesc.cylinder(ROLL_LEN / 2, rollRadius(ROLL_FT)).setRotation(ALONG_Z)] : K.boxes.map(([a, b, c, X, Y, Z]) => R.ColliderDesc.cuboid(a, b, c).setTranslation(X, Y, Z));
    const cols = cs.map((c) => W.createCollider(c.setMass(K.mass / cs.length).setFriction(K.fric).setRestitution(K.rest).setCollisionGroups(K.lite ? G_LITE : kind === 'roll' ? G_ROLL : G_LOOSE), body));
    if (v) body.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); if (w) body.setAngvel({ x: w[0], y: w[1], z: w[2] }, true);
    const t = { id: nextId++, kind, K, body, cols, cur: [x, y, z, rot.x, rot.y, rot.z, rot.w], prev: null, vel: [0, 0, 0], age: 0, cool: 0, awake: true, home: [x, z], data }; t.prev = t.cur.slice(); things.set(t.id, t);
    if (!v && !w && !(hasRise() && ROUND.has(kind) && steep(x, z))) body.sleep(); return t;      // a round thing set down on a hill rolls
  }
  function remove(t) { if (!things.delete(t.id)) return; W.removeRigidBody(t.body); t.gone = true; }

  // ── Moving solids ── set(x, y, z, heading) once a step. They push, nothing pushes back.
  function mover(shapes, group, hits) {
    const body = W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -500, 0)); for (const s of shapes) W.createCollider(s.setCollisionGroups(groups(group, hits)).setFriction(0.4).setRestitution(0.2), body); let fresh = true, lx = 0, lz = 0;
    return { body, set(x, y, z, h) { const p = { x, y, z }, q = { x: 0, y: sin(h / 2), z: 0, w: cos(h / 2) }; /* put somewhere else at once: it is there, it does not sweep through all that lies between and throw it 50 ft */ if (fresh || hypot(x - lx, z - lz) > 3) { body.setTranslation(p, true); body.setRotation(q, true); fresh = false; } lx = x; lz = z; body.setNextKinematicTranslation(p); body.setNextKinematicRotation(q); }, off() { fresh = true; body.setTranslation({ x: 0, y: -500, z: 0 }, true); body.setNextKinematicTranslation({ x: 0, y: -500, z: 0 }); } };
  }
  const box = (hx, hy, hz, x, y, z) => R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z);
  const MACH = { truck: ({ hx = 3.35, hz = 10.1, top = 7, seat = [0, 0, -0.85] } = {}) => [box(hx, 1.9, hz, 0, 1.9, 0), box(3.2, (top - 3.6) / 2, 3.2, 0, (top + 3.6) / 2, seat[2] - 1.15)], lorry: () => [box(4.1, 4.4, 8.3, 0, 7.4, 3.9), box(3.8, 3.4, 3.7, 0, 4.4, -8.5), box(1.5, 0.6, 11, 0, 2.3, 0.6)], auger: () => [box(1.75, 2.2, 2.6, 0, 2.2, 0), box(0.8, 2, 1.6, 0, 2.2, -4.4)], ex: () => [box(2.8, 1.25, 3.7, 0, 1.35, 0), box(2.5, 2.5, 2.7, 0, 5.1, 0.2)], exarm: () => [box(0.55, 2.4, 0.55, 0, 2.7, 0)], loader: () => [box(3.1, 1.7, 4.3, 0, 1.8, 0), box(1.9, 1.9, 2.1, 0, 5.4, -0.5), box(2.3, 0.3, 2.3, 0, 0.7, -7.2)], trailer: ({ wide = 4.2, deck = 2, front = -8.6, back = 7.4, tongue = 12.6 } = {}) => [box(wide, (deck + 0.2) / 2, (back - front) / 2 + 0.1, 0, (deck + 0.4) / 2, (front + back) / 2), box(0.9, 0.6, 1.6, 0, 1.4, 1.7 - tongue)] };
  /** spec: the numbers of the truck or the trailer in use (actors/trucks.js, actors/trailers.js). */
  const machine = (kind, spec) => mover((MACH[kind] || MACH.truck)(spec), MACHINE, LOOSE | DOLL | ROLL | LITE);
  const stander = (tall = 1) => mover([R.ColliderDesc.capsule(2 * tall, 0.7 * tall).setTranslation(0, 2.75 * tall, 0)], STAND, LOOSE);

  // ── On a hill (shared/rise.js) what is round and lies on its side rolls down ──
  const O = {}, steep = (x, z) => { slopeAt(x, z, O); return hypot(O.x, O.z) > ROLL_DOWN.from; };
  function downhill() {
    for (const t of things.values()) {
      if (!ROUND.has(t.kind) || !t.awake || t.kinematic || t.held || t.body.isSleeping() || !steep(t.cur[0], t.cur[2]) || t.cur[1] - gy(t.cur[0], t.cur[2]) > (t.K.rad || t.K.cyl[0]) + 0.5) continue;
      const [, , , a, b, g, w] = t.cur, ax = t.K.long ? 2 * (a * g + w * b) : 2 * (a * b - w * g), az = t.K.long ? 1 - 2 * (a * a + b * b) : 2 * (b * g + w * a), l = hypot(ax, az); if (l < 0.8) continue;      // on its end it stands
      const rx = az / l, rz = -ax / l, v = t.body.linvel(), along = v.x * rx + v.z * rz, more = -(O.x * rx + O.z * rz) * ROLL_DOWN.pull * H; if (abs(along + more) < ROLL_DOWN.top || abs(along + more) < abs(along)) t.body.setLinvel({ x: v.x + rx * more, y: v.y, z: v.z + rz * more }, true);
    }
  }
  // ── Step ──
  function step() {
    if (hasRise()) downhill(); W.step();
    for (const t of things.values()) {
      const c = t.prev; t.prev = t.cur; t.cur = c; t.age += H; if (t.cool > 0) t.cool -= H; t.awake = t.kinematic || !t.body.isSleeping();
      if (!t.awake) { for (let i = 0; i < 7; i++) t.cur[i] = t.prev[i]; t.bang = 0; t.vel[0] = t.vel[1] = t.vel[2] = 0; continue; }
      const p = t.body.translation(), q = t.body.rotation(), v = t.body.linvel(), floor = gy(p.x, p.z) + (t.K.foot ? -0.1 : min(0.08, t.K.h * 0.2));
      if (!t.kinematic && p.y < floor - 0.1) { p.y = floor + 0.1; t.body.setTranslation(p, true); if (v.y < 0) { v.y = 0; t.body.setLinvel(v, true); } }    // nothing sinks into the lawn
      c[0] = p.x; c[1] = p.y; c[2] = p.z; c[3] = q.x; c[4] = q.y; c[5] = q.z; c[6] = q.w;
      const vx = t.kinematic ? (c[0] - t.prev[0]) / H : v.x, vy = t.kinematic ? (c[1] - t.prev[1]) / H : v.y, vz = t.kinematic ? (c[2] - t.prev[2]) / H : v.z;
      t.bang = t.kinematic ? 0 : hypot(vx - t.vel[0], vy - t.vel[1], vz - t.vel[2]); t.vel[0] = vx; t.vel[1] = vy; t.vel[2] = vz;
    }
  }
  return { W, R, gy, wall, unwall, things, add, remove, machine, stander, step, dispose() { W.free(); } };
}

// ── A roll of mesh ── gets thinner as it pays out. 50 ft when full.
export const ROLL_LEN = 5, ROLL_FT = 50, rollRadius = (left) => Math.sqrt(0.22 ** 2 + max(0, left) * 0.0103);

/** Ends of a long thing (body turned by q, lying along its own z). */
export function ends(c, L, out = [0, 0, 0, 0, 0, 0]) { const [x, y, z, a, b, g, w] = c, dx = 2 * (a * g + w * b), dy = 2 * (b * g - w * a), dz = 1 - 2 * (a * a + b * b), h = L / 2; out[0] = x - dx * h; out[1] = y - dy * h; out[2] = z - dz * h; out[3] = x + dx * h; out[4] = y + dy * h; out[5] = z + dz * h; return out; }
void abs; void PI;

// mayhem/ragdoll.js — a person gone floppy: 11 loose parts with joints. Made the moment he's hit, gone once he's getting up.
//
//   const d = makeDoll(W, { x, y, z, heading, tall, stride, rng });
//   d.launch({ v: [x, y, z], spin: [x, y, z] });        d.step();  after W.step()
//   d.cur / d.prev     11 parts x [x, y, z, qx, qy, qz, qw] in the world
//   d.hips  [x, y, z]  d.fast  ft/s   d.landed  d.still  seconds without moving   d.faceUp
// The parts line up with the bones in actors/body.js (read from there), so drawing only has to copy the turns across.
import { BONES } from '../actors/body.js';
import { H, G_DOLL, engine } from './world.js';

const { sin, cos, abs, min, max, hypot, SQRT1_2 } = Math;
const at = Object.fromEntries(BONES.map((b) => [b[0], b.slice(2)]));
export const PARTS = ['hips', 'chest', 'head', 'arml', 'armr', 'forel', 'forer', 'thighl', 'thighr', 'shinl', 'shinr'], NP = PARTS.length, P = Object.fromEntries(PARTS.map((n, i) => [n, i]));
// mass, then shapes in the bone's own frame: b = box half sizes + middle, c = capsule down from the joint [length, radius], o = ball [radius, middle]
const BUILD = {
  hips: [36, [['b', 0.42, 0.36, 0.28, 0, 0.16, 0]]], chest: [48, [['b', 0.48, 0.44, 0.3, 0, 0.42, 0]]], head: [12, [['o', 0.37, 0, 0.42, 0]]],
  arm: [6, [['c', 0.94, 0.16]]], fore: [5, [['c', 1.2, 0.14]]], thigh: [18, [['c', 1.38, 0.22]]], shin: [11, [['c', 1.3, 0.17], ['o', 0.2, 0, -1.34, -0.3]]],
};
// parent, where it joins, and the springs that stand in for muscles: [stiff, loose]. hinge = [min, max] about the bone's x.
const JOIN = [['chest', 'hips', [0, 3.6, 0], 420], ['head', 'chest', [0, 4.98, 0.02], 130]];
for (const s of 'lr') JOIN.push(['arm' + s, 'chest', at['arm' + s], 26], ['fore' + s, 'arm' + s, at['fore' + s], 0, [0.05, 2.3]], ['thigh' + s, 'hips', at['thigh' + s], 150], ['shin' + s, 'thigh' + s, at['shin' + s], 0, [-2.2, -0.03]]);
const mul = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z });
const rot = (q, v) => { const tx = 2 * (q.y * v[2] - q.z * v[1]), ty = 2 * (q.z * v[0] - q.x * v[2]), tz = 2 * (q.x * v[1] - q.y * v[0]); return [v[0] + q.w * tx + q.y * tz - q.z * ty, v[1] + q.w * ty + q.z * tx - q.x * tz, v[2] + q.w * tz + q.x * ty - q.y * tx]; };
const turnX = (a) => ({ x: sin(a / 2), y: 0, z: 0, w: cos(a / 2) });
const FLAIL = [['arml', 0, 2.2, 13, 0], ['armr', 0, 2.2, 13, 3.1], ['thighl', 0, 0.9, 15, 0], ['thighr', 0, 0.9, 15, 3.1]];

export function makeDoll(W, { x, y, z, heading = 0, tall = 1, stride = 0, rng }) {
  const R = engine(), q0 = { x: 0, y: sin(heading / 2), z: 0, w: cos(heading / 2) }, parts = [], joints = {}, where = {}, turn = {};
  // a standing pose, one leg ahead by `stride`, arms out a little
  const lean = { hips: 0, chest: -0.05, head: 0, arml: 0.3 * stride, armr: -0.3 * stride, forel: 0.5, forer: 0.5, thighl: 0.45 * stride, thighr: -0.45 * stride, shinl: -0.25 - 0.3 * stride, shinr: -0.25 + 0.3 * stride };
  const parent = { hips: null, chest: 'hips', head: 'chest' }; for (const s of 'lr') Object.assign(parent, { ['arm' + s]: 'chest', ['fore' + s]: 'arm' + s, ['thigh' + s]: 'hips', ['shin' + s]: 'thigh' + s });
  const joint = Object.fromEntries(JOIN.map((j) => [j[0], j]));
  for (const n of PARTS) {
    const par = parent[n], base = par && n !== 'chest' && n !== 'head' ? turn[par] : q0; turn[n] = mul(base, turnX(lean[n]));
    if (!par) where[n] = [x, y + at.hips[1] * tall, z];
    else { const J = joint[n][2], A = at[par], o = rot(turn[par], [(J[0] - A[0]) * tall, (J[1] - A[1]) * tall, (J[2] - A[2]) * tall]), B = at[n], k = rot(turn[n], [(B[0] - J[0]) * tall, (B[1] - J[1]) * tall, (B[2] - J[2]) * tall]); where[n] = [0, 1, 2].map((i) => where[par][i] + o[i] + k[i]); }
  }
  const m = tall ** 2.5;
  for (const n of PARTS) {
    const [mass, shapes] = BUILD[n] || BUILD[n.slice(0, -1)], p = where[n], body = W.W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p[0], p[1], p[2]).setRotation(turn[n]).setAngularDamping(0.6).setLinearDamping(0.02).setCanSleep(false).setGravityScale(0.86).setCcdEnabled(n === 'hips' || n === 'chest' || n === 'head'));
    for (const s of shapes) { const c = s[0] === 'b' ? R.ColliderDesc.cuboid(s[1] * tall, s[2] * tall, s[3] * tall).setTranslation(s[4] * tall, s[5] * tall, s[6] * tall) : s[0] === 'c' ? R.ColliderDesc.capsule(max(0.05, (s[1] / 2 - s[2] * 0.5) * tall), s[2] * tall).setTranslation(0, -s[1] / 2 * tall, 0) : R.ColliderDesc.ball(s[1] * tall).setTranslation(s[2] * tall, s[3] * tall, s[4] * tall); W.W.createCollider(c.setMass(mass * m / shapes.length).setFriction(0.85).setRestitution(n === 'hips' || n === 'chest' ? 0.28 : 0.12).setCollisionGroups(G_DOLL), body); }
    parts.push(body);
  }
  const AX = R.JointAxis || { AngX: 3, AngY: 4, AngZ: 5 };
  const spring = (j, axis, to, k, c) => j.configureMotorPosition(axis, to, k, c);
  for (const [n, par, J, stiff, hinge] of JOIN) {
    const A = at[par], B = at[n], a = { x: (J[0] - A[0]) * tall, y: (J[1] - A[1]) * tall, z: (J[2] - A[2]) * tall }, b = { x: (J[0] - B[0]) * tall, y: (J[1] - B[1]) * tall, z: (J[2] - B[2]) * tall };
    let j = W.W.createImpulseJoint(hinge ? R.JointData.revolute(a, b, { x: 1, y: 0, z: 0 }) : R.JointData.spherical(a, b), parts[P[par]], parts[P[n]], true); j.setContactsEnabled(false); if (!hinge) j = new R.SphericalImpulseJoint(j.rawSet, j.bodySet, j.handle); joints[n] = j;   // the engine hands ball joints back as plain ones, without their motors
    if (hinge) j.setLimits(hinge[0], hinge[1]); else for (const ax of [AX.AngX, AX.AngY, AX.AngZ]) { j.configureMotorModel(ax, R.MotorModel.ForceBased); spring(j, ax, 0, stiff * m, stiff * 0.09 * m); }
  }

  const cur = new Float64Array(NP * 7), prev = new Float64Array(NP * 7), hips = [x, y + 3 * tall, z], start = [x, z];
  const read = () => parts.forEach((b, i) => { const t = b.translation(), q = b.rotation(), k = i * 7; cur[k] = t.x; cur[k + 1] = t.y; cur[k + 2] = t.z; cur[k + 3] = q.x; cur[k + 4] = q.y; cur[k + 5] = q.z; cur[k + 6] = q.w; }); read(); prev.set(cur);
  const d = { parts, joints, cur, prev, hips, tall, t: 0, fast: 0, landed: false, landT: 0, still: 0, flew: 0, high: 0, faceUp: true, limp: false, hard: 0, launch, step, dispose, push, heading: 0 };

  /** Throw him: the whole body at v, turning by spin about his middle, with loose arms. */
  function launch({ v, spin = [0, 0, 0] }) {
    const c = [hips[0], hips[1] + 0.5 * tall, hips[2]];
    for (const [i, b] of parts.entries()) {
      const p = b.translation(), r = [p.x - c[0], p.y - c[1], p.z - c[2]], w = spin.map((s) => s + rng.range(-0.8, 0.8)), limb = i > 2 ? 2.2 : 0;
      b.setLinvel({ x: v[0] + w[1] * r[2] - w[2] * r[1], y: v[1] + w[2] * r[0] - w[0] * r[2], z: v[2] + w[0] * r[1] - w[1] * r[0] }, true);
      b.setAngvel({ x: w[0] + rng.range(-limb, limb), y: w[1] + rng.range(-limb, limb), z: w[2] + rng.range(-limb, limb) }, true);
    }
  }
  function push(dx, dy, dz) { for (const b of parts) { const v = b.linvel(); b.setLinvel({ x: v.x + dx, y: v.y + dy, z: v.z + dz }, true); } }

  function step() {
    prev.set(cur); read(); d.t += H; const vh = parts[0].linvel(), vc = parts[1].linvel(); let low = false;
    for (let i = 0; i < NP; i++) {                                            // under the lawn? lift him out
      const k = i * 7, g = W.gy(cur[k], cur[k + 2]) + 0.1 * tall; if (cur[k + 1] < g) { const b = parts[i], v = b.linvel(); b.setTranslation({ x: cur[k], y: g + 0.05, z: cur[k + 2] }, true); b.setLinvel({ x: v.x * 0.8, y: max(0, v.y), z: v.z * 0.8 }, true); cur[k + 1] = g + 0.05; low = true; }
      if (!Number.isFinite(cur[k])) d.broken = true;
    }
    for (const b of parts) { const v = b.linvel(), s = hypot(v.x, v.y, v.z); if (s > 75) { const q = 75 / s; b.setLinvel({ x: v.x * q, y: v.y * q, z: v.z * q }, true); } }
    hips[0] = cur[0]; hips[1] = cur[1]; hips[2] = cur[2]; const up = hips[1] - W.gy(hips[0], hips[2]); d.high = max(d.high, up); d.fast = max(hypot(vh.x, vh.y, vh.z), hypot(vc.x, vc.y, vc.z) * 0.8);
    const touch = (n, len) => { const k = P[n] * 7, o = rot({ x: cur[k + 3], y: cur[k + 4], z: cur[k + 5], w: cur[k + 6] }, [0, len * tall, 0]); return cur[k + 1] + o[1] - W.gy(cur[k] + o[0], cur[k + 2] + o[2]) < 0.5 * tall; };
    if (!d.landed) {
      d.flew = hypot(hips[0] - start[0], hips[2] - start[1]);
      for (const [n, , amp, hz, ph] of FLAIL) spring(joints[n], AX.AngX, sin(d.t * hz + ph) * amp + (n[0] === 'a' ? 0.6 : 0), (n[0] === 'a' ? 60 : 210) * m, (n[0] === 'a' ? 5 : 16) * m); // running on air
      if (d.t > 0.16 && (up < 0.75 * tall || low || touch('chest', 0.4) || touch('head', 0.4) || touch('shinl', -1.3) || touch('shinr', -1.3) || touch('shinl', 0) || touch('shinr', 0) || touch('forel', -1) || touch('forer', -1))) { d.landed = true; d.landT = d.t; d.hard = min(1, (abs(d.vy || 0) + d.fast * 0.4) / 30); limp(); }
    }
    d.vy = vh.y; d.still = d.landed && d.fast < 2.6 ? d.still + H : 0;
    const q = { x: cur[10], y: cur[11], z: cur[12], w: cur[13] }, f = rot(q, [0, 0, -1]), u = rot(q, [0, 1, 0]); d.faceUp = f[1] > 0;
    // which way he'll face once he's up: toward his feet if he's on his back, toward his head if he's on his front
    const s = d.faceUp ? -1 : 1, hx = u[0] * s, hz = u[2] * s; if (hypot(hx, hz) > 0.25) d.heading = Math.atan2(-hx, -hz);
  }
  function limp() { for (const [n, , , stiff, hinge] of JOIN) if (!hinge) for (const ax of [AX.AngX, AX.AngY, AX.AngZ]) spring(joints[n], ax, 0, stiff * 0.55 * m, stiff * 0.11 * m); for (const b of parts) { b.setAngularDamping(2.6); b.setLinearDamping(0.5); } }
  function dispose() { for (const b of parts) W.W.removeRigidBody(b); parts.length = 0; }
  return d;
}
void SQRT1_2;

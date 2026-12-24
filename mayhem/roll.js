// mayhem/roll.js — a roll of mesh that gets away. Left on its side on a slope it starts to roll, picks up speed, pays the
// mesh out behind itself, and goes over the top of anybody in front. Stood on its end it stays put.
//
// t.data for a roll: { left: ft still on it, trail: [[x, y, z, ax, az], ...] the mesh on the ground, loose: rolling now }
import { H, ROLL_LEN, ROLL_FT, rollRadius } from './world.js';
import { clamp } from './people.js';
import { emit } from '../shared/bus.js';
import { slopeAt } from '../shared/rise.js';

const { sin, cos, abs, max, hypot, sign, PI, SQRT1_2 } = Math;
export const STAND_Q = { x: SQRT1_2, y: 0, z: 0, w: SQRT1_2 };                 // on its end

export function makeRolls(M) {
  const F = M.folk, { W } = M, e = 1.5;
  const axis = (t) => { const [, , , a, b, g, w] = t.cur; return [2 * (a * g + w * b), 2 * (b * g - w * a), 1 - 2 * (a * a + b * b)]; };
  /** Put one down: flat (and it may roll) or on its end. heading is the way it would roll. */
  function place(x, z, heading, left = ROLL_FT, up = false, v = null) {
    const r = rollRadius(left), t = W.add('roll', { x, z, y: W.gy(x, z) + (up ? ROLL_LEN / 2 : r) + 0.04, heading: heading + PI / 2, q: up ? STAND_Q : null, v, data: { left, trail: [], loose: false } }); size(t); t.body.wakeUp(); return t;
  }
  function size(t) { const r = rollRadius(t.data.left); if (t.data.r !== r) { t.data.r = r; t.cols[0].setRadius(r); t.cols[0].setMass(30 + t.data.left * 1.8); } }
  const O = {}, slope = (x, z) => { slopeAt(x, z, O); return [(W.gy(x + e, z) - W.gy(x - e, z)) / (2 * e) + O.x, (W.gy(x, z + e) - W.gy(x, z - e)) / (2 * e) + O.z]; };

  function step() {
    for (const t of W.things.values()) {
      if (t.kind !== 'roll') continue; const D = t.data; D.trail ||= []; D.left ??= ROLL_FT; if (D.r == null) size(t); const A = axis(t), x = t.cur[0], z = t.cur[2], lying = abs(A[1]) < 0.55, [vx, , vz] = t.vel, sp = hypot(vx, vz); D.sp = sp;
      if (!lying) { D.loose = false; if (t.awake) t.body.setAngularDamping(abs(A[1]) > 0.95 ? 9 : 0.4); continue; } if (D.lay !== true) { D.lay = true; t.body.setAngularDamping(0.4); } const al = hypot(A[0], A[2]) || 1, ax = A[0] / al, az = A[2] / al, rx = az, rz = -ax;   // rx, rz: the way it can roll
      const [gx, gz] = slope(x, z), down = -(gx * rx + gz * rz), hill = hypot(gx, gz), along = vx * rx + vz * rz, low = t.cur[1] - W.gy(x, z) < D.r + 0.5;
      if (abs(down) > 0.035 && t.age > 0.35 && !t.held && low) {               // gravity, with a shove so it really goes
        if (!t.awake) t.body.wakeUp(); const v = clamp(along + down * 44 * M.level * H, -34, 34), slip = (vx * ax + vz * az) * 0.9; t.body.setLinvel({ x: rx * v + ax * slip, y: t.vel[1], z: rz * v + az * slip }, true);
        const turn = clamp((-gx * ax - gz * az) / max(0.05, hill) * sign(v || 1) * 0.25, -0.5, 0.5), w = v / max(0.2, D.r); t.body.setAngvel({ x: -ax * w, y: turn, z: -az * w }, true);
      }
      if (!D.loose && abs(along) > 3.2) { D.loose = true; D.top = 0; M.count.add('rolls'); emit('rollLoose', { x, y: 1, z, q: 0.6 }); }
      if (D.loose) { D.top = max(D.top, sp); if (sp < 0.7) { D.quiet = (D.quiet || 0) + H; if (D.quiet > 0.5) D.loose = false; } else D.quiet = 0; }
      if (abs(along) > 1.2 && D.left > 0) {                                   // pays out behind
        const last = D.trail[D.trail.length - 1], run = last ? hypot(x - last[0], z - last[2]) : 0; if (!last || (run > 0.75 && run < 4)) { D.trail.push([x, max(t.cur[1] - D.r, W.gy(x, z)), z, ax, az]); D.left = max(0, D.left - run); size(t); }
      }
      if (abs(along) > 4) flatten(t, D, rx * sign(along), rz * sign(along), ax, az, abs(along));
    }
  }
  function flatten(t, D, dx, dz, ax, az, sp) {
    for (const p of F.list) {
      if (!F.standing(p) || p.hits.get(t) > 0) continue; const ox = p.st.x - t.cur[0], oz = p.st.z - t.cur[2], side = ox * ax + oz * az, ahead = ox * dx + oz * dz; if (abs(side) > ROLL_LEN / 2 + 0.6) continue;
      if (p.kind !== 'you' && p.mode === 'free' && ahead > 0 && ahead / sp < 0.62 && p.think <= 0) {           // jump clear, if he's looking
        p.think = 1.2; const sees = cos(p.st.heading) * -dz + -sin(p.st.heading) * -dx > -0.35;
        if (p.rng.chance(sees ? 0.55 : 0.12)) { const k = side >= 0 ? 1 : -1; F.knock(p, { v: [ax * k * 14, 8, az * k * 14], spin: [az * k * 2.4, 0, -ax * k * 2.4], by: 'roll', how: 'dive', speed: 5 }); M.count.add('dodges'); continue; }
      }
      if (ahead < -0.6 || ahead > D.r + 0.75 || t.cur[1] - W.gy(p.st.x, p.st.z) > 3.4) continue; p.hits.set(t, 1.5);
      if (F.knock(p, { v: [dx * sp * 0.45, 3.2, dz * sp * 0.45], spin: [dz * 5.5, 0, -dx * 5.5], by: 'roll', how: 'roll', speed: sp })) { const v = t.body.linvel(); t.body.setLinvel({ x: v.x * 0.93, y: 7.5, z: v.z * 0.93 }, true); t.body.setTranslation({ x: t.cur[0], y: t.cur[1] + 0.1, z: t.cur[2] }, true); } // up and over him
    }
  }
  /** The nearest roll within reach of a spot. */
  function near(x, z, reach) { let best = null, bd = reach; for (const t of W.things.values()) { if (t.kind !== 'roll') continue; const A = axis(t), k = clamp((x - t.cur[0]) * A[0] + (z - t.cur[2]) * A[2], -ROLL_LEN / 2, ROLL_LEN / 2), d = hypot(x - t.cur[0] - A[0] * k, z - t.cur[2] - A[2] * k); if (d < bd) { bd = d; best = t; } } return best; }
  return { step, place, near, axis };
}

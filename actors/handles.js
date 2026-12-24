// actors/handles.js: a wheelbarrow in his hands. One wheel in front, him at the handles, and a stiff bar between the two. No three.js.
//
// The wheel only ever rolls the way it points. It never goes sideways. What he does with his feet does two things:
//   pushing the way it points      gets it rolling. It is heavy: it takes a moment to get going, and it takes him along when he lets go
//   (which way that is comes from actors/player.js: by the wheelbarrow, not by the camera)
//   pushing to the side            walks the handles round the wheel, so the nose comes round to where he pushes. Standing still that is a circle with
//                                  the wheel in the middle. feet: 1 it is he who goes to where he pushes (and the nose the other way), 0..1 in between
//   pushing mostly backward        pulls it back, slowly, and it does not turn round
// His own place and heading stay the only thing there is (st.x, st.z, st.heading; that is what goes over the link). Where the wheel is follows from
// them (wheelOf), so everybody who sees him sees the wheelbarrow where it is. What it needs besides is in st.bar, and that is nobody else's business.
//
//   push(st, kind, { dx, dz, top }, dt, world)   one step of him with it in his hands. dx, dz: which way he pushes, 0..1. top: how fast he would go
//   hold(st, kind, world)                        he takes the handles. st.bar.at { x, z, h, soft }: where the wheel stands and which way it points, when it stands
//                                                somewhere. soft: he did not ask for it (work just let go of him), so it comes to him more than he goes to it
//   wheelOf(st, kind)                            where the wheel touches the ground
//   lean(o, now, dt)                             how far it leans over: o.tilt, o.tiltV
import { BARROW_HILL } from './slope.js';
const { sin, cos, abs, min, max, hypot, atan2, exp, sign } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => atan2(sin(a), cos(a)), near = (v, to, s) => (v < to ? min(to, v + s) : max(to, v - s)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Feet from his boots to where the wheel touches, handles in his fists. Measured on the models: the wheel's middle, the two grips, and his hands in the pose. */
export const WHEEL = { barrow: 5.38, mixbarrow: 5 };
/** Feet from where the wheel touches back to the middle of the grips, standing on its legs. */
export const GRIP = { barrow: 4, mixbarrow: 4 };
/** How it feels. Pairs are [empty, full of wet concrete]. Everything to change is here. */
export const FEEL = {
  go: [15, 6.6],        // ft/s faster every second while he pushes
  coast: [5.5, 3.2],    // ft/s slower every second when he lets go of the keys, and
  drag: 0.5,            // that much more for every ft/s it is going
  stop: [18, 9.5],      // the same when he leans back against it
  back: [3.8, 2.7],     // ft/s, pulling it backward
  step: [7.6, 5.6],     // ft/s, his feet going round the wheel
  swing: [11, 5],       // how quickly the swing starts and stops, rad/s every second
  over: 0.72,           // leaning further than this it goes over
  up: 1,                // ft he steps in while he lifts the handles to tip it out
};
/** What he bumps into walls with: feet behind the wheel (0: the nose, null: his own boots), and how wide. */
const ROUND = [[0, 1.12], [1.75, 1.12], [null, 0.85]], TURN = 0.65, SLIDE = 4;

/** What there is to know about his wheelbarrow. load: 0 empty, 1 full of wet concrete, more when it has set. up: 0..1 how far the handles are lifted. */
export const barOf = (st) => (st.bar ||= { on: null, L: 5, v: 0, w: 0, load: 0.6, up: 0, tilt: 0, tiltV: 0, at: null, from: null, hook: null, back: false, wall: 0, nx: 0, nz: 0, avoid: null, hit: 0 });
/** Which one he has in his hands, or null. */
export const wheeled = (st) => (WHEEL[st.carry] ? st.carry : !st.carry && WHEEL[st.prop] ? st.prop : null);
export const longOf = (kind, up = 0) => WHEEL[kind] - FEEL.up * up;
export function wheelOf(st, kind, up = 0) { const L = longOf(kind, up); return { x: st.x - sin(st.heading) * L, z: st.z - cos(st.heading) * L }; }

/** How deep each part of it is in something solid, standing there. */
const D0 = [0, 0, 0], D1 = [0, 0, 0], hit = { i: -1, nx: 0, nz: 0, d: 0 };
function deep(out, world, x, z, h, L, was = null) {
  const fx = -sin(h), fz = -cos(h); hit.i = -1; hit.d = 0;
  for (let i = 0; i < 3; i++) { const s = ROUND[i][0] ?? L, r = world.slide(x - fx * s, z - fz * s, ROUND[i][1]); out[i] = r.hit ? r.depth : 0; const more = out[i] - (was ? was[i] : 0); if (more > 1e-4 && more > hit.d) { hit.i = i; hit.d = more; hit.nx = r.nx; hit.nz = r.nz; } }
  return hit.i < 0;                                                             // true: nothing got any deeper than it was. So one that starts out in a wall can always be pulled out of it
}

/** He takes the handles: his feet slide round to them, and what is too far for his feet the wheelbarrow does, turning on its wheel. */
export function hold(st, kind, world = null) {
  const b = barOf(st), at = b.at, L = b.L = longOf(kind, 0); b.on = kind; b.at = null; b.from = null; b.hook = null; b.back = false; b.wall = 0; b.w = 0; b.tilt = b.tiltV = 0; b.up = 0;
  b.v = max(0, -(st.vx || 0) * sin(st.heading) - (st.vz || 0) * cos(st.heading)); if (!at) return b;
  const dx = at.x - st.x, dz = at.z - st.z, r0 = hypot(dx, dz); if (r0 > 10) return b;
  const S = at.soft ? 1.2 : SLIDE, T = at.soft ? 0.25 : TURN, on = L - r0 > S ? L - r0 - S : r0 - L > S ? L - r0 + S : 0, a0 = r0 > 0.3 ? atan2(-dx, -dz) : at.h, a = a0 + clamp(wrap(at.h - a0), -T, T); let a1 = a; b.from = { x: at.x, z: at.z, h: at.h };
  const fits = (q) => { const X = at.x - sin(q) * on, Z = at.z - cos(q) * on, x = X + sin(q) * L, z = Z + cos(q) * L; if (world?.cross && (world.cross(st.x, st.z, x, z) || world.cross(x, z, X, Z))) return false; /* not to the other side of a fence */ return !b.avoid?.some((o) => hypot(o.x - x, o.z - z) < (o.r || 0.5) + 0.9) && (!world || ROUND.every(([s, r]) => world.free(X + sin(q) * (s ?? L), Z + cos(q) * (s ?? L), r - 0.1))); };
  for (const o of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 3.1]) if (fits(a + o)) { a1 = a + o; break; }
  b.v = 0; b.hook = { x: at.x, z: at.z, a0, a1, r0, on, h0: st.heading, t: 0, T: 0.2 + 0.05 * abs(L - r0) + 0.06 * abs(wrap(at.h - a1)) }; return b;
}
function hooking(st, b, dt, world) {
  const k = b.hook; k.t = min(k.T, k.t + dt); const u = smooth(0, k.T, k.t), a = k.a0 + wrap(k.a1 - k.a0) * u, r = lerp(k.r0, b.L, u), go = k.on * u; let x = k.x - sin(k.a1) * go + sin(a) * r, z = k.z - cos(k.a1) * go + cos(a) * r;
  if (world && u < 1) { const s = world.slide(x, z, 0.85); x = s.x; z = s.z; } st.x = x; st.z = z; st.heading = wrap(k.h0 + wrap(k.a1 - k.h0) * u); if (k.t >= k.T) b.hook = null;
}

export function push(st, kind, { dx = 0, dz = 0, top = 8, feet = 0 }, dt, world = null) {
  let b = barOf(st); if (b.on !== kind) b = hold(st, kind, world); const x0 = st.x, z0 = st.z; b.hit = 0;
  if (b.hook) { hooking(st, b, dt, world); st.vx = st.vz = 0; st.speed = hypot(st.x - x0, st.z - z0) / dt; return b; }
  if (b.v > 0 && !st.vx && !st.vz) b.v = 0;                                     // somebody stopped him (he stood still, was put somewhere else)
  const of = (k) => lerp(FEEL[k][0], FEEL[k][1], min(1.3, b.load)), L0 = b.L, L = b.L = longOf(kind, b.up); let h = st.heading, fx = -sin(h), fz = -cos(h), wx = st.x + fx * L0, wz = st.z + fz * L0;
  if (b.wall > 0) {                                                             // nose against a wall: what is left of the push goes along it, and a hair away from it
    b.wall -= dt; const r = world?.slide(wx - b.nx * 0.35, wz - b.nz * 0.35, ROUND[0][1]); if (r?.hit) { b.wall = 0.2; b.nx = r.nx; b.nz = r.nz; }
    const into = dx * b.nx + dz * b.nz; if (into < 0) { dx -= into * b.nx * 1.12; dz -= into * b.nz * 1.12; if (hypot(dx, dz) < 0.25) dx = dz = 0; }
  }
  const mag = min(1, hypot(dx, dz)), c = mag > 0.05 ? (dx * fx + dz * fz) / hypot(dx, dz) : 0, side = dx * -fz + dz * fx, most = of('step') / WHEEL[kind];
  b.back = mag > 0.05 && c < (b.back ? -0.35 : -0.6);
  // the handles go round the wheel: forward the nose comes round to where he pushes, backward his feet do
  const turn = mag <= 0.05 ? 0 : b.back ? clamp(side, -1, 1) * most * 0.5 : lerp(clamp(wrap(atan2(-dx, -dz) - h) * 4.5, -1, 1) * mag, clamp(side, -1, 1), feet) * most; b.w = near(b.w, turn, of('swing') * dt);
  // and the wheel rolls. It does not care for a push from the side
  let want = mag <= 0.05 ? 0 : b.back ? -of('back') * mag : top * mag * smooth(0.25, 0.9, c), lazy = of('coast') + FEEL.drag * abs(b.v);
  const g = world?.grade ? world.grade(wx, wz, h, 2) : 0, load = min(1.3, b.load), hill = abs(g) > 0.01 && (mag > 0.05 || abs(b.v) > 0.3);      // on a hill it is slow going up and it pulls going down
  if (hill && g > 0 && want > 0) want *= max(0.35, 1 - g * lerp(BARROW_HILL.slow[0], BARROW_HILL.slow[1], load));
  b.v = near(b.v, want, dt * (b.back ? of('stop') : want > b.v ? of('go') : lazy)); if (hill && !(g > 0 && b.v <= 0)) b.v = min(b.v - g * lerp(BARROW_HILL.pull[0], BARROW_HILL.pull[1], load) * dt, 15);

  if (world) deep(D0, world, wx, wz, h, L0);
  if (b.w) { const h1 = h + b.w * dt; if (!world || deep(D1, world, wx, wz, h1, L, D0)) h = h1; else b.w = 0; }      // something in the way of the handles: they stop there
  fx = -sin(h); fz = -cos(h);
  if (b.v) {
    if (world) deep(D0, world, wx, wz, h, L); let k = b.v * dt, ok = !world || deep(D1, world, wx + fx * k, wz + fz * k, h, L, D0);
    if (!ok && hit.i > 0) {                                                    // the pan or his own hip scrapes past something: he steps out round it
      const s = ROUND[hit.i][0] ?? L, across = hit.nx * -fz + hit.nz * fx; if (abs(across) > 0.3) { const a = clamp((hit.d + 0.01) / across / s, -most * 1.5 * dt, most * 1.5 * dt), h1 = h + a, gx = -sin(h1), gz = -cos(h1), k1 = k * 0.7; if (deep(D1, world, wx, wz, h1, L, D0)) { h = h1; fx = gx; fz = gz; if (deep(D1, world, wx + fx * k1, wz + fz * k1, h, L, D0)) { k = k1; ok = true; } else k = 0; } else k = 0; } else k = 0;
    } else if (!ok) { b.nx = hit.nx; b.nz = hit.nz; b.wall = 0.2; k *= 0.5; if (!deep(D1, world, wx + fx * k, wz + fz * k, h, L, D0)) k = 0; }
    if (!ok) { b.hit = abs(b.v); b.v = 0; } wx += fx * k; wz += fz * k;
  }
  st.heading = wrap(h); st.x = wx - fx * L; st.z = wz - fz * L; const roll = max(0, b.v); st.vx = fx * roll; st.vz = fz * roll;      // the way it rolls, not the way his feet go round: the camera looks along it
  st.speed = hypot(st.x - x0, st.z - z0) / dt * (b.v < -0.1 ? -1 : 1); return b;
}

/**
 * One wheel: it leans out of a turn, wobbles over the bumps and goes over when it is run too hard. o: { tilt, tiltV }.
 * sp: how fast it rolls. turn: rad/s. wet: how loose the load is, 0..1. slope: the ground, left to right. level: how wild the yard is. fix: what he does about it.
 */
export function lean(o, { sp = 0, turn = 0, wet = 1, slope = 0, level = 1, time = 0, id = 0, fix = 0 }, dt) {
  if (wet <= 0) { o.tilt *= exp(-dt * 7); o.tiltV *= exp(-dt * 7); return o.tilt; }
  const out = -turn * sp * (0.1 + 0.11 * level) * wet, fall = sin(o.tilt) * (3.2 + 2.6 * wet) * (0.65 + 0.45 * level) * 0.6, bump = sin(time * 7.3 + id * 1.9) * (0.75 + 0.7 * level) * min(1.5, sp / 7.5) * wet;
  const run = sp > 9.2 ? (abs(turn) > 0.3 ? -sign(turn) : sign(o.tilt) || sign(sin(time * 4.1 + id)) || 1) * (sp - 8.5) * (0.36 + 0.36 * level) * wet : 0, back = -o.tilt * lerp(8.4, 4.4, clamp((sp - 5.5) / 7, 0, 1)) - o.tiltV * 2.4;
  o.tiltV += (out + fall + bump + run + slope * 9 + back + fix) * dt; return (o.tilt += o.tiltV * dt);
}

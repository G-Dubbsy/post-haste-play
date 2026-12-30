// actors/player.js — you. Walks, runs, gets in and out of machines, and keeps beside a line when a pass asks.
//
//   const me = makePlayer({ x, z, heading, world, surface, person, machines: [truck, auger] });
//   me.step(dt, input.state, camera.yaw)   fixed step (it steps the machines too)
//   me.draw(dt, alpha)                     once per drawn frame (it draws the machines too)
// me.state is the agreed player: { x, z, heading, speed, mode, pose, carry, path, facing }, plus
//   near: 'truck' | 'auger' | null   what E would get into      busy: getting in or out      slow: 0..1, a pass can hold him back
//   along: ft along the path.      bar: the wheelbarrow in his hands (actors/handles.js): then the wheel is what he turns round, and it has weight
// path = { ax, az, bx, bz, side, max, auto }: side is feet to the right of a to b. forward/back moves along it, up to max.
//   auto: he walks it by himself. facing: -1 makes him face the other way.
// A pass may set state.mode itself; he hops on or off to match.
// lane = { ox, oz, ux, uz, nx, nz, r, v, lo, hi, hold, grab, steer, push, fwd }   a walking job has hold of him (plans/NEXT-fun.md 5.1): he keeps one key down and stays on the line at one speed.
//   ox, oz, ux, uz: where the lane starts and which way it goes. nx, nz: away from the fence, on his side. r: feet off the line. v: ft/s. lo, hi: the ends, feet along it.
//   hold: feet planted. grab: { s, t } or null, while hold is on: he is slid to s feet along the lane (and onto the line) in t seconds, then it is null.
//   steer: true while left and right are the work's (the cut): then only a push straight back or ahead can mean "away".
//   Written here: push, seconds he has been pushing away from the fence, and fwd, -1, 0 or 1 along the lane. Jumped, climbed, sat down on something or set elsewhere: it is null.
import { emit } from '../shared/bus.js';
import { E as EP, mine as myE } from '../shared/press.js';
import { stool } from './poses.js';
import { boarding, boxUp, go } from './aboard.js';
import { wheeled, push, lean, barOf } from './handles.js';
import { makeLeap } from './leap.js';
import { comeDown } from './rungs.js';
import { WX, WEATHER } from '../play/weather.js';
import { FOOT_HILL } from './slope.js';
import { LANE, GRAB } from '../fence/now/dials.js';

const { sin, cos, abs, min, max, hypot, PI, exp } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, near = (v, to, s) => v < to ? min(to, v + s) : max(to, v - s), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(sin(a), cos(a)), smooth = (t) => t * t * (3 - 2 * t);
export const WALK = 8.2, RUN = 16.5, BODY = 0.85, ROOM = 1.7;      // ROOM: how far apart two people stand, from middle to middle
const LOAD = { posts: 0.8, mesh: 0.72, bag: 0.82, rail: 0.85, sticks: 0.85, post: 0.92, teepost: 0.95, roundpost: 0.88, barrow: 0.88, mixbarrow: 0.88, bandsaw: 0.96, winch: 0.94, pounder: 0.88, driver: 0.94, gate: 0.45, pair: 0.88, pairPipe: 0.88, pairGate: 0.88 };
const CARRIED = { mixbarrow: 'barrow', clamshell: 'carry', bandsaw: 'carry', winch: 'carry', pounder: 'carry', driver: 'carry' };      // a big tool in hand between two pieces of work (play/tools.js)
const AUTO = new Set(['idle', 'walk', 'run', 'carry', null, undefined]);

// Held on a line (state.lane). FULL: how far a stick has to be pushed for full speed, LANE.full of its way, as actors/input.js bends it. REST: a worn stick lying still.
const FULL = ((LANE.full - 0.14) / 0.86) ** 1.5, REST = 0.02, OUT = sin(LANE.turn * PI / 180), BACK = cos(120 * PI / 180), TURN = LANE.turn * PI / 180;
/** Something loose in the way: seen from `see` feet, gone round at most `wide` feet further out. near: feet from the start of the line in which no key means back. stuck: seconds of getting nowhere before nothing holds him sideways. after: seconds his own walk takes to come back when the work is over. */
const GO = { near: 2.5, see: 2.5, wide: 5, stuck: 0.5, after: 0.3 };
const SOFT = new Set(['grass', 'dirt', 'gravel']);      // where rain and snow make it slippery
export function makePlayer({ x = 0, z = 0, heading = 0, world = null, surface = () => 'grass', person, machines = [] } = {}) {
  const st = { x, z, heading, speed: 0, mode: 'walk', pose: 'idle', carry: null, path: null, facing: 0, near: null, busy: false, slow: 1, along: 0, lane: null, vx: 0, vz: 0, up: 0, back: 0, rung: 0 };      // up, back: on a ladder, feet over the grass and feet behind where he works. rung: the work says so every step (fence/passes/drive.js)
  const prev = { x, z, heading, up: 0, back: 0, fly: 0 }, leap = makeLeap({ st, world, emit, surface }), find = (k) => machines.find((m) => m.kind === k) || null;
  let on = null, hop = null, spinV = 0, down = false;                                         // on: the machine he is in. hop: getting in or out
  person.obj.rotation.order = 'YXZ';
  person.onStep = (side, sx, sz, v) => { if (!on) emit('step', { surface: surface(sx, sz), x: sx, y: 0, z: sz, q: clamp(v / 16, 0.1, 1), side }); };

  // ── On foot ──
  /** Is he at the narrow end of it (a post, the end of a fence), not at its face? */
  const tip = (s, x, z) => { if (s.r != null) return s.r < 1.6; if (min(s.hx, s.hz) > 0.5) return false; const c = cos(s.rot || 0), n = sin(s.rot || 0), lx = (x - s.x) * c - (z - s.z) * n, lz = (x - s.x) * n + (z - s.z) * c; return s.hx > s.hz ? abs(lx) > s.hx : abs(lz) > s.hz; };
  function walk(dt, input, yaw) {
    if (st.lane) return onLine(dt, input, yaw); if (K) { K = null; fade = GO.after; }      // the work just let go of him: he keeps the speed he had and gets his own walk back over a moment
    const load = LOAD[st.carry || st.prop] ?? 1, s = sin(yaw), c = cos(yaw), dx = -s * input.my + c * input.mx, dz = -c * input.my - s * input.mx, mag = min(1, hypot(dx, dz)); let topV = min((input.run || st.top ? lerp(WALK, RUN, 1) : WALK) * load * st.slow, st.top || 99);      // st.top: working along a fence, at the pace of the work (fence/passes/common.js stride)
    const want = mag > 0.05 ? Math.atan2(-dx, -dz) : null, off = want === null ? 0 : wrap(want - st.heading), v0 = hypot(st.vx, st.vz);
    if (want !== null) {                                                        // turn: snappy at a walk, wider at a run
      const quick = lerp(15, 8.5, clamp((v0 - 6) / 10, 0, 1)); spinV += (clamp(off * 13, -quick, quick) - spinV) * (1 - exp(-dt * 30)); st.heading = wrap(st.heading + spinV * dt);
    } else spinV = near(spinV, 0, 60 * dt);
    if (want !== null && world?.grade) topV *= min(1.08, max(0.6, 1 - world.grade(st.x, st.z, want, 2) * FOOT_HILL));      // slower up a hill
    if (want !== null && spinV) st.heading = abs(off) < 0.01 ? want : st.heading;
    const face = max(0.12, cos(off * 0.62) ** 2), tv = mag * topV * (abs(off) > 0.5 ? face : 1), tx = mag > 0.05 ? dx / hypot(dx, dz) * tv : 0, tz = mag > 0.05 ? dz / hypot(dx, dz) * tv : 0;
    const ex = tx - st.vx, ez = tz - st.vz, e = hypot(ex, ez), a0 = (mag > 0.05 ? (st.vx * tx + st.vz * tz < 0 ? 78 : 46) : 52) * dt * (WX.slick && SOFT.has(surface(st.x, st.z)) ? 1 - WEATHER.feet * WX.slick : 1), a = fade > 0 && mag > 0.05 ? a0 * (1 - 0.8 * fade / GO.after) : a0, k = e > a ? a / e : 1; if (fade > 0) fade -= dt; st.vx += ex * k; st.vz += ez * k;
    let nx = st.x + st.vx * dt, nz = st.z + st.vz * dt;
    if (mag <= 0.05 && !st.fly) for (const q of api.others?.() || []) {      // two people never stand in each other: whoever has nothing to do shuffles over (play/main.js says who is here)
      const ox = nx - q.x, oz = nz - q.z, d = hypot(ox, oz); if (d >= ROOM || q.fly > 0.5 || (q.mode && q.mode !== 'walk')) continue; const k = min(2.6 * dt, ROOM - d), a0 = d > 0.05 ? 0 : st.heading; nx += (d > 0.05 ? ox / d : cos(a0)) * k; nz += (d > 0.05 ? oz / d : -sin(a0)) * k;
    }
    settle(dt, nx, nz, tx, tz);
  }
  /** The last of a step on foot: from st.x, st.z to nx, nz, and what stands there. tx, tz: how fast he wants to go. */
  function settle(dt, nx, nz, tx, tz) {
    if (world) {
      const past = leap.skip, r = world.slide(nx, nz, BODY, past), { hit, nx: hx, nz: hz } = r, deep = r.depth > BODY;
      if (hit) {
        nx = r.x; nz = r.z; const into = st.vx * hx + st.vz * hz; if (into < 0) { st.vx -= into * hx; st.vz -= into * hz; }
        // the end of a fence, a post, a tree: he goes round it at a walk, he does not catch on it
        const tl = hypot(tx, tz), v = hypot(st.vx, st.vz), side = -hz * tx + hx * tz >= 0 ? 1 : -1, gx = -hz * side, gz = hx * side; if (into < 0 && tl > 1 && v < tl * 0.7 && tip(hit, st.x, st.z)) { const w = tl * 0.7, q = world.slide(st.x + gx * w * dt, st.z + gz * w * dt, BODY, past); if (hypot(q.x - st.x, q.z - st.z) > w * dt * 0.5) { nx = q.x; nz = q.z; st.vx = gx * w; st.vz = gz * w; } }
      }
      const blocked = world.crosses(st.x, st.z, nx, nz, leap.skip, true); if (blocked || deep) { const o = (deep && !blocked && !world.wayOut?.(nx, nz, BODY + 0.02, past)) ? null : world.wayOut?.(st.x, st.z, BODY + 0.02, past); if (o) { [st.x, st.z] = o; prev.x = st.x; prev.z = st.z; st.vx = st.vz = st.speed = 0; return; } if (blocked) { nx = st.x; nz = st.z; } }      // wedged between two things: never out the other side of a fence. Inside something (put down there, or it was shut on him): out, the short way
    }
    st.x = nx; st.z = nz; st.speed = hypot(st.x - prev.x, st.z - prev.z) / dt;
  }

  // ── Held on a line while he works (state.lane) ──
  // K: what his key means, kept until he lets go, and the slide of the start. fade: seconds left of getting his own walk back
  let K = null, fade = 0;
  const spin = (dt, to) => { const off = wrap(to - st.heading); spinV += (clamp(off * 13, -12, 12) - spinV) * (1 - exp(-dt * 30)); st.heading = abs(off) < 0.01 ? to : wrap(st.heading + spinV * dt); };
  /** Which way his key takes him. Worked out when it goes down, by the picture at that moment, and it stays that way until it has been up for a while or the stick has gone round. */
  function meaning(dt, l, input, yaw, along) {
    const mx = l.steer ? 0 : input.mx, my = input.my, m = clamp((hypot(mx, my) - REST) / (FULL - REST), 0, 1), first = K.first || (K.steer && !l.steer); K.first = false; K.steer = !!l.steer;      // while left and right are the blade's, a key that is still down when they are his again was down already
    if (!m) { K.up += dt; K.push = 0; if (K.up > LANE.keep - 1e-6) K.way = 0; l.push = l.fwd = 0; return 0; }
    const a = Math.atan2(mx, my), round = !!K.way && abs(wrap(a - K.a)) > TURN, down = !K.way || round; K.up = 0;
    if (down || (K.half && m === 1)) {      // a stick on its way out is read again when it is there
      if (down) K.fresh = !first; K.half = m < 1; K.a = a; const s = sin(yaw), c = cos(yaw), h = hypot(mx, my), dx = (-s * my + c * mx) / h, dz = (-c * my - s * mx) / h;
      K.way = K.fresh && dx * l.nx + dz * l.nz > OUT ? 2 : K.fresh && !l.hold && along - (l.lo ?? -1e9) > GO.near && dx * l.ux + dz * l.uz < BACK ? -1 : 1;      // 2: away from the fence. A key that was down already when the work started is always "on with it": he walked up to a corner with it, and the work goes back past him. The same while he stands planted and right at the start, where there is no way back
    }
    K.push = K.way === 2 ? K.push + dt : 0; l.push = K.push; l.fwd = K.way === 2 ? 0 : K.way; return m;
  }
  const inWay = (l, s, r, loose) => !!world.slide(l.ox + l.ux * s + l.nx * r, l.oz + l.uz * s + l.nz * r, BODY, loose ? (q) => !q.lies : null).hit;
  /** How far off the line he should be: r, or further out where something loose (a barrow, a pile, bags) stands on it. */
  function lineAt(l, s, way) {
    if (!world) return l.r; const busy = (r, loose) => { for (let d = 0; d <= GO.see; d += 0.36) if (inWay(l, s + d * way, r, loose)) return true; return false; };
    if (!busy(l.r, true)) return l.r; for (let r = l.r + 0.25; r <= l.r + GO.wide; r += 0.25) if (!busy(r, false)) return r; return l.r;
  }
  function onLine(dt, input, yaw) {
    const l = st.lane, { ux, uz, nx, nz } = l; if (!K || K.ox !== l.ox || K.oz !== l.oz || K.ux !== ux || K.uz !== uz || K.nx !== nx || K.nz !== nz) K = { ox: l.ox, oz: l.oz, ux, uz, nx, nz, first: true, way: 0, a: 0, up: 0, half: false, fresh: false, push: 0, G: null, still: 0, slack: null };
    const s = (st.x - l.ox) * ux + (st.z - l.oz) * uz, m = meaning(dt, l, input, yaw, s), way = l.fwd, r = (st.x - l.ox) * nx + (st.z - l.oz) * nz, vs = st.vx * ux + st.vz * uz, vr = st.vx * nx + st.vz * nz; fade = 0;
    if (l.hold) spin(dt, Math.atan2(nx, nz)); else if (way) spin(dt, Math.atan2(-ux * way, -uz * way)); else spinV = near(spinV, 0, 60 * dt);      // planted: he faces the fence. Walking: along it
    if (l.hold && l.grab) {      // the start takes hold of him: one smooth move from the speed he had to standing at the first piece, on the line
      const g = l.grab; if (!K.G || abs(K.G.to - g.s) > 1e-6) { const T = max(g.t || GRAB.secs, dt), ds = g.s - s, dr = l.r - r, from = (v, d) => (d > 0 ? clamp(v * T, 0, 3 * d) : clamp(v * T, 3 * d, 0)); K.G = { to: g.s, t: 0, T, ds, dr, ms: from(vs, ds), mr: from(vr, dr) }; }
      const G = K.G, at = (d, v, u) => v * u * (1 - u) * (1 - u) + d * u * u * (3 - 2 * u), u0 = G.t / G.T; G.t += dt; const u1 = G.T - G.t < 1e-6 ? 1 : G.t / G.T, a = at(G.ds, G.ms, u1) - at(G.ds, G.ms, u0), b = at(G.dr, G.mr, u1) - at(G.dr, G.mr, u0);
      st.vx = (ux * a + nx * b) / dt; st.vz = (uz * a + nz * b) / dt; settle(dt, st.x + ux * a + nx * b, st.z + uz * a + nz * b, st.vx, st.vz); if (u1 === 1) { K.G = null; l.grab = null; st.vx = st.vz = 0; } return;
    }
    K.G = null; if (l.grab) l.grab = null;
    if (!way || l.hold) K.slack = null; else if (K.slack !== null && world && abs(s - K.slack) > 0.3 && !inWay(l, s, l.r) && !inWay(l, s + way, l.r)) K.slack = null;
    const goal = way && !l.hold ? lineAt(l, s, way) : l.r, wide = goal > l.r, want = l.hold ? 0 : l.v * m * way * (wide ? LANE.round : 1);
    let v = l.hold ? 0 : near(vs, want, l.v * dt / (want * vs >= 0 && abs(want) > abs(vs) ? LANE.up : LANE.down)); const s1 = clamp(s + v * dt, min(s, l.lo ?? -1e9), max(s, l.hi ?? 1e9)), end = s1 !== s + v * dt; if (end) v = (s1 - s) / dt;
    // sideways: gently onto the line. Pushing away, nothing pulls him back; stopped by something, he goes where he pushes, and only outward
    let to = clamp((goal - r) * 8, -LANE.side, wide ? max(LANE.side, l.v) : LANE.side); if (K.push) to = 0; else if (K.slack !== null) { const mx = l.steer ? 0 : input.mx; to = max(0, ((-sin(yaw) * input.my + cos(yaw) * mx) * nx + (-cos(yaw) * input.my - sin(yaw) * mx) * nz) / hypot(mx, input.my)) * l.v * m; }
    const w = near(vr, to, 24 * dt); st.vx = ux * v + nx * w; st.vz = uz * v + nz * w; settle(dt, st.x + st.vx * dt, st.z + st.vz * dt, ux * want + nx * to, uz * want + nz * to);
    K.still = way && !l.hold && !end && m > 0.5 && st.speed < l.v * 0.1 ? K.still + dt : 0; if (K.still > GO.stuck && K.slack === null) K.slack = s;
  }
  /** With a wheelbarrow in his hands (actors/handles.js). The keys go by the wheelbarrow, wherever the camera looks: W pushes it the way it points, S pulls it back. Walking, D brings its
   *  nose round to the right and A to the left. Standing still he walks round the wheel himself: D he goes to the right, A to the left. Which of the two it is, is settled when he starts to
   *  push sideways; held on while he gets going forward it turns into the other one as he picks up speed, and it never turns back under his thumb. A stick the same. The one in the yard leans in mayhem/barrow.js, the tool here. */
  let clock = 0, feet = 0, aside = false;
  function wheel(dt, input, kind) {
    { const go = hypot(input.mx, input.my), on = input.my > 0.3 * go, v = barOf(st).on === kind ? barOf(st).v : 0; if (abs(input.mx) < 0.15) { aside = false; feet = 0; } else { if (!aside) { aside = true; feet = !on && v < 1.5 ? 1 : 0; } if (on) feet = min(feet, 1 - smooth(clamp((v - 0.4) / 2.6, 0, 1))); } }
    // a stick a little off straight ahead swings it a little. From 45 degrees on, which is W and D together, it is what it is
    let { mx, my } = input; const off = Math.atan2(mx, my) / (PI / 4), l = hypot(mx, my); if (l > 0.05 && abs(off) < 1) { const a = off * (0.22 + 0.565 * off * off * off * Math.sign(off)); mx = sin(a) * l; my = cos(a) * l; }
    const s = sin(st.heading), c = cos(st.heading), dx = -s * my + c * mx, dz = -c * my - s * mx, m = max(1, hypot(dx, dz)), was = st.heading, b = push(st, kind, { dx: dx / m, dz: dz / m, top: min((input.run ? RUN : WALK) * (LOAD[kind] ?? 1) * st.slow * (st.mire ?? 1), st.top || 99), feet }, dt, world); spinV = 0; clock += dt;
    if (kind === 'mixbarrow') { lean(b, { sp: max(0, b.v), turn: wrap(st.heading - was) / dt, wet: 0.6, level: 0.6, time: clock }, dt); b.tilt = clamp(b.tilt, -0.42, 0.42); st.steer = clamp(b.tilt / 0.65, -1, 1); }      // the mix in it is dry: it leans and wobbles, but it stays on its wheel
    if (b.hit > 4) emit('clang', { what: 'barrow', x: st.x - sin(st.heading) * b.L, y: 1.2, z: st.z - cos(st.heading) * b.L, q: clamp(b.hit / 28, 0.12, 0.5) });
  }
  /** On the machine with the post pounder (pose 'ride': fence/passes/drive.js, play/rigride.js). It goes the way the skid steer does: W and S along its own nose, A and D turn it, wherever the camera looks. */
  let turnV = 0; const seated = () => st.pose === 'ride', own = (s) => s.tag === 'yardrig';      // own: the parked machine is solid until the picture knows he sits on it, and it must not push him off its own seat
  function roll(dt, input) {
    const s0 = sin(st.heading), c0 = cos(st.heading), v0 = -(st.vx * s0 + st.vz * c0), top = (st.top || 9) * (1 - 0.3 * abs(input.mx)), want = input.my > 0 ? input.my * top : input.my * top * 0.7, v = near(v0, want, dt * (abs(want) < abs(v0) || want * v0 < 0 ? 24 : 13)), tw = -input.mx * lerp(1.9, 1.25, min(1, abs(v) / 12));
    turnV = near(turnV, tw, dt * (abs(tw) < abs(turnV) ? 14 : 8)); st.heading = wrap(st.heading + turnV * dt); const s = sin(st.heading), c = cos(st.heading); st.vx = -s * v; st.vz = -c * v; let nx = st.x + st.vx * dt, nz = st.z + st.vz * dt;
    if (world) { const r = world.slide(nx, nz, BODY, own); if (r.hit) { nx = r.x; nz = r.z; const into = st.vx * r.nx + st.vz * r.nz; if (into < 0) { st.vx -= into * r.nx; st.vz -= into * r.nz; } } if (world.crosses(st.x, st.z, nx, nz)) { nx = st.x; nz = st.z; st.vx = st.vz = 0; } }
    st.x = nx; st.z = nz; st.speed = -(st.vx * s + st.vz * c); spinV = 0;
  }
  function follow(dt, input) {                                                  // beside the line
    const p = st.path, L = hypot(p.bx - p.ax, p.bz - p.az) || 1, ux = (p.bx - p.ax) / L, uz = (p.bz - p.az) / L, rx = -uz, rz = ux, want = (p.auto ? 1 : input.my > 0 ? input.my : input.my * 0.6) * p.max * st.slow;
    let s = (st.x - p.ax) * ux + (st.z - p.az) * uz, r = (st.x - p.ax) * rx + (st.z - p.az) * rz, v = st.vx * ux + st.vz * uz;
    v = near(v, want, dt * (p.max === 0 ? 46 : abs(want) < abs(v) ? 30 : 26)); const s1 = clamp(s + v * dt, min(s, 0), max(s, L)); if (s1 - s !== v * dt) v = (s1 - s) / dt; s = s1;
    const gap = p.side - r, go = clamp(gap * 5, -9, 9); r += clamp(go * dt, -abs(gap), abs(gap)); { const x = p.ax + ux * s + rx * r, z = p.az + uz * s + rz * r; if (world?.cross?.(st.x, st.z, x, z)) v = 0; else { st.x = x; st.z = z; } }      /* work never takes him through a fence or a wall */ st.vx = ux * v; st.vz = uz * v; st.speed = v; st.along = s;
    const ahead = Math.atan2(-ux, -uz) + (st.facing < 0 ? PI : 0), wide = abs(gap) > 1.5 ? Math.atan2(-(ux * v + rx * go), -(uz * v + rz * go)) : ahead, d = wrap(wide - st.heading); st.heading = wrap(st.heading + clamp(d * min(1, dt * 11), -9 * dt, 9 * dt));
  }

  // ── In and out ──
  /** Every machine whose door you are at, for play/pick.js. */
  function doors() { const L = []; for (const m of machines) if (!m.taken) { let b = null, bd = m.reach; for (const d of m.doorsAt()) { const l = hypot(d.x - st.x, d.z - st.z); if (l < bd) { bd = l; b = d; } } if (b) L.push({ m, d: b, l: bd }); } return L; }
  function nearest() { let best = null, bd = 99; for (const m of machines) if (!m.taken) for (const d of m.doorsAt()) { const l = hypot(d.x - st.x, d.z - st.z); if (l < m.reach && l < bd) { bd = l; best = { m, d }; } } return best; }
  const ground = world?.y ? (x, z) => world.y(x, z) : null;
  function getIn(m, d) { const g = person.going = boarding(m, { x: st.x, z: st.z, h: st.heading }, 1, ground); hop = { m, d, dir: 1, t: 0, walk: g.flat, climb: g.T - g.flat }; st.busy = true; st.mode = m.kind; st.near = null; on = m; st.vx = st.vz = 0; if (m.kind === 'truck') emit('door', { x: d.x, y: 3, z: d.z, open: true }); }
  function getOut(quick = false) {
    const m = on; let d = [...(m.offAt?.() || []), ...m.doorsAt()].find((q) => !world || world.free(q.x, q.z, BODY)) || null;
    if (!d) { for (let i = 0; i < 24 && !d; i++) { const a = i / 24 * PI * 2, q = { side: 0, x: m.state.x + sin(a) * 12, z: m.state.z + cos(a) * 12 }; if (world.free(q.x, q.z, BODY)) d = q; } d ||= m.doorsAt()[0]; }
    st.x = d.x; st.z = d.z; st.heading = m.state.heading + (m.kind === 'truck' ? -d.side * PI / 2 : 0); st.mode = 'walk'; st.speed = st.vx = st.vz = 0; if (quick) { person.going = null; on = null; hop = null; st.busy = false; prev.x = st.x; prev.z = st.z; prev.heading = st.heading; person.jump(st.x, st.z, st.heading); return; }
    const g = person.going = boarding(m, { x: d.x, z: d.z, h: st.heading }, -1, ground), L = g.at(g.spot), a = L[1]; if (!g.keep) st.heading = g.spot.h = Math.atan2(-(d.x - a[0]), -(d.z - a[2])); if (g.dur[0] < 0.05 && !g.keep) st.heading = g.spot.h = Math.atan2(-(d.x - L[2][0]), -(d.z - L[2][2]));      // off a machine he looks the way he stepped down
    hop = { m, d, dir: -1, t: 0, walk: 0, climb: g.T }; st.busy = true; if (m.kind === 'truck') emit('door', { x: d.x, y: 3, z: d.z, open: true });
  }

  /** Nobody works up on the ladder any more: he climbs down the outside of it. True while he does; the keys wait that second. */
  function ladder(dt) {
    prev.up = st.up; prev.back = st.back; const was = down; down = false; if (was) st.busy = false; if (st.rung > 0) { st.rung--; return false; } if (on || st.mode !== 'walk') { st.up = st.back = prev.up = prev.back = 0; return false; }
    if (!st.up && !st.back) return false; const u = st.up; down = comeDown(st, prev, dt); if (down) st.busy = true; if (u && Math.floor(u) !== Math.floor(st.up)) emit('step', { surface: st.up ? 'concrete' : surface(st.x, st.z), x: st.x, y: st.up, z: st.z, q: 0.5 }); return down;
  }
  /** The whole fixed step: him, whatever he is driving, and the parked ones. */
  function step(dt, input, yaw = 0) {
    prev.x = st.x; prev.z = st.z; prev.heading = st.heading; prev.fly = st.fly || 0; let drive = null; const onSteps = ladder(dt); if (on || hop || st.mode !== 'walk') leap.stop(); if (on || hop || onSteps || st.mode !== 'walk') st.lane = K = null;
    if (on?.kind === 'lift' && !hop && on.state.up > 0.02 && st.mode === 'walk') st.mode = 'lift';      // up on the scissor lift nothing takes him off it
    const should = st.mode === 'walk' ? null : find(st.mode); if (should !== on && !(hop && hop.dir < 0)) { if (on) { if (!should && st.path) on.clear?.(st.path); getOut(!!should); } if (should) { on = should; hop = null; person.going = null; st.busy = false; } st.mode = should ? should.kind : 'walk'; } // a pass changed the mode
    if (hop) {
      hop.t += dt; const T = hop.walk + hop.climb; hop.m.door(hop.d.side, hop.t > hop.walk - 0.15 && hop.t < T - 0.06);
      if (hop.t >= T) { if (hop.dir < 0) { on = null; } else emit(hop.m.kind === 'truck' ? 'door' : 'step', { surface: 'concrete', x: hop.d.x, y: 3, z: hop.d.z, open: false, q: 0.7 }); hop.m.door(hop.d.side, false); hop = null; person.going = null; st.busy = false; }
    } else if (on?.kind === 'lift') {                                           // the scissor lift: E brings it down first, he walks to the back, and then he steps off (actors/lift.js)
      if (input.use.pressed) { if (on.state.up > 0.3 && !on.state.settling && !on.leaving) on.say?.('Down first, then off'); on.leaving = true; } if (on.leaving && on.ready) { on.leaving = false; getOut(); } if (on) drive = input;
    } else if (on) { if (input.use.pressed && !st.path && abs(on.state.speed) < 14) { if (on.bit?.depth > 0) later = 1.5; else if (abs(on.state.speed) < 2) getOut(); else leaving = true; } else if (later > 0) { later -= dt; if (!st.path && !(on.bit?.depth > 0)) { later = 0; getOut(); } } if (on) drive = input; }
    else if (!onSteps) {
      const cart = st.path ? null : wheeled(st); if (!cart && st.bar) st.bar.on = null; if (st.path) follow(dt, input); else if (cart) wheel(dt, input, cart); else if (seated()) roll(dt, input); else { const gone = leap.pre(dt, input); if (leap.up) st.lane = null; if (!gone) walk(dt, input, yaw); } if (!seated()) turnV = 0; if (st.path || seated()) leap.stop(); else leap.post(dt);      // a piece of work that moves him comes first
      const n = st.path || seated() ? null : nearest(); st.near = n ? n.m.kind : null; if (n && input.use.pressed && !leap.up) { const c = EP.on ? doors().find((q) => myE('in:' + q.m.kind)) : n; if (c) getIn(c.m, c.d); }
      if (st.pose === 'drive' || st.pose === 'operate') st.pose = 'idle';           // off the machine any way at all (E, hopped, knocked, walked out): never seated on foot
      if (AUTO.has(st.pose) || (st.pose === 'barrow' && !st.carry)) st.pose = st.carry ? 'carry' : st.prop && CARRIED[st.prop] ? CARRIED[st.prop] : st.speed > 11 ? 'run' : st.speed > 0.6 ? 'walk' : 'idle';
    }
    if (leaving && on && !hop) { drive = { ...input, mx: input.mx, my: -Math.sign(on.state.speed) }; if (abs(on.state.speed) < 1.5) { leaving = false, later = 0; on.state.speed = 0; getOut(); drive = null; } } if (!on) leaving = false;   // pressing E while rolling brakes first
    for (const m of machines) if ('rider' in m) m.rider = m === on ? (hop ? hop.dir : 2) : 0;
    for (const m of machines) if (m.puppet && m !== on) m.puppet(dt); else m.update(dt, m === on && !hop ? drive : null, st); leap.ride();       // puppet: the other player has it
    if (on && !(hop && hop.dir < 0)) { const m = on.state; st.x = m.x; st.z = m.z; st.heading = m.heading; st.speed = m.speed; st.along = m.along || 0; st.near = null; }
  }
  let leaving = false, later = 0;

  // ── Picture ──
  const P = person.obj.position, seatAt = P.clone(), seatQ = person.obj.quaternion.clone(); let wasIn = false, box = 0, lift = world?.y ? world.y(x, z) : 0;
  function draw(dt, a = 1) {
    for (const m of machines) m.draw(dt, a);
    const O = person.obj; let off = !!hop && hop.dir < 0 && !person.going;
    if (on && !off) {
      on.obj.updateMatrixWorld(true); on.seat.getWorldPosition(seatAt); on.seat.getWorldQuaternion(seatQ); const s = on.state, act = on.act ? on.act(st) : { pose: on.pose, carry: 'none', steer: on.kind === 'truck' ? clamp(s.steer * 2.6, -1, 1) : s.steer, gas: s.gas || 0, shake: 0 };
      if (hop && person.going) { person.going.t = max(0, hop.t - dt); if (go(person, dt, { x: st.x, z: st.z, h: st.heading, act })) { wasIn = hop.dir > 0; if (!wasIn) { prev.x = st.x; prev.z = st.z; prev.heading = st.heading; } return; } off = hop.dir < 0; }
      if (!off) { if (on.kind === 'lift') act.aloft = s.floor; P.copy(seatAt); O.quaternion.copy(seatQ); if (on.glides) person.jump(P.x, P.z); person.update(dt, act); wasIn = true; return; }
    }
    if (wasIn) { wasIn = false; person.jump(st.x, st.z, st.heading); prev.x = st.x; prev.z = st.z; prev.heading = st.heading; }
    const px = lerp(prev.x, st.x, a), pz = lerp(prev.z, st.z, a), gy = world?.y ? world.y(px, pz) : 0; lift += (gy - lift) * min(1, dt * 14); const hh = prev.heading + wrap(st.heading - prev.heading) * a, bk = lerp(prev.back, st.back, a), want = stool(st.pose), act = { pose: st.pose || 'idle', carry: st.carry || st.prop, speed: st.speed, steer: st.steer || 0, gas: st.gas || 0 };
    if (want && !box && !person.going) { person.going = boxUp({ x: P.x, z: P.z, h: hh }, want, ground); box = want; } if (person.going) { lift = gy; if (go(person, dt, { x: px, z: pz, h: hh, act })) return; if (st.mode === 'ride') O.visible = false; }
    box = near(box, want, dt * 4.5); person.over = lerp(prev.fly || 0, st.fly || 0, a) + lerp(prev.up, st.up, a) + box; P.set(px + sin(hh) * bk, lift + person.over, pz + cos(hh) * bk); O.rotation.set(st.tip || 0, hh, 0);
    person.update(dt, act);
  }
  const api = { /** Who else stands about here, their states. Set from outside. */ others: null, state: st, step, draw, leap, person, machines, doors, /** On the scissor lift: what the work from it needs (fence/passes), or null. */ lift: () => (on?.kind === 'lift' && !hop && !on.leaving ? { stop: on.state.stop, up: on.state.up, moving: !!on.moving, x: on.state.x, z: on.state.z, h: on.state.heading } : null), /** Up onto this machine by this door, now (play/grabs.js). */ getOn(m, d) { if (on || hop || st.busy || st.path || m.taken) return false; getIn(m, d); return true; }, /** Out of the seat, now. */ eject() { person.going = null; if (on) getOut(true); later = 0; leaving = false; }, get on() { return on; }, get hopping() { return !!hop; },
    jump(nx, nz, h = st.heading) { leap.stop(); st.lane = K = null; if (person.going && !person.going.seat) person.going = null; st.x = prev.x = nx; st.z = prev.z = nz; st.heading = prev.heading = h; st.vx = st.vz = st.speed = 0; person.jump(nx, nz, h); } };
  return api;
}

// mayhem/barrow.js — a contractor wheelbarrow of concrete: wobbly on its single wheel.
// Walk steady and you can wheel wet concrete anywhere; sprint or whip a sharp turn and it tips and spills a concrete
// splat that starts slippery and hardens into a lump. That costs a bag. There is nothing else to do with it but take it, push it and set it down: it is full
// whenever there are bags of concrete near it (M.yard.mix, play/mix.js), and empty when there are none.
// No three.js: plain physics + state, drawn by mayhem/view.js and synced via duo/wire.js.
// How it is pushed is in actors/handles.js: it rolls on its front wheel and he walks round that. His place and heading say where it is, so whoever
// sees him puts it there (seat): the host for the friend, and mirror() on the friend's own computer, where nothing is worked out but this.
import { H, engine } from './world.js';
import { clamp, lerp, wrap } from './people.js';
import { emit } from '../shared/bus.js';
import { KEEP } from '../play/mix.js';
import { barOf, lean, longOf, wheelOf, wheeled, FEEL, WHEEL, GRIP } from '../actors/handles.js';
import { stopFor, giveWay } from '../actors/carts.js';
import { scaleOf } from './knock.js';

const { sin, cos, abs, min, max, hypot, sign, atan2, PI } = Math;
/** On the model (mayhem/shapes.js): how high the axle is over the ground and how far in front of its middle. Tipped back by HELD the grips are in his fists. FILL: seconds to come up full. DRY: seconds it stays empty after a spill. */
const AXLE = [0.6, 1.935], HELD = 0.303, PULL = 0.32, SWING = 0.45, FILL = 0.6, DRY = 1.5;
/** How fast it has to roll, ft/s, before the one it runs into stumbles. Slower and he only steps aside. Scaled by how wild the yard is. */
const NOSE = 9.5;

function quatYXZ(y, x, z) {
  const cy = cos(y / 2), sy = sin(y / 2), cx = cos(x / 2), sx = sin(x / 2), cz = cos(z / 2), sz = sin(z / 2);
  return {
    x: cy * sx * cz + sy * cx * sz,
    y: sy * cx * cz - cy * sx * sz,
    z: cy * cx * sz - sy * sx * cz,
    w: cy * cx * cz + sy * sx * sz,
  };
}

export function makeBarrows(M) {
  const F = M.folk, { W } = M, splats = [];
  let nextSplat = 1;

  function place(x, z, heading = 0, { fill = 1 } = {}) {
    const t = W.add('barrow', {
      x, z, heading,
      data: { fill, tilt: 0, tiltV: 0, dry: 0, bags: fill > 0.1 ? 99 : 0, pusher: null, lastH: heading },
    });
    return t;
  }

  /** Nearest free wheelbarrow within reach ft. */
  function near(x, z, reach = 4.4) {
    let best = null, bd = reach;
    for (const t of W.things.values()) {
      if (t.kind !== 'barrow' || t.gone || t.data.pusher) continue;
      const d = hypot(t.cur[0] - x, t.cur[2] - z);
      if (d < bd && abs(t.cur[1] - W.gy(x, z)) < 3.2) { bd = d; best = t; }
    }
    return best;
  }

  /** How many posts the bags near it are good for: 0 none. Without a yard round it (the checks) it stays as it was put there. */
  const bagsAt = (t) => (M.yard?.mix ? M.yard.mix.at(t.cur[0], t.cur[2], t.data.fill > 0.5 ? KEEP : 0, t.id) : t.data.bags), upY = (t) => 1 - 2 * (t.cur[3] ** 2 + t.cur[5] ** 2);
  /** Full while there are bags near it, empty when there are none, when it lies on its side and just after a spill. The host works it out, the friend is told. */
  function fillUp(t) {
    const D = t.data; if (D.dry > 0) D.dry -= H; D.bags = bagsAt(t); D.calm = hypot(...t.vel) < 1.5 ? (D.calm || 0) + H : 0; const on = D.bags > 0 && !(D.dry > 0) && (D.pusher || D.glide || (D.fill > 0.5 ? upY(t) > 0.42 : upY(t) > 0.85 && D.calm > 0.5));      // empty, it has to stand on its legs, and still: rocking on its edge it would fill, go over once more and cost another bag
    D.fill = on ? min(1, D.fill + H / FILL) : max(0, D.fill - H / FILL);
  }

  function addSplat(x, z, by = null, r = 1.65) {
    const s = { id: nextSplat++, x, z, r, wet: 1, age: 0, by };
    splats.push(s);
    if (splats.length > 14) splats.shift();
    // splash anyone standing right beside the spill
    for (const q of F.list) {
      if (hypot(q.st.x - x, q.st.z - z) < r + 2.8) {
        q.mud.front = min(1, q.mud.front + 0.35);
        q.mud.back = min(1, q.mud.back + 0.25);
        q.mud.n++;
      }
    }
    return s;
  }

  function setKin(t, on) {
    const R = engine();
    if (!R || !t.body) return;
    t.kinematic = on;
    t.body.setBodyType(on ? R.RigidBodyType.KinematicPositionBased : R.RigidBodyType.Dynamic, true);
    if (!on) t.body.wakeUp();
  }

  /** How heavy it is to push: st.slow, and how much of its weight he feels. */
  const slowOf = (D) => (D.fill < 0.1 ? 0.98 : 0.84), loadOf = (D) => (D.fill < 0.1 ? 0 : 1);
  /** Where it stands: its wheel and the way it points, for hold(). One lying on its side points where it lies. */
  function standOf(t) { const [x, , z, a, b, c, w] = t.cur, dx = -2 * (a * c + w * b), dz = -(1 - 2 * (a * a + b * b)), l = hypot(dx, dz) || 1; return { x: x + dx / l * AXLE[1], z: z + dz / l * AXLE[1], h: l > 0.2 ? atan2(-dx / l, -dz / l) : 0 }; }
  /** Where to take hold of it (play/grabs.js): its grips, where he stands with it, and its nose. */
  function gripOf(t) { const s = standOf(t), at = (k) => [s.x + sin(s.h) * k, s.z + cos(s.h) * k], [x, z] = at(GRIP.barrow); return { x, z, stand: at(WHEEL.barrow), body: at(1) }; }
  /** Where it is with him at the handles: the wheel on the ground, the grips in his fists, leaning over by tilt round the wheel. */
  function seat(s, tilt, out) {
    const h = s.heading, w = wheelOf(s, 'barrow'), fx = -sin(h), fz = -cos(h), gy = W.gy(w.x, w.z), pitch = -(HELD + atan2(W.gy(s.x, s.z) - gy, longOf('barrow') - 1.2)), q = quatYXZ(h, pitch, tilt);
    const a = AXLE[0], b = AXLE[1], ay = cos(pitch) * a * cos(tilt) + sin(pitch) * b, back = sin(pitch) * a * cos(tilt) - cos(pitch) * b;      // from its middle to the axle, turned: up and back
    out[0] = w.x + fx * back; out[1] = gy + a * cos(tilt) - ay; out[2] = w.z + fz * back; out[3] = q.x; out[4] = q.y; out[5] = q.z; out[6] = q.w; return out;
  }
  /** The same, on its legs. */
  function stood(x, z, h, out = []) { const q = quatYXZ(h, 0, 0), bx = x + sin(h) * AXLE[1], bz = z + cos(h) * AXLE[1]; out[0] = bx; out[1] = W.gy(bx, bz) + 0.04; out[2] = bz; out[3] = q.x; out[4] = q.y; out[5] = q.z; out[6] = q.w; return out; }
  /** From where it stood into his hands: k 0..1. */
  function blend(a, b, k) { let d = 0; for (let i = 3; i < 7; i++) d += a[i] * b[i]; const s = d < 0 ? -1 : 1; for (let i = 0; i < 7; i++) b[i] = i < 3 ? lerp(a[i], b[i], k) : lerp(a[i] * s, b[i], k); const l = hypot(b[3], b[4], b[5], b[6]) || 1; for (let i = 3; i < 7; i++) b[i] /= l; return b; }
  const ease = (k) => k * k * (3 - 2 * k), now7 = [0, 0, 0, 0, 0, 0, 1];
  /** His own hands go to it: on the computer that moves him. */
  function reach(p, t) { const b = barOf(p.st); b.at = standOf(t); b.on = null; b.avoid = M.holes?.list?.() || null; b.load = loadOf(t.data); }

  function grab(p, t) {
    if (!t || t.gone || t.kind !== 'barrow' || t.data.pusher || p.mode !== 'free' || F.driving(p)) return false;
    const D = t.data;
    D.pusher = p; D.tilt = 0; D.tiltV = 0; D.lastH = p.st.heading; D.rest = t.cur.slice(); D.k = 0; D.glide = null; D.held = false; if (!p.puppet) reach(p, t);
    p.barrow = t; p.st.carry = 'barrow'; p.pipe = null;
    setKin(t, true);
    emit('clang', { who: p.id, what: 'barrow', x: t.cur[0], y: 1.5, z: t.cur[2], q: 0.2 });
    return true;
  }

  /** Where it can stand while he works: about 5 ft from him on his own side of the fence, clear of the holes and posts, as near as can be to where it is. side: { ax, az, ux, uz }, the line he works on. */
  function parkAt(p, t, side = null, clear = []) {
    const s = p.st, R = 4.8, off = (x, z) => (x - side.ax) * -side.uz + (z - side.az) * side.ux, mine = side ? sign(off(s.x, s.z)) || 1 : 0; let best = null, bd = 1e9;
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * 2 * PI, x = s.x + sin(a) * R, z = s.z + cos(a) * R; if (side && off(x, z) * mine < 3.4) continue;
      if (clear.some((q) => hypot(q.x - x, q.z - z) < 3.4) || (M.world && (!M.world.free(x, z, 1.7) || M.world.cross?.(s.x, s.z, x, z)))) continue;
      const d = hypot(x - t.cur[0], z - t.cur[2]); if (d < bd) { bd = d; best = [x, z]; }
    }
    return best;
  }

  /** How fast it rolls: what he does along the way it points. The friend's steps come in jerks: never more than his pace over the last quarter second, or a jerk is taken for a run. */
  const rollOf = (p) => { const v = -p.vx * sin(p.st.heading) - p.vz * cos(p.st.heading); return p.puppet ? min(v, p.pace || 0) : v; };
  function loose(p) {
    const t = p.barrow, s = p.st; p.barrow = null; if (t) t.data.pusher = null;
    if (s.carry === 'barrow') s.carry = null;
    if (s.pose === 'barrow') s.pose = 'idle';
    s.steer = 0; s.slow = 1; s.gas = 0;
  }
  /** Set the wheelbarrow down cleanly on its legs. from: where he stood when he let go, { x, z, h } (the friend says so himself). on: ft further that it rolls first. to: [x, z], he swings it over there, upright, and it stands. */
  function release(p, from = null, on = 0, to = null) {
    const t = p.barrow;
    if (!t) return false;
    const s = from || { x: p.st.x, z: p.st.z, h: p.st.heading }, h = s.h, fx = -sin(h), fz = -cos(h), L = WHEEL.barrow, v = clamp(rollOf(p), 0, 7);
    loose(p); if (t.gone) return true;
    if (to && hypot(to[0] - s.x, to[1] - s.z) < 9) { t.data.tilt = t.data.tiltV = 0; t.data.glide = { k: 0, from: t.cur.slice(), to: standing(to, h) }; return true; }
    const free = (d) => !M.world || (M.world.free(s.x + fx * (L + d), s.z + fz * (L + d), 1) && M.world.free(s.x + fx * (L + d - 1.75), s.z + fz * (L + d - 1.75), 1)); while (on > 0 && !free(on)) on = max(0, on - 0.4);
    const c = stood(s.x + fx * (L + on), s.z + fz * (L + on), h);
    setKin(t, false);
    t.body.setTranslation({ x: c[0], y: c[1], z: c[2] }, true);
    t.body.setRotation({ x: c[3], y: c[4], z: c[5], w: c[6] }, true);
    t.body.setLinvel({ x: fx * v * 0.45, y: 0, z: fz * v * 0.45 }, true);
    t.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    t.data.tilt = 0; t.data.tiltV = 0; t.shovedT = M.time + 1.5;
    emit('thud', { who: p.id, what: 'barrow', x: c[0], y: c[1] + 0.4, z: c[2], q: 0.25 });
    return true;
  }
  /** Off his feet, or down a hole: he lets go. It stays up on its legs where it was, past the hole if there was one. Going fast it tips over there. */
  function letGo(p, why) {
    const t = p.barrow; if (!t) return; const v = rollOf(p); if (v > 7.2) return tip(t, p, sign(t.data.tilt) || 1, true); release(p, null, why === 'hole' ? 2.7 : 0);
  }

  /** What was in it is on the grass, and that was a bag of concrete: 1 when there was one to lose. The bag itself goes at the next step (bill): he may have gone over by tripping on that very bag,
   *  and whoever is still busy with it would push a body that is gone. That stops the physics for good. */
  const bill = [];
  function lost(D, x, z, id = null) { D.fill = 0; D.dry = DRY; if (id !== null && M.yard?.mix?.wet?.(id)) { bill.push([x, z, id]); return 0; } if (!M.yard?.mix?.costs(x, z)) return 0; bill.push([x, z]); return 1; }
  /** Tip over: throws the handles loose, dumps wet concrete into a splat, stumbles/knocks the pusher. */
  function tip(t, p = null, dir = 1, hard = false) {
    if (!t || t.gone) return;
    const D = t.data, h = p ? p.st.heading : Math.atan2(-(t.vel[0] || 0), -(t.vel[2] || -1));
    const rx = cos(h), rz = -sin(h), fx = -sin(h), fz = -cos(h);
    const side = dir >= 0 ? 1 : -1;
    const bx = t.cur[0], bz = t.cur[2], gy = W.gy(bx, bz);
    if (p && p.barrow === t) {
      D.pusher = null; loose(p);
    }
    if (t.kinematic) setKin(t, false);
    kicked(bx, bz, 6); t.shovedT = M.time + 1.5;                                  // it lands on nobody, and what it knocks aside neither
    const sp = p ? hypot(p.vx, p.vz) : 4;
    t.body.setTranslation({ x: bx, y: gy + 0.55, z: bz }, true);
    t.body.setLinvel({ x: (p ? p.vx * 0.55 : 0) - rx * side * (4 + sp * 0.25) + fx * 2.5, y: 3.8, z: (p ? p.vz * 0.55 : 0) - rz * side * (4 + sp * 0.25) + fz * 2.5 }, true);
    t.body.setAngvel({ x: fz * side * 4.5, y: side * 1.4, z: -fx * side * 4.5 }, true);

    if (D.fill > 0.15) {
      // Wet concrete spills out to the low side
      const sx = bx - rx * side * 1.7 + fx * 0.8, sz = bz - rz * side * 1.7 + fz * 0.8, cost = lost(D, bx, bz, t.id);
      addSplat(sx, sz, p?.id || null, 1.75);
      M.count.spill(p?.id);
      emit('barrowTip', { who: p?.id || null, x: sx, y: gy + 0.5, z: sz, wet: 1, q: 0.95, cost });
      if (p && p.kind === 'you') M.kick = max(M.kick, 0.45);
      if (p && !p.going && F.canFall(p)) {
        if ((hard || sp > 9.5) && M.level >= 0.8) {
          F.knock(p, { v: [-rx * side * 8 + fx * 4, 6.2, -rz * side * 8 + fz * 4], spin: [fz * side * 4, 0, -fx * side * 4], by: 'barrow', how: 'barrow', speed: max(12, sp) });
        } else {
          F.stumble(p, -rx * side * 9 + fx * 3, -rz * side * 9 + fz * 3, { dur: 0.65, by: 'barrow' });
        }
      }
    } else {
      emit('clang', { who: p?.id || null, what: 'barrow', x: bx, y: gy + 0.6, z: bz, q: 0.55 });
    }
    D.tilt = 0; D.tiltV = 0;
  }

  /** On its legs with its middle there. */
  function standing([x, z], h) { const q = quatYXZ(h, 0, 0); return [x, W.gy(x, z) + 0.04, z, q.x, q.y, q.z, q.w]; }
  /** On its way to where it will stand. */
  function stepGlide(t) {
    const D = t.data, g = D.glide; g.k = min(1, g.k + H / SWING); const c = blend(g.from, g.to.slice(), ease(g.k)), at = { x: c[0], y: c[1], z: c[2] }, q = { x: c[3], y: c[4], z: c[5], w: c[6] };
    if (g.k < 1) { t.body.setNextKinematicTranslation(at); t.body.setNextKinematicRotation(q); return; }
    D.glide = null; setKin(t, false); t.body.setTranslation(at, true); t.body.setRotation(q, true); t.body.setLinvel({ x: 0, y: 0, z: 0 }, true); t.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    emit('thud', { who: null, what: 'barrow', x: c[0], y: c[1] + 0.4, z: c[2], q: 0.25 });
  }

  function stepPushed(t, p, you, inp) {
    const D = t.data, s = p.st;
    if (p.mode !== 'free' || F.driving(p) || p.working) { if (p.working) release(p, null, 0, parkAt(p, t)); else if (F.driving(p)) release(p); else letGo(p, p.mode === 'inHole' ? 'hole' : p.mode); return; }

    const h = s.heading, rx = cos(h), rz = -sin(h), sp = max(0, rollOf(p)), turn = clamp(wrap(h - D.lastH) / H, -3, 3);
    D.lastH = h;

    s.slow = slowOf(D); s.pose = 'barrow'; const own = !p.puppet && s.bar;
    if (own) { own.load = loadOf(D); if (own.hit > 3) D.tiltV += (sign(D.tilt) || 1) * own.hit * (own.hit > 9.2 ? 0.45 : 0.16); }

    // Single-wheel wobble: stable at a steady walk, wild if sprinting or turning sharp
    const e = 1.2; lean(D, { sp, turn, wet: D.fill > 0.1 ? 1 : 0, level: M.level, time: M.time, id: t.id, slope: (W.gy(t.cur[0] + rx * e, t.cur[2] + rz * e) - W.gy(t.cur[0] - rx * e, t.cur[2] - rz * e)) / (2 * e), fix: p === you && inp ? -inp.mx * 0.9 * (sp > 2 ? 1 : 0) : 0 }, H);

    const c = seat(s, D.tilt, now7); if (D.k < 1) { D.k = min(1, D.k + H / PULL); blend(D.rest, c, ease(D.k)); }
    t.body.setNextKinematicTranslation({ x: c[0], y: c[1], z: c[2] });
    t.body.setNextKinematicRotation({ x: c[3], y: c[4], z: c[5], w: c[6] });
    s.steer = clamp(D.tilt / 0.65, -1, 1);

    // Over-tipped -> spill!
    if (abs(D.tilt) > FEEL.over) tip(t, p, sign(D.tilt) || 1, sp > 9);
  }

  // ── It and everybody else (actors/carts.js) ── it stops against people and other wheelbarrows, they step aside, and nobody goes down because of it.
  const about = () => F.list.filter((q) => F.here(q) && !F.driving(q)).map((q) => q.st), pushes = (p) => (F.standing(p) && p.mode !== 'inHole' && !p.working && !F.driving(p) ? wheeled(p.st) : null);      // while he stumbles or laughs too: it is still there
  /** Whoever plays on this page has taken his step with it. */
  function meet(p) { if (pushes(p)) stopFor(p.st, p.prev, about(), M.world); }
  /** Out of its way: the crew on the host's page, everybody else on his own. */
  function way(p, from = null) { if (F.standing(p) && p.mode !== 'inHole' && !p.working && giveWay(p.st, from || F.list.filter((q) => q !== p && pushes(q)).map((q) => q.st), H, M.world, p.prev) > 0.02) kicked(p.st.x, p.st.z, 1.8); }
  /** What lies in its way is shoved aside, by it, by whoever steps out of its way and by anybody's boots. That is not somebody throwing it at him, or at the man beside him (flying() in mayhem/index.js). */
  function kicked(x, z, r) { for (const q of W.things.values()) if (q.kind !== 'barrow' && hypot(q.cur[0] - x, q.cur[2] - z) < r + (q.K.long || 0) / 2 && (hypot(...q.vel) < 7 || q.shovedT > M.time)) q.shovedT = M.time + 0.8; }
  /** Run into at a run he stumbles, on his feet. How fast it rolls counts, not how fast he comes himself: two at a walk are not a run. */
  function nose(p) {
    const kind = pushes(p); if (!kind) return; { const w = wheelOf(p.st, kind); kicked((w.x * 2 + p.st.x) / 3, (w.z * 2 + p.st.z) / 3, 4); } const h = p.st.heading, fx = -sin(h), fz = -cos(h), v = rollOf(p), w = wheelOf(p.st, kind); if (v < NOSE * lerp(1.7, 1, M.level)) return;
    for (const q of F.list) {
      if (q === p || q.mode !== 'free' || q.working || !F.canFall(q) || q.hits.get(p.id) > 0) continue; const dx = q.st.x - w.x, dz = q.st.z - w.z, a = dx * fx + dz * fz, b = dx * -fz + dz * fx; if (a > 2.3 || a < -0.6 || abs(b) > 1.75) continue;
      const k = sign(b) || 1, l = hypot(1, 0.6), nx = (fx * 0.6 - fz * k) / l, nz = (fz * 0.6 + fx * k) / l; q.hits.set(p.id, 0.8); if (F.stumble(q, nx * v * 0.9, nz * v * 0.9, { by: p.id })) q.tripIn = max(q.tripIn, 1.2);
      emit('clang', { who: q.id, by: p.id, what: 'barrow', x: w.x, y: 1.4, z: w.z, q: clamp(v / 26, 0.15, 0.6) });
    }
  }

  /** On the friend's computer: a wheelbarrow somebody holds is drawn where that somebody is, not where the host had it a moment ago. */
  function mirror(you, inp) {
    if (you.mode !== 'free') { you.holds = null; if (you.st.carry === 'barrow') you.st.carry = null; }
    // the host did not give it to him (he saw him still on the ground, or somebody else had it first): his hands are empty again, or he walks about with a wheelbarrow that is only on his own screen
    let gave = false; const h = you.holds; if (h && h.data.pusher === you.id) h.mineT = null; else if (h && h.mineT !== null && M.time > h.mineT) { gave = true; you.holds = null; you.st.carry = null; if (you.st.pose === 'barrow') you.st.pose = 'idle'; you.st.slow = 1; you.st.steer = 0; }
    for (const t of W.things.values()) {
      if (t.kind !== 'barrow' || t.gone) continue; const D = t.data; D.bags = bagsAt(t); let p = you.holds === t ? you : F.list.find((q) => q.id === D.pusher) || null; if (p === you && you.st.carry !== 'barrow') p = you.holds = null;
      if (!p || p.mode !== 'free') { t.inHand = null; if (t.stays) { if ((!D.pusher && !t.staysK) || M.time > t.staysTill) { t.rest = t.cur.slice(); t.stays = null; } else if (t.staysK) { t.staysK = min(1, t.staysK + H / SWING); const c = blend(t.staysFrom, t.stays.slice(), ease(t.staysK)); for (let i = 0; i < 7; i++) t.cur[i] = c[i]; } else for (let i = 0; i < 7; i++) t.cur[i] = t.stays[i]; } continue; }
      if (t.inHand !== p) { t.inHand = p; t.rest = t.prev.slice(); t.k = 0; }
      const s = p.st; if (p === you) { barOf(s).load = loadOf(D); s.slow = slowOf(D); s.pose = 'barrow'; }
      seat(s, D.tilt || 0, t.cur); if (t.k < 1) { t.k = min(1, t.k + H / PULL); blend(t.rest, t.cur, ease(t.k)); }
    }
    return gave;
  }
  /** The friend takes the handles or lets go: his own picture does not wait for the host. */
  function take(you, t) { you.holds = t; t.mineT = M.time + 1.6; reach(you, t); }
  function leave(you, to = null) { const s = you.st, t = you.holds || [...W.things.values()].find((q) => q.kind === 'barrow' && q.data.pusher === you.id), w = wheelOf(s, 'barrow'); you.holds = null; s.gas = 0; s.steer = 0; if (t) { t.stays = stood(w.x, w.z, s.heading); t.staysTill = M.time + 1.2; t.staysK = 0; if (to) { t.staysFrom = t.cur.slice(); t.staysK = 1e-6; t.stays = standing(to, s.heading); } } return to ? [s.x, s.z, s.heading, ...to] : [s.x, s.z, s.heading]; }

  function stepSplats() {
    for (const sp of splats) {
      sp.age += H;
      if (sp.wet > 0) sp.wet = max(0, sp.wet - H / 28);
      if (sp.age < 0.45 || M.level <= 0) continue;
      for (const p of F.list) {
        if (!F.canFall(p) || p.working || p.mode !== 'free' || p.tripIn > 0 || p.y + (p.st.fly || 0) > 0.1 || p.st.bar?.hook) continue;      // (stepping to the handles is not running)
        const d = hypot(p.st.x - sp.x, p.st.z - sp.z);
        if (d > sp.r) continue;
        const v = hypot(p.vx, p.vz);
        if (sp.wet > 0.25 && v > 7.2) {
          p.tripIn = 1.2;
          p.mud.front = min(1, p.mud.front + 0.3); p.mud.n++;
          const dx = p.vx / v, dz = p.vz / v;
          if (M.level >= 0.8 && v > 10.5 && p.rng.chance(0.65)) {
            F.knock(p, { v: [dx * v * 1.1, 6.2, dz * v * 1.1], spin: [-dz * 4.6, p.rng.range(-2, 2), dx * 4.6], by: 'concrete', how: 'trip', speed: v });
          } else {
            F.stumble(p, dx * v * 0.9, dz * v * 0.9, { dur: 0.6, by: 'concrete' });
          }
          emit('dirt', { who: p.id, x: sp.x, y: 0.3, z: sp.z, wet: 1, q: 0.75 });
        } else if (sp.wet <= 0.25 && v > 10.5 && d < sp.r * 0.72) {
          p.tripIn = 1.1;
          if (p.rng.chance(0.55 * M.level)) {
            const dx = p.vx / v, dz = p.vz / v;
            F.knock(p, { v: [dx * v * 1.1, 5.8, dz * v * 1.1], spin: [dz * 4, 0, -dx * 4], by: 'concrete', how: 'trip', speed: v });
          }
        }
      }
    }
  }

  // Standing there with concrete in it: whoever walks by goes round it and whoever works beside it leaves it standing. A run into it, a machine or a thing thrown at it still puts it over
  const FAST = 9.2, stands = (t) => t.data.fill > 0.5 && !t.data.pusher && !t.data.glide && upY(t) > 0.9, turnOf = (t) => Math.atan2(2 * (t.cur[6] * t.cur[4] + t.cur[3] * t.cur[5]), 1 - 2 * (t.cur[4] ** 2 + t.cur[3] ** 2));
  function aside(p) {
    if (p.mode !== 'free' || p.working || F.driving(p) || p.barrow || p.st.carry === 'barrow' || p.st.path || hypot(p.vx, p.vz) > FAST) return; const s = p.st;
    for (const t of W.things.values()) {
      if (t.kind !== 'barrow' || t.gone || !stands(t)) continue; const h = turnOf(t), dx = s.x - t.cur[0], dz = s.z - t.cur[2], k = clamp(dx * -sin(h) + dz * -cos(h), -1.5, 1.5), ox = dx + sin(h) * k, oz = dz + cos(h) * k, d = hypot(ox, oz); if (d >= 2 || d < 1e-3) continue;
      const x = s.x + ox / d * (2 - d), z = s.z + oz / d * (2 - d), r = M.world ? M.world.slide(x, z, 0.8) : { x, z }; s.x = r.x; s.z = r.z;
    }
  }
  // the friend's steps come over the link in jerks, up to 20 ft/s for a frame while he only walks: his pace is taken over a quarter of a second, and it takes more to call it a run
  // only a player puts it over by running into it: a helper dashes to his place at 14 ft/s as a Project starts, right through it, and it lay there empty before anybody had touched it
  const pace = (p) => (p.puppet ? (p.pace || 0) - 2.8 : hypot(p.vx, p.vz));
  function hold(t) {
    const D = t.data; let slow = false, fast = false; if (stands(t)) for (const p of F.list) { if (F.driving(p) || hypot(p.st.x - t.cur[0], p.st.z - t.cur[2]) > 5.5) continue; if (p.kind === 'you' && !p.working && pace(p) > FAST) fast = true; else slow = true; }
    const want = slow && !fast && (D.held || hypot(...t.vel) < 1.5); if (want !== !!D.held) { D.held = want; setKin(t, want); }
  }

  function step(you, inp) {
    while (bill.length) M.yard?.mix?.spill(...bill.pop());
    for (const p of F.list) if (!p.puppet) aside(p); else p.pace = lerp(p.pace || 0, min(24, hypot(p.vx, p.vz)), H * 4);
    for (const t of W.things.values()) {
      if (t.kind !== 'barrow' || t.gone) continue;
      const D = t.data;
      if (D.pusher) {
        stepPushed(t, D.pusher, you, inp);
      } else {
        if (D.glide) stepGlide(t); else hold(t);
        // Knocked sideways while parked (by truck, pipe, etc.) -> spills wet concrete!
        if (D.fill > 0.15 && t.age > 0.5) {
          if (upY(t) < 0.42 || t.bang > 16) {
            const cost = lost(D, t.cur[0], t.cur[2], t.id);
            addSplat(t.cur[0], t.cur[2], D.by || null, 1.7);
            M.count.spill(D.by || null);
            emit('barrowTip', { who: D.by || null, x: t.cur[0], y: t.cur[1], z: t.cur[2], wet: 1, q: 0.85, cost });
          }
        }
      }
      fillUp(t);
    }
    for (const q of M.mach?.list || []) { const s = q.m.state, v = abs(s.speed || 0); if (v > 0.3 && v < scaleOf(M.level).bump) kicked(s.x, s.z, 13); }      // a machine at a crawl shoves things along too
    for (const p of F.list) { nose(p); if (F.standing(p) && hypot(p.vx, p.vz) > 3) kicked(p.st.x, p.st.z, 1.8); } const carts = F.list.filter(pushes).map((p) => p.st); if (carts.length) for (const p of F.list) if (!p.puppet) way(p, carts);
    stepSplats();
  }

  return { place, bagsAt, parkAt, aside, meet, way, near, grab, release, letGo, take, leave, mirror, tip, step, splats, addSplat, gripOf };
}

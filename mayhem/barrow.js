// mayhem/barrow.js — a contractor wheelbarrow of concrete: wobbly on its single wheel, and setting the whole time.
// Walk steady and you can wheel wet concrete anywhere; sprint or whip a sharp turn and it tips and spills a concrete
// splat that starts slippery and hardens into a lump. Let it sit too long and it sets solid in the pan.
// No three.js: plain physics + state, drawn by mayhem/view.js and synced via duo/wire.js.
import { H, engine } from './world.js';
import { clamp, lerp, wrap } from './people.js';
import { emit } from '../shared/bus.js';

const { sin, cos, abs, min, max, hypot, sign, PI } = Math;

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

  function place(x, z, heading = 0, { fill = 1, set = 0, pile = null } = {}) {
    const t = W.add('barrow', {
      x, z, heading,
      data: { fill, set, tilt: 0, tiltV: 0, dumpT: 0, pusher: null, lastH: heading, warn: false, hardWarn: false, pile: pile || [x, z] },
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

  function nearPile(t) {
    const p = t.data.pile;
    if (p && hypot(t.cur[0] - p[0], t.cur[2] - p[1]) < 11) return true;
    for (const q of W.things.values()) {
      if (q.kind === 'sack' && !q.gone && hypot(q.cur[0] - t.cur[0], q.cur[2] - t.cur[2]) < 9) return true;
    }
    return false;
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

  function grab(p, t) {
    if (!t || t.gone || t.kind !== 'barrow' || t.data.pusher || p.mode !== 'free' || F.driving(p)) return false;
    const D = t.data;
    // Empty near the bags/pile? Top it up with fresh wet concrete as you pick it up.
    if (D.fill < 0.12 && nearPile(t)) {
      D.fill = 1; D.set = 0; D.warn = false; D.hardWarn = false;
      emit('pour', { who: p.id, x: t.cur[0], y: 1.4, z: t.cur[2], q: 0.7 });
    }
    D.pusher = p; D.tilt = 0; D.tiltV = 0; D.dumpT = 0; D.lastH = p.st.heading;
    p.barrow = t; p.st.carry = 'barrow'; p.pipe = null;
    setKin(t, true);
    emit('clang', { who: p.id, what: 'barrow', x: t.cur[0], y: 1.5, z: t.cur[2], q: 0.2 });
    return true;
  }

  /** Set the wheelbarrow down cleanly on its legs. */
  function release(p) {
    const t = p.barrow;
    if (!t) return false;
    const D = t.data, s = p.st, h = s.heading, fx = -sin(h), fz = -cos(h);
    D.pusher = null; p.barrow = null;
    if (s.carry === 'barrow') s.carry = null;
    if (s.pose === 'barrow') s.pose = 'idle';
    s.steer = 0; s.slow = 1;
    if (t.gone) return true;
    const bx = s.x + fx * 3.0, bz = s.z + fz * 3.0, gy = W.gy(bx, bz);
    setKin(t, false);
    t.body.setTranslation({ x: bx, y: gy + 0.04, z: bz }, true);
    t.body.setRotation(quatYXZ(h, 0, clamp(D.tilt * 0.4, -0.35, 0.35)), true);
    t.body.setLinvel({ x: p.vx * 0.35, y: 0, z: p.vz * 0.35 }, true);
    t.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    D.tilt = 0; D.tiltV = 0;
    emit('thud', { who: p.id, what: 'barrow', x: bx, y: gy + 0.4, z: bz, q: 0.25 });
    return true;
  }

  /** Tip over: throws the handles loose, dumps wet concrete into a splat, stumbles/knocks the pusher. */
  function tip(t, p = null, dir = 1, hard = false) {
    if (!t || t.gone) return;
    const D = t.data, h = p ? p.st.heading : Math.atan2(-(t.vel[0] || 0), -(t.vel[2] || -1));
    const rx = cos(h), rz = -sin(h), fx = -sin(h), fz = -cos(h);
    const side = dir >= 0 ? 1 : -1;
    const bx = t.cur[0], bz = t.cur[2], gy = W.gy(bx, bz);
    if (p && p.barrow === t) {
      D.pusher = null; p.barrow = null;
      if (p.st.carry === 'barrow') p.st.carry = null;
      if (p.st.pose === 'barrow') p.st.pose = 'idle';
      p.st.steer = 0; p.st.slow = 1;
    }
    if (t.kinematic) setKin(t, false);
    const sp = p ? hypot(p.vx, p.vz) : 4;
    t.body.setTranslation({ x: bx, y: gy + 0.55, z: bz }, true);
    t.body.setLinvel({ x: (p ? p.vx * 0.55 : 0) - rx * side * (4 + sp * 0.25) + fx * 2.5, y: 3.8, z: (p ? p.vz * 0.55 : 0) - rz * side * (4 + sp * 0.25) + fz * 2.5 }, true);
    t.body.setAngvel({ x: fz * side * 4.5, y: side * 1.4, z: -fx * side * 4.5 }, true);

    if (D.fill > 0.15 && D.set < 0.98) {
      // Wet concrete spills out to the low side
      const sx = bx - rx * side * 1.7 + fx * 0.8, sz = bz - rz * side * 1.7 + fz * 0.8;
      D.fill = 0; D.set = 0; D.warn = false; D.hardWarn = false;
      addSplat(sx, sz, p?.id || null, 1.75);
      M.count.spill(p?.id);
      emit('barrowTip', { who: p?.id || null, x: sx, y: gy + 0.5, z: sz, wet: 1, q: 0.95 });
      if (p && p.kind === 'you') M.kick = max(M.kick, 0.45);
      if (p && !p.going && F.canFall(p)) {
        if ((hard || sp > 9.5) && M.level >= 0.8) {
          F.knock(p, { v: [-rx * side * 8 + fx * 4, 6.2, -rz * side * 8 + fz * 4], spin: [fz * side * 4, 0, -fx * side * 4], by: 'barrow', how: 'barrow', speed: max(12, sp) });
        } else {
          F.stumble(p, -rx * side * 9 + fx * 3, -rz * side * 9 + fz * 3, { dur: 0.65, by: 'barrow' });
        }
      }
    } else if (D.fill > 0.15) {
      // Hardened solid block stays glued in the pan and clangs like a boulder
      emit('clang', { who: p?.id || null, what: 'barrow', x: bx, y: gy + 0.8, z: bz, q: 0.95 });
      if (p && !p.going && F.canFall(p)) F.stumble(p, -rx * side * 7, -rz * side * 7, { dur: 0.5, by: 'barrow' });
    } else {
      emit('clang', { who: p?.id || null, what: 'barrow', x: bx, y: gy + 0.6, z: bz, q: 0.55 });
    }
    D.tilt = 0; D.tiltV = 0;
  }

  /** Space while pushing: pour wet concrete out, chip hardened block out, or refill at the pile. */
  function action(p) {
    const t = p.barrow; if (!t || t.gone) return false;
    const D = t.data, s = p.st, h = s.heading, fx = -sin(h), fz = -cos(h);
    const sx = t.cur[0] + fx * 2.1, sz = t.cur[2] + fz * 2.1, gy = W.gy(sx, sz);
    if (D.fill < 0.12) {
      if (nearPile(t)) {
        D.fill = 1; D.set = 0; D.warn = false; D.hardWarn = false;
        emit('pour', { who: p.id, x: t.cur[0], y: gy + 1.5, z: t.cur[2], q: 0.8 });
        return true;
      }
      return false;
    }
    if (D.set < 0.98 && M.yard?.pour) {                          // in an orange box it is concrete for the posts, not a puddle
      const n = M.yard.pour(t.cur[0], t.cur[2], p.id);
      if (n < 0) return false;
      if (n > 0) { D.dumpT = 0.42; D.fill = 0; D.set = 0; D.warn = false; D.hardWarn = false; emit('pour', { who: p.id, x: sx, y: gy + 0.5, z: sz, q: 0.95 }); return true; }
    }
    D.dumpT = 0.42;
    if (D.set >= 0.98) {
      // Bang out the set concrete block into chunks
      D.fill = 0; D.set = 0; D.warn = false; D.hardWarn = false;
      const R = M.rng;
      for (let i = 0; i < 5; i++) {
        W.add('bit', {
          x: sx + R.range(-0.4, 0.4), y: gy + 1.1 + R.range(0, 0.5), z: sz + R.range(-0.4, 0.4),
          v: [fx * 4 + R.range(-5, 5), R.range(3, 8), fz * 4 + R.range(-5, 5)],
          w: [R.range(-8, 8), R.range(-8, 8), R.range(-8, 8)],
          data: { piece: 4 },
        });
      }
      addSplat(sx, sz, p.id, 1.35).wet = 0.05;
      emit('smash', { what: 'concrete', by: p.id, x: sx, y: gy + 0.6, z: sz, q: 0.85 });
      if (p.kind === 'you') M.kick = max(M.kick, 0.35);
      return true;
    }
    // Clean deliberate pour
    D.fill = 0; D.set = 0; D.warn = false; D.hardWarn = false;
    addSplat(sx, sz, p.id, 1.55);
    emit('pour', { who: p.id, x: sx, y: gy + 0.5, z: sz, q: 0.95 });
    return true;
  }

  function stepPushed(t, p, you, inp) {
    const D = t.data, s = p.st;
    if (p.mode !== 'free' || F.driving(p) || p.working) { tip(t, p, sign(D.tilt) || 1, false); return; }
    if (p === you && inp?.act?.pressed) action(p);

    const h = s.heading, fx = -sin(h), fz = -cos(h), rx = cos(h), rz = -sin(h);
    const sp = hypot(p.vx, p.vz), turn = clamp(wrap(h - D.lastH) / H, -9, 9);
    D.lastH = h;
    if (D.dumpT > 0) D.dumpT = max(0, D.dumpT - H);

    // Concrete sets over time while loaded
    if (D.fill > 0.1 && D.set < 1) {
      const rate = (M.level >= 0.8 ? 1 / 55 : 1 / 80);
      D.set = min(1, D.set + rate * H);
      if (D.set >= 0.6 && !D.warn) { D.warn = true; emit('concreteWarn', { who: p.id, x: t.cur[0], y: 1.5, z: t.cur[2], q: 0.5 }); }
      if (D.set >= 1 && !D.hardWarn) { D.hardWarn = true; emit('concreteSet', { who: p.id, x: t.cur[0], y: 1.5, z: t.cur[2], q: 0.9 }); }
    }

    // Weight slows you down more as it thickens/hardens
    s.slow = D.fill < 0.1 ? 0.98 : D.set >= 0.98 ? 0.52 : lerp(0.84, 0.62, D.set);
    s.pose = 'barrow';

    // Single-wheel wobble: stable at a steady walk, wild if sprinting or turning sharp
    if (D.fill > 0.1) {
      const wet = 1 - D.set * 0.55;
      const e = 1.6, sideSlope = (W.gy(t.cur[0] + rx * e, t.cur[2] + rz * e) - W.gy(t.cur[0] - rx * e, t.cur[2] - rz * e)) / (2 * e);
      const cent = -turn * sp * (0.12 + 0.1 * M.level) * wet;
      const grav = sin(D.tilt) * (3.2 + 2.6 * wet) * (0.65 + 0.45 * M.level);
      const bump = sin(M.time * 7.3 + t.id * 1.9) * (0.75 + 0.7 * M.level) * min(1.5, sp / 7.5) * wet;
      const sprint = sp > 9.2 ? (sign(D.tilt) || sign(sin(M.time * 4.1 + t.id))) * (sp - 8.5) * (0.55 + 0.55 * M.level) * wet : 0;
      const restore = -D.tilt * lerp(8.4, 4.4, clamp((sp - 5.5) / 7, 0, 1)) - D.tiltV * 2.4;
      const steerFix = p === you && inp ? -inp.mx * 2.2 * (sp > 2 ? 1 : 0.4) : 0;
      D.tiltV += (cent + grav + bump + sprint + sideSlope * 9 + restore + steerFix) * H;
      D.tilt += D.tiltV * H;
    } else {
      D.tilt *= Math.exp(-H * 7); D.tiltV *= Math.exp(-H * 7);
    }

    // Position the kinematic barrow right in front of the pusher so handles sit cleanly in the hands
    let bx = s.x + fx * 3.35, bz = s.z + fz * 3.35;
    if (M.world) {
      const r = M.world.slide(bx, bz, 1.15);
      if (r.hit) {
        const push = r.depth;
        s.x += r.nx * push; s.z += r.nz * push;
        bx = r.x; bz = r.z;
        D.tiltV += (r.nx * rx + r.nz * rz) * max(2, sp) * 0.45;
      }
    }
    const gy = W.gy(bx, bz);
    const dumpPitch = D.dumpT > 0 ? sin((D.dumpT / 0.42) * PI) * 0.65 : 0;
    const pitch = -0.25 - dumpPitch;
    const liftY = 0.51 + dumpPitch * 0.55;
    t.body.setNextKinematicTranslation({ x: bx, y: gy + liftY, z: bz });
    t.body.setNextKinematicRotation(quatYXZ(h, pitch, D.tilt));
    s.steer = clamp(D.tilt / 0.65, -1, 1);

    // Over-tipped -> spill!
    if (abs(D.tilt) > 0.72) tip(t, p, sign(D.tilt) || 1, sp > 9);
  }

  function stepSplats() {
    for (const sp of splats) {
      sp.age += H;
      if (sp.wet > 0) sp.wet = max(0, sp.wet - H / 28);
      if (sp.age < 0.45 || M.level <= 0) continue;
      for (const p of F.list) {
        if (!F.canFall(p) || p.working || p.mode !== 'free' || p.tripIn > 0 || p.y > 0.1) continue;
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

  function step(you, inp) {
    for (const t of W.things.values()) {
      if (t.kind !== 'barrow' || t.gone) continue;
      const D = t.data;
      if (D.pusher) {
        stepPushed(t, D.pusher, you, inp);
      } else {
        // Slowly sets while sitting idle full of concrete
        if (D.fill > 0.1 && D.set < 1) {
          D.set = min(1, D.set + H / 260);
          if (D.set >= 1 && !D.hardWarn) { D.hardWarn = true; emit('concreteSet', { x: t.cur[0], y: 1.4, z: t.cur[2], q: 0.6 }); }
        }
        // Knocked sideways while parked (by truck, pipe, etc.) -> spills wet concrete!
        if (D.fill > 0.15 && D.set < 0.98 && t.age > 0.5) {
          const [, , , qx, qy, qz, qw] = t.cur;
          const upY = 1 - 2 * (qx * qx + qz * qz);
          if (upY < 0.42 || t.bang > 16) {
            D.fill = 0; D.set = 0; D.warn = false; D.hardWarn = false;
            addSplat(t.cur[0], t.cur[2], D.by || null, 1.7);
            M.count.spill(D.by || null);
            emit('barrowTip', { who: D.by || null, x: t.cur[0], y: t.cur[1], z: t.cur[2], wet: 1, q: 0.85 });
          }
        }
      }
    }
    stepSplats();
  }

  return { place, near, nearPile, grab, release, tip, action, step, splats, addSplat };
}

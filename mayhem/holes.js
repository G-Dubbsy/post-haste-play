// mayhem/holes.js — open post holes as waist-deep traps. Step into one and you drop to the waist,
// get muddy, and either wiggle free (A/D or Space) or wait for a friend or crew helper to yank you out (E).
// Never triggers while working a fence pass or on Calm. Safety cap guarantees nobody stays stuck forever.
import { H } from './world.js';
import { clamp, lerp } from './people.js';
import { emit } from '../shared/bus.js';

const { sin, cos, abs, min, max, hypot, sign, PI } = Math;

export function makeHoles(M, getHoles = null) {
  const F = M.folk, { W } = M;
  let source = typeof getHoles === 'function' ? getHoles : Array.isArray(getHoles) ? () => getHoles : () => [];

  const list = () => {
    const h = source();
    return Array.isArray(h) ? h : [];
  };
  const occupied = (id) => F.list.some((q) => q.mode === 'inHole' && q.hole?.id === id);

  function freeSpot(hx, hz, dirX, dirZ, dist = 2.45) {
    const base = Math.atan2(dirX, dirZ);
    for (const off of [0, 0.55, -0.55, 1.15, -1.15, 1.85, -1.85, PI]) {
      const a = base + off, x = hx + sin(a) * dist, z = hz + cos(a) * dist;
      if (!M.world || M.world.free(x, z, 0.9)) return [x, z, sin(a), cos(a)];
    }
    return [hx + dirX * dist, hz + dirZ * dist, dirX, dirZ];
  }

  function dropIn(p, h) {
    M.onFall?.(p, 'hole');
    F.dropLoad(p, [p.vx * 0.2, 3, p.vz * 0.2]);
    if (p.hat && p.rng.chance(0.5)) F.loseHat(p, [p.vx * 0.2, 6, p.vz * 0.2]);
    const s = p.st;
    s.x = p.prev.x = h.x; s.z = p.prev.z = h.z; s.vx = s.vz = s.speed = 0;
    p.jump?.(h.x, h.z, s.heading);
    p.post.off();
    p.hole = { id: h.id, x: h.x, z: h.z, r: h.r || 0.5, prog: 0, rock: 0, lastMx: 0, t: 0, helper: null, wet: !!h.wet, wigIn: 0.4 };
    p.rock = 0;
    F.go(p, 'inHole', 0);
    p.mud.front = min(1, p.mud.front + 0.45);
    p.mud.back = min(1, p.mud.back + 0.45);
    p.mud.n++;
    M.count.hole(p);
    emit('holeTrap', { who: p.id, x: h.x, y: 0.4, z: h.z, wet: h.wet ? 1 : 0, q: 0.85 });
    if (p.kind === 'you') M.kick = max(M.kick, 0.35);
    // nearby crew find it funny, leaving at least one clear to come help
    let laughed = 0;
    for (const q of F.list) {
      if (q === p || q.kind !== 'crew' || q.mode !== 'free' || laughed >= 1) continue;
      const d = hypot(q.st.x - h.x, q.st.z - h.z);
      if (d < 34 && d > 6 && q.rng.chance(0.32)) { q.laughIn = q.rng.range(0.35, 0.8); q.target = p; laughed++; }
    }
  }

  function wiggle(p, dir = 1) {
    const H0 = p.hole; if (!H0 || p.mode !== 'inHole') return false;
    const d = dir < 0 ? -1 : 1;
    H0.lastMx = d;
    H0.prog = min(1, H0.prog + 0.14);
    H0.rock = d * 1.0;
    emit('dirt', { who: p.id, x: H0.x, y: 0.25, z: H0.z, q: 0.45, wet: H0.wet ? 1 : 0 });
    return true;
  }

  function popOut(p, helper = null, yanked = false) {
    const H0 = p.hole; if (!H0) { if (p.mode === 'inHole') F.free(p); return; }
    if (H0.helper && H0.helper !== helper && H0.helper.rescueOf === p) {
      H0.helper.rescueOf = null;
      if (H0.helper.mode === 'rescue' || H0.helper.mode === 'yank') F.resume(H0.helper);
    }
    let dx = -sin(p.st.heading), dz = -cos(p.st.heading);
    if (helper) {
      const l = hypot(helper.st.x - H0.x, helper.st.z - H0.z) || 1;
      dx = (helper.st.x - H0.x) / l; dz = (helper.st.z - H0.z) / l;
    }
    const [ex, ez, ux, uz] = freeSpot(H0.x, H0.z, dx, dz, yanked ? 1.9 : 2.35);
    const s = p.st;
    s.x = p.prev.x = ex; s.z = p.prev.z = ez; s.vx = s.vz = s.speed = 0;
    p.y = p.prev.y = 0; p.rock = 0; p.hole = null; p.holeCool = 3.6; p.safe = 1.2;
    p.jump?.(ex, ez, s.heading);
    F.free(p);
    s.pose = 'dust'; p.dustT = 0.85;
    emit('holePop', { who: p.id, by: helper?.id || null, x: ex, y: 1.5, z: ez, q: yanked ? 1 : 0.65 });
    if (helper) {
      helper.rescueOf = null;
      M.count.rescue(helper.id);
      F.resume(helper);
      if (yanked && M.level >= 0.8 && helper.rng.chance(0.35)) {
        // yanked so hard the rescuer stumbles backward
        F.stumble(helper, ux * 10, uz * 10, { dur: 0.55, by: p.id });
      }
    }
  }

  /** Nearest stuck person within reach ft that p can pull out. */
  function nearStuck(p, reach = 4.8) {
    let best = null, bd = reach;
    for (const q of F.list) {
      if (q === p || q.mode !== 'inHole' || !q.hole) continue;
      if (q.hole.helper && q.hole.helper.kind === 'you' && q.hole.helper !== p) continue;
      const d = hypot(q.st.x - p.st.x, q.st.z - p.st.z);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }

  /** Start pulling target q out of their hole. */
  function pullOut(rescuer, target) {
    if (!target || target.mode !== 'inHole' || !target.hole) return false;
    if (rescuer.mode !== 'free' || F.driving(rescuer)) return false;
    const H0 = target.hole;
    if (H0.helper && H0.helper !== rescuer) {
      if (H0.helper.kind === 'you') return false;
      H0.helper.rescueOf = null;
      if (H0.helper.mode === 'rescue' || H0.helper.mode === 'yank') F.resume(H0.helper);
    }
    M.onFall?.(rescuer, 'rescue');
    if (rescuer.st.carry) F.dropLoad(rescuer, [0, 1, 0]);
    const dx = rescuer.st.x - H0.x, dz = rescuer.st.z - H0.z, l = hypot(dx, dz) || 1;
    const [rx, rz] = freeSpot(H0.x, H0.z, dx / l, dz / l, 2.5);
    rescuer.st.x = rx; rescuer.st.z = rz; rescuer.st.vx = rescuer.st.vz = rescuer.st.speed = 0;
    rescuer.st.heading = Math.atan2(-(H0.x - rx), -(H0.z - rz));
    rescuer.jump?.(rx, rz, rescuer.st.heading);
    H0.helper = rescuer; rescuer.rescueOf = target;
    F.go(rescuer, 'yank', 0.85);
    emit('pull', { who: rescuer.id, x: H0.x, y: 2, z: H0.z, q: 0.75 });
    return true;
  }

  function stepStuck(p, openSet, you, inp) {
    const H0 = p.hole;
    if (!H0 || !openSet.has(H0.id)) { popOut(p, H0?.helper || null, false); return; }
    H0.t += H;
    p.st.x = H0.x; p.st.z = H0.z; p.st.vx = p.st.vz = p.st.speed = 0;

    // Input-driven wiggling
    if (p === you && inp) {
      if (inp.act.pressed) wiggle(p, H0.lastMx >= 0 ? -1 : 1);
      else if (abs(inp.mx) > 0.35 && sign(inp.mx) !== H0.lastMx) wiggle(p, sign(inp.mx));
      if (hypot(inp.mx, inp.my) > 0.35 || inp.act.down) H0.prog = min(1, H0.prog + 0.13 * H);
    } else if (p.puppet) {
      // Guest sends wiggle actions; slow safety backup if quiet
      if (H0.t > 3) H0.prog = min(1, H0.prog + 0.09 * H);
    } else {
      // Crew wiggles themselves out in ~4.8 s if nobody pulls them
      H0.wigIn -= H;
      if (H0.wigIn <= 0) { H0.wigIn = p.rng.range(0.38, 0.56); wiggle(p, H0.lastMx >= 0 ? -1 : 1); }
    }

    // Solo crew helper comes to pull the player out if no friend is right beside them
    if (p.kind === 'you' && !H0.helper) {
      const palNear = F.list.some((q) => q !== p && q.kind === 'you' && F.here(q) && q.mode === 'free' && hypot(q.st.x - H0.x, q.st.z - H0.z) < 32);
      const waitT = palNear ? 3.2 : 0.85;
      if (H0.t > waitT) {
        let best = null, bd = 48;
        for (const q of F.list) {
          if (q.kind !== 'crew' || q.mode !== 'free' || q.pair || q.barrow) continue;
          const d = hypot(q.st.x - H0.x, q.st.z - H0.z);
          if (d < bd) { bd = d; best = q; }
        }
        if (best) {
          if (best.st.carry) F.dropLoad(best, [0, 1, 0]);
          H0.helper = best; best.rescueOf = p;
          F.go(best, 'rescue', 8.5);
        }
      }
    }

    // Visual sink, rock and pull rise
    H0.rock *= Math.exp(-H * 7.5);
    p.rock = H0.rock;
    p.u = clamp(H0.prog, 0, 1);
    const sink = min(1, H0.t / 0.16);
    const deep = -2.35 * p.tall;
    if (H0.helper && H0.helper.mode === 'yank') {
      p.y = lerp(deep, 0.2, H0.helper.u ** 1.35);
      p.eye = [H0.helper.st.x, 4.5, H0.helper.st.z];
    } else {
      p.y = lerp(0, deep, sink) + H0.prog * 0.65 * p.tall;
    }

    if (H0.prog >= 1 || H0.t > 11) popOut(p, null, false);
  }

  function stepRescue(q) {
    const p = q.rescueOf;
    if (!p || p.mode !== 'inHole' || !p.hole || q.t > q.dur) {
      if (p?.hole?.helper === q) p.hole.helper = null;
      q.rescueOf = null; F.resume(q); return;
    }
    const H0 = p.hole, dx = q.st.x - H0.x, dz = q.st.z - H0.z, l = hypot(dx, dz) || 1;
    const tx = H0.x + dx / l * 2.5, tz = H0.z + dz / l * 2.5;
    const d = F.walkTo(q, tx, tz, 10.5);
    q.eye = [H0.x, 2.2, H0.z];
    if (d < 1.15) {
      q.st.vx = q.st.vz = q.st.speed = 0;
      F.go(q, 'yank', 0.85);
      emit('pull', { who: q.id, x: H0.x, y: 2, z: H0.z, q: 0.7 });
    }
  }

  function stepYank(q) {
    const p = q.rescueOf;
    if (!p || p.mode !== 'inHole' || !p.hole) { q.rescueOf = null; F.resume(q); return; }
    q.st.vx = q.st.vz = q.st.speed = 0;
    F.face(q, p.hole.x, p.hole.z, 14);
    q.eye = [p.hole.x, 2.5, p.hole.z];
    if (q.u >= 1) popOut(p, q, true);
  }

  function step(you, inp) {
    const holes = list(), openSet = new Set(holes.map((h) => h.id));
    for (const p of F.list) {
      if (p.holeCool > 0) p.holeCool = max(0, p.holeCool - H);
      if (p.mode === 'inHole') { stepStuck(p, openSet, you, inp); continue; }
      if (p.mode === 'rescue') { stepRescue(p); continue; }
      if (p.mode === 'yank') { stepYank(p); continue; }
      if (!holes.length || M.level <= 0 || !F.canFall(p) || p.working || p.holeCool > 0 || p.y + (p.st.fly || 0) > 0.15) continue;
      if (p.mode !== 'free' && p.mode !== 'stumble' && p.mode !== 'fetch') continue;
      const sp = hypot(p.vx, p.vz);
      if (sp < 1.1 && p.mode !== 'stumble') continue;
      for (const h of holes) {
        if (occupied(h.id)) continue;
        const d = hypot(p.st.x - h.x, p.st.z - h.z);
        const fast = sp > 8.5 || p.mode === 'stumble';
        const reach = (h.r || 0.5) + (M.level < 0.75 && p.kind === 'you' && !fast ? 0.15 : fast ? 0.4 : 0.28);
        if (d < reach) { dropIn(p, h); break; }
      }
    }
  }

  return {
    set(fn) { source = typeof fn === 'function' ? fn : Array.isArray(fn) ? () => fn : () => []; },
    list, step, wiggle, pullOut, nearStuck, dropIn, popOut,
  };
}

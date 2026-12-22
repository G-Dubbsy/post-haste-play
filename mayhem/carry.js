// mayhem/carry.js — two-person carries for long pipe, heavy gates and full mesh rolls.
// Works alone with a crew helper (automatic on gates, or press H with a pipe/roll) and better with a friend (E on the
// back end). Walk together and you haul fast and steady; walk out of step, sprint off or yank sideways and you tip.
// No three.js: plain state + physics, drawn by mayhem/view.js and synced via duo/wire.js.
import { stock } from '../shared/stock.js';
import { H } from './world.js';
import { clamp, wrap } from './people.js';
import { emit } from '../shared/bus.js';

const { sin, cos, abs, min, max, hypot, sign, PI } = Math;

export const PAIR_SPECS = {
  gate: { span: 4.7, y: 2.85, side: 0.92, carry: 'pairGate', thing: 'gate', label: 'gate' },
  pipe: { get span() { return stock.rail * 0.55; }, y: 5.05, side: 0.58, carry: 'pairPipe', thing: 'pipe', label: 'pipe' },
  roll: { span: 6.1, y: 2.65, side: 0, carry: 'pair', thing: 'roll', label: 'mesh roll' },
};

export function makeCarries(M, rolls) {
  const F = M.folk, { W } = M, pairs = [];
  let nextId = 1;

  function clearPerson(p) {
    if (!p) return;
    p.pair = null;
    if (p.joinPair) { if (p.joinPair.helper === p) p.joinPair.helper = null; p.joinPair = null; }
    if (p.joinSolo) p.joinSolo = null;
    const waiting = p.mode === 'joinCarry';
    if (p.st.carry === 'pair' || p.st.carry === 'pairPipe' || p.st.carry === 'pairGate' || p.st.carry === 'gate') p.st.carry = null;
    if (p.st.pose === 'carry2') p.st.pose = 'idle';
    p.st.steer = 0; p.st.slow = 1;
    if (waiting || p.mode === 'free') F.resume(p);                              // crew: back to what he put down to come and help
  }

  function removePair(pr) {
    const i = pairs.indexOf(pr);
    if (i >= 0) pairs.splice(i, 1);
    if (pr.helper && pr.helper !== pr.b) {
      pr.helper.joinPair = null;
      if (pr.helper.mode === 'joinCarry') F.resume(pr.helper);
      pr.helper = null;
    }
    clearPerson(pr.a);
    clearPerson(pr.b);
  }

  function spawnBack(pr, tumbled = false, dir = 1) {
    const sp = PAIR_SPECS[pr.kind], gy = W.gy(pr.x, pr.z), h = pr.heading;
    const rx = cos(h), rz = -sin(h), fx = -sin(h), fz = -cos(h);
    const vx = ((pr.a?.vx || 0) + (pr.b?.vx || 0)) * (pr.b ? 0.35 : 0.4);
    const vz = ((pr.a?.vz || 0) + (pr.b?.vz || 0)) * (pr.b ? 0.35 : 0.4);
    const kick = tumbled ? 4.5 : 0;
    const v = [vx + rx * dir * kick, tumbled ? 4.2 : 0.4, vz + rz * dir * kick];
    const w = tumbled ? [fz * dir * 3.5, dir * 2.2, -fx * dir * 3.5] : [0, 0, 0];
    if (pr.kind === 'roll') {
      const moving = tumbled || hypot(vx, vz) > 3.2;
      const r = rolls.place(pr.x, pr.z, h, pr.left ?? 50, !moving, moving ? v : null);
      r.data.by = pr.a?.id || null;
      return r;
    }
    const y = gy + (pr.kind === 'gate' ? (tumbled ? 1.8 : 0.5) : (tumbled ? 2.8 : 1.4));
    return W.add(sp.thing, { x: pr.x, y, z: pr.z, heading: h, v, w, data: { by: pr.a?.id || null } });
  }

  /** Start a one-end heavy grab (e.g. a gate from the ground) waiting for a second person or crew helper. */
  function startOne(p, kind, thing = null) {
    if (p.pair || p.barrow || p.mode !== 'free' || F.driving(p)) return null;
    const sp = PAIR_SPECS[kind]; if (!sp) return null;
    const left = thing?.kind === 'roll' ? (thing.data.left ?? 50) : 50;
    if (thing && !thing.gone) W.remove(thing);
    const h = p.st.heading, fx = -sin(h), fz = -cos(h);
    const pr = {
      id: nextId++, kind, a: p, b: null, helper: null, span: sp.span, left,
      x: p.st.x - fx * sp.span * 0.5, y: W.gy(p.st.x, p.st.z) + sp.y * 0.65, z: p.st.z - fz * sp.span * 0.5,
      heading: h, ax: fx, az: fz, tilt: 0, tiltV: 0, strain: 0, warned: false, waitT: 0,
    };
    p.pair = pr; p.st.carry = 'gate'; p.pipe = null;
    pairs.push(pr);
    emit('carryGrab', { who: p.id, what: kind, x: pr.x, y: pr.y, z: pr.z, q: 0.45 });
    return pr;
  }

  /** Pair two people directly on a kind ('pipe' | 'gate' | 'roll'). */
  function startPair(kind, a, b, { left = 50 } = {}) {
    if (!a || !b || a === b || a.pair || b.pair || a.barrow || b.barrow) return null;
    if (a.mode !== 'free' || F.driving(a) || (b.mode !== 'free' && b.mode !== 'joinCarry') || F.driving(b)) return null;
    const sp = PAIR_SPECS[kind]; if (!sp) return null;
    if (b.mode === 'joinCarry') F.free(b);
    b.joinPair = null; b.joinSolo = null;
    a.pipe = null; b.pipe = null; a.roll = null; b.roll = null;
    const dx = a.st.x - b.st.x, dz = a.st.z - b.st.z, d = hypot(dx, dz) || 1;
    const ux = dx / d, uz = dz / d, h = Math.atan2(-ux, -uz);
    const pr = {
      id: nextId++, kind, a, b, helper: null, span: sp.span, left,
      x: (a.st.x + b.st.x) / 2, y: W.gy(a.st.x, a.st.z) + sp.y, z: (a.st.z + b.st.z) / 2,
      heading: h, ax: ux, az: uz, tilt: 0, tiltV: 0, strain: 0, warned: false, waitT: 0, grace: 1.0,
    };
    a.pair = pr; b.pair = pr;
    a.st.carry = sp.carry; b.st.carry = sp.carry;
    pairs.push(pr);
    emit('carryGrab', { who: b.id, what: kind, x: pr.x, y: pr.y, z: pr.z, q: 0.65 });
    return pr;
  }

  /** Attach person b to the back end of an existing one-end carry pr. */
  function attach(b, pr) {
    if (!pr || pr.b || !pr.a || pr.a === b || b.pair || b.barrow) return false;
    if ((b.mode !== 'free' && b.mode !== 'joinCarry') || F.driving(b)) return false;
    if (pr.helper && pr.helper !== b) {
      pr.helper.joinPair = null;
      if (pr.helper.mode === 'joinCarry') F.resume(pr.helper);
      pr.helper = null;
    }
    if (b.mode === 'joinCarry') F.free(b);
    b.joinPair = null; b.joinSolo = null;
    if (b.st.carry) F.dropLoad(b, [0, 1, 0]);
    const sp = PAIR_SPECS[pr.kind];
    pr.b = b; b.pair = pr; pr.grace = 1.0;
    pr.a.st.carry = sp.carry; b.st.carry = sp.carry;
    const dx = pr.a.st.x - b.st.x, dz = pr.a.st.z - b.st.z, d = hypot(dx, dz) || 1;
    pr.ax = dx / d; pr.az = dz / d; pr.heading = Math.atan2(-pr.ax, -pr.az);
    emit('carryGrab', { who: b.id, what: pr.kind, x: pr.x, y: pr.y, z: pr.z, q: 0.65 });
    return true;
  }

  /** Clean put-down by either carrier. */
  function release(p) {
    const pr = p?.pair; if (!pr) return false;
    const t = spawnBack(pr, false, 1);
    removePair(pr);
    emit('thud', { who: p.id, what: pr.kind, x: t.cur[0], y: t.cur[1], z: t.cur[2], q: 0.3 });
    return true;
  }

  /** Out of step, dropped, or knocked: load tumbles and carriers stumble/fall! */
  function tip(pr, reason = 'step') {
    if (!pr || !pairs.includes(pr)) return;
    const a = pr.a, b = pr.b, dir = sign(pr.tilt) || (M.rng.chance(0.5) ? 1 : -1);
    const rx = cos(pr.heading), rz = -sin(pr.heading);
    const sp = max(hypot(a?.vx || 0, a?.vz || 0), hypot(b?.vx || 0, b?.vz || 0));
    const kind = pr.kind, mx = pr.x, my = pr.y, mz = pr.z;
    spawnBack(pr, true, dir);
    removePair(pr);
    if (b) {
      M.count.tip(a?.id, b?.id);
      emit('carryTip', { what: kind, a: a?.id, b: b?.id, reason, x: mx, y: my, z: mz, q: 0.9 });
      if (a?.kind === 'you' || b?.kind === 'you') M.kick = max(M.kick, 0.42);
      const tumble = (q, k) => {
        if (!q || q.going || !F.canFall(q)) return;
        if (M.level >= 0.8 && (reason === 'step' || sp > 6)) {
          F.knock(q, { v: [rx * dir * k * 7.5, 6.2, rz * dir * k * 7.5], spin: [rz * dir * k * 3.8, 0, -rx * dir * k * 3.8], by: q === a ? b.id : a.id, how: 'carry', speed: max(12, sp) });
        } else {
          F.stumble(q, rx * dir * k * 8.5, rz * dir * k * 8.5, { dur: 0.65, by: q === a ? b.id : a.id });
        }
      };
      if (reason === 'step') { tumble(a, 1); tumble(b, -1); }
      else { tumble(a, 1); tumble(b, -1); }
    } else {
      emit('clang', { who: a?.id, what: kind, x: mx, y: my, z: mz, q: 0.45 });
    }
  }

  /** Where the trailing handhold sits for an open pair or solo heavy carrier. */
  function backOf(pr) {
    return [pr.a.st.x - pr.ax * pr.span, pr.a.st.z - pr.az * pr.span];
  }
  function soloBack(p) {
    const h = p.pipe ? p.pipe.th : p.st.heading, d = p.st.carry === 'rail' ? stock.rail / 2 : 4.2;
    return [p.st.x + sin(h) * d, p.st.z + cos(h) * d];
  }

  /** Find an open two-person carry or a solo pipe/roll carrier that p can latch onto with E. */
  function joinable(p, reach = 4.6) {
    if (p.pair || p.barrow || p.st.carry || p.mode !== 'free' || F.driving(p)) return null;
    for (const pr of pairs) {
      if (pr.b || pr.a === p) continue;
      const [bx, bz] = backOf(pr), d = min(hypot(bx - p.st.x, bz - p.st.z), hypot(pr.x - p.st.x, pr.z - p.st.z));
      if (d < reach + 1.2) return { type: 'pair', pair: pr, kind: pr.kind, label: PAIR_SPECS[pr.kind].label };
    }
    for (const q of F.list) {
      if (q === p || q.pair || q.barrow || q.mode !== 'free' || F.driving(q) || q.working) continue;
      if (q.st.carry !== 'rail' && q.st.carry !== 'mesh') continue;
      const kind = q.st.carry === 'rail' ? 'pipe' : 'roll';
      const [bx, bz] = soloBack(q), d = hypot(bx - p.st.x, bz - p.st.z);
      if (d < reach) return { type: 'solo', target: q, kind, label: PAIR_SPECS[kind].label };
    }
    return null;
  }

  /** Person p presses E to join an open pair or solo pipe/roll carrier. */
  function join(p, cand = null) {
    const j = cand || joinable(p);
    if (!j) return false;
    if (j.type === 'pair') return attach(p, j.pair);
    if (j.type === 'solo') return !!startPair(j.kind, j.target, p, { left: j.target.roll?.left ?? 50 });
    return false;
  }

  function findCrewHelper(x, z, maxD = 55) {
    let best = null, bd = maxD;
    for (const q of F.list) {
      if (q.kind !== 'crew' || q.mode !== 'free' || q.pair || q.barrow) continue;
      const d = hypot(q.st.x - x, q.st.z - z);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }

  /** Call a free crew member to jog over and grab the back end of p's gate, pipe, or mesh roll. */
  function summonHelper(p) {
    if (!p || p.mode !== 'free' || F.driving(p) || p.working) return false;
    if (p.pair) {
      const pr = p.pair;
      if (pr.b || pr.helper) return false;
      const q = findCrewHelper(pr.x, pr.z);
      if (!q) return false;
      if (q.st.carry) F.dropLoad(q, [0, 1, 0]);
      pr.helper = q; q.joinPair = pr; F.go(q, 'joinCarry', 10);
      return true;
    }
    if (p.st.carry === 'rail' || p.st.carry === 'mesh') {
      if (F.list.some((q) => q.joinSolo === p)) return false;
      const q = findCrewHelper(p.st.x, p.st.z);
      if (!q) return false;
      if (q.st.carry) F.dropLoad(q, [0, 1, 0]);
      q.joinSolo = p; F.go(q, 'joinCarry', 10);
      return true;
    }
    return false;
  }

  function stepJoiner(q) {
    if (q.t > q.dur) { clearPerson(q); return; }
    if (q.joinPair) {
      const pr = q.joinPair;
      if (!pairs.includes(pr) || pr.b || !pr.a) { clearPerson(q); return; }
      const [tx, tz] = backOf(pr), d = F.walkTo(q, tx, tz, 10.5);
      q.eye = [pr.a.st.x, 4.5, pr.a.st.z];
      if (d < 2.0) attach(q, pr);
      return;
    }
    if (q.joinSolo) {
      const target = q.joinSolo;
      if (!target || target.pair || target.mode !== 'free' || (target.st.carry !== 'rail' && target.st.carry !== 'mesh')) { clearPerson(q); return; }
      const [tx, tz] = soloBack(target), d = F.walkTo(q, tx, tz, 10.8);
      q.eye = [target.st.x, 4.5, target.st.z];
      if (d < 2.2) {
        const kind = target.st.carry === 'rail' ? 'pipe' : 'roll';
        startPair(kind, target, q, { left: target.roll?.left ?? 50 });
      }
      return;
    }
    clearPerson(q);
  }

  function slideTo(p, x, z) {
    if (M.world) { const r = M.world.slide(x, z, 0.82); p.st.x = r.x; p.st.z = r.z; }
    else { p.st.x = x; p.st.z = z; }
  }

  function step() {
    for (const q of F.list) if (q.mode === 'joinCarry') stepJoiner(q);

    for (const pr of [...pairs]) {
      const a = pr.a, b = pr.b, sp = PAIR_SPECS[pr.kind];
      if (!a || a.mode !== 'free' || F.driving(a) || a.working) { tip(pr, 'drop'); continue; }

      if (!b) {
        // Holding one end of a heavy gate alone — shuffling slowly while waiting for friend or crew helper
        pr.waitT += H;
        const h = a.st.heading, fx = -sin(h), fz = -cos(h), rx = cos(h), rz = -sin(h), off = sp.side || 0;
        pr.ax = fx; pr.az = fz; pr.heading = h;
        pr.x = a.st.x - fx * sp.span * 0.48 + rx * off; pr.z = a.st.z - fz * sp.span * 0.48 + rz * off;
        pr.y = W.gy(pr.x, pr.z) + sp.y * 0.78;
        a.st.pose = 'carry2'; a.st.carry = 'gate'; a.st.slow = 0.45; a.st.steer = sin(M.time * 4) * 0.15;
        if (!pr.helper) {
          const palClose = F.list.some((q) => q !== a && q.kind === 'you' && F.here(q) && q.mode === 'free' && hypot(q.st.x - pr.x, q.st.z - pr.z) < 26);
          if (pr.waitT > (palClose ? 3.0 : 0.45)) summonHelper(a);
        }
        continue;
      }

      if (b.mode !== 'free' || F.driving(b) || b.working) { tip(pr, 'drop'); continue; }

      // Crew helper tracks behind the front carrier with realistic carry speed limit
      if (b.kind === 'crew') {
        const va = hypot(a.vx, a.vz);
        const wantX = va > 1.5 ? a.vx / va : -sin(a.st.heading);
        const wantZ = va > 1.5 ? a.vz / va : -cos(a.st.heading);
        pr.ax += (wantX - pr.ax) * min(1, H * 2.8);
        pr.az += (wantZ - pr.az) * min(1, H * 2.8);
        const al = hypot(pr.ax, pr.az) || 1; pr.ax /= al; pr.az /= al;
        const tx = a.st.x - pr.ax * pr.span, tz = a.st.z - pr.az * pr.span;
        F.walkTo(b, tx, tz, 8.4);
        b.vx = (b.st.x - b.prev.x) / H; b.vz = (b.st.z - b.prev.z) / H;
        b.st.heading = Math.atan2(-(a.st.x - b.st.x), -(a.st.z - b.st.z));
      }

      if (pr.grace > 0) pr.grace = max(0, pr.grace - H);
      let dx = a.st.x - b.st.x, dz = a.st.z - b.st.z, dist = hypot(dx, dz) || 1;
      const ux = dx / dist, uz = dz / dist;
      const rawErr = dist - pr.span;

      // Out-of-step strain (measured before the tether pulls them back together):
      // stretching apart, cramming together, lateral shear, rushing ahead of a helper, or walking opposite ways
      const va = hypot(a.vx, a.vz), vb = hypot(b.vx, b.vz);
      const stretch = max(0, abs(rawErr) - 0.55);
      const cross = (a.vx - b.vx) * (-uz) + (a.vz - b.vz) * ux;
      const speedGap = max(0, abs(va - vb) - 2.4);
      const rush = b.kind === 'crew' && va > 10.2 ? (va - 9.8) * 0.25 : 0;
      const oppose = va > 2.2 && vb > 2.2 && (a.vx * b.vx + a.vz * b.vz) / (va * vb) < 0.15 ? 0.65 : 0;
      const out = pr.grace > 0 ? 0 : clamp(stretch * 0.78 + max(0, abs(cross) - 2.0) * 0.24 + speedGap * 0.2 + rush + oppose, 0, 2.6);

      // Tether pull so both carriers feel connected without hiding out-of-step strain
      if (abs(rawErr) > 0.35) {
        const pull = clamp(rawErr * (pr.grace > 0 ? 5.5 : b.kind === 'crew' ? 2.6 : 4.2), -10, 10) * H;
        const ka = a.kind === 'crew' ? 0.55 : b.kind === 'crew' ? 0.25 : 0.45, kb = 1 - ka;
        slideTo(a, a.st.x - ux * pull * ka, a.st.z - uz * pull * ka);
        slideTo(b, b.st.x + ux * pull * kb, b.st.z + uz * pull * kb);
        dx = a.st.x - b.st.x; dz = a.st.z - b.st.z; dist = hypot(dx, dz) || 1;
      }

      pr.ax = dx / dist; pr.az = dz / dist;
      pr.heading = Math.atan2(-pr.ax, -pr.az);
      const rx = -pr.az, rz = pr.ax, off = sp.side || 0;
      pr.x = (a.st.x + b.st.x) / 2 + rx * off;
      pr.z = (a.st.z + b.st.z) / 2 + rz * off;
      pr.y = W.gy(pr.x, pr.z) + sp.y;

      pr.strain = clamp(pr.strain + (out > 0.2 ? out * (0.55 + 0.55 * M.level) : -0.78) * H, 0, 1.2);
      pr.tiltV += (clamp(cross * 0.36, -3.5, 3.5) + sin(M.time * 9.5 + pr.id) * pr.strain * 4.2 - pr.tilt * 6.5 - pr.tiltV * 2.8) * H;
      pr.tilt = clamp(pr.tilt + pr.tiltV * H, -0.85, 0.85);

      const steer = clamp(pr.tilt * 1.45, -1, 1);
      for (const q of [a, b]) {
        q.st.pose = 'carry2'; q.st.carry = sp.carry; q.st.slow = 0.88; q.st.steer = steer;
      }

      if (pr.strain > 0.55 && !pr.warned) {
        pr.warned = true;
        emit('clang', { who: a.id, what: pr.kind, x: pr.x, y: pr.y, z: pr.z, q: 0.32 });
      } else if (pr.strain < 0.25) pr.warned = false;

      if (pr.grace <= 0 && (pr.strain >= 1.0 || abs(dist - pr.span) > 4.2)) tip(pr, 'step');
    }
  }

  return { pairs, startOne, startPair, attach, release, tip, joinable, join, summonHelper, step };
}

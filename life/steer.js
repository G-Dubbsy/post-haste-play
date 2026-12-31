// life/steer.js: eyes and a wheel for whoever drives himself and is not the traffic of the town (life/cars.js): the trucks of the hired men, the delivery truck, the concrete truck. Plain data, no three.js.
// They see what the town sees: life.W (his things from life/ours.js, people, the vehicles of the town and each other). They slow down, stop short, and go round where there is room and nobody comes.
//   showTo(key, eyes)      life/index.js says once what there is to see: { W, T, still }. key: any object the driver has too (the world, the dog)
//   seenBy(key)            the same, or null where there is no town
//   const D = makeDriver({ hx, hz, at, see, side, self, honk })
//     at(s)     [x, z, h] of its own way, the nose toward more s        see()   { W, T, still } or null        side(s)  may it leave its own line here?        rest(s)  feet beside it where it likes to be        self   the ones that are itself: (o) => true        folk()   people it asks for itself, whether the town has them or not
//   D.step(dt, s, to, top, o)   ->  the new s. It never ends in anything.     D.pose  [x, z, h]     D.v     D.stuck  seconds it has stood for something     D.who  what it stands for     D.off  feet beside its own line, right is plus
//   D.clear(s)  could it stand there now?        D.fits(poses, pad, room)  the same for any places, only for what stands there. room: feet more at the ends of his things
//   curbLine(T, P, u), otherCurb(D, T, P, u)      a place at the curb P { x, dir, s, rest }: the way to it as one line, and another one when it can't get there
import { deepIn } from './cars.js';
import { ROAD } from './town.js';

const { abs, min, max, sin, cos, hypot, sqrt, atan, tan } = Math, clamp = (v, a, b) => max(a, min(b, v));
/** Numbers to change. brake, acc: ft/s2. gap: feet it stops short, and swing: the same before something that only stands there, so there is room to pull out round it. back: feet it backs up for that when it came too close, again: seconds it has stood before it does, three times, and anew: seconds between two after that. slim: feet it keeps beside anything where there is no more room than that. his, town, still, folk: feet it keeps beside his things, the vehicles of the town, cars at the curb, people. look: how far it looks for a way round, at least. lean: how fast it goes over, feet to the side a foot, fast and slow, bend: how quickly that changes.
 *  slow: ft/s while it goes round. come: seconds of driving that must be empty the other way before it goes over the middle. honk: seconds between two honks. */
export const EYES = { brake: 14, hard: 30, acc: 8, gap: 3.5, swing: 24, back: 24, again: 3, anew: 30, his: 0.9, slim: 0.3, town: 0.8, still: 0.05, folk: 1.6, look: 62, lean: [0.3, 0.6], bend: [0.03, 0.06], slow: 13, come: 6.5, honk: 5, edge: ROAD - 0.35, far: 170 };
const eyes = new WeakMap();
export const showTo = (key, what) => { if (key && typeof key === 'object') eyes.set(key, what); }, seenBy = (key) => (key && eyes.get(key)) || null;

/** Off it goes, along its line from where it stands: q { s, way, tries, gone } is kept between steps, ends [back, on] in feet. Nothing holds it for ever: it backs up a bit and tries again, and where something of his has the road shut it backs all the way out.
 *  near: feet to the nearest player. turn: seconds before it tries the other way. OUT: it is only ever taken away when it has stood so many seconds in all and everybody is that far off. LONG: the same for the whole time it has been leaving. */
const TURN = 14, OUT = [[14, 200]], LONG = [[60, 200]];
export function goAway(D, q, dt, { ends, fast, slow = 12, acc = 7, near }) {
  q.way ||= 1; q.tries ||= 0; q.t = (q.t || 0) + dt; q.s = D.step(dt, q.s, q.way > 0 ? ends[1] * 1.01 : ends[0] * 1.01, q.way > 0 ? fast : slow, { acc });
  if (D.stuck > (D.who === 'town' && q.way > 0 ? TURN * 2 : TURN)) { q.all = q.way > 0 && D.who === 'his'; D.stuck = 0; q.way = -q.way; q.u0 = q.s; q.tries++; } if (q.way < 0 && !q.all && q.tries < 4 && q.u0 - q.s > 40) { q.way = 1; D.want = 0; }
  q.gone = q.s > ends[1] || q.s < ends[0] || tired(D, near) || (D.v < 0.5 && LONG.some(([t, d]) => q.t > t && near > d)); return q;
}
/** A place at the curb and the way to it as one line: u feet past it, before it is less than 0. P: { x, dir: which way x goes as it drives, s: the side of the road, rest: feet from the middle where it stands }. */
export function curbLine(T, P, u, reach = 42) {
  const { x, dir, s } = P, rest = P.rest ?? 10.9, z = (k) => { const q = clamp(abs(k) / reach, 0, 1); return T.bend(x + dir * k) + s * (rest - (rest - 4) * q * q * (3 - 2 * q)); }; return [x + dir * u, z(u), Math.atan2(-dir, -clamp(z(u + 0.5) - z(u - 0.5), -0.4, 0.4))];
}
/** Feet it leaves free at the ends of his things: he has to get at the ramps of the trailer. */
const ROOM = 12;
/** Nothing stands there, nor where it pulls in. from: the side it comes from, -1 nose first, 1 backing in. */
export const curbFree = (D, T, P, from = -1, pad = 0.7) => D.fits([curbLine(T, P, 0)], pad, ROOM) && D.fits([9, 18, 27, 36].map((k) => curbLine(T, P, k * from)), 0.1);
/** It stands at u and can't get to P: another place at the curb it can still reach, the one nearest to P, ahead of it, or behind it and it backs in. ok(x): may it stand there? tried: the places it has had already. back: may it back in? Not with a vehicle of the town behind it. null: none. */
const AHEAD = Array.from({ length: 28 }, (_, i) => 30 + i * 6), BEHIND = Array.from({ length: 26 }, (_, i) => 40 + i * 10);
export function otherCurb(D, T, P, u, { ok = () => true, tried = [], back = !(D.who === 'town' && u > 0) } = {}) {
  const x = P.x + P.dir * u, o = D.thing, most = o && D.who !== 'still' && (o.x - x) * P.dir > 0 ? (o.x - x) * P.dir - 12 - (o.r ?? hypot(o.hx ?? o.W / 2, o.hz ?? o.L / 2)) : 1e9;
  const L = [...AHEAD.filter((k) => k <= most), ...(back ? BEHIND.map((k) => -k) : [])].map((k) => ({ k, Q: { x: x + P.dir * k, dir: P.dir, s: P.s } })).sort((a, b) => abs(a.Q.x - P.x) + (a.k < 0 ? 60 : 0) - abs(b.Q.x - P.x) - (b.k < 0 ? 60 : 0));
  const q = L.find(({ k, Q }) => !tried.some((v) => abs(v - Q.x) < 6) && ok(Q.x) && curbFree(D, T, Q, k > 0 ? -1 : 1)); if (!q) return null; tried.push(q.Q.x); return q.Q;
}
/** It has stood long enough, and nobody is close. */
export const tired = (D, near) => D.v < 0.5 && OUT.some(([t, d]) => D.total > t && near > d);

export function makeDriver({ hx, hz, at, see, side = () => true, rest = () => 0, self = () => false, folk = () => [], honk = null }) {
  /** A car stops well short of somebody who stands on the road and swings out round him. A truck goes up close: it would never get by. */
  const small = hz < 9;
  const past = new Set(); let slim = 9, near = [], think = 0, sl = 0, horn = 0, back = 0, most = null, way = 1, tries = 0, was = 0; const A = { hx, hz, rot: 0, x: 0, z: 0 }, B = { hx, hz, rot: 0, x: 0, z: 0 };
  const D = { off: 0, want: 0, v: 0, stuck: 0, total: 0, who: null, pose: null, step, clear, fits, reset(s) { D.off = D.want = sl = 0; D.v = 0; D.stuck = D.total = 0; D.who = null; back = tries = 0; most = null; D.pose = at(s); return D; }, /** Its line is another one now, and it stands at s of it: the same place, the same way round. */ join(s, p) { const q = at(s); D.want = 0; D.off = abs(sin(q[2])) > 0.3 ? (q[1] - p[1]) / sin(q[2]) : 0; sl = clamp(tan(q[2] - p[2]), -1, 1); back = tries = 0; most = null; D.stuck = 0; return (D.pose = put(s, D.off, sl)); } };
  function put(s, off, m) { const p = at(s); return off || m ? [p[0] + cos(p[2]) * off, p[1] - sin(p[2]) * off, p[2] - atan(m)] : p; }
  const box = (q, p, pad = 0) => { q.x = p[0]; q.z = p[1]; q.rot = p[2]; q.hx = hx + pad; q.hz = hz + pad; return q; };
  /** Everything within sight, as boxes: { x, z, hx, hz, rot, vx, vz, pad, o }. */
  function look(x, z) {
    near = []; const E = see(); if (!E) return; const W = E.W, add = (o, ax, az, a, b, rot, vx, vz, pad, kind) => { if (abs(ax - x) < EYES.far && abs(az - z) < 70 && !self(o)) near.push({ x: ax, z: az, hx: a, hz: b, rot, vx, vz, pad, o, kind }); };
    for (const o of W.blocks) add(o, o.x, o.z, o.r ?? o.hx, o.r ?? o.hz, o.rot || 0, 0, 0, EYES.his, 'his');
    for (const o of W.trucks) { const v = o.back ? -abs(o.v) : o.v || 0; add(o, o.x, o.z, o.hx ?? o.W / 2, o.hz ?? o.L / 2, o.rot ?? o.h, o.vx ?? -sin(o.h) * v, o.vz ?? -cos(o.h) * v, o.mine ? EYES.his : EYES.town, o.mine ? 'his' : 'town'); }
    for (const c of W.cars) if (c.mode !== 'away' && !c.gone) { const v = c.mode === 'parked' ? 0 : c.back || c.out ? -c.v : c.v; add(c, c.x, c.z, c.W / 2, c.L / 2, c.h, -sin(c.h) * v, -cos(c.h) * v, EYES.town, 'town'); }
    for (const p of W.walkers) if (!p.hidden) add(p, p.x, p.z, 1, 1, 0, p.vx || 0, p.vz || 0, EYES.folk, 'folk');
    for (const p of folk() || []) if (p.mode !== 'truck') add(p, p.x, p.z, 1, 1, 0, 0, 0, EYES.folk, 'folk');
    for (const o of E.fixed || []) if (abs(o.x - x) < 45 && !past.has(o)) add(o, o.x, o.z, (o.r ?? o.hx) * 0.8, (o.r ?? o.hz) * 0.8, o.rot || 0, 0, 0, EYES.still, 'still');
    for (const o of E.still || []) if (!past.has(o)) add(o, o.x, o.z, o.hx, o.hz, o.rot, 0, 0, EYES.still, 'still');
  }
  /** How far it gets toward `want` beside its line, `far` feet at most, and what stops it. */
  /** The least room beside it. For somebody on foot always all of it, or half when he will not move and it has waited a while. His box is a foot from his middle to begin with. */
  const tightest = (o) => (o.kind === 'folk' ? (D.total > 8 ? o.pad / 2 : o.pad) : min(D.total > 100 ? 0.05 : slim, o.pad));
  function free(s, g, want, far, v) {
    const P0 = put(s, D.off, sl), hit0 = near.map((o) => { box(A, P0, tightest(o)); const d = deepIn(A, o); return d <= 0 ? 0 : -1; }); let off = D.off, m = sl; const deep = near.map((o, i) => (hit0[i] ? max(0, deepIn(box(A, P0), o)) : 0));
    for (let d = 0; d < far;) {
      const k = min(2.5, far - d); d += k; [off, m] = lean(off, m, want, k * g); const p = put(s + d * g, off, m), t = min(2.4, d / max(v, 7));
      for (let i = 0; i < near.length; i++) {
        const o = near[i], tight = hit0[i] < 0; if (abs(o.x - p[0]) > 60 && !o.vx) continue; box(A, p, tight ? 0 : tightest(o));
        if (deepIn(A, o) > deep[i] + 0.02) return { d: d - k, o }; if (hypot(o.vx, o.vz) > 0.5) { B.x = o.x + o.vx * t; B.z = o.z + o.vz * t; B.hx = o.hx; B.hz = o.hz; B.rot = o.rot; if (deepIn(A, B) > 0) return { d: d - k, o }; }
      }
    } return { d: far, o: null };
  }
  /** One bit of road further: how far beside the line, and how slanted. */
  function lean(off, m, want, ds) { const k = abs(ds), g = ds < 0 ? -1 : 1, q = D.v < EYES.slow + 2 ? 1 : 0, L = EYES.lean[q], b = EYES.bend[q] * k, to = clamp((want - off) / (q ? 6 : 9), -L, L) * g; m += clamp(to - m, -b, b); off += m * ds; if (abs(want - off) < 0.03 && abs(m) < 0.02) { off = want; m = 0; } return [off, m]; }
  const mid = (x) => see()?.T?.bend(x) ?? 0;
  /** May it be that far beside its line here: on the road, and over the middle only when nobody comes? */
  function may(s, g, want) {
    const p = at(s + 14 * g), z = p[1] - sin(p[2]) * want, x = p[0] + cos(p[2]) * want, y = z - mid(x); if (abs(sin(p[2])) > 0.9 && abs(y) + hx > EYES.edge) return false;
    const y0 = p[1] - mid(p[0]), over = hx - abs(y) * (y * y0 >= 0 ? 1 : -1); if (over < 1.2 || abs(want) <= abs(D.off) + 0.6 || abs(want - rest(s)) < 0.4) return true;
    const fx = -sin(p[2]) * g; return !near.some((o) => { const v = o.vx * fx; return v < -1 && (o.x - p[0]) * fx > -10 && (o.x - p[0]) * fx < 60 - v * EYES.come; });
  }
  /** end: feet it goes on past `to` later on, so it looks that much further. */
  function step(dt, s, to, top, { brake = EYES.brake, acc = EYES.acc, end = 0 } = {}) {
    const fw = to < s ? -1 : 1; if (fw !== way || most === null) { way = fw; most = s; back = tries = 0; } if (back > 0 && !side(s) && abs(D.off) < 1) back = 0; if (back > 0) { to = s - fw * back; top = 6; }
    const g = to < s ? -1 : 1, left = abs(to - s), s0 = s; D.pose = put(s, D.off, sl); if (left < 1e-6) { D.v = 0; D.stuck = 0; return s; } look(D.pose[0], D.pose[1]);
    const far = min(left + end + 0.01, max(EYES.look, D.v * D.v / 16 + 40)), on = side(s); const base = on ? rest(s) : 0; let f = free(s, g, on ? D.want : 0, far, D.v);
    if (!on) { D.want = 0; slim = EYES.slim; } else if ((think -= dt) <= 0) {
      think = 0.12; let best = null; for (const n of [9, EYES.slim]) { slim = n; const c0 = free(s, g, base, far, D.v); if (c0.d >= far) best = { w: base, d: far, m: 1e9, n };
      else for (let w = -14; w <= 14; w += 0.75) { if (!may(s, g, w)) continue; const q = free(s, g, w, far, D.v), m = q.d - abs(w - base) * (w > base ? 5 : 3) + (abs(w - D.want) < 0.4 ? 5 : 0) + (q.d >= far ? 40 : 0); if (!best || m > best.m) best = { w, d: q.d, m, o: q.o, n }; } if (best && (best.d >= far || n === 9 && !near.some((o) => o.kind === 'his'))) break; }      // no way with room to spare: then past his things with less of it
      if (best) slim = best.n ?? slim;
      if (best && (best.d > f.d + 1 || best.w === base || f.d < far)) { if (best.d >= f.d) { D.want = best.w; f = free(s, g, D.want, far, D.v); } }
    }
    const calm = f.o && hypot(f.o.vx, f.o.vz) < 0.5, stands = calm && f.o.kind !== 'folk', short = !f.o ? 0 : f.o.kind === 'folk' && !(calm && on && small) ? 1.5 : calm && !back && (on || left > 40) ? EYES.swing : EYES.gap, lim = f.o ? sqrt(2 * brake * max(0, f.d - short)) : 1e9, aim = min(top, lim < 1 ? 0 : lim, abs(D.want - D.off) > 0.4 || abs(D.off - base) > 1.5 ? EYES.slow : 1e9);
    D.v = aim < D.v ? max(aim, D.v - EYES.hard * dt) : min(aim, D.v + acc * dt); let ds = min(left, D.v * dt);
    if (ds > 0) { let [o1, m1] = lean(D.off, sl, on ? D.want : 0, ds * g), p = put(s + ds * g, o1, m1); const hits = () => near.find((o) => { const d = deepIn(box(A, p, 0.06), o); return d > 0.1 && d > deepIn(box(B, D.pose, 0.06), o) + 1e-4; }) || null; let bad = hits(); if (bad && sl) { o1 = D.off + sl * ds * g; m1 = sl; p = put(s + ds * g, o1, m1); if (!hits()) bad = null; } /* its tail would swing into something beside it: straight on, then */ if (bad) { D.v = 0; ds = 0; f = { d: 0, o: bad }; } else { D.off = o1; sl = m1; D.pose = p; s += ds * g; } }
    D.who = f.o?.kind || null; D.thing = f.o?.o || null;
    if (back > 0) { back -= abs(s - s0); if (back < 0.5 || (D.v < 0.3 && f.o && f.d < short + 1)) back = 0; }      // a bit back, and another look
    else if ((s - most) * way > 0.02) { if ((s - most) * way > 0.6 * dt) { D.stuck = max(0, D.stuck - dt * 20); if (D.v > 5) horn = 0; } if ((s - most) * way > 0) most = s; if (!f.o) tries = 0; }
    if (f.o && ((s - most) * way < 0 || D.v < 0.4)) { D.stuck += dt; D.total += dt; if (D.stuck > 5 && f.o.o.who === 'dog') f.o.o.shoo = 6; if (f.o.kind === 'still' && D.stuck > (see().fixed?.includes(f.o.o) ? 6 : 14)) past.add(f.o.o); if (D.stuck > 14 && stands) for (const o of near) if (o.kind === 'still' && deepIn(box(A, D.pose, 1), o) > 0) past.add(o.o);      /* a pole or a car at the curb he can't get clear of, and nobody is going to move it: he squeezes by, as he always did */ if (D.v < 0.4 && (horn -= dt) <= 0 && D.stuck > 1.2) { horn = EYES.honk; honk?.(); } if (!back && D.v < 0.3 && calm && (stands || (on && small)) && (f.o.kind !== 'town' || f.o.o.who?.self) && (on || abs(D.off) > 1) && (tries < 3 ? D.stuck > EYES.again * (1 + tries) : abs(D.stuck - was) > EYES.anew)) { tries++; was = D.stuck; back = EYES.back; } }
    return !back && abs(to - s) < 1e-6 ? to : s;
  }
  /** Could it stand there, on its own line? pad: feet of room. */
  function clear(s, pad = 0.6) { const p = at(s); look(p[0], p[1]); box(A, p, pad); return !near.some((o) => deepIn(A, o) > 0); }
  /** Could it stand at each of these [x, z, h]? Only what stands there now counts, not who drives or walks by. */
  function fits(L, pad = 0.6, room = 0) { look(L[0][0], L[0][1]); const N = near.filter((o) => o.kind !== 'folk' && hypot(o.vx, o.vz) < 0.5 && !(o.o.K && o.o.mode !== 'parked')); return L.every((p) => { box(A, p, pad); return !N.some((o) => { A.hz = hz + pad + (o.kind === 'his' ? room : 0); return deepIn(A, o) > 0; }); }); }
  return D;
}

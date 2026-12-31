// play/rayman.js: Inspector Ray in person (Career K5). play/ray.js decides what he finds and whether you get paid; this is the man and his car. No three.js.
//
//   he drives up     when the fence is nearly up (RAYMAN.call), parks at the curb near the truck and waits by the fence with his clipboard
//                    something stands on the road: he drives around it, when nothing comes the other way
//   he looks         walks to a few places along the line: a gate that drags and the bad ones first. He points at what he does not like and says so
//   a slide gate     he goes to it first, rolls it open and shut and watches it run; one that binds he points at. Never while somebody stands or drives in the opening
//   a tall fence     he looks up at it, and points up at what is wrong up there
//   he says no       holds up a red board with a cross, and stands there with it until the things are put right; then he goes and looks at those
//   he says yes      holds up a green board with a tick, walks back to his car and drives off
// The host has him, everybody sees him (duo/folksync.js, duo/wire.js). His words: CAST.ray in play/castwords.js, his looks: CAST_LOOK.ray in life/view/person.js.
// Where something of yours takes his place at the curb he parks further on, and where he can't get by he takes a place short of it and walks. He never drives into it (life/steer.js).
// The car stops for anybody in front of it. If he can't get there the look goes on without him: ray.busy never holds it longer than RAY.wait (play/ray.js).
//
//   const M = makeRayman({ S, life, say, quiet, nearest, players, get truck, get fence, get build, get yard })      M.step(dt)      M.man, M.car, M.stops
import { gapTo } from '../gen/solids.js';
import { deepIn } from '../life/cars.js';
import { makeDriver, goAway, tired, curbLine, curbFree, otherCurb } from '../life/steer.js';
import { emit } from '../shared/bus.js';
import { faults, RAY } from './ray.js';
import { drags } from './gates.js';
import { slideOf, partsOf } from '../fence/slide.js';

const { hypot, min, max, abs, sin, cos, sign, sqrt, PI } = Math, clamp = (v, a, b) => max(a, min(b, v));
/** Numbers to change. call: how far the fence is when he sets off. from: feet down the road where his car comes in, v: feet a second, late: the same when you are done already. pace: how fast he walks. at: seconds at each place. most: places he goes to. far, next: feet he walks at most to the first place and to each one after it. hold: seconds he keeps the board up when it is yes. */
/** short: seconds he gets no further before he takes another place at the curb, and jam: so many times longer for a vehicle of the town. */
export const STUCK = { short: 12, jam: 2 };
export const RAYMAN = { call: 0.8, from: 330, v: 27, late: 40, pace: 7.4, at: 1.9, most: 3, hold: 7, near: 11, /** bind: seconds he pushes at a slide gate that binds. high: feet up from where he points up. */ bind: 3.2, high: 9, far: 62, next: 34, hear: 90 };
export const RAYCAR = '#a8926b';

export function makeRayman(X) {
  const { S, life, say, quiet, nearest } = X, A = life.people, T = life.T, C = life.cars; let yard = null, car = null, man = null, stops = [], last = [], seen = 0;
  /** Where he parks: ahead of the truck on its side of the road, or behind the trailer, with nothing there and no corner near. */
  function curb() {
    const s = sign(S.truck.z - T.bend(S.truck.x)) || 1, dir = s, K = X.truck?.state, solids = S.solids || [], his = [...(life.W?.blocks || []), ...(life.W?.trucks || [])].map((o) => ({ x: o.x, z: o.z, hx: (o.r ?? o.hx ?? o.W / 2) + 2.5, hz: (o.r ?? o.hz ?? o.L / 2) + 2.5, rot: o.rot ?? o.h ?? 0 }));
    for (const d of [48, 58, 70, 84, 100, 118, -92, -106, -122, -140, 134, 150, -156, -172]) {
      const x = S.truck.x + dir * d, z = T.bend(x) + s * 10.9; if (S.crosses.some((c) => abs(c - x) < 36) || C.still.some((c) => abs(c.x - x) < 21 && abs(c.z - z) < 9) || C.cars.some((c) => c.mode === 'parked' && abs(c.x - x) < 24 && abs(c.z - z) < 9)) continue;
      if (his.some((o) => abs(o.x - x) < 60 && deepIn({ x, z, hx: 3.1, hz: 8.1, rot: PI / 2 }, o) > -2.5)) continue;
      if (K && abs(K.x - x) < 34 && abs(K.z - z) < 9) continue; if ([-7, 0, 7].some((k) => solids.some((o) => abs(o.x - x) < 40 && abs(o.z - z) < 40 && gapTo(o, x + k, z) < 3.2)) || !T.nav.nearest(x, T.bend(x) + s * 23.5, 6)) continue; return { x, s, dir };
    } return null;
  }
  /** The car drives in and out by itself (life/steer.js): along its lane and over to the curb, round what stands there. Out of the yard again: car.out, and car.x is where it pulls out. */
  function drive(dt) {
    const c = car.c, D = car.D ||= makeDriver({ hx: c.W / 2, hz: c.L / 2, at: (u) => curbLine(T, car, u, 40), see: () => (life.W ? { W: life.W, T, still: C.still } : null), folk: X.players, side: (u) => car.out || abs(u) > 28, self: (o) => o === c || o === man, honk: () => emit('horn', { who: 'car', x: c.x, y: 3, z: c.z }) }), near = nearest(c.x, c.z).d; let way = 1;
    if (car.u === undefined) { car.u = (c.x - car.x) * car.dir; D.reset(car.u).v = RAYMAN.v; }
    if (car.out) {
      if (!car.q) { car.q = { s: 0 }; D.join(0, [c.x, c.z, c.h]); D.total = 0; } goAway(D, car.q, dt, { ends: [-1e4, 1e4], fast: RAYMAN.v, slow: 9, acc: 9, near }); car.u = car.q.s; way = car.q.way; if (tired(D, near) || (car.u > 260 && near > 230) || (car.u < -60 && near > 230)) { c.gone = true; car = null; return; }
    } else {
      const back = car.u > 0, top = max(X.yard?.ray?.st === 'look' ? RAYMAN.late : 0, RAYMAN.v); way = back ? -1 : 1; car.u = D.step(dt, car.u, 0, min(back ? 7 : top, sqrt(18 * abs(car.u)) + 1), { acc: 9 });
      const stuck = D.stuck > STUCK.short * (D.who === 'folk' || (D.who === 'town' && D.thing?.mode !== 'parked') ? STUCK.jam : 1); let taken = false; if ((car.look = (car.look || 0) - dt) <= 0) { car.look = 0.5; taken = car.u < -50 && car.u > -200 && !curbFree(D, T, car); }
      if (abs(car.u) < 0.05) { car.there = true; car.u = 0; } else if (stuck || taken) {      // something is in his place, or he gets no further: another place at the curb. With none left he waits and looks again, three times, then he stops right there and walks
        const P = otherCurb(D, T, car, car.u, { ok: fits, tried: (car.tried ||= []), ...(stuck ? {} : { back: false }) }); if (!P && stuck && (car.waits = (car.waits || 0) + 1) < 4) { car.tried = []; D.stuck = 0; } else if (!P && stuck) { car.rest = abs(D.pose[1] - T.bend(D.pose[0])); car.there = true; } if (P || car.there) { const u = P ? (c.x - P.x) * P.dir : 0; car.x = P ? P.x : c.x; D.join(u, D.pose); car.u = u; }
      }
    }
    const [x, z, h] = D.pose; car.stuck = D.v < 0.4 && !car.there ? D.stuck : 0; c.put = null; C.put(c, x, z, h); c.v = car.there ? 0 : D.v; c.back = way < 0 && !car.there; c.spin += D.v * dt * way; c.brake = !car.there && !car.out && abs(car.u) < 60;
  }
  /** Room there for a car at the curb: no corner, nothing on the grass, and a way onto the lot. */
  const fits = (x) => { const s = car.s, z = T.bend(x) + s * 10.9; return !S.crosses.some((c) => abs(c - x) < 36) && ![-7, 0, 7].some((k) => (S.solids || []).some((o) => abs(o.x - x) < 40 && abs(o.z - z) < 40 && gapTo(o, x + k, z) < 3.2)) && !!T.nav.nearest(x, T.bend(x) + s * 23.5, 6); };
  function come() {
    const p = curb(); if (!p) return false; let x = p.x - p.dir * RAYMAN.from; for (let i = 0; i < 6 && C.cars.some((c) => c.mode !== 'away' && abs(c.x - x) < 24 && abs(c.z - T.bend(x) - p.s * 4) < 6); i++) x -= p.dir * 26;
    car = { ...p, c: C.park({ kind: 'wagon', col: RAYCAR, x, z: T.bend(x) + p.s * 4, h: -p.dir * PI / 2 }), there: false, out: false }; return true;
  }
  const beside = () => { const c = car.c, s = sign(car.s); return [c.x - 0.5 * car.dir, c.z + s * (c.W / 2 + 1.6)]; }, open = (x, z, r = 5) => { const q = T.nav.nearest(x, z, r); return q && [q[0], q[1]]; };
  /** The walk to a spot, a point every 4 ft or so, and how long it is. */
  const way = (end) => { const P = T.nav.path(man.x, man.z, ...end, 'person'); if (!P) return null; const pts = [[man.x, man.z]]; let len = 0; for (const q of P) { const a = pts.at(-1), d = hypot(q[0] - a[0], q[1] - a[1]), n = max(1, Math.ceil(d / 4)); len += d; for (let i = 1; i <= n; i++) pts.push([a[0] + (q[0] - a[0]) * i / n, a[1] + (q[1] - a[1]) * i / n]); } return { end, len, pts }; };
  /** Next to a thing on the line, on his own side of the fence, three feet off. When that is a long walk around he goes as near as he gets and points from there. */
  const by = (o) => { const f = X.fence, sd = f.sides.reduce((b, s) => { const k = clamp((o.x - s.ax) * s.ux + (o.z - s.az) * s.uz, 0, s.len), d = hypot(s.ax + s.ux * k - o.x, s.az + s.uz * k - o.z); return !b || d < b.d ? { s, d } : b; }, null)?.s; if (!sd) return open(o.x, o.z); const a = open(o.x - sd.nx * 3.6, o.z - sd.nz * 3.6), b = open(o.x + sd.nx * 3.6, o.z + sd.nz * 3.6), A1 = a && way(a), B1 = b && way(b), w = !A1 ? B1 : !B1 || A1.len <= B1.len ? A1 : B1; if (!w) return null; const far = man.nr ? RAYMAN.next : RAYMAN.far; if (w.len < far) return w.end;
    let n = null, L = 0; w.pts.forEach((q, i) => { if (i) L += hypot(q[0] - w.pts[i - 1][0], q[1] - w.pts[i - 1][1]); const d = hypot(q[0] - o.x, q[1] - o.z); if (L < far && (!n || d < n.d)) n = { q, d }; }); return n.q; };
  /** What he walks to: what is wrong first, not two next to each other, and at least a look at the middle of the line. */
  function plan() {
    const f = X.fence, L = [], add = (o, k) => { if (L.length < RAYMAN.most - (G ? 1 : 0) && !L.some((q) => hypot(q.x - o.x, q.z - o.z) < 9)) L.push({ x: o.x, z: o.z, y: o.y, k }); }, G = slideOf(f);
    if (G?.leaf.state === 'shut' && (!X.yard.ray.tries || last.some((o) => o.id === `gate${G.id}`))) { const P = partsOf(f, G); L.push({ x: P.front.x, z: P.front.z, k: 'roll', r: G }); }
    if (X.yard.ray.tries) last.filter((o) => !G || o.id !== `gate${G.id}`).sort((a, b) => hypot(a.x - man.x, a.z - man.z) - hypot(b.x - man.x, b.z - man.z)).slice(0, 2).forEach((o) => add(o, 'again')); else { const F = faults(f, X.build); F.gates.filter((o) => !G || o.id !== `gate${G.id}`).slice(0, 2).forEach((o) => add(o, 'gate')); if (f.spec.tall) { const s = [...f.sides].sort((a, b) => high(f, b) - high(f, a))[0]; add({ x: s.ax + s.ux * s.len / 2, z: s.az + s.uz * s.len / 2, y: 20 }, 'tall'); } F.bad.slice(0, RAY.most).forEach((o) => add(o, 'bad')); if (L.length < 2) [...f.sides].sort((a, b) => b.len - a.len).slice(0, 2).forEach((s) => add({ x: s.ax + s.ux * s.len / 2, z: s.az + s.uz * s.len / 2 }, 'fine')); }
    const out = L.filter((o) => o.k === 'roll'); let { x, z } = out[0] || man; if (out[0]) L.splice(L.indexOf(out[0]), 1); while (L.length) { L.sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z)); const o = L.shift(); out.push(o); ({ x, z } = o); } return out;
  }
  const speak = (k, secs = 4, always = false) => { if (nearest(man.x, man.z, man).d < (always ? 150 : RAYMAN.hear) && (always || quiet())) { say(man, k, secs); return true; } return false; };
  /** Walk there. True when he is there, or can't get any nearer. */
  function to(p, g, dt, W) { if (p.goalAt !== g) { p.goalAt = g; p.still = 0; p.tried = !!g && A.kit.go(T, p, ...g, 'person'); } if (!g || !p.tried) return true; if (A.kit.stroll(p, dt, W, RAYMAN.pace, { stop: 0.8 })) { p.tried = false; p.path = null; } p.still = p.v < 0.6 ? p.still + dt : 0; if (p.still > 2.2 || hypot(g[0] - p.x, g[1] - p.z) < 1.5) { p.tried = false; p.path = null; } p.pose = A.kit.gaitPose(p); return !p.tried; }
  /** How high a side goes. */
  const high = (f, s) => max(...s.runs.map((i) => f.runs[i].tiers || 1));
  /** Somebody on foot or in a machine in the opening: he waits. */
  const inOpening = (r) => { const s = X.fence.sides[r.side], all = [...X.players(), X.truck?.state, ...(X.fence.rigs?.() || []).map((m) => m.state), ...A.people.filter((q) => !q.hidden && q !== man)]; return all.some((o) => { if (!o || o.x === undefined) return false; const k = (o.x - s.ax) * s.ux + (o.z - s.az) * s.uz - r.s0, d = abs((o.x - s.ax) * s.nx + (o.z - s.az) * s.nz), big = o === X.truck?.state ? 10 : 3; return k > -big && k < r.len + big && d < big; }); };
  const push = (r, open) => { const s = X.fence.sides[r.side], k = r.s0 + r.len / 2; emit('gateSwing', { r: r.id, open, drag: drags(r.leaf) ? 1 : 0, x: s.ax + s.ux * k, y: 3, z: s.az + s.uz * k }); };
  /** The slide gate: open, a word about it, shut. True when he is done with it. */
  function roll(p, dt, o) {
    const L = o.r.leaf, P = partsOf(X.fence, o.r), bad = drags(L); if (L.state !== 'shut' || hypot(p.x - o.x, p.z - o.z) > 9) return true; o.t = (o.t || 0) + dt; const nose = P.at(P.nose + P.d * (L.swing || 0) * (o.r.len - 0.6), 0); stand(p, dt, { x: nose[0], z: nose[1] }); p.lookAt = { x: nose[0], z: nose[1] };
    if (!o.at) { if (inOpening(o.r)) return o.t > 5; o.at = 1; o.t = 0; push(o.r, 1); }
    if (o.at === 1) { if (o.t < 1.1) p.pose = 'pull'; else if (bad) p.pose = 'point'; if (!o.told && o.t > 1.4) { o.told = true; speak(bad ? 'see_bind' : 'see_roll', 3, true); } if (o.t > (bad ? RAYMAN.bind : 1.4) && ((L.swing || 0) > 0.97 || bad || o.t > 7)) { o.at = 2; o.t = 0; } return false; }
    if (o.at === 2) { if (inOpening(o.r)) return o.t > 4; o.at = 3; o.t = 0; push(o.r, 0); }
    if (o.t < 1) p.pose = 'pull'; return (L.swing || 0) < 0.03 || o.t > (bad ? RAYMAN.bind : 7);
  }
  const stand = (p, dt, o) => { p.path = null; A.kit.walk(T, p, dt, 0); p.pose = 'idle'; if (o) A.kit.face(p, o.x, o.z, dt, 5); };
  function act(p, dt, W) {
    p.lookAt = null; p.hips = 0; p.carry = null; p.st += dt; const st = X.yard === yard ? yard?.ray?.st || '' : 'off', N = nearest(p.x, p.z, p);
    if (p.leave) { const g = p.leave; if (to(p, g, dt, W)) { emit('carDoor', { x: p.x, z: p.z }); p.gone = true; if (car) { car.out = true; car.x = car.c.x; car.there = false; } } return; }
    if (st !== p.was) { p.was = st; p.st = 0; p.told = false; p.goalAt = null; if (st === 'look') { stops = plan(); p.nr = 0; p.tt = 0; p.spot = null; } }
    if (st === 'off') { p.leave = car ? beside() : [p.x, p.z]; return; }
    if (st === 'look') {
      if (!p.met && yard.hand && !yard.hand.old) p.met = ((quiet() || p.st > 1) && speak('hello', 5, true)) || p.st > 3; const o = stops[p.nr]; if (!o) { stand(p, dt, N.s); return; } p.spot ||= by(o) || [p.x, p.z]; if (!p.tt && !to(p, p.spot, dt, W)) return; p.tt += dt; if (o.k === 'roll') { if (roll(p, dt, o)) { p.nr++; p.tt = 0; p.spot = null; p.goalAt = null; } return; } stand(p, dt, o); p.lookAt = o; if (o.k !== 'fine' && o.k !== 'again') p.pose = p.tt < 0.4 ? 'idle' : o.y > RAYMAN.high ? 'pointup' : 'point';
      if (!p.said && p.tt > 0.35) p.said = speak(`see_${o.k}`, 2.6, true) || true; if (p.tt > RAYMAN.at) { p.nr++; p.tt = 0; p.spot = null; p.said = false; p.goalAt = null; } return;
    }
    if (st === 'pass') { stand(p, dt, N.s); p.lookAt = N.s; p.carry = 'pass'; p.pose = 'board'; if (!p.told) { p.told = true; speak(yard.ray.tries < 2 ? 'pass_first' : yard.ray.posts ? 'pass_posts' : 'pass', 5, true); } if (p.st > RAYMAN.hold) { p.leave = car ? beside() : [p.x, p.z]; } return; }
    if (st === 'fail') { stand(p, dt, N.s); p.lookAt = N.s; p.carry = 'fail'; p.pose = 'board'; if (!p.told) { p.told = true; speak('fail', 5, true); } else if (p.st > 26 && N.d < 45 && speak('waiting')) p.st = 6; return; }
    // nothing to look at yet: he waits by the fence and reads his own list
    const f = X.fence, G = slideOf(f), PG = G && partsOf(f, G); if (PG) p.wait ||= open(PG.front.x - PG.sd.nx * 5, PG.front.z - PG.sd.nz * 5, 8); const o = PG ? { x: PG.front.x, z: PG.front.z } : f.sides.reduce((b, s) => { const q = { x: s.ax + s.ux * s.len / 2, z: s.az + s.uz * s.len / 2 }, d = hypot(q.x - car.c.x, q.z - car.c.z); return !b || d < b.d ? { ...q, d, s } : b; }, null); p.wait ||= open(o.x + sign(car.c.x - o.x) * 4, o.z + (car.c.z - o.z) / max(1, abs(car.c.z - o.z)) * RAYMAN.near, 8) || beside(); if (!to(p, p.wait, dt, W)) return; stand(p, dt, o);
    if (!p.told && N.d < 60 && speak('hello', 5)) p.told = p.met = true; else if (p.told && p.st > 30 && N.d < 40 && speak('waiting')) p.st = 0; if (N.d < 14) { p.lookAt = N.s; A.kit.face(p, N.s.x, N.s.z, dt, 4); }
  }
  return {
    get man() { return man; }, get car() { return car?.c || null; }, get stops() { return stops; }, /** Him at the wheel, for the checks. */ get wheel() { return car; }, get there() { return !!car?.there; }, curb,
    step(dt) {
      if (man && (man.gone || !A.people.includes(man))) man = null; if (car && !car.there) drive(dt); const Y = X.yard, ray = Y?.ray;
      if (Y !== yard) { if (car && !car.out && !man) { car.out = true; car.x = car.c.x; car.there = false; } if (car && !car.out) return; if (car && ray && nearest(car.c.x, car.c.z).d > 200) { car.c.gone = true; car = null; } yard = Y; stops = []; last = []; seen = 0; }
      if (!ray) return; if (ray.st === 'fail') { const L = ray.list(); if (L.length) last = L.map((o) => ({ id: o.id, x: o.x, y: o.y, z: o.z })); }
      if (!seen && ray.st !== 'pass' && (ray.st || (X.build.progress >= RAYMAN.call && !X.build.done)) && !car) { seen = come() ? 1 : 2; ray.busy = () => seen === 1 && !!car && !car.out && !(car.stuck > 8) && (!man || man.was !== 'look' || man.nr < stops.length); }
      if (car?.there && !man && !car.out && !car.left) { const [x, z] = beside(), q = open(x, z, 7) || [x, z]; emit('carDoor', { x, z }); man = A.hire('walker'); Object.assign(man, { cast: 'ray', home: null, x: q[0], z: q[1], h: car.c.h, hidden: false, pace: RAYMAN.pace, st: 0, was: '', nr: 0, tt: 0 }); man.task = act; A.kit.set(man, 'task'); car.left = true; }
    },
  };
}

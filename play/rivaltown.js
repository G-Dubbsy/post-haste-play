// play/rivaltown.js: Picketly, the other fence company, seen in town. Career K5 (plans/CAREER.md section 5). No three.js: play/rivalview.js draws it.
//
//   which lot     the ones they got from you (lotsOf, play/rival.js): at work there that day and the day after, then the fence stands. None to work on: now and then a house that never calls you, by the town's number and the day
//   the fence     a white picket fence along the front, in a hurry: posts lean, tops wander, a picket short here and there. It grows with the clock while they are at it,
//                 and what they built the days before stands there a little worse every day. Every page works this out for itself from the same numbers, nothing is sent
//   the van       pink, at the curb (a parked car of life/cars.js), and two people in pink at work: the host has them, everybody sees them (duo/folksync.js, duo/wire.js)
// What they say: CAST.picketly in play/castwords.js. Nobody is ever hurt. Any number of players.
//
//   const V = makeRival({ S, life, seed, world, say, quiet, nearest, get co(), boss })      V.step(dt)      V.lots  [{ key, lot, today, age, bays, pieces }]      V.n goes up when there is something new to draw
import { stream } from '../gen/rand.js';
import { lotToWorld } from '../gen/street.js';
import { gapTo } from '../gen/solids.js';
import { lotsOf } from './rival.js';

const { hypot, min, max, abs, floor, round, cos, sin } = Math, clamp = (v, a, b) => max(a, min(b, v));
/** Numbers to change. odds: a day they are seen in town without having taken a call of yours. back: how many days of those still stand. from, to: their working day. bay: feet. most: bays. high: feet. lean: degrees a post is out, at most. short: pickets missing. talk: seconds between two lines. */
export const RIVALS = { odds: 0.4, back: 4, from: 8, to: 16.5, bay: 8, most: 6, least: 2, high: 3.6, lean: 9, short: 0.08, talk: [9, 18], see: 360, hear: 42, clear: 45 };
export const PINK = '#e2558f';

/** The longest clear stretch along the front of a lot, clear of the driveway, the path to the door and whatever stands there: { x0, bays, z } in the lot's own feet, or null. A few feet farther in where the front is taken. */
export function frontOf(lot, foot, solids) {
  const w = lot.w / 2 - 2, d = lot.house.drive, [ox, oz] = lotToWorld(lot, 0, 0), [ex, ez] = lotToWorld(lot, 1, 0), px = (foot[0] - ox) * (ex - ox) + (foot[1] - oz) * (ez - oz), near = solids.filter((o) => hypot(o.x - ox, o.z - oz) < 70); let best = null, a = null;
  for (const z of [-2, -4.5, -7, -9.5]) { if (best?.bays > 2) break; a = null; for (let x = -w; x <= w + 1; x++) { const [X, Z] = lotToWorld(lot, x, z), ok = x <= w && (x < d.x0 - 1.5 || x > d.x1 + 1.5) && abs(x - px) > 3.5 && !near.some((o) => gapTo(o, X, Z) < 1); if (ok) { a ??= x; continue; } if (a !== null) { const n = min(RIVALS.most, floor((x - 1 - a) / RIVALS.bay)); if (n >= RIVALS.least && n > (best?.bays || 0)) best = { x0: a, bays: n, z }; a = null; } } }
  return best;
}
/** The pieces of that fence as they stand: [kind, x, y, z, half sizes across, up and deep, tip along, tip out] in the lot's own feet. p: 0..1 how far they are. age: nights it has stood. */
export function piecesOf(run, seed, p = 1, age = 0) {
  const R = stream(seed, 'rival/fence'), N = run.bays, L = [], rad = Math.PI / 180, worse = 1 + min(age, 6) * 0.22, B = RIVALS.bay, H = RIVALS.high; const posts = [];
  for (let i = 0; i <= N; i++) { const bad = R.chance(0.35) ? 1 : 0.35; posts.push({ x: run.x0 + i * B + (i % N ? R.range(-0.5, 0.5) : 0), up: H + 0.3 + R.range(-0.35, 0.3), a: R.range(-1, 1) * RIVALS.lean * bad * worse * rad, o: R.range(-1, 1) * RIVALS.lean * bad * worse * rad }); }
  const up = p * 3, nP = min(N + 1, floor(up * (N + 1) + 1e-6)), nR = floor(clamp((up - 1) * 2, 0, 1) * N + 1e-6), nB = clamp((up - 1.5) / 1.5, 0, 1) * N;
  posts.slice(0, nP).forEach((q) => L.push(['post', q.x, q.up / 2, 0, 0.17, q.up / 2, 0.17, q.a, q.o]));
  const at = (q, y) => [q.x - sin(q.a) * y, -sin(q.o) * y];
  for (let i = 0; i < N; i++) {
    const a = posts[i], b = posts[i + 1], drop = R.range(-0.3, 0.3), n = 13; const rails = [0.8, H - 0.75].map((y) => { const [ax, az] = at(a, y), [bx, bz] = at(b, y); return { ax, az, ay: y + drop * 0.5, bx, bz, by: y - drop * 0.5 }; });
    if (i < nR) for (const r of rails) L.push(['rail', (r.ax + r.bx) / 2, (r.ay + r.by) / 2, (r.az + r.bz) / 2 + 0.2, hypot(r.bx - r.ax, r.by - r.ay) / 2, 0.13, 0.06, Math.atan2(r.by - r.ay, r.bx - r.ax), 0, Math.atan2(r.bz - r.az, r.bx - r.ax)]);
    for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, miss = R.chance(RIVALS.short * worse), loose = R.chance(0.05 * worse), tilt = R.range(-3, 3) * rad * worse, tall = H / 2 - 0.15 + R.range(-0.14, 0.12), z = a.o * (1 - u) + b.o * u; if (i + u > nB || miss) continue; const mid = rails[0].az + (rails[1].az - rails[0].az) * 0.5, m2 = rails[0].bz + (rails[1].bz - rails[0].bz) * 0.5; L.push(['board', a.x + (b.x - a.x) * u + (loose ? 0.12 : 0), 0.18 + tall, mid * (1 - u) + m2 * u + 0.33, 0.15, tall, 0.045, loose ? R.pick([-1, 1]) * R.range(9, 16) * rad : tilt, z]); }
  }
  return L;
}

export function makeRival(X) {
  const { S, life, seed, world, nearest } = X, A = life.people, T = life.T, homes = T.homes.filter((h) => h.lot.onMain && !h.bent && h.lot.house.vols), R = stream(seed, 'rival/say'), fronts = new Map();
  const front = (h) => { if (!fronts.has(h)) fronts.set(h, frontOf(h.lot, h.foot, T.solids)); return fronts.get(h); }, near = S.sites.filter((l) => l.onMain && homes.some((h) => h.lot === l)), mid = near.reduce((a, l) => a + l.u, 0) / max(1, near.length), others = homes.filter((h) => h.ok && !h.lot.who && !h.lot.customer && !S.sites.includes(h.lot) && abs(h.u - mid) < 260);
  let key = '', lots = [], n = 0, think = 0, van = null, men = [], talk = 4, came = 99, first = true; const walls = [];
  /** Where they are today and where they have been, the same on every page. */
  function read() {
    const co = X.co, day = co?.day || 0, theirs = co ? lotsOf(co) : [], k = `${day}/${co?.moves || 0}/${theirs.map((q) => q.at + q.d).join()}/${S.customer.key}`; if (k === key) return; key = k; const L = [];
    const put = (h, d, days = 1, now = d === day) => { const run = h.lot !== S.customer && front(h); if (run && !L.some((q) => q.h === h)) L.push({ h, key: h.lot.key || `n${h.i}`, lot: h.lot, run, today: now, days, since: day - d, age: max(0, day - d - days + 1), seed: (seed * 7 + h.i * 131) >>> 0, bays: run.bays, pieces: [], p: -1 }); };
    for (const v of theirs) { const h = homes.find((q) => q.lot.key === v.at); if (h) put(h, v.d, 2, v.now); }
    const got = L.some((q) => q.today); for (let d = day; d >= max(0, day - RIVALS.back); d--) { const Q = stream(seed, `rival/${d}`); if (!Q.chance(RIVALS.odds) || (d === day && got) || (co && d < 1)) continue; const h = Q.shuffle([...others]).filter(front).slice(0, 4).sort((a, b) => front(b).bays - front(a).bays)[0]; if (h) put(h, d); if (!co) break; }
    lots = L; grow(true);
  }
  /** The fence goes up with the clock. */
  function grow(fresh) {
    const t = life.opt.time; for (const q of lots) { const p = q.today ? round((q.since + clamp((t - RIVALS.from) / (RIVALS.to - RIVALS.from), 0, 1)) / q.days * 60) / 60 : 1; if (q.p === p) continue; q.p = p; q.pieces = piecesOf(q.run, q.seed, p, q.age); fresh = true; }
    if (!fresh) return; n++; for (const w of walls.splice(0)) world?.remove(w); for (const q of lots) { const bays = q.p >= 1 ? q.bays : floor(max(0, q.p * 3 - 1) * 2 >= 1 ? q.bays : max(0, q.p * 3 - 1) * 2 * q.bays); if (!bays || !world) continue; const l = bays * RIVALS.bay / 2, [x, z] = lotToWorld(q.lot, q.run.x0 + l, q.run.z); walls.push(world.add({ x, z, hx: l, hz: 0.3, rot: q.lot.rot, top: RIVALS.high, tag: 'fence' })); }
  }
  // ── The host: the van and the people ──
  const place = () => lots.find((q) => q.today && q.p < 1) || null;
  /** A place at the curb in front of that lot that nobody needs. */
  function curb(q) {
    const s = q.lot.side, z = T.bend(q.h.u) + s * 10.9, mine = q.run.x0 + q.bays * RIVALS.bay / 2, [u0] = lotToWorld(q.lot, mine, 0);
    const taken = (x, z) => [...(life.W?.blocks || []), ...(life.W?.trucks || [])].some((o) => { const r = hypot(o.hx ?? o.W / 2, o.hz ?? o.L / 2); return abs(o.x - x) < 10 + r && abs(o.z - z) < 5 + r && gapTo({ x, z, hx: 4.4, hz: 9.6, rot: s > 0 ? -Math.PI / 2 : Math.PI / 2 }, o.x, o.z) < r; });      // something of the players stands or lies there
    for (const d of [0, 9, -9, 18, -18, 27, -27, 36, -36, 48, -48, 60, -60, 72, -72]) { const u = u0 + d; if (abs(S.truck.x - u) < RIVALS.clear || T.homes.some((h) => h.side === s && abs(h.drive.x - u) < 15.5) || life.cars.still.some((c) => abs(c.x - u) < 24 && abs(c.z - z) < 9) || taken(u, z) || S.crosses.some((c) => abs(c - u) < 38)) continue; return { x: u, z, h: s > 0 ? -Math.PI / 2 : Math.PI / 2 }; }
    return null;
  }
  const spot = (q, i) => { const b = q.p * 3, k = b < 1 ? b * q.bays : b < 1.5 ? (b - 1) * 2 * q.bays : (b - 1.5) / 1.5 * q.bays, x = q.run.x0 + clamp(k + (i ? 0.75 : 0.05), 0, q.bays) * RIVALS.bay; return lotToWorld(q.lot, x, q.run.z + (i ? 2.6 : 2.1)); };
  /** One works, one tells the other how the app wants it. */
  const work = (i, q) => { let s = R.range(0, 9), going = false; return (p, dt, W) => {
    s += dt; p.lookAt = null; p.hips = 0; const g = spot(q, i), far = hypot(g[0] - p.x, g[1] - p.z); if (far > (going ? 0.9 : 3.2)) { if (!going) { going = true; if (!A.kit.go(T, p, ...g, 'person')) { going = false; return; } } if (A.kit.stroll(p, dt, W, 3.6, { stop: 0.8 })) { going = false; p.path = null; } p.pose = A.kit.gaitPose(p); return; }
    going = false; p.path = null; A.kit.walk(T, p, dt, 0); const N = nearest(p.x, p.z, p), [fx, fz] = lotToWorld(q.lot, q.run.x0 + q.bays * RIVALS.bay * 0.5, q.run.z), f = lotToWorld(q.lot, 0, -30), o = lotToWorld(q.lot, 0, 0), c = s % 11;
    if (N.d < 20 && c > 7) { A.kit.face(p, N.s.x, N.s.z, dt, 3); p.lookAt = N.s; p.pose = 'idle'; p.hips = 1; return; }
    if (i) { A.kit.face(p, men[0] && !men[0].gone ? men[0].x : fx, men[0] && !men[0].gone ? men[0].z : fz, dt, 3); p.pose = c < 3 ? 'point' : 'idle'; p.hips = c > 6 ? 1 : 0; } else { A.kit.face(p, p.x + f[0] - o[0], p.z + f[1] - o[1], dt, 4); p.pose = c < 7.5 ? 'pull' : 'idle'; }
  }; };
  function crew(dt) {
    const q = place(), hour = life.opt.time, on = q && !life.W.wet && hour > RIVALS.from && hour < RIVALS.to, here = q && nearest(...lotToWorld(q.lot, 0, 0)).d, unseen = (o, d) => nearest(o.x, o.z).d > d;
    if (van && abs(van.car.x - S.truck.x) < RIVALS.clear - 5) { van.car.gone = true; van = null; }      // your truck is coming here now
    if (van && (van.q !== q || !on) && (van.gone || unseen(van.car, 230))) { van.car.gone = true; van = null; }
    if (on && !van && (first || here > 230)) { const c = curb(q); if (c) van = { q, car: life.cars.park({ kind: 'courier', col: PINK, ...c }) }; }
    men = men.filter((p) => A.people.includes(p) && !p.gone); for (const p of men) if ((!on || p.q !== q || here > RIVALS.see + 90) && unseen(p, 200)) p.gone = true;
    if (on && men.length < 2 && here < RIVALS.see && (first || here > 150) && (came -= dt) < 0) { const i = men.some((p) => p.n === 0) ? 1 : 0, g = spot(q, i), o = T.nav.nearest(g[0], g[1], 6); came = 0.7; if (o) { const p = A.hire('crew'); Object.assign(p, { q, n: i, cast: 'picketly', home: q.h, x: o[0], z: o[1], hidden: false, pace: 3.6 }); p.task = work(i, q); A.kit.set(p, 'task'); men.push(p); men.sort((a, b) => a.n - b.n); } }
    if (men.length && (talk -= dt) < 0) { talk = 1; const p = R.pick(men), d = nearest(p.x, p.z, p); if (!p.fall && d.d < RIVALS.hear && d.s.mode !== 'truck' && X.quiet()) { X.say(p, 'street', 4.4); talk = R.range(...RIVALS.talk); } }
  }
  let age = 0; return {
    get lots() { return lots; }, get n() { return n; }, get van() { return van?.car || null; }, get men() { return men; }, place, spot,
    step(dt) { age += dt; if ((think -= dt) < 0) { think = 0.5; read(); grow(false); } if (X.boss) { if (first && came > 1) came = 0; crew(dt); if (age > 4) first = false; } },
  };
}

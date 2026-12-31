// life/cars.js — traffic, as plain data. Every car follows a line, keeps its distance, waits
// its turn at the corner, and steers AROUND anything stopped in its lane: a parked truck never
// makes a queue. Also the school bus, the garbage truck, and neighbours coming and going.
// What belongs to the players (o.mine: life/ours.js) is never driven into: they see it, wait, honk and go round. Where there is no way round they back off
// and take another street, and one that stands in something of theirs all the same pulls clear of it (HIS below).
import { makeLine, boxesHit, gapTo, clamp, wrap, stream, lotToWorld, toward, headTo, ROAD } from './town.js';
import { makeNet } from './lanes.js';
import { areaAt } from '../gen/ways.js';

// length, width, axle to axle, nose past the front axle
export const KINDS = {
  sedan: { L: 15.6, W: 6.1, wb: 9.1, fo: 3.1 }, hatch: { L: 13.6, W: 5.9, wb: 8.4, fo: 2.8 }, suv: { L: 15.6, W: 6.5, wb: 9.3, fo: 3 }, wagon: { L: 16.2, W: 6.2, wb: 9.4, fo: 3.1 },
  van: { L: 16.8, W: 6.6, wb: 10.1, fo: 3 }, pickup: { L: 19, W: 6.7, wb: 12, fo: 3.2 }, courier: { L: 21, W: 6.9, wb: 12, fo: 3.2 }, bus: { L: 35, W: 7.6, wb: 20.5, fo: 3.4 }, garbage: { L: 29, W: 7.6, wb: 16, fo: 5 },
};
export const PAINT = ['#b8bcc0', '#2a2d31', '#f0f0ec', '#7d1f1f', '#24405e', '#5c6166', '#3f5a48', '#b4552b', '#8d8f7d', '#1d4d6b', '#c9a23a', '#d8d4c8', '#6b2d3c'];
const ACC = 7, BRK = 9, NOSE = 1, ASIDE = 1.2;
/** Him in their way. wait: seconds with no way round before it backs off, and next: the same for the one behind that is backed at. back, quick: ft/s backwards, at first and once it is `far` feet away. clear: feet it backs at least before
 *  it tries again. shut: seconds a road is blocked from side to side before the town knows and takes other streets. slack: feet of overlap that count for nothing. fade: seconds in something of theirs with no way out of it, then it is taken off the street. trail: feet of its way it remembers. jam: with so many waiting nobody new comes along.
 *  knot: seconds after which one that waits only for other vehicles (or goes to and fro in front of them, a bit longer) backs off too: they are in each other's way, and no one is to blame. tries: so often it comes back to the same place, then it goes all the way back. nosy: seconds between those who have not heard that he has the street blocked: they come, wait, honk and turn back, so the street is not dead. */
export const HIS = { /** seconds a vehicle waits for the dog before the dog trots off the road */ dog: 5, wait: 18, next: 4, back: 8, quick: 15, far: 60, clear: 45, shut: 4, slack: 0.1, fade: 8, trail: 1600, jam: 3, knot: 40, tries: 2, nosy: [30, 55] };
/** How deep two turned boxes are in each other, feet. Zero or less: apart. */
export function deepIn(a, b) {
  let least = 1e9; for (const [p, q] of [[a, b], [b, a]]) { const c = Math.cos(p.rot), s = Math.sin(p.rot), dx = q.x - p.x, dz = q.z - p.z, r = q.rot - p.rot, C = Math.abs(Math.cos(r)), S = Math.abs(Math.sin(r)); least = Math.min(least, p.hx + q.hx * C + q.hz * S - Math.abs(dx * c - dz * s), p.hz + q.hx * S + q.hz * C - Math.abs(dx * s + dz * c)); if (least <= 0) return least; } return least;
}
/** Who drives where. On the farm roads you see far, so they come from further off, few of them, and faster. */
const TRAFFIC = {
  homes: { kinds: ['sedan', 'sedan', 'suv', 'suv', 'hatch', 'van', 'pickup', 'pickup', 'wagon', 'courier'], every: [5, 12], most: 9, from: [340, 1000], way: 1500, pace: 1 },
  works: { kinds: ['courier', 'courier', 'courier', 'pickup', 'pickup', 'pickup', 'van', 'van', 'suv', 'sedan'], every: [5, 11], most: 9, from: [340, 1000], way: 1500, pace: 1 },
  farm: { kinds: ['pickup', 'pickup', 'pickup', 'pickup', 'suv', 'sedan', 'courier', 'van'], every: [16, 38], most: 4, from: [1310, 2300], way: 3200, pace: 1.55 },
};

export function makeCars(T, seed, { emit = () => {}, hidden = null } = {}) {
  const R = stream(seed, 'cars'), C = T.cross, cars = [], bins = []; let scan = 0, nextId = 1, t = 0, honked = 0, spawnAt = 1, A = null, mine = [], feet = [], shut = [], nosyAt = 0, busAt = R.range(35, 60), junkAt = R.range(90, 130);
  const o1 = {}, o2 = {}, net = makeNet(T, R, hidden), l4 = net.lane, home0 = { x: T.customer.foot[0], z: T.customer.foot[1] }, me = () => A?.W?.player || home0, around = () => TRAFFIC[areaAt(T.street, me().x)];
  const still = T.street.cars.map((c) => { const p = T.place(c.u, c.v); return { x: p.x, z: p.z, hx: 3.2, hz: 8, rot: p.rot + c.rot, u: c.u }; }), onMain = still.filter((c) => Math.abs(c.z - T.bend(c.x)) < 20);

  // ── The straight streets ──
  const ST = 4, roads = net.strips.map((q) => ({ ...q, n: Math.ceil((q.p1 - q.p0) / ST) + 1, base: null, full: null, segs: [], own: null, sig: null }));
  const toRoad = (Q, x, z) => (Q.main ? [x, z - T.bend(x) - Q.at] : [z, x - Q.at]);

  // ── Who follows what ──
  /** Give a car these lanes to drive, from s along the first. */
  function follows(c, lanes, s, snap = true) { const line = mark(net.lineOf(lanes)); c.lanes = lanes; enter(c, line, s, { key: 'r', snap }); c.corners = net.corners(lanes, line); c.gates = net.gates(lanes, line, c.K).filter((g) => g.s > s - 6); const P = me(); c.due = line.find(P.x, P.z, s).s; }
  /** Nearly out of lanes and still in town: carry on somewhere. */
  function further(c) { const n = c.lanes.length, more = net.wander(c.lanes, c.line.len + 900, 0.6, c.L > 25, openTo(c.W)); if (more.length === n) return; c.lanes = more; c.line = mark(net.lineOf(more)); c.corners = net.corners(more, c.line); c.gates.push(...net.gates(more, c.line, c.K, n)); }
  /** Note down, along a line, which straight street it is on. */
  function mark(line) { line.on = new Int8Array(line.n).fill(-1); line.dir = new Int8Array(line.n); for (let i = 0; i < line.n; i++) { line.at(i * 2, o1); const fx = -Math.sin(o1.h), fz = -Math.cos(o1.h), rot = T.place(o1.x, 0).rot || 0; for (let k = 0; k < roads.length; k++) { const Q = roads[k], [p, w] = toRoad(Q, o1.x, o1.z); if (Math.abs(w) < 13 && p > Q.p0 && p < Q.p1 && Math.abs(Q.main ? fx * Math.cos(rot) - fz * Math.sin(rot) : fz) > 0.985) { line.on[i] = k; line.dir[i] = Math.sign(Q.main ? fx : fz); break; } } } return line; }

  function add(kind, o) {
    const K = KINDS[kind], c = { id: nextId++, kind, K, L: K.L, W: K.W, col: null, key: '', line: null, s: 0, v: 0, lat: 0, latT: 0, back: false, gates: [], stops: [], x: 0, z: 0, h: 0, y: 0, fx: 0, fz: 0, rx: 0, rz: 0, mode: 'drive', steer: 0, roll: 0, pitch: 0, rollV: 0, pitchV: 0, spin: 0, brake: false, sig: 0, flash: 0, arm: 0, hold: '', stuck: 0, quiet: 0, show: 1, acc: 0, pace: R.range(26, 32), think: R.range(0, 0.1), free: 99, trip: 0, honkAt: 0, wantPass: 0, ...o }; c.col ||= R.pick(PAINT);
    cars.push(c); return c;
  }
  /** Put a car on a line, front axle (or rear axle when backing) at s. */
  function enter(c, line, s, { back = false, key = '', snap = true } = {}) {
    c.line = line; c.s = s; c.back = back; c.key = key; c.lat = c.latT = 0; c.gates = []; c.trail = []; c.odo = 0; c.out = null; c.past = null; c.corners = null;
    if (snap) { line.at(s, o1); const h = back ? o1.h + Math.PI : o1.h; c.h = h; if (back) { c.rx = o1.x; c.rz = o1.z; c.fx = c.rx - Math.sin(h) * c.K.wb; c.fz = c.rz - Math.cos(h) * c.K.wb; } else { c.fx = o1.x; c.fz = o1.z; c.rx = c.fx + Math.sin(h) * c.K.wb; c.rz = c.fz + Math.cos(h) * c.K.wb; } settle(c); }
  }
  /** Body centre from the axles. */
  function settle(c) { const K = c.K, d = K.L / 2 - K.fo, hx = -Math.sin(c.h), hz = -Math.cos(c.h); c.x = c.fx - hx * d; c.z = c.fz - hz * d; c.y = (T.driveGround(c.fx, c.fz) + T.driveGround(c.rx, c.rz)) / 2; c.tilt = Math.atan2(T.driveGround(c.fx, c.fz) - T.driveGround(c.rx, c.rz), K.wb); }
  const box = (c, pad = 0) => ({ x: c.x, z: c.z, hx: c.W / 2 + pad, hz: c.L / 2 + pad, rot: c.h });
  const spotOn = (c, s, lat, o) => { c.line.at(s, o); o.x -= lat * Math.cos(o.h); o.z += lat * Math.sin(o.h); return o; };
  const lead = (c) => (c.back && !c.out ? c.L - c.K.fo - c.K.wb : c.K.fo);

  // ── Neighbours' own cars, in driveways that have room ──
  const spots = T.homes.filter((h) => h.ok && !h.carThere && !h.lot.customer && h.drive.depth > 20 && Math.abs(h.u - C) > 34 && net.mainLane(h.drive.x, 1) && !onMain.some((s) => Math.abs(s.u - h.drive.x) < 24));
  const owners = R.shuffle([...spots]).slice(0, 5).map((h, i) => {
    const kind = R.pick(['sedan', 'suv', 'van', 'hatch', 'pickup', 'wagon']), K = KINDS[kind], c = add(kind, { mode: 'parked', home: h }), z = Math.max(h.drive.z0 + 2.5, -34) + K.L / 2, [x, zz] = lotToWorld(h.lot, h.drive.lx, z);
    c.h = h.lot.rot; const d = K.L / 2 - K.fo; c.fx = x - Math.sin(c.h) * d; c.fz = zz - Math.cos(c.h) * d; c.rx = c.fx + Math.sin(c.h) * K.wb; c.rz = c.fz + Math.cos(c.h) * K.wb; settle(c); c.nose = h.v + h.side * -(z - d); c.until = 14 + i * 34 + R.range(0, 16); return c;
  });
  function leave(c) {                                 // back out, swing the tail, drive off
    const h = c.home, u = h.drive.x, sd = h.side, dir = R.pick([1, -1]), lane = dir * l4, r = 17, rear = Math.abs(c.rz - T.bend(c.rx));
    c.line0 = mark(makeLine(T, [[u, sd * rear], [u, lane, r], [u - dir * (r + 12), lane]])); if (!roomToBack(c, u, dir) || onWay(c.line0, c.W, 0, 1e9)) return false;
    c.dir = dir; c.mode = 'back'; enter(c, c.line0, 0, { back: true, snap: false }); emit('carDoor', { x: c.x, z: c.z }); emit('starter', { x: c.x, z: c.z }); c.hold = 'start'; c.holdT = 1.6; return true;
  }
  function roomToBack(c, u) { for (const o of cars) { if (o === c || o.mode === 'parked' || o.mode === 'away') continue; const d = Math.abs(o.x - u), closing = (o.x - u) * -Math.sin(o.h) < 0; if (Math.abs(o.z - T.bend(o.x)) < 18 && d < (closing ? 40 + o.v * 6 : 34)) return false; } return true; }
  function comeHome(c) {
    const h = c.home, u = h.drive.x, dir = R.pick([1, -1]), lane = dir * l4, near = h.side * dir > 0, P = me(), last = net.mainLane(u, dir), lanes = net.arrive(last, 1100), line = mark(net.lineOf(lanes, [[u, lane, near ? 15 : 20], [u, c.nose]])); let s = -1; if (onWay(line, c.W, line.len - 60, 1e9)) return false;
    for (let q = line.len - 260; q > 4; q -= 20) { line.at(q, o2); if (Math.hypot(o2.x - P.x, o2.z - P.z) > 300 && net.hidden(o2.x, o2.z, P.x, P.z) && clearOf(o2.x, o2.z, c.L) && !cars.some((o) => o !== c && o.mode !== 'away' && Math.hypot(o.x - o2.x, o.z - o2.z) < 60 + o.L)) { s = q; break; } } if (s < 0) return false;
    c.lanes = null; enter(c, line, s); c.homeLanes = lanes; c.corners = net.corners(lanes, line); c.mode = 'home'; c.v = c.pace; c.show = 1; c.gates = net.gates(lanes, line, c.K).filter((g) => g.s > s - 6); if (!near) c.gates.push({ s: line.find(u - dir * 21, lane, line.len - 160).s - c.K.fo, end: 1e9, kind: 'left', span: 58, turn: 1 }); return true;
  }

  // ── Garbage bins wait at the curb ──
  for (const h of T.homes) if (!h.bent && Math.abs(h.u - C) > 30 && stream(seed, `bin/${h.i}`).chance(0.8)) { const d = h.lot.house.drive, mid = (d.x0 + d.x1) / 2, sx = mid > 0 ? d.x0 - 3.6 : d.x1 + 3.6, [x] = lotToWorld(h.lot, sx, 0); if (!onMain.some((s) => Math.abs(s.u - x) < 12 && s.z * h.side > 0)) bins.push({ x, z: h.side * 17, x0: x, z0: h.side * 17, side: h.side, rot: h.lot.rot, y: 0, tip: 0, col: R.chance(0.5) ? '#2f5a3a' : '#2b3038', done: false }); }

  const clearAt = (x, z, gap = 60) => !cars.some((o) => o.mode !== 'away' && Math.hypot(o.x - x, o.z - z) < gap + o.L) && clearOf(x, z, 35);
  /** Nothing of the players anywhere near: nobody is made here. */
  const clearOf = (x, z, L) => !mine.some((o) => Math.hypot(o.x - x, o.z - z) < 40 + L + Math.hypot(o.hx, o.hz)) && !feet.some((p) => Math.hypot(p.x - x, p.z - z) < 40 + L);
  /** Something of theirs on this line, from s0 to s1? */
  function onWay(line, W, s0, s1) { if (!mine.length) return false; for (let s = Math.max(0, s0); s <= Math.min(line.len, s1); s += 4) { line.at(s, o1); if (mine.some((o) => Math.abs(o.x - o1.x) < 40 && gapTo(o, o1.x, o1.z) < W / 2 + 0.8)) return true; } return false; }
  /** A street they block from side to side, for something this wide (shut: from surveyAll). ahead: only what lies in front of this car. */
  function shutOn(l, W, c = null) {
    if (!shut.length) return false; const x = net.flat(l), n = net.N.nodes[l.from], at = x ? n.z : n.x, a = x ? l.x0 : l.z0, b = x ? l.x1 : l.z1, dir = Math.sign(b - a);
    return shut.some((g) => g.Q.main === x && Math.abs(g.Q.at - at) < 0.5 && g.w < W + 0.3 && t - g.t0 > HIS.shut && g.p1 > Math.min(a, b) - 22 && g.p0 < Math.max(a, b) + 22 && !(c && ((dir > 0 ? g.p1 : g.p0) - toRoad(g.Q, c.x, c.z)[0]) * dir < 0));
  }
  const openTo = (W) => (shut.length ? (l) => !shutOn(l, W) : null);
  /** They have blocked a street further on: another way, from the first corner where that still can be. True when it has one. */
  function detour(c) {
    const lanes = c.lanes || c.homeLanes, K = c.corners; if (c.nosy || !shut.length || !lanes || !K || c.mode === 'back') return false; let at = 0; while (at + 1 < K.length && K[at + 1] < c.s + 4) at++;
    let b = -1; for (let i = at; i < lanes.length && b < 0; i++) if (shutOn(lanes[i], c.W, i === at ? c : null)) b = i; if (b < 0) return false;
    for (let j = b; j > at; j--) {
      if (K[j] < c.s + c.K.fo + c.v * c.v / 14 + 6) return false; const o = net.next(lanes[j - 1]).filter((q) => q !== lanes[j] && !shutOn(q, c.W)); if (!o.length) continue;
      const all = net.wander([...lanes.slice(0, j), R.pick(o)], K[j] + 1100, 0.6, c.L > 25, openTo(c.W)), P = me(), line = mark(net.lineOf(all)); if ([0, 4].some((d) => { c.line.at(c.s + d, o1); line.at(c.s + d, o2); return Math.hypot(o1.x - o2.x, o1.z - o2.z) > 0.2; })) continue; /* it is in that corner already */ c.lanes = all; c.homeLanes = null; if (c.mode === 'home') { c.mode = 'drive'; c.trip = t; } c.line = line; c.corners = net.corners(all, c.line); const done = c.gates.filter((g) => g.go && g.s < c.s); c.gates = [...done, ...net.gates(all, c.line, c.K).filter((g) => g.s > c.s - 6)]; c.stops = c.stops.filter((p) => p.s < K[j] - 40); c.turn = null; c.due = c.line.find(P.x, P.z, c.s).s; c.neck = null; return true;
    } return false;
  }
  /** Somebody drives into the neighbourhood from out of sight, mostly on a way that passes you. */
  function through(kind) {
    if ((mine.length || feet.length) && cars.filter((c) => c.mode === 'drive' && c.v < 1 && ['queue', 'block', 'person', 'give', 'out'].includes(c.hold)).length >= HIS.jam) return null;      // enough of them wait already
    const P = me(), V = around(), big = kind === 'bus' || kind === 'garbage', nosy = !big && shut.some((g) => t - g.t0 > HIS.shut) && t > nosyAt && !cars.some((c) => c.nosy), way = (d) => (b) => b.side === d; let go = null;
    for (let k = 0; k < (big ? 2 : 30) && !go; k++) {
      const open = nosy ? null : openTo(big ? 7.6 : 6.9), end = big && net.fromEnd((R.chance(0.5) ? 1 : -1) * (k ? -1 : 1), P), a = big ? end && net.hidden(end.x0, end.z0, P.x, P.z) && { lane: end, s: 2 } : net.start(P, ...V.from, open); if (!a || (open && !open(a.lane))) continue; const [fx, fz] = net.fwd(a.lane); if (!clearAt(a.lane.x0 + fx * a.s, a.lane.z0 + fz * a.s)) continue;
      const lanes = net.wander([a.lane], big ? 1500 : V.way, 0.6, big, open), near = net.closest(lanes, a.s, P); if (nosy && !lanes.some((l) => shutOn(l, 6.9))) continue; if (!big && !nosy && near > 60 && R.chance(near > 260 ? 0.95 : 0.8)) continue; go = { lanes, s: a.s };
    }
    if (!go) return null; const c = add(kind, { col: kind === 'bus' ? '#e8a317' : kind === 'garbage' ? '#e9ebe6' : kind === 'courier' ? R.pick(['#5a3a22', '#f1f1ee', '#2c5f8a']) : undefined }); follows(c, go.lanes, Math.max(go.s, 2)); c.v = c.pace; if (nosy) { c.nosy = true; nosyAt = t + R.range(...HIS.nosy); } const lane = go.lanes.find((l) => net.isMain(l) && net.closest([l], 0, home0) < 60), dir = lane ? Math.sign(net.fwd(lane)[0]) : 0, on = (x) => { const q = c.line.find(x, dir * l4, c.s + 90); return q.d < 3 ? q.s : -1; };
    if (kind === 'bus') { c.pace = 25; const h = R.pick(T.homes.filter((q) => q.ok && way(dir)(q) && !q.lot.customer && Math.abs(q.u - C) > 70 && on(q.foot[0]) > 0 && !onMain.some((s) => s.z * dir > 0 && Math.abs(s.u - q.u) < 26))); if (h) c.stops.push({ s: on(h.foot[0] - dir * 2), kind: 'kid', home: h, t: 8 }); }
    if (kind === 'garbage') { c.pace = 22; for (const b of bins) if (way(dir)(b) && Math.abs(b.x0 - C) > 70 && on(b.x0) > 0 && !onMain.some((s) => Math.abs(s.u - b.x0) < (s.z * dir > 0 ? 34 : 62)) && !(A.W?.blocks || []).some((o) => o.big !== false && Math.abs(o.x - b.x0) < 75 && Math.abs(o.z) < 30)) { b.done = false; c.stops.push({ s: on(b.x0) + 4, kind: 'bin', bin: b, t: 6.4 }); } c.stops.sort((a, b) => a.s - b.s); }
    return c;
  }

  // ── Who fits where ──
  // Along each road, how much width is left beside whatever is parked. Where two can pass, both
  // directions shift over to share it. Where only one fits, it works like a one-lane bridge.
  
  
  function survey(Q, list) {
    const a = new Float32Array(Q.n).fill(-ROAD + 0.5), b = new Float32Array(Q.n).fill(ROAD - 0.5), gaps = [];
    for (const o of list) {
      const [p, w] = toRoad(Q, o.x, o.z); if (Math.abs(w) > ROAD + 8 || p < Q.p0 || p > Q.p1) continue; const rot = Q.main ? o.rot || 0 : (o.rot || 0) + Math.PI / 2, cs = Math.abs(Math.cos(rot)), sn = Math.abs(Math.sin(rot)), hx = o.r ?? o.hx, hz = o.r ?? o.hz, hp = hx * cs + hz * sn + 19, hw = hx * sn + hz * cs + 0.75; if (Math.abs(w) - hw > ROAD - 1) continue;
      const right = w > 0 ? w - hw + ROAD >= ROAD - (w + hw) : !(ROAD - (w + hw) >= w - hw + ROAD);       // leave the wider side open
      for (let i = Math.max(0, Math.floor((p - hp - 60 - Q.p0) / ST)); i <= Math.min(Q.n - 1, Math.ceil((p + hp + 60 - Q.p0) / ST)); i++) { const away = Math.max(0, Math.abs(i * ST + Q.p0 - p) - hp) * 0.26; if (right) b[i] = Math.min(b[i], w - hw + away); else a[i] = Math.max(a[i], w + hw - away); }
    }
    const tight = (i) => b[i] - a[i] < 19; for (let i = 0; i < Q.n; i++) if (tight(i)) { let j = i; for (let k = i; k < Q.n && k - j < 20; k++) if (tight(k)) j = k; gaps.push([i * ST + Q.p0 - 8, j * ST + Q.p0 + 8]); i = j; }
    const closed = []; for (let i = 0; i < Q.n; i++) if (b[i] - a[i] < 8) { let j = i, w = 99; for (; j < Q.n && b[j] - a[j] < 8; j++) w = Math.min(w, b[j] - a[j]); closed.push({ Q, p0: i * ST + Q.p0, p1: (j - 1) * ST + Q.p0, w, t0: t }); i = j; }
    return { a, b, gaps, closed };
  }
  function surveyAll(W) {
    const put = W.blocks.filter((o) => !o.person), work = cars.filter((c) => c.hold === 'work' && c.v < 0.5).map((c) => ({ ...box(c), car: c }));
    for (const Q of roads) {
      const on = (o) => { const [p, w] = toRoad(Q, o.x, o.z); return Math.abs(w) < ROAD + 8 && p > Q.p0 && p < Q.p1; }, theirs = put.filter(on), busy = work.filter(on), sig = [...theirs, ...busy].map((o) => `${o.x.toFixed(1)},${o.z.toFixed(1)},${(o.rot || 0).toFixed(2)}`).join('|') + busy.length; if (sig === Q.sig) continue; Q.sig = sig; Q.own ||= still.filter(on); const base = [...Q.own, ...theirs];
      Q.base = survey(Q, base); Q.full = busy.length ? survey(Q, [...base, ...busy]) : Q.base; const old = Q.segs, wasShut = Q.shut || []; Q.shut = mine.length ? Q.base.closed : []; for (const g of Q.shut) { const w = wasShut.find((o) => o.p0 < g.p1 && o.p1 > g.p0); if (w) g.t0 = w.t0; }
      Q.segs = Q.full.gaps.map(([p0, p1]) => { const was = old.find((s) => s.p0 < p1 && s.p1 > p0); if (was) { old.splice(old.indexOf(was), 1); was.p0 = p0; was.p1 = p1; return was; } return { p0, p1, ok: new Set() }; });
    } shut = roads.flatMap((Q) => Q.shut || []);
  }
  /** Which road a car is on at this point of its line, and which way along it. Null in a turn. */
  function roadAt(c, s, o) { const l = c.line, i = clamp(Math.round(s / 2), 0, l.n - 1), k = l.on[i]; if (k < 0) return null; l.at(s, o); return { Q: roads[k], p: roads[k].main ? o.x : o.z, dir: l.dir[i] }; }
  function share(c, s) {                              // how far left of my line to be at this point
    if (c.mode === 'back') return 0; const q = roadAt(c, s, o2); if (!q) return 0; const { Q, p, dir } = q, M = c.hold === 'work' || c.kind === 'garbage' ? Q.base : Q.full, sgn = Q.main ? dir : -dir, w = c.W / 2; let lo = -99, hi = 99;
    for (let d = -Math.max(0, c.L - c.K.fo - 18), to = c.K.fo + NOSE; d < to + ST; d += ST) { const i = clamp(Math.round((p + dir * Math.min(d, to) - Q.p0) / ST), 0, Q.n - 1); lo = Math.max(lo, sgn > 0 ? M.a[i] : -M.b[i]); hi = Math.min(hi, sgn > 0 ? M.b[i] : -M.a[i]); }       // the tail swings later than the nose, and the nose is out in front of the axle       // turned so my right is plus
    const m = clamp((hi - lo - c.W) / 2, 0, M === Q.base ? 0.9 : 1.5), r = hi - lo < 15.8 ? clamp(l4, lo + w + m, hi - w - m) : clamp(l4, clamp(0, lo + 7.9, hi - 7.9) + w + 0.2, hi - w); return l4 - (hi - lo < c.W ? (lo + hi) / 2 : c.neck && c.neck.s > c.s && !c.neck.g.ok.has(c) ? Math.max(r, Math.min(r + ASIDE, hi - w - 0.6)) : r);      // waiting for somebody to come through a narrow bit: well over to the right
  }
  const slopeOf = (c) => 0.3 + 0.35 * clamp(1 - c.v / 14, 0, 1);
  const latAt = (c, d) => { if (c.slipTo > c.s) return c.lat; const k = slopeOf(c) * Math.max(0, d); return c.dodge != null ? c.lat + clamp(c.dodge - c.lat, -k, k) : c.lat + clamp(share(c, c.s + d) - c.lat, -k, k); };
  /** First thing not moving that I would touch if I kept going. */
  function probe(c, at, stat, look, pad) {
    const r = c.W / 2, f = lead(c);
    for (let d = f * 0.5; d < look; d += d < 40 ? 2.5 : 4) { spotOn(c, c.s + d, at(d), o1); for (const o of stat) if (Math.abs(o.x - o1.x) < 30 && Math.abs(o.z - o1.z) < 30 && gapTo(o, o1.x, o1.z) < r + (o.person ? 2 : pad)) return { free: Math.max(0, d - f + r), o }; }
    return { free: look, o: null };
  }
  const ahead = (c, sec, o) => { if (c.out) return spotOn(c, c.s, c.lat, o); let s = c.s + c.v * sec; for (const g of c.gates) if (!g.go && g.kind === 'stop') s = Math.min(s, Math.max(c.s, g.s)); return spotOn(c, s, c.lat + (c.latT - c.lat) * clamp(sec / 1.5, 0, 1), o); };
  /** Would the two touch, if I follow my line like this and they carry on? */
  function meets(c, sAt, latAt, secs, pad, test, early = 0, pacing = 1) {
    for (const o of cars) {
      if (o === c || o.mode === 'parked' || o.mode === 'away' || (test && !test(o))) continue;
      for (let q = 0; q <= secs; q += 0.35) {
        const s = sAt(q); if (s === null) break; spotOn(c, s, latAt(s), o1); ahead(o, q * pacing + early, o2);
        const dx = o1.x - o2.x, dz = o1.z - o2.z; if (dx * dx + dz * dz > 2500) continue;
        const A = { x: o1.x + Math.sin(o1.h) * (c.L / 2 - lead(c)), z: o1.z + Math.cos(o1.h) * (c.L / 2 - lead(c)), hx: c.W / 2, hz: c.L / 2, rot: o1.h }, B = { x: o2.x + Math.sin(o2.h) * (o.L / 2 - lead(o)), z: o2.z + Math.cos(o2.h) * (o.L / 2 - lead(o)), hx: o.W / 2, hz: o.L / 2, rot: o2.h };
        if (boxesHit(A, B, pad)) return o;
      }
    }
    return null;
  }
  const mayGo = (c, g) => { const v0 = c.v, end = g.span ? g.s + g.span : g.end, at = (q) => { const s = c.s + v0 * q + 0.5 * 6 * q * q * (v0 < 20 ? 1 : 0); return s > end ? null : s; }, rest = (o) => !(Math.cos(o.h - c.h) > 0.9 && (o.x - c.x) * -Math.sin(c.h) + (o.z - c.z) * -Math.cos(c.h) < 0 && Math.abs((o.x - c.x) * Math.cos(c.h) - (o.z - c.z) * Math.sin(c.h)) < 4); return !meets(c, at, () => c.lat, 8, 0.9, rest) && !meets(c, at, () => c.lat, 8, 0.9, (o) => o.v > 3 && rest(o), 1.1) && !meets(c, at, () => c.lat, 8, 0.9, (o) => o.v > 3 && rest(o), 0, 0.5) && !meets(c, at, () => c.lat, 8, 0.9, (o) => o.v > 3 && rest(o), 0, 0.78); };

  function think(c, W) {
    const look = clamp(c.v * 3.4 + 24, 46, 120), stat = []; for (const o of still) if (Math.abs(o.x - c.x) < 150 && Math.abs(o.z - c.z) < 150) stat.push(o);
    for (const o of W.blocks) if (!c.past?.has(o)) stat.push(o); if (c.stuck > 4) for (const p of c.stuck > 12 ? W.walkers : feet) if (Math.hypot(p.vx || 0, p.vz || 0) < 0.5) stat.push({ x: p.x, z: p.z, r: 1.6, person: true, mine: p.mine });      // one who stands there and stays: round him (a neighbour too, after a while)
    for (const o of cars) if (o !== c && o.mode !== 'away' && Math.abs(o.x - c.x) < 150 && (o.mode === 'parked' || (o.hold === 'work' && o.v < 0.5) || (c.stuck > 5 && o.quiet > 4 && o.hold !== 'turn' && o.hold !== 'bus'))) stat.push({ ...box(o), car: o });
    const p = probe(c, (d) => latAt(c, d), stat, look, 0.12); c.free = p.free; c.freeO = p.o;
    // Still boxed in after a few seconds: look for any way round.
    if (c.dodge != null && c.stuck < 3 && probe(c, (d) => c.lat + clamp(share(c, c.s + d) - c.lat, -0.4 * Math.max(0, d), 0.4 * Math.max(0, d)), stat, 40, 0.1).free > 34) c.dodge = null;
    if (c.dodge != null && (c.s > c.dodgeTo || c.mode === 'back' || c.hold === 'give')) c.dodge = null;
    if (c.stuck > 5 && (c.hold === 'block' || c.hold === 'queue' || (c.hold === 'person' && (c.who?.mine || c.stuck > 12))) && c.mode !== 'back' && !(c.neck && !c.neck.g.ok.has(c))) { let best = p.free + 4, pick = null; for (let lat = -6.5; lat <= 14; lat += 0.75) { const r = l4 - lat; if (Math.abs(r) > ROAD - 0.3 - c.W / 2) continue; const k = 0.75, q = probe(c, (d) => c.lat + clamp(lat - c.lat, -k * Math.max(0, d), k * Math.max(0, d)), stat, 46, 0.1); if (q.free - Math.abs(lat) * 0.3 > best) { best = q.free - Math.abs(lat) * 0.3; pick = lat; } } if (pick !== null) { c.dodge = pick; c.dodgeTo = c.s + 34; } }
    // The next one-lane stretch on my way.
    if (shut.length && !(c.asked > t)) { c.asked = t + 0.7 + (c.id % 5) * 0.08; if (detour(c)) return; }
    c.neck = null; if (c.mode !== 'back') for (let d = -c.L; d < 120; d += 6) { if (c.s + d < 0) continue; const q = roadAt(c, c.s + d, o2); if (!q) continue; const g = q.Q.segs.find((s) => q.p > s.p0 && q.p < s.p1); if (g) { c.neck = { g, s: c.s + d - 3, dir: q.dir, Q: q.Q }; break; } }
    c.sig = 0; const near = c.gates.find((g) => c.s < g.s + 40 && g.s - c.s < 130); const k = c.line.at(Math.min(c.line.len, c.s + 40), o1).k, k2 = c.line.at(c.s + 8, o1).k;
    if (!c.back && Math.abs(k) > 0.01) c.sig = k > 0 ? 1 : -1; else if (!c.back && Math.abs(k2) > 0.01) c.sig = k2 > 0 ? 1 : -1; else if (near && near.turn) c.sig = near.turn; else if (c.latT > 2.6) c.sig = 1;
  }

  const follow = (v, vo, gap, s0, want) => { const q = s0 + v * 0.95 + v * (v - vo) / (2 * Math.sqrt(ACC * BRK)); return ACC * (1 - Math.pow(v / Math.max(1, want), 4) - Math.pow(Math.max(0, q) / Math.max(0.6, gap), 2)); };

  /** May I start into this one-lane stretch? Same way as whoever is in it, unless the others have waited. */
  function takeNeck(c, g, dir, gap) {
    for (const o of cars) if (o !== c && o.mode !== 'parked' && o.mode !== 'away') { if (g.ok.has(o) && o.neck?.g === g && o.neck.dir !== dir) return false; const [p, w] = toRoad(c.neck.Q, o.x, o.z); if (Math.abs(w) < ROAD && p + o.L / 2 > g.p0 && p - o.L / 2 < g.p1 && !(o.neck?.g === g && o.neck.dir === dir)) return false; }
    const rival = cars.find((o) => o !== c && o.neck?.g === g && o.neck.dir !== dir && o.hold === 'give' && o.stuck > 3 && o.stuck > c.stuck + 0.01); if (rival && gap > 3) return false; return true;
  }
  /** Turning into the street: is there a one-lane stretch right where I come out? */
  function neckClear(c, gate) { for (let s = gate.s; s < Math.min(c.line.len, (gate.span ? gate.s + gate.span : gate.end) + 14); s += 8) { const q = roadAt(c, s, o2); if (!q) continue; const g = q.Q.segs.find((e) => q.p > e.p0 && q.p < e.p1); if (!g || g.ok.has(c)) continue; const keep = c.neck; c.neck = { g, s, dir: q.dir, Q: q.Q }; const ok = takeNeck(c, g, q.dir, 0); if (ok) { g.ok.add(c); return true; } c.neck = keep; return false; } return true; }

  // ── Never into another one ──
  const B1 = {}, B2 = {}, turns = (c) => Math.abs(Math.sin(2 * c.h)) > 0.2 || !!(c.gates.length && c.gates.some((g) => g.go && !g.over && c.s < g.end));
  /** Where it will be q seconds from now, the body behind its front axle. */
  function soon(c, q, B) { const s = Math.min(c.line.len, c.s + c.v * q); spotOn(c, s, q ? latAt(c, c.v * q) : c.lat, o1); const k = Math.min(1, c.v * q / c.K.wb), h = c.back ? c.h : c.h + wrap(o1.h - c.h) * k, u = c.L / 2 - lead(c); B.x = o1.x + Math.sin(h) * u; B.z = o1.z + Math.cos(h) * u; B.hx = c.W / 2; B.hz = c.L / 2; B.rot = h; return B; }
  const yields = (c, o) => { const a = turns(c), b = turns(o); return a === b ? c.id > o.id : a; };
  /** Has this step taken it into somebody (B0: where it was)? Out of one it already touches it may go. */
  const into = (c, B0) => { const b = box(c); return cars.find((o) => o !== c && o.mode !== 'away' && !o.gone && Math.abs(o.x - c.x) < 36 && Math.abs(o.z - c.z) < 36 && boxesHit(b, box(o), 0) && !(boxesHit(B0, box(o), 0) && Math.hypot(b.x - o.x, b.z - o.z) > Math.hypot(B0.x - o.x, B0.z - o.z))); };
  /** Side by side and an inch short: over to the other side a little, and on past it like that. */
  function slip(c, o, dt, W) {
    if (Math.abs(Math.cos(o.h - c.h)) < 0.7 || c.back) return; const rx = Math.cos(c.h), rz = -Math.sin(c.h), k = ((o.x - c.x) * rx + (o.z - c.z) * rz > 0 ? -1 : 1) * 0.9 * dt, b = { ...box(c, 0.1), x: c.x + rx * k, z: c.z + rz * k }, lat = c.lat - k;
    if (Math.abs(l4 - lat) > ROAD - 0.3 - c.W / 2 || cars.some((q) => q !== c && q !== o && q.mode !== 'away' && Math.abs(q.x - c.x) < 36 && Math.abs(q.z - c.z) < 36 && boxesHit(b, box(q), 0)) || still.some((q) => boxesHit(b, q)) || W.blocks.some((q) => q.hx && boxesHit(b, q))) return;
    c.lat = lat; for (const q of ['fx', 'rx']) c[q] += rx * k; for (const q of ['fz', 'rz']) c[q] += rz * k; settle(c); c.slip = lat; c.slipTo = c.s + 16;
  }

  function drive(c, dt, W) {
    c.think -= dt; if (c.think <= 0) { c.think = 0.1; think(c, W); }
    if (!c.fade) c.show = Math.min(1, c.show + dt * 1.2);
    let want = c.mode === 'back' ? 5.5 : c.pace * TRAFFIC[areaAt(T.street, c.x)].pace * (W.wet ? 0.85 : 1), why = '', who = null;
    for (let d = 0, to = c.v > 34 ? 110 : 40; d < to; d += 6) { const k = Math.abs(c.line.at(Math.min(c.line.len, c.s + d), o1).k); if (k > 0.004) want = Math.min(want, Math.sqrt(9 / k + 2 * 8 * d)); }
    if (c.mode === 'home') want = Math.min(want, 4 + Math.sqrt(2 * 6 * Math.max(0, c.line.len - 30 - c.s)) + 5);
    let a = follow(c.v, 0, 1e6, 0, want); const cap = (x, w, o) => { if (x < a) { a = x; if (x < -0.5 || c.v < 1) { why = w; who = o; } } };
    if (c.hold === 'start') { c.holdT -= dt; a = -BRK; why = 'start'; if (c.holdT <= 0) { if (roomToBack(c, c.home.drive.x)) c.hold = why = ''; else c.holdT = 0.5; } }      // why too: it is written back into hold below, and he stood in his driveway for ever
    // A jam that nobody can solve: after a long wait one car at a time just goes.
    if (c.stuck > 31 && !(c.push > t) && ['queue', 'give', 'turn', 'block'].includes(c.hold) && !(c.who && (c.who.hold === 'work' || c.who.flash || c.who.mine || c.who.person || c.who.car?.hold === 'work')) && !cars.some((o) => o.push > t)) c.push = t + 7;
    const push = c.push > t;
    if (c.freeO && !(push && c.freeO.car && c.freeO.car.hold !== 'work')) cap(follow(c.v, 0, Math.max(0.5, c.free), c.mode === 'back' ? 3 : c.dodge != null ? 1 : 6, want), c.freeO.person ? 'person' : 'block', c.freeO);
    const fw = c.back ? c.h + Math.PI : c.h, f = lead(c), hx = -Math.sin(fw), hz = -Math.cos(fw);
    // Whoever is moving in front of me.
    for (const o of W.movers) {
      if (o === c || o.mode === 'away' || o.mode === 'parked' || c.past?.has(o) || (push && o.key !== undefined && o.hold !== 'work')) continue; const dx = o.x - c.x, dz = o.z - c.z; if (Math.abs(dx) > 150 || Math.abs(dz) > 150 || dx * hx + dz * hz < 0) continue;
      if (c.freeO && c.freeO.car === o) continue; const B = { x: o.x, z: o.z, hx: o.W / 2, hz: o.L / 2, rot: o.h }, vo = Math.max(0, o.vx !== undefined ? o.vx * hx + o.vz * hz : o.v * Math.cos((o.back ? o.h + Math.PI : o.h) - fw));
      const look = clamp(c.v * 2.4 + 18, 24, 100), r = c.W / 2; let gap = null;
      for (let d = 0; d < look; d += 3) { spotOn(c, c.s + d, latAt(c, d), o1); if (Math.abs(o.x - o1.x) < 40 && gapTo(B, o1.x, o1.z) < r + (Math.cos(o.h - c.h) > -0.3 && !(c.stuck > 3) ? 0.4 : 0.05)) { gap = d - f + r; break; } }
      if (o.mine && (o.vx || o.vz)) for (const q of [0.6, 1.2]) { const B2 = { ...B, x: o.x + o.vx * q, z: o.z + o.vz * q }; for (let d = 0; d < (gap ?? look); d += 3) { spotOn(c, c.s + d, latAt(c, d), o1); if (Math.abs(B2.x - o1.x) < 40 && gapTo(B2, o1.x, o1.z) < r + 0.4) { gap = d - f + r; break; } } }      // his machine: also where it is about to be
      if (gap !== null) cap(follow(c.v, vo, gap, 7, want), o.mine ? 'block' : 'queue', o);
    }
    // Last look: would my corners clip anybody in the next half second? Then brake hard.
    if (c.v > 0.4 && c.mode !== 'back') for (const q of [0.15, 0.5]) { const d = c.v * q + 0.4; spotOn(c, c.s + d, latAt(c, d), o1); const u = c.L / 2 - f, hh = o1.h, m = { x: o1.x + Math.sin(hh) * u, z: o1.z + Math.cos(hh) * u, hx: c.W / 2, hz: c.L / 2, rot: hh }; for (const o of cars) { if (o === c || o.mode === 'away' || (push && o.hold !== 'work') || Math.abs(o.x - c.x) > 45 || Math.abs(o.z - c.z) > 45 || (o.x - c.x) * hx + (o.z - c.z) * hz < -2) continue; if (boxesHit(m, box(o), 0.05) && !boxesHit(box(c), box(o), 0)) cap(-22, 'queue', o); } for (const o of mine) { if (c.past?.has(o) || Math.abs(o.x - c.x) > 45 || Math.abs(o.z - c.z) > 45) continue; const B = { x: o.x + (o.vx || 0) * q, z: o.z + (o.vz || 0) * q, hx: o.hx, hz: o.hz, rot: o.rot }; if (boxesHit(m, B, c.v > 3 || o.vx || o.vz ? 0.3 : 0.05) && !boxesHit(box(c), o, 0)) { cap(-24, 'block', o); if (c.v < 1) { c.held = t; c.by = o; } } } }
    // Two that would meet in the next second and a half: the one who turns lets the other one by, and of two who both turn or both go straight the one who came later.
    if (c.v > 0.4 && c.mode !== 'back' && !push) for (const o of cars) { if (o === c || o.v < 1 || o.mode === 'away' || o.mode === 'parked' || Math.abs(o.x - c.x) > 70 || Math.abs(o.z - c.z) > 70 || Math.cos(o.h - c.h) > 0.95 || !yields(c, o)) continue; if (boxesHit(soon(c, 0, B1), soon(o, 0, B2), 0.3)) continue; for (const q of [0.35, 0.7, 1.05, 1.4]) if (boxesHit(soon(c, q, B1), soon(o, q, B2), 0.3)) { cap(-14, 'queue', o); break; } }
    // Anyone on foot: where they are, and where they will be in a moment.
    for (const p of W.walkers) {
      const dx = p.x - c.x, dz = p.z - c.z; if (Math.abs(dx) > 90 || Math.abs(dz) > 90) continue; const look = clamp(c.v * 2 + 14, 16, 75);
      for (let d = 0; d < look; d += 3) { const q = d / Math.max(c.v, 6); spotOn(c, c.s + d, latAt(c, d), o1); const w = c.W / 2 + (p.r || 1.2) + 1.4; if (Math.hypot(p.x - o1.x, p.z - o1.z) < w || (q < 2.2 && Math.hypot(p.x + p.vx * q - o1.x, p.z + p.vz * q - o1.z) < w)) { cap(follow(c.v, 0, Math.max(0.5, d - f + 1.5), 5, want), 'person', p); break; } }
    }
    // The school bus is stopped with its lights going: everyone waits, both ways.
    for (const o of cars) if (o.kind === 'bus' && o.flash && o !== c && c.mode !== 'back') { const g = c.line.find(o.x, o.z, c.s, c.s + 190); if (g.d < 14 && g.s > c.s + 4) { const gap = g.s - o.L / 2 - 14 - c.s - f; if (gap > -8) cap(follow(c.v, 0, Math.max(0.5, gap), 3, want), 'bus', o); } }
    // One-lane stretch: in if it is empty or going my way, otherwise wait before it.
    if (c.neck) { const { g, s, dir } = c.neck, gap = s - c.s - f; if (gap > 0 && !g.ok.has(c) && !push) { if (gap < 45 + c.v * 2 && takeNeck(c, g, dir, gap)) g.ok.add(c); else { let long = 0; for (const o of g.ok) if (o.L > 25) long = 16; cap(follow(c.v, 0, Math.max(0.5, gap), 30 + long, want), 'give', g); /* the bus takes longer to swing back */ } } }
    for (const g of c.gates) {
      if (g.go) { if (c.s > g.end) g.over = true; continue; }
      const gap = g.s - c.s; if (gap > 170) continue; if (gap < -6 || push) { g.go = true; continue; }
      if (g.kind === 'stop') { if (gap < 5 && c.v < 1) { g.t = (g.t || 0) + dt; c.turn ??= t; const n = g.node, first = () => !cars.some((o) => { if (o === c || o.turn == null || o.turn >= c.turn || o.hold !== 'turn') return false; const q = o.gates.find((e) => !e.go); return q && q.kind === 'stop' && q.node === n && q.heading !== g.heading && mayGo(o, q); }), turning = () => cars.some((o) => { if (o === c || o.v <= 2 || !o.sig || o.mode !== 'drive' || Math.abs(Math.sin(o.h - c.h)) < 0.3) return false; const ax = o.x - n.x, az = o.z - n.z, ox = -Math.sin(o.h), oz = -Math.cos(o.h), al = ax * ox + az * oz; return al > -95 && al < 30 && Math.abs(ax * oz - az * ox) < 26; }); g.look = (g.look || 0) - dt; if (g.t > 0.9 && g.look <= 0 && ((g.look = 0.2), first()) && !turning() && neckClear(c, g) && mayGo(c, g)) { g.go = true; c.turn = null; continue; } } }
      else if (gap < 46) { g.look = (g.look || 0) - dt; if (g.look <= 0) { g.look = 0.15; if (neckClear(c, g) && mayGo(c, g)) { g.go = true; continue; } } } else continue;
      cap(follow(c.v, 0, Math.max(0.5, gap + 2), 2, want), 'turn', g);
    }
    for (const p of c.stops) {
      if (p.done) continue; const gap = p.s - c.s; if (gap > 150) continue; if (gap < -8) { p.done = true; continue; }
      if (p.kind === 'kid' && !p.on && W.blocks.some((o) => o.mine && o.big !== false && Math.hypot(o.x - c.x - hx * gap, o.z - c.z) < 52)) { p.done = true; continue; }       // no room to load kids beside a parked truck
      if (!p.on && gap < 70 && mine.length) { spotOn(c, p.s, c.lat, o1); const u = c.L / 2 - lead(c), B = { x: o1.x + Math.sin(o1.h) * u, z: o1.z + Math.cos(o1.h) * u, hx: c.W / 2, hz: c.L / 2, rot: o1.h }; if (mine.some((o) => boxesHit(B, o, 2)) || feet.some((q) => gapTo(B, q.x, q.z) < 3)) { p.done = true; continue; } }      // he stands where it would stop: not here, then
      if (gap < 3 && c.v < 0.8) {
        p.on = (p.on || 0) + dt; why = p.kind === 'bin' ? 'work' : 'stop'; a = -BRK;
        if (p.bin?.hit) { p.done = true; c.arm = 0; continue; }                  // somebody flattened it
        if (p.kind === 'kid') { if (!c.flash) { c.flash = 1; emit('airBrake', { x: c.x, z: c.z }); } if (p.on > 2 && !p.out) { p.out = true; emit('busDoor', { bus: c, home: p.home }); } }
        if (p.kind === 'bin') { const k = p.on / p.t, b = p.bin; c.arm = k; const g = clamp(k / 0.16, 0, 1), back = clamp((k - 0.84) / 0.16, 0, 1), up = clamp((k - 0.2) / 0.2, 0, 1) * (1 - clamp((k - 0.64) / 0.2, 0, 1)), e = up * up * (3 - 2 * up); void g; void back; b.y = e * 8.2; b.tip = e * clamp((k - 0.3) / 0.12, 0, 1) * clamp((0.7 - k) / 0.12, 0, 1); b.z = b.z0 - b.side * e * 5.2; if (k > 0.44 && !p.rung) { p.rung = true; emit('binTip', { x: c.x, z: c.z }); } }
        if (p.on > p.t && !(p.kind === 'bin' && p.on < p.t + 25 && cars.some((o) => { if (o === c || (o.v < 1 && o.lat < 0.8) || o.mode === 'parked' || o.mode === 'away' || Math.abs(o.z - c.z) > 16) return false; const al = (o.x - c.x) * hx, same = Math.cos(o.h - c.h) > 0; return same ? al > -70 && al < 45 && o.lat > 0.8 : al > -30 && al < 30; }))) { p.done = true; c.flash = 0; c.arm = 0; if (p.bin) { p.bin.y = p.bin.tip = 0; p.bin.z = p.bin.z0; p.bin.done = true; } if (p.kind === 'kid') emit('airBrake', { x: c.x, z: c.z, gain: 0.6 }); }
      } else cap(follow(c.v, 0, Math.max(0.5, gap + 2), 2, want), 'stop', p);
    }

    // Nose to nose with somebody: one backs up, the other waits.
    if (c.pause > t) { a = -BRK; why = why || 'give'; } if (c.hurt > t) { a = -24; why = 'hurt'; }       // just been hit: he takes a moment (mayhem/crash.js)
    if (c.stuck > (Math.abs(c.lat) > 2 ? 6 : 11) && !c.back && !c.rev) { const o = cars.find((q) => q !== c && q.mode !== 'away' && Math.cos(q.h - c.h) < -0.5 && Math.hypot(q.x - c.x, q.z - c.z) < (q.L + c.L) / 2 + 12 && (q.x - c.x) * hx + (q.z - c.z) * hz > 0 && Math.abs((q.x - c.x) * hz - (q.z - c.z) * hx) < 9.5); if (o && !o.rev && !(o.pause > t) && !cars.some((q) => q !== c && q !== o && q.mode !== 'away' && boxesHit({ ...box(c), x: c.x - hx * 12, z: c.z - hz * 12 }, box(q), 1))) { c.rev = 22; o.pause = t + 11; } }
    if (c.rev) { const B0 = box(c), was = { s: c.s, fx: c.fx, fz: c.fz, rx: c.rx, rz: c.rz }; c.rev = Math.max(0, c.rev - 4 * dt); c.s = Math.max(0, c.s - 4 * dt); if (!c.rev || cars.some((q) => q !== c && q.mode !== 'away' && boxesHit({ ...box(c), x: c.x - hx * 2, z: c.z - hz * 2 }, box(q), 0.5) && (q.x - c.x) * hx + (q.z - c.z) * hz < 0)) { c.rev = 0; c.stuck = 0; } c.v = 0; spotOn(c, c.s, c.lat, o1); c.fx = o1.x; c.fz = o1.z; c.rx = c.fx + Math.sin(c.h) * c.K.wb; c.rz = c.fz + Math.cos(c.h) * c.K.wb; settle(c); if (into(c, B0)) { Object.assign(c, was); settle(c); c.rev = 0; } c.spin -= 4 * dt; c.brake = false; c.hold = 'queue'; return; }
    a = clamp(a, -24, ACC); const v0 = c.v, stuck0 = c.stuck; c.v = Math.max(0, c.v + a * dt); if (c.v < 0.25 && a < 0) c.v = 0; c.acc = (c.v - v0) / dt; c.hold = c.hold === 'start' ? 'start' : c.v < 1 ? why : ''; c.who = who; if (!why && c.held > t - 0.5 && c.v < 1) { why = c.hold = c.by.hx ? 'block' : 'person'; c.who = c.by; }      // it inches along something of theirs: that is waiting too
    c.quiet = c.v < 0.6 ? c.quiet + dt : 0; c.stuck = c.v < 0.6 && why && why !== 'work' && why !== 'stop' && why !== 'start' && why !== 'hurt' ? c.stuck + dt : 0; c.worst = Math.max(c.worst || 0, c.stuck); c.brake = c.acc < -2.5 || (c.v < 0.3 && c.mode !== 'parked');
    if ((why === 'person' || (why === 'block' && who?.mine)) && c.stuck > 4.5 && t > c.honkAt && t > honked) { c.honkAt = t + R.range(7, 12); honked = t + 20; emit('horn', { x: c.x, z: c.z }); }
    if (why === 'person' && who === W.dog && c.stuck > HIS.dog) who.shoo = 6;      // the dog, and it stays: off the road with you (life/dog.js)
    // Move along the line; ease sideways only while rolling, like a real car.
    const was = { s: c.s, lat: c.lat, fx: c.fx, fz: c.fz, rx: c.rx, rz: c.rz, h: c.h }, B0 = box(c), v1 = c.v, step = c.v * dt; c.s += step; c.latT = c.slipTo > c.s ? c.slip : c.dodge ?? share(c, c.s + 3); const slope = slopeOf(c) + (c.dodge != null ? 0.4 : 0), dl = clamp(c.latT - c.lat, -slope * step, slope * step); c.lat += dl * Math.min(1, 0.25 + Math.abs(c.latT - c.lat) * 0.5);
    spotOn(c, c.s, c.lat, o1); const h0 = c.h;
    if (c.back) { c.h = toward(c.h, o1.h + Math.PI, 0.9 * dt + step * 0.12); c.rx = o1.x; c.rz = o1.z; c.fx = c.rx - Math.sin(c.h) * c.K.wb; c.fz = c.rz - Math.cos(c.h) * c.K.wb; } else {
      c.fx = o1.x; c.fz = o1.z; const dx = c.fx - c.rx, dz = c.fz - c.rz, d = Math.hypot(dx, dz) || 1; if (step > 0) { c.rx = c.fx - dx / d * c.K.wb; c.rz = c.fz - dz / d * c.K.wb; } c.h = headTo(dx, dz); }
    settle(c); const hit = !c.off && into(c, B0); if (hit) { Object.assign(c, was); settle(c); if (!v1) return; c.v = 0; c.acc = 0; c.hold ||= 'queue'; c.who ||= hit; c.stuck = stuck0 + dt; slip(c, hit, dt, W); return; } const turn = wrap(c.h - h0) / dt; if (c.v > 0.5) c.steer += (clamp(Math.atan(turn * c.K.wb / Math.max(c.v, 3)) * (c.back ? -1 : 1), -0.6, 0.6) - c.steer) * Math.min(1, dt * 8);
    c.spin += (c.back ? -step : step); const pt = clamp(-c.acc * 0.0035 * (c.back ? -1 : 1), -0.05, 0.05), rt = clamp(turn * c.v * 0.0035, -0.05, 0.05);
    c.pitchV += ((pt - c.pitch) * 90 - c.pitchV * 9) * dt; c.pitch += c.pitchV * dt; c.rollV += ((rt - c.roll) * 70 - c.rollV * 8) * dt; c.roll += c.rollV * dt;
  }

  // ── Knocked off his line ── c.off is how far, and how far round. He drives it out again, a bit at a time.
  const knocked = (c, k) => { const q = c.off; if (q) { c.x += q.x * k; c.z += q.z * k; c.h += q.h * k; } };
  /** Backed out past the end of his lane (a driveway at a crossing): he starts from where he stands and steers onto it, he is not set down on it. */
  function fromHere(c) { const x = c.from.x - c.x, z = c.from.z - c.z; c.from = null; if (Math.hypot(x, z) < 0.5) return; c.off ||= { x: 0, z: 0, h: 0 }; c.off.x += x; c.off.z += z; c.x += x; c.z += z; }
  function easeBack(c, step, W) {
    const q = c.off, d = Math.hypot(q.x, q.z), k = d > 0.05 ? Math.max(0, d - step * 0.32) / d : 0, h = toward(q.h, 0, step * 0.05), nx = c.x - q.x * (1 - k), nz = c.z - q.z * (1 - k), B = { x: nx, z: nz, hx: c.W / 2, hz: c.L / 2, rot: c.h - q.h + h };
    if (W.blocks.some((o) => o.hx && boxesHit(B, o, 0.1) && !boxesHit(box(c), o, 0)) || cars.some((o) => o !== c && o.mode !== 'away' && boxesHit(B, box(o), 0.1) && !boxesHit(box(c), box(o), 0))) return;
    c.x = nx; c.z = nz; c.h = B.rot; q.x *= k; q.z *= k; q.h = h; if (!k && Math.abs(h) < 0.005) { c.h -= h; c.off = null; }
  }

  // ── What is his ──
  const FEET = 0.95, KEEP = ['s', 'lat', 'fx', 'fz', 'rx', 'rz', 'h', 'x', 'z', 'y', 'tilt', 'odo'];
  /** What of theirs is near enough to be touched in this step. */
  function close(c) { const r = c.L / 2 + 6, L = mine.filter((o) => Math.abs(o.x - c.x) < r + o.hx + o.hz && Math.abs(o.z - c.z) < r + o.hx + o.hz), F = feet.filter((p) => Math.abs(p.x - c.x) < r && Math.abs(p.z - c.z) < r); if (!L.length && !F.length) { c.past = null; c.wedge = c.deep = 0; return null; } return { L, F }; }
  const poseOf = (c) => { const q = {}; for (const k of KEEP) q[k] = c[k]; q.off = c.off && { ...c.off }; q.stuck0 = c.stuck; return q; };
  /** The rule over all the others: no step takes a vehicle into anything of theirs, or further into it. Out of it, always. */
  function halt(c, near, was, dt) {
    const b = box(c), a = { x: was.x, z: was.z, hx: b.hx, hz: b.hz, rot: was.h }, o = near.L.find((q) => { if (c.past?.has(q)) return false; const d = deepIn(b, q); return d > 0 && d > Math.max(0, deepIn(a, q)) + 1e-4; }) || near.F.find((p) => { const d = gapTo(b, p.x, p.z); return d < FEET && d < gapTo(a, p.x, p.z) - 1e-4; }); if (!o) return;
    Object.assign(c, was); c.acc = 0; if (!c.out) c.stuck = Math.max(c.stuck, was.stuck0 + dt); /* it waits, however often it tries */ c.v = 0; c.brake = true; c.rev = c.out ? c.rev : 0; c.who = o; c.hold = o.hx ? 'block' : 'person'; c.held = t; c.by = o;
  }
  /** It stands in something of theirs (he drove into it, a crash shoved it): on past it, or back, whichever takes it out. */
  function shutIn(c, near, dt) {
    const b = box(c), L = near.L.filter((o) => deepIn(b, o) > HIS.slack); if (!L.length) { c.wedge = c.deep = 0; if (c.past && !near.L.some((o) => c.past.has(o) && deepIn(box(c, 0.6), o) > 0)) c.past = null; return; }
    c.deep = (c.deep || 0) + dt; if (c.deep > HIS.fade) c.fade = true; if (c.out) return; const go = (d) => { const q = { ...b, x: b.x - Math.sin(c.h) * d, z: b.z - Math.cos(c.h) * d }; return Math.max(...near.L.map((o) => { const e = deepIn(q, o); return e <= 0 ? -1 : e - Math.max(0, deepIn(b, o)); })) < 0.02; };
    c.wedge = (c.wedge || 0) + dt; const k = c.mode === 'back' ? -1 : 1; if (go(2.5 * k) && !(c.stuck > 5)) c.past = new Set(L); else if (c.wedge > 0.5 && c.trail?.length > 1 && go(-2.5 * k)) { startBack(c); c.past = new Set(L); }
  }
  /** Is it one of theirs it waits for, or somebody who waits for one of theirs? */
  function blamed(c, n = 0) { const w = c.who?.car || c.who; if (!w || n > 9) return false; if (w.mine) return true; if (w.ok instanceof Set) return [...w.ok].some((q) => q !== c && q.stuck > 5 && blamed(q, n + 1)); return !!w.kind && !!w.K && (w.out ? Math.cos(w.h - c.h) > -0.5 /* nose to nose: it makes room for me */ : w.stuck > 5 && blamed(w, n + 1)); }
  /** It waits for other vehicles, and they for it: nobody of the players, no bus at its stop, no bins. One at a time gets out of the knot, so the others can go. */
  function knotted(c) { if (!['queue', 'block', 'give', 'turn'].includes(c.hold) || c.mode === 'back' || !(c.trail?.length > 1)) return false; let w = c; for (let n = 0; n < 9 && w; n++) { if (w.mine || w.person || w.flash || w.hold === 'work' || w.hold === 'stop') return false; w = w.who?.car || w.who; } return !cars.some((o) => o !== c && o.out && Math.hypot(o.x - c.x, o.z - c.z) < 160); }
  /** The way it came, to go back by. */
  function remember(c) { const L = c.trail ||= [], e = L.at(-1); if (!e || c.odo === undefined) { c.odo ??= 0; if (!e) L.push({ d: c.odo, s: c.s, lat: c.lat, fx: c.fx, fz: c.fz, rx: c.rx, rz: c.rz, h: c.h }); return; } const d = Math.hypot(c.fx - e.fx, c.fz - e.fz); c.odo = e.d + d; if (d > 1.6) { L.push({ d: c.odo, s: c.s, lat: c.lat, fx: c.fx, fz: c.fz, rx: c.rx, rz: c.rz, h: c.h }); if (L.length > HIS.trail / 1.6) L.splice(0, 200); } }
  function startBack(c) { c.spot = c.nest = null; c.nosy = false; if (!c.trail?.length) return; const l = c.tried; c.tried = { x: c.x, z: c.z, n: l && Math.hypot(l.x - c.x, l.z - c.z) < 150 ? l.n + 1 : 1 }; if (c.odo - c.trail.at(-1).d > 1e-6) c.trail.push({ d: c.odo, s: c.s, lat: c.lat, fx: c.fx, fz: c.fz, rx: c.rx, rz: c.rz, h: c.h }); c.out = { far: 0, seen: 0, t0: t }; c.v = 0; c.stuck = 0; c.dodge = null; c.past = null; c.rev = 1; c.back = c.mode !== 'back'; c.hold = 'out'; c.arm = 0; for (const Q of roads) for (const g of Q.segs) g.ok.delete(c); }
  function endBack(c) { if (c.loose && c.out?.far > 5) c.pause = t + 8; /* the other one first */ c.out = null; c.rev = 0; c.back = c.mode === 'back'; c.v = 0; c.stuck = 0; c.hold = ''; c.who = null; c.turn = null; c.neck = null; c.think = 0; for (const g of c.gates) if (g.s > c.s - 2) { g.go = g.over = false; g.t = 0; } }
  /** Off the street: a neighbour's car comes home later. */
  function takeOff(c) { if (c.out) endBack(c); c.fade = false; c.show = 1; c.past = null; if (c.bin) c.bin = null; for (const p of c.stops) if (p.bin && !p.bin.hit) { p.bin.y = p.bin.tip = 0; p.bin.z = p.bin.z0; } if (c.home) { c.off = null; c.kv = null; c.stops = []; c.mode = 'away'; c.until = t + R.range(25, 60); c.x = 9999; c.flash = 0; } else c.gone = true; }
  const unseen = (c, near) => (A.W.all || [me()]).every((P) => Math.hypot(c.x - P.x, c.z - P.z) > near && net.hidden(c.x, c.z, P.x, P.z));
  /** Is it further into the vehicle v at b than it was at a? */
  const deeper = (b, a, v, pad) => { const o = box(v, pad), d = deepIn(b, o); return d > 0 && d > Math.max(0, deepIn(a, o)) + 1e-4; };
  /** Backwards the way it came: till it is out of sight, or there is a corner to turn off at, or the road is open again. */
  function backOff(c, dt, W) {
    const q = c.out, L = c.trail, e0 = L.at(-1); if (!e0) return endBack(c); const at = (d) => { let i = L.length - 1; while (i > 0 && L[i].d > d) i--; const e = L[i], n = L[i + 1], k = n ? clamp((d - e.d) / Math.max(1e-6, n.d - e.d), 0, 1) : 0, o = {}; for (const f of ['s', 'lat', 'fx', 'fz', 'rx', 'rz', 'h']) o[f] = n ? e[f] + (f === 'h' ? wrap(n.h - e.h) : n[f] - e[f]) * k : e[f]; return o; };      // the heading the short way round
    const now = c.odo, u = c.L / 2 - c.K.fo, B0 = box(c); let room = 99, who = null;
    for (const d of [1, 3, 6, 10, 15]) { if (d > 4 + c.v * 1.3) break; const p = at(Math.max(L[0].d, now - d)), b = { x: p.fx + Math.sin(p.h) * u, z: p.fz + Math.cos(p.h) * u, hx: c.W / 2, hz: c.L / 2, rot: p.h }, o = cars.find((v) => v !== c && v.mode !== 'away' && !v.gone && Math.abs(v.x - b.x) < 45 && Math.abs(v.z - b.z) < 45 && deeper(b, B0, v, 0.8)) || mine.find((v) => !c.past?.has(v) && Math.abs(v.x - b.x) < 45 && Math.abs(v.z - b.z) < 45 && deepIn(b, v) > Math.max(0, deepIn(B0, v))) || W.walkers.find((v) => Math.abs(v.x - b.x) < 30 && gapTo(b, v.x, v.z) < 2.2 && gapTo(b, v.x, v.z) < gapTo(B0, v.x, v.z)); if (o) { room = d - 1; who = o; break; } }
    const want = who ? Math.min(6, Math.sqrt(2 * 6 * Math.max(0, room - 1))) : q.far > HIS.far ? HIS.quick : HIS.back; c.v = c.v > want ? Math.max(want, c.v - 16 * dt) : Math.min(want, c.v + 4 * dt); if (c.v < 0.05) c.v = 0; let step = Math.min(c.v * dt, now - L[0].d), p = at(now - step);
    if (step > 0) { const b = { x: p.fx + Math.sin(p.h) * u, z: p.fz + Math.cos(p.h) * u, hx: c.W / 2, hz: c.L / 2, rot: p.h }, o = cars.find((v) => v !== c && v.mode !== 'away' && !v.gone && Math.abs(v.x - b.x) < 45 && Math.abs(v.z - b.z) < 45 && deeper(b, B0, v, 0)); if (o) { who = o; c.v = step = 0; p = at(now); } }      // never into another one, nor further into one it touches
    Object.assign(c, p); c.odo = now - step; while (L.length && L.at(-1).d >= c.odo - 1e-6) L.pop(); L.push({ d: c.odo, ...p }); q.far += step; c.latT = c.lat; settle(c); c.spin -= step * (c.mode === 'back' ? -1 : 1); c.brake = c.v < 0.3; c.acc = 0; c.quiet = c.v < 0.6 ? c.quiet + dt : 0; c.hold = 'out'; c.who = who; q.stop = c.v < 0.3 ? (q.stop || 0) + dt : 0;
    if ((q.seen -= dt) > 0) return; q.seen = 0.4; if (c.odo - L[0].d < 0.3) { if (c.mode === 'back') { endBack(c); c.back = false; c.mode = 'parked'; c.until = t + R.range(40, 80); c.called = c.ready = false; return; } if (q.far > 1 && (A.W.all || [me()]).every((P) => Math.hypot(c.x - P.x, c.z - P.z) > 260)) { c.fade = true; return; } return endBack(c); }
    if (c.mode === 'back') return; if (q.far > 30 && unseen(c, 300)) return takeOff(c); if ((c.loose === 2 || c.tried?.n > HIS.tries) && !(q.stop > 6)) return; /* not once more to the same place: right out of it */ if (q.far > 12 && detour(c)) return endBack(c); if (q.stop > 6) { c.boxed = (c.boxed || 0) + 1; if (who?.mine && c.tried?.n > HIS.tries) { c.fade = true; return; } /* theirs before it and theirs behind it: it can never get out */ if (c.boxed > 2 && (A.W.all || [me()]).every((P) => Math.hypot(c.x - P.x, c.z - P.z) > 200)) { c.fade = true; return; } return endBack(c); } const lanes = c.lanes || c.homeLanes, K = c.corners || [0]; let i = 0; while (i + 1 < K.length && K[i + 1] < c.s + 4) i++; if (q.far > HIS.clear && !(lanes && (shutOn(lanes[i], c.W, c) || (lanes[i + 1] && shutOn(lanes[i + 1], c.W))))) endBack(c);
  }

  /** A car that somebody else drives along the road (play/rayman.js) comes past something of theirs: over to the side as far as it takes, or slower and it stands. c.aside: feet off the way he was given, c.v0: his speed, c.put: where he was given to be. */
  function beside(c, x, z, h, was, set) {
    const dir = -Math.sin(h) > 0 ? 1 : -1, step = Math.abs(x - was.x), v = c.v0 || 0, off = z - T.bend(x), a0 = c.aside || 0, k = c.stood > 4 ? 0.6 : 0.2, look = clamp(v * v / 24 + 26, 40, 90), L = mine.filter((o) => Math.abs(o.x - x) < 130 && Math.abs(o.z - z) < 60), V = cars.filter((o) => o !== c && o.mode !== 'away' && !o.gone && Math.abs(o.x - x) < 200 && Math.abs(o.z - z) < 40), b0 = box(c), hit = (b, pad) => L.some((o) => deepIn(b, o) > -pad && deepIn(b, o) > Math.max(-pad, deepIn(b0, o)) + 1e-4);
    /** How far he gets like this, a feet to the side. */
    const free = (a) => { const near = Math.abs(a - a0) / k; for (let d = 0; d <= look; d += 2.5) { const at = a0 + clamp(a - a0, -k * d, k * d), b = { x: x + dir * d, z: T.bend(x + dir * d) + off + at, hx: c.W / 2, hz: c.L / 2, rot: h - (d < near ? Math.atan(k * Math.sign(a - a0)) * dir : 0) }; if (hit(b, 0.25) || (Math.abs(a) > 1.5 && V.some((o) => (o.v < 1 || o.mode === 'parked') && deepIn(b, box(o, 0.3)) > Math.max(0, deepIn(b0, box(o, 0.3)))))) return d; } return 1e3; };
    /** Over the middle only when nobody comes. */
    const comes = () => V.some((o) => o.v > 1 && -Math.sin(o.h) * dir < -0.3 && (o.x - x) * dir > -10 && (o.x - x) * dir < look + 30 + o.v * 4);
    let to = 0, room = free(0); if (room < 1e3) { let best = null; for (let e = 0.4; e < 13 && best === null; e += 0.4) for (const q of [-1, 1]) if (Math.abs(off + e * q) < ROAD - 0.3 - c.W / 2 && free(e * q) === 1e3) { best = e * q; break; } if (best !== null && (Math.abs(best) < 1.5 || Math.abs(a0) > 1.5 || !comes())) { to = best; room = 1e3; } else to = a0; }
    if (room < 1e3) c.v0 = Math.min(v, Math.sqrt(2 * 12 * Math.max(0, room - 14))); else if (Math.abs(to) > 1.5) c.v0 = Math.min(v, Math.max(12, v - 0.4));
    const s0 = c.slew || 0, da = clamp(to - a0, -k * step, k * step), ways = [[a0 + da, s0 + ((step > 0 ? da / step : 0) - s0) * Math.min(1, step * 0.25)], [a0, s0], [a0, s0 * (1 - Math.min(1, step * 0.25))]], fits = ([a, w]) => { const b = { x, z: z + a, hx: c.W / 2, hz: c.L / 2, rot: h - Math.atan(w) * dir }; return !hit(b, 0) && !(Math.abs(a) > 1.5 && V.some((o) => deepIn(b, box(o)) > Math.max(0, deepIn(b0, box(o))) + 0.01)); }, way = ways.find(fits);      // over to the side, or straight on past it till his back end is clear
    if (!way) { c.v0 = 0; c.put = was; c.stood = (c.stood || 0) + 1 / 60; return c; }
    c.stood = step > 0.03 ? 0 : (c.stood || 0) + 1 / 60; [c.aside, c.slew] = way; return set(z + way[0], h - Math.atan(way[1]) * dir);
  }

  surveyAll({ blocks: [] });
  A = {
    cars, roads, net, bins, still, owners, level: 1, driver: null,
    /** W: { blocks: things parked in the way, movers: other vehicles, walkers: people and dogs, wet } */
    update(dt, W) {
      A.W = W; t += dt; if ((scan -= dt) <= 0) { scan = 0.25; surveyAll(W); for (const Q of roads) for (const g of Q.segs) for (const c of g.ok) if (c.gone || c.mode === 'away' || c.mode === 'parked' || (c.neck && c.neck.g !== g && !(c.neck.g.p0 < g.p1 && c.neck.g.p1 > g.p0)) || !c.neck) g.ok.delete(c); } W.movers = W.trucks ? [...cars, ...W.trucks] : cars;
      spawnAt -= dt * A.level; if (spawnAt <= 0) { const V = around(); spawnAt = R.range(...V.every); if (cars.filter((c) => c.key).length < V.most) through(R.pick(V.kinds)); }
      if ((busAt -= dt) <= 0) { const b = !cars.some((c) => c.kind === 'bus' || c.kind === 'garbage') && through('bus'); busAt = b ? R.range(150, 230) : 6; }
      if ((junkAt -= dt) <= 0) { const b = !cars.some((c) => c.kind === 'bus' || c.kind === 'garbage') && through('garbage'); junkAt = b ? R.range(260, 380) : 8; }
      mine = [...W.blocks, ...(W.trucks || [])].filter((o) => o.mine && (o.hx || o.W)).map((o) => (o.hx ? o : { ...o, hx: o.W / 2, hz: o.L / 2, rot: o.h, vx: -Math.sin(o.h) * o.v, vz: -Math.cos(o.h) * o.v })); feet = W.walkers.filter((p) => p.mine);
      for (const c of cars) if (mine.some((o) => o.jump && (o.big || (A.W.all || [me()]).every((P) => Math.hypot(P.x - c.x, P.z - c.z) > 90)) && c.mode !== 'parked' && c.mode !== 'away' && Math.abs(o.x - c.x) < 60 && boxesHit(box(c), o, 0))) takeOff(c);      // his thing has just been put down here (a new Project, the drive skipped, he comes in late): it was never there
      for (const c of cars) {
        if (c.gone) continue; if (c.mode === 'parked') { c.v = 0; c.brake = false; c.sig = 0; if (A.level > 0.2 && t > c.until) { if (A.driver && !c.ready && t < c.until + 45) { if (!c.called) c.called = A.driver(c); continue; } if (leave(c)) c.called = c.ready = false; } continue; }
        if (c.mode === 'away') { if (t > c.until && !comeHome(c)) c.until = t + 3; continue; }
        const near = close(c), was = near && poseOf(c); if (near) shutIn(c, near, dt); if (c.gone || c.mode === 'away') continue; knocked(c, -1); if (c.out) backOff(c, dt, W); else drive(c, dt, W); knocked(c, 1); if (c.from) fromHere(c); if (c.off && c.v > 0.5 && !c.out) easeBack(c, c.v * dt, W); if (near) halt(c, near, was, dt); if (c.gone || c.mode === 'away' || c.out) continue; remember(c); if (!c.spot || c.hold === 'work' || Math.hypot(c.x - c.spot.x, c.z - c.spot.z) > 5) c.spot = { x: c.x, z: c.z, t }; if (!c.nest || c.hold === 'work' || c.hold === 'stop' || Math.hypot(c.x - c.nest.x, c.z - c.nest.z) > 30) c.nest = { x: c.x, z: c.z, t }; if ((c.stuck > (c.who?.out ? HIS.next : HIS.wait) && blamed(c)) || ((c.stuck > (c.who?.car?.aside ? HIS.next : HIS.knot) || (c.v < 0.6 && t - c.nest.t > HIS.knot * (c.loose ? 0.6 : 1.3))) && knotted(c) && (c.loose = c.loose ? 2 : 1)) || (c.hold === 'person' && t - c.spot.t > HIS.wait * 2)) startBack(c);      // also when a neighbour or the dog and it each wait for the other
        if (c.mode === 'back' && c.s > c.line.len - 3 && c.v < 7) { c.v = Math.max(0, c.v - 14 * dt); if (c.s >= c.line.len - 1 || c.v < 0.2) { const l = net.mainLane(c.home.drive.x, c.dir), lanes = net.wander([l], 1500), [fx] = net.fwd(l); c.v = 0; follows(c, lanes, Math.max(0, (c.fx - l.x0) * fx), false); c.mode = 'drive'; c.from = { x: c.x, z: c.z }; c.back = false; c.owner = true; c.trip = t; } }
        else if (c.mode === 'home' && c.s > c.line.len - 2.5 && c.v < 1.2) { c.mode = 'parked'; c.v = 0; c.until = t + R.range(50, 120); emit('carDoor', { x: c.x, z: c.z, car: c }); emit('arrived', { car: c }); }
        else if (c.mode === 'drive') { if (c.s > c.line.len - 300) further(c); if ((c.peek = (c.peek ?? 0.5) - dt) < 0) { c.peek = 0.5; if (c.s > c.due + 60 && !c.stops.some((p) => !p.done) && (W.all || [me()]).every((P) => Math.hypot(c.x - P.x, c.z - P.z) > 420 && net.hidden(c.x, c.z, P.x, P.z))) { if (c.home) { c.off = null; c.mode = 'away'; c.until = t + R.range(25, 60); c.x = 9999; c.flash = 0; } else c.gone = true; } } }
      }
      for (const c of cars) if (c.fade && !c.gone) { c.show -= dt * 0.9; if (c.show <= 0) takeOff(c); }
      for (let i = cars.length - 1; i >= 0; i--) if (cars[i].gone) cars.splice(i, 1);
      for (const b of bins) if (b.done && !cars.some((c) => c.kind === 'garbage')) b.done = false;
    },
    through, box, get t() { return t; },
    /** Somebody parks at the curb and stays (play/rivaltown.js): the middle of the car and which way it points. Set gone to take it away. */
    park({ kind, x, z, h, col }) { const c = add(kind, { mode: 'parked', until: Infinity, col, h }); return A.put(c, x, z, h); },
    /** The same car somewhere else: play/rayman.js drives his own. */
    put(c, x, z, h) {
      const d = c.L / 2 - c.K.fo, set = (Z, H) => { c.h = H; c.fx = x - Math.sin(H) * d; c.fz = Z - Math.cos(H) * d; c.rx = c.fx + Math.sin(H) * c.K.wb; c.rz = c.fz + Math.cos(H) * c.K.wb; settle(c); return c; }, was = c.put; c.put = { x, z };
      if (c.line || !was || Math.hypot(x - was.x, z - was.z) > 4 || !(mine.length || c.aside)) { c.aside = c.slew = 0; return set(z, h); }
      return beside(c, x, z, h, was, set);
    },
    /** Parked car number i (as in street.cars) has been shoved: traffic has to know. */
    moved(i, x, z, rot) { const o = still[i]; if (!o) return; o.x = x; o.z = z; o.rot = rot; for (const Q of roads) Q.own = Q.sig = null; },
  };
  // Open with the street already busy, not empty.
  for (let k = 0; k < 5; k++) through(R.pick(['sedan', 'suv', 'pickup', 'hatch', 'van']));
  return A;
}
export { ROAD };

// life/cars.js — traffic, as plain data. Every car follows a line, keeps its distance, waits
// its turn at the corner, and steers AROUND anything stopped in its lane: a parked truck never
// makes a queue. Also the school bus, the garbage truck, and neighbours coming and going.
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
/** Who drives where. On the farm roads you see far, so they come from further off, few of them, and faster. */
const TRAFFIC = {
  homes: { kinds: ['sedan', 'sedan', 'suv', 'suv', 'hatch', 'van', 'pickup', 'pickup', 'wagon', 'courier'], every: [5, 12], most: 9, from: [340, 1000], way: 1500, pace: 1 },
  works: { kinds: ['courier', 'courier', 'courier', 'pickup', 'pickup', 'pickup', 'van', 'van', 'suv', 'sedan'], every: [5, 11], most: 9, from: [340, 1000], way: 1500, pace: 1 },
  farm: { kinds: ['pickup', 'pickup', 'pickup', 'pickup', 'suv', 'sedan', 'courier', 'van'], every: [16, 38], most: 4, from: [1310, 2300], way: 3200, pace: 1.55 },
};

export function makeCars(T, seed, { emit = () => {}, hidden = null } = {}) {
  const R = stream(seed, 'cars'), C = T.cross, cars = [], bins = []; let scan = 0, nextId = 1, t = 0, honked = 0, spawnAt = 1, A = null, busAt = R.range(35, 60), junkAt = R.range(90, 130);
  const o1 = {}, o2 = {}, net = makeNet(T, R, hidden), l4 = net.lane, home0 = { x: T.customer.foot[0], z: T.customer.foot[1] }, me = () => A?.W?.player || home0, around = () => TRAFFIC[areaAt(T.street, me().x)];
  const still = T.street.cars.map((c) => { const p = T.place(c.u, c.v); return { x: p.x, z: p.z, hx: 3.2, hz: 8, rot: p.rot + c.rot, u: c.u }; }), onMain = still.filter((c) => Math.abs(c.z - T.bend(c.x)) < 20);

  // ── The straight streets ──
  const ST = 4, roads = net.strips.map((q) => ({ ...q, n: Math.ceil((q.p1 - q.p0) / ST) + 1, base: null, full: null, segs: [], own: null, sig: null }));
  const toRoad = (Q, x, z) => (Q.main ? [x, z - T.bend(x) - Q.at] : [z, x - Q.at]);

  // ── Who follows what ──
  /** Give a car these lanes to drive, from s along the first. */
  function follows(c, lanes, s, snap = true) { const line = mark(net.lineOf(lanes)); c.lanes = lanes; enter(c, line, s, { key: 'r', snap }); c.gates = net.gates(lanes, line, c.K).filter((g) => g.s > s - 6); const P = me(); c.due = line.find(P.x, P.z, s).s; }
  /** Nearly out of lanes and still in town: carry on somewhere. */
  function further(c) { const n = c.lanes.length, more = net.wander(c.lanes, c.line.len + 900, 0.6, c.L > 25); if (more.length === n) return; c.lanes = more; c.line = mark(net.lineOf(more)); c.gates.push(...net.gates(more, c.line, c.K, n)); }
  /** Note down, along a line, which straight street it is on. */
  function mark(line) { line.on = new Int8Array(line.n).fill(-1); line.dir = new Int8Array(line.n); for (let i = 0; i < line.n; i++) { line.at(i * 2, o1); const fx = -Math.sin(o1.h), fz = -Math.cos(o1.h), rot = T.place(o1.x, 0).rot || 0; for (let k = 0; k < roads.length; k++) { const Q = roads[k], [p, w] = toRoad(Q, o1.x, o1.z); if (Math.abs(w) < 13 && p > Q.p0 && p < Q.p1 && Math.abs(Q.main ? fx * Math.cos(rot) - fz * Math.sin(rot) : fz) > 0.985) { line.on[i] = k; line.dir[i] = Math.sign(Q.main ? fx : fz); break; } } } return line; }

  function add(kind, o) {
    const K = KINDS[kind], c = { id: nextId++, kind, K, L: K.L, W: K.W, col: null, key: '', line: null, s: 0, v: 0, lat: 0, latT: 0, back: false, gates: [], stops: [], x: 0, z: 0, h: 0, y: 0, fx: 0, fz: 0, rx: 0, rz: 0, mode: 'drive', steer: 0, roll: 0, pitch: 0, rollV: 0, pitchV: 0, spin: 0, brake: false, sig: 0, flash: 0, arm: 0, hold: '', stuck: 0, quiet: 0, show: 1, acc: 0, pace: R.range(26, 32), think: R.range(0, 0.1), free: 99, trip: 0, honkAt: 0, wantPass: 0, ...o }; c.col ||= R.pick(PAINT);
    cars.push(c); return c;
  }
  /** Put a car on a line, front axle (or rear axle when backing) at s. */
  function enter(c, line, s, { back = false, key = '', snap = true } = {}) {
    c.line = line; c.s = s; c.back = back; c.key = key; c.lat = c.latT = 0; c.gates = [];
    if (snap) { line.at(s, o1); const h = back ? o1.h + Math.PI : o1.h; c.h = h; if (back) { c.rx = o1.x; c.rz = o1.z; c.fx = c.rx - Math.sin(h) * c.K.wb; c.fz = c.rz - Math.cos(h) * c.K.wb; } else { c.fx = o1.x; c.fz = o1.z; c.rx = c.fx + Math.sin(h) * c.K.wb; c.rz = c.fz + Math.cos(h) * c.K.wb; } settle(c); }
  }
  /** Body centre from the axles. */
  function settle(c) { const K = c.K, d = K.L / 2 - K.fo, hx = -Math.sin(c.h), hz = -Math.cos(c.h); c.x = c.fx - hx * d; c.z = c.fz - hz * d; c.y = (T.driveGround(c.fx, c.fz) + T.driveGround(c.rx, c.rz)) / 2; c.tilt = Math.atan2(T.driveGround(c.fx, c.fz) - T.driveGround(c.rx, c.rz), K.wb); }
  const box = (c, pad = 0) => ({ x: c.x, z: c.z, hx: c.W / 2 + pad, hz: c.L / 2 + pad, rot: c.h });
  const spotOn = (c, s, lat, o) => { c.line.at(s, o); o.x -= lat * Math.cos(o.h); o.z += lat * Math.sin(o.h); return o; };
  const lead = (c) => (c.back ? c.L - c.K.fo - c.K.wb : c.K.fo);

  // ── Neighbours' own cars, in driveways that have room ──
  const spots = T.homes.filter((h) => h.ok && !h.carThere && !h.lot.customer && h.drive.depth > 20 && Math.abs(h.u - C) > 34 && net.mainLane(h.drive.x, 1) && !onMain.some((s) => Math.abs(s.u - h.drive.x) < 24));
  const owners = R.shuffle([...spots]).slice(0, 5).map((h, i) => {
    const kind = R.pick(['sedan', 'suv', 'van', 'hatch', 'pickup', 'wagon']), K = KINDS[kind], c = add(kind, { mode: 'parked', home: h }), z = Math.max(h.drive.z0 + 2.5, -34) + K.L / 2, [x, zz] = lotToWorld(h.lot, h.drive.lx, z);
    c.h = h.lot.rot; const d = K.L / 2 - K.fo; c.fx = x - Math.sin(c.h) * d; c.fz = zz - Math.cos(c.h) * d; c.rx = c.fx + Math.sin(c.h) * K.wb; c.rz = c.fz + Math.cos(c.h) * K.wb; settle(c); c.nose = h.v + h.side * -(z - d); c.until = 14 + i * 34 + R.range(0, 16); return c;
  });
  function leave(c) {                                 // back out, swing the tail, drive off
    const h = c.home, u = h.drive.x, sd = h.side, dir = R.pick([1, -1]), lane = dir * l4, r = 17, rear = Math.abs(c.rz - T.bend(c.rx));
    c.line0 = mark(makeLine(T, [[u, sd * rear], [u, lane, r], [u - dir * (r + 12), lane]])); if (!roomToBack(c, u, dir)) return false;
    c.dir = dir; c.mode = 'back'; enter(c, c.line0, 0, { back: true, snap: false }); emit('carDoor', { x: c.x, z: c.z }); emit('starter', { x: c.x, z: c.z }); c.hold = 'start'; c.holdT = 1.6; return true;
  }
  function roomToBack(c, u) { for (const o of cars) { if (o === c || o.mode === 'parked' || o.mode === 'away') continue; const d = Math.abs(o.x - u), closing = (o.x - u) * -Math.sin(o.h) < 0; if (Math.abs(o.z - T.bend(o.x)) < 18 && d < (closing ? 40 + o.v * 6 : 34)) return false; } return true; }
  function comeHome(c) {
    const h = c.home, u = h.drive.x, dir = R.pick([1, -1]), lane = dir * l4, near = h.side * dir > 0, P = me(), last = net.mainLane(u, dir), lanes = net.arrive(last, 1100), line = mark(net.lineOf(lanes, [[u, lane, near ? 15 : 20], [u, c.nose]])); let s = -1;
    for (let q = line.len - 260; q > 4; q -= 20) { line.at(q, o2); if (Math.hypot(o2.x - P.x, o2.z - P.z) > 300 && net.hidden(o2.x, o2.z, P.x, P.z) && !cars.some((o) => o !== c && o.mode !== 'away' && Math.hypot(o.x - o2.x, o.z - o2.z) < 60 + o.L)) { s = q; break; } } if (s < 0) return false;
    c.lanes = null; enter(c, line, s); c.mode = 'home'; c.v = c.pace; c.show = 1; c.gates = net.gates(lanes, line, c.K).filter((g) => g.s > s - 6); if (!near) c.gates.push({ s: line.find(u - dir * 21, lane, line.len - 160).s - c.K.fo, end: 1e9, kind: 'left', span: 58, turn: 1 }); return true;
  }

  // ── Garbage bins wait at the curb ──
  for (const h of T.homes) if (!h.bent && Math.abs(h.u - C) > 30 && stream(seed, `bin/${h.i}`).chance(0.8)) { const d = h.lot.house.drive, mid = (d.x0 + d.x1) / 2, sx = mid > 0 ? d.x0 - 3.6 : d.x1 + 3.6, [x] = lotToWorld(h.lot, sx, 0); if (!onMain.some((s) => Math.abs(s.u - x) < 12 && s.z * h.side > 0)) bins.push({ x, z: h.side * 17, x0: x, z0: h.side * 17, side: h.side, rot: h.lot.rot, y: 0, tip: 0, col: R.chance(0.5) ? '#2f5a3a' : '#2b3038', done: false }); }

  const clearAt = (x, z, gap = 60) => !cars.some((o) => o.mode !== 'away' && Math.hypot(o.x - x, o.z - z) < gap + o.L);
  /** Somebody drives into the neighbourhood from out of sight, mostly on a way that passes you. */
  function through(kind) {
    const P = me(), V = around(), big = kind === 'bus' || kind === 'garbage', way = (d) => (b) => b.side === d; let go = null;
    for (let k = 0; k < (big ? 2 : 30) && !go; k++) {
      const end = big && net.fromEnd((R.chance(0.5) ? 1 : -1) * (k ? -1 : 1), P), a = big ? end && net.hidden(end.x0, end.z0, P.x, P.z) && { lane: end, s: 2 } : net.start(P, ...V.from); if (!a) continue; const [fx, fz] = net.fwd(a.lane); if (!clearAt(a.lane.x0 + fx * a.s, a.lane.z0 + fz * a.s)) continue;
      const lanes = net.wander([a.lane], big ? 1500 : V.way, 0.6, big), near = net.closest(lanes, a.s, P); if (!big && near > 60 && R.chance(near > 260 ? 0.95 : 0.8)) continue; go = { lanes, s: a.s };
    }
    if (!go) return null; const c = add(kind, { col: kind === 'bus' ? '#e8a317' : kind === 'garbage' ? '#e9ebe6' : kind === 'courier' ? R.pick(['#5a3a22', '#f1f1ee', '#2c5f8a']) : undefined }); follows(c, go.lanes, Math.max(go.s, 2)); c.v = c.pace; const lane = go.lanes.find((l) => net.isMain(l) && net.closest([l], 0, home0) < 60), dir = lane ? Math.sign(net.fwd(lane)[0]) : 0, on = (x) => { const q = c.line.find(x, dir * l4, c.s + 90); return q.d < 3 ? q.s : -1; };
    if (kind === 'bus') { c.pace = 25; const h = R.pick(T.homes.filter((q) => q.ok && way(dir)(q) && !q.lot.customer && Math.abs(q.u - C) > 70 && on(q.foot[0]) > 0 && !onMain.some((s) => s.z * dir > 0 && Math.abs(s.u - q.u) < 26))); if (h) c.stops.push({ s: on(h.foot[0] - dir * 2), kind: 'kid', home: h, t: 8 }); }
    if (kind === 'garbage') { c.pace = 22; for (const b of bins) if (way(dir)(b) && Math.abs(b.x0 - C) > 70 && on(b.x0) > 0 && !onMain.some((s) => Math.abs(s.u - b.x0) < (s.z * dir > 0 ? 34 : 62)) && !(A.W?.blocks || []).some((o) => Math.abs(o.x - b.x0) < 75 && Math.abs(o.z) < 30)) { b.done = false; c.stops.push({ s: on(b.x0) + 4, kind: 'bin', bin: b, t: 6.4 }); } c.stops.sort((a, b) => a.s - b.s); }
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
    return { a, b, gaps };
  }
  function surveyAll(W) {
    const put = W.blocks.filter((o) => !o.person), work = cars.filter((c) => c.hold === 'work' && c.v < 0.5).map((c) => ({ ...box(c), car: c }));
    for (const Q of roads) {
      const on = (o) => { const [p, w] = toRoad(Q, o.x, o.z); return Math.abs(w) < ROAD + 8 && p > Q.p0 && p < Q.p1; }, mine = put.filter(on), busy = work.filter(on), sig = [...mine, ...busy].map((o) => `${o.x.toFixed(1)},${o.z.toFixed(1)},${(o.rot || 0).toFixed(2)}`).join('|') + busy.length; if (sig === Q.sig) continue; Q.sig = sig; Q.own ||= still.filter(on); const base = [...Q.own, ...mine];
      Q.base = survey(Q, base); Q.full = busy.length ? survey(Q, [...base, ...busy]) : Q.base; const old = Q.segs;
      Q.segs = Q.full.gaps.map(([p0, p1]) => { const was = old.find((s) => s.p0 < p1 && s.p1 > p0); if (was) { old.splice(old.indexOf(was), 1); was.p0 = p0; was.p1 = p1; return was; } return { p0, p1, ok: new Set() }; });
    }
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
  const ahead = (c, sec, o) => { let s = c.s + c.v * sec; for (const g of c.gates) if (!g.go && g.kind === 'stop') s = Math.min(s, Math.max(c.s, g.s)); return spotOn(c, s, c.lat + (c.latT - c.lat) * clamp(sec / 1.5, 0, 1), o); };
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
    for (const o of W.blocks) stat.push(o);
    for (const o of cars) if (o !== c && o.mode !== 'away' && Math.abs(o.x - c.x) < 150 && (o.mode === 'parked' || (o.hold === 'work' && o.v < 0.5) || (c.stuck > 5 && o.quiet > 4 && o.hold !== 'turn' && o.hold !== 'bus'))) stat.push({ ...box(o), car: o });
    const p = probe(c, (d) => latAt(c, d), stat, look, 0.12); c.free = p.free; c.freeO = p.o;
    // Still boxed in after a few seconds: look for any way round.
    if (c.dodge != null && c.stuck < 3 && probe(c, (d) => c.lat + clamp(share(c, c.s + d) - c.lat, -0.4 * Math.max(0, d), 0.4 * Math.max(0, d)), stat, 40, 0.1).free > 34) c.dodge = null;
    if (c.dodge != null && (c.s > c.dodgeTo || c.mode === 'back' || c.hold === 'give')) c.dodge = null;
    if (c.stuck > 5 && (c.hold === 'block' || c.hold === 'queue') && c.mode !== 'back' && !(c.neck && !c.neck.g.ok.has(c))) { let best = p.free + 4, pick = null; for (let lat = -6.5; lat <= 14; lat += 0.75) { const r = l4 - lat; if (Math.abs(r) > ROAD - 0.3 - c.W / 2) continue; const k = 0.75, q = probe(c, (d) => c.lat + clamp(lat - c.lat, -k * Math.max(0, d), k * Math.max(0, d)), stat, 46, 0.1); if (q.free - Math.abs(lat) * 0.3 > best) { best = q.free - Math.abs(lat) * 0.3; pick = lat; } } if (pick !== null) { c.dodge = pick; c.dodgeTo = c.s + 34; } }
    // The next one-lane stretch on my way.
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
    c.show = Math.min(1, c.show + dt * 1.2);
    let want = c.mode === 'back' ? 5.5 : c.pace * TRAFFIC[areaAt(T.street, c.x)].pace * (W.wet ? 0.85 : 1), why = '', who = null;
    for (let d = 0, to = c.v > 34 ? 110 : 40; d < to; d += 6) { const k = Math.abs(c.line.at(Math.min(c.line.len, c.s + d), o1).k); if (k > 0.004) want = Math.min(want, Math.sqrt(9 / k + 2 * 8 * d)); }
    if (c.mode === 'home') want = Math.min(want, 4 + Math.sqrt(2 * 6 * Math.max(0, c.line.len - 30 - c.s)) + 5);
    let a = follow(c.v, 0, 1e6, 0, want); const cap = (x, w, o) => { if (x < a) { a = x; if (x < -0.5 || c.v < 1) { why = w; who = o; } } };
    if (c.hold === 'start') { c.holdT -= dt; a = -BRK; why = 'start'; if (c.holdT <= 0) { if (roomToBack(c, c.home.drive.x)) c.hold = ''; else c.holdT = 0.5; } }
    // A jam that nobody can solve: after a long wait one car at a time just goes.
    if (c.stuck > 31 && !(c.push > t) && ['queue', 'give', 'turn', 'block'].includes(c.hold) && !(c.who && (c.who.hold === 'work' || c.who.flash || c.who.mine || c.who.person || c.who.car?.hold === 'work')) && !cars.some((o) => o.push > t)) c.push = t + 7;
    const push = c.push > t;
    if (c.freeO && !(push && c.freeO.car && c.freeO.car.hold !== 'work')) cap(follow(c.v, 0, Math.max(0.5, c.free), c.mode === 'back' ? 3 : c.dodge != null ? 1 : 6, want), c.freeO.person ? 'person' : 'block', c.freeO);
    const fw = c.back ? c.h + Math.PI : c.h, f = lead(c), hx = -Math.sin(fw), hz = -Math.cos(fw);
    // Whoever is moving in front of me.
    for (const o of W.movers) {
      if (o === c || o.mode === 'away' || o.mode === 'parked' || (push && o.key !== undefined && o.hold !== 'work')) continue; const dx = o.x - c.x, dz = o.z - c.z; if (Math.abs(dx) > 150 || Math.abs(dz) > 150 || dx * hx + dz * hz < 0) continue;
      if (c.freeO && c.freeO.car === o) continue; const B = { x: o.x, z: o.z, hx: o.W / 2, hz: o.L / 2, rot: o.h }, vo = Math.max(0, o.v * Math.cos((o.back ? o.h + Math.PI : o.h) - fw));
      const look = clamp(c.v * 2.4 + 18, 24, 100), r = c.W / 2; let gap = null;
      for (let d = 0; d < look; d += 3) { spotOn(c, c.s + d, latAt(c, d), o1); if (Math.abs(o.x - o1.x) < 40 && gapTo(B, o1.x, o1.z) < r + (Math.cos(o.h - c.h) > -0.3 && !(c.stuck > 3) ? 0.4 : 0.05)) { gap = d - f + r; break; } }
      if (gap !== null) cap(follow(c.v, vo, gap, 7, want), 'queue', o);
    }
    // Last look: would my corners clip anybody in the next half second? Then brake hard.
    if (c.v > 0.4 && c.mode !== 'back') for (const q of [0.15, 0.5]) { const d = c.v * q + 0.4; spotOn(c, c.s + d, latAt(c, d), o1); const u = c.L / 2 - f, hh = o1.h, m = { x: o1.x + Math.sin(hh) * u, z: o1.z + Math.cos(hh) * u, hx: c.W / 2, hz: c.L / 2, rot: hh }; for (const o of cars) { if (o === c || o.mode === 'away' || (push && o.hold !== 'work') || Math.abs(o.x - c.x) > 45 || Math.abs(o.z - c.z) > 45 || (o.x - c.x) * hx + (o.z - c.z) * hz < -2) continue; if (boxesHit(m, box(o), 0.05) && !boxesHit(box(c), box(o), 0)) cap(-22, 'queue', o); } }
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
      if (p.kind === 'kid' && !p.on && W.blocks.some((o) => o.mine && Math.hypot(o.x - c.x - hx * gap, o.z - c.z) < 52)) { p.done = true; continue; }       // no room to load kids beside a parked truck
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
    a = clamp(a, -24, ACC); const v0 = c.v, stuck0 = c.stuck; c.v = Math.max(0, c.v + a * dt); if (c.v < 0.25 && a < 0) c.v = 0; c.acc = (c.v - v0) / dt; c.hold = c.hold === 'start' ? 'start' : c.v < 1 ? why : ''; c.who = who;
    c.quiet = c.v < 0.6 ? c.quiet + dt : 0; c.stuck = c.v < 0.6 && why && why !== 'work' && why !== 'stop' && why !== 'start' && why !== 'hurt' ? c.stuck + dt : 0; c.worst = Math.max(c.worst || 0, c.stuck); c.brake = c.acc < -2.5 || (c.v < 0.3 && c.mode !== 'parked');
    if ((why === 'person' || (why === 'block' && who?.mine)) && c.stuck > 4.5 && t > c.honkAt && t > honked) { c.honkAt = t + R.range(7, 12); honked = t + 20; emit('horn', { x: c.x, z: c.z }); }
    // Move along the line; ease sideways only while rolling, like a real car.
    const was = c.v > 0 ? { s: c.s, lat: c.lat, fx: c.fx, fz: c.fz, rx: c.rx, rz: c.rz, h: c.h } : null, B0 = was && box(c), step = c.v * dt; c.s += step; c.latT = c.slipTo > c.s ? c.slip : c.dodge ?? share(c, c.s + 3); const slope = slopeOf(c) + (c.dodge != null ? 0.4 : 0), dl = clamp(c.latT - c.lat, -slope * step, slope * step); c.lat += dl * Math.min(1, 0.25 + Math.abs(c.latT - c.lat) * 0.5);
    spotOn(c, c.s, c.lat, o1); const h0 = c.h;
    if (c.back) { c.h = toward(c.h, o1.h + Math.PI, 0.9 * dt + step * 0.12); c.rx = o1.x; c.rz = o1.z; c.fx = c.rx - Math.sin(c.h) * c.K.wb; c.fz = c.rz - Math.cos(c.h) * c.K.wb; } else {
      c.fx = o1.x; c.fz = o1.z; const dx = c.fx - c.rx, dz = c.fz - c.rz, d = Math.hypot(dx, dz) || 1; if (step > 0) { c.rx = c.fx - dx / d * c.K.wb; c.rz = c.fz - dz / d * c.K.wb; } c.h = headTo(dx, dz); }
    settle(c); const hit = was && !c.off && into(c, B0); if (hit) { Object.assign(c, was); settle(c); c.v = 0; c.acc = 0; c.hold ||= 'queue'; c.stuck = stuck0 + dt; slip(c, hit, dt, W); return; } const turn = wrap(c.h - h0) / dt; if (c.v > 0.5) c.steer += (clamp(Math.atan(turn * c.K.wb / Math.max(c.v, 3)) * (c.back ? -1 : 1), -0.6, 0.6) - c.steer) * Math.min(1, dt * 8);
    c.spin += (c.back ? -step : step); const pt = clamp(-c.acc * 0.0035 * (c.back ? -1 : 1), -0.05, 0.05), rt = clamp(turn * c.v * 0.0035, -0.05, 0.05);
    c.pitchV += ((pt - c.pitch) * 90 - c.pitchV * 9) * dt; c.pitch += c.pitchV * dt; c.rollV += ((rt - c.roll) * 70 - c.rollV * 8) * dt; c.roll += c.rollV * dt;
  }

  // ── Knocked off his line ── c.off is how far, and how far round. He drives it out again, a bit at a time.
  const knocked = (c, k) => { const q = c.off; if (q) { c.x += q.x * k; c.z += q.z * k; c.h += q.h * k; } };
  function easeBack(c, step, W) {
    const q = c.off, d = Math.hypot(q.x, q.z), k = d > 0.05 ? Math.max(0, d - step * 0.32) / d : 0, h = toward(q.h, 0, step * 0.05), nx = c.x - q.x * (1 - k), nz = c.z - q.z * (1 - k), B = { x: nx, z: nz, hx: c.W / 2, hz: c.L / 2, rot: c.h - q.h + h };
    if (W.blocks.some((o) => o.hx && boxesHit(B, o, 0.1) && !boxesHit(box(c), o, 0)) || cars.some((o) => o !== c && o.mode !== 'away' && boxesHit(B, box(o), 0.1) && !boxesHit(box(c), box(o), 0))) return;
    c.x = nx; c.z = nz; c.h = B.rot; q.x *= k; q.z *= k; q.h = h; if (!k && Math.abs(h) < 0.005) { c.h -= h; c.off = null; }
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
      for (const c of cars) {
        if (c.mode === 'parked') { c.v = 0; c.brake = false; c.sig = 0; if (A.level > 0.2 && t > c.until) { if (A.driver && !c.ready && t < c.until + 45) { if (!c.called) c.called = A.driver(c); continue; } if (leave(c)) c.called = c.ready = false; } continue; }
        if (c.mode === 'away') { if (t > c.until && !comeHome(c)) c.until = t + 3; continue; }
        knocked(c, -1); drive(c, dt, W); knocked(c, 1); if (c.off && c.v > 0.5) easeBack(c, c.v * dt, W);
        if (c.mode === 'back' && c.s > c.line.len - 3 && c.v < 7) { c.v = Math.max(0, c.v - 14 * dt); if (c.s >= c.line.len - 1 || c.v < 0.2) { const l = net.mainLane(c.home.drive.x, c.dir), lanes = net.wander([l], 1500), [fx] = net.fwd(l); c.v = 0; follows(c, lanes, Math.max(0, (c.fx - l.x0) * fx), false); c.mode = 'drive'; c.back = false; c.owner = true; c.trip = t; } }
        else if (c.mode === 'home' && c.s > c.line.len - 2.5 && c.v < 1.2) { c.mode = 'parked'; c.v = 0; c.until = t + R.range(50, 120); emit('carDoor', { x: c.x, z: c.z, car: c }); emit('arrived', { car: c }); }
        else if (c.mode === 'drive') { if (c.s > c.line.len - 300) further(c); if ((c.peek = (c.peek ?? 0.5) - dt) < 0) { c.peek = 0.5; if (c.s > c.due + 60 && !c.stops.some((p) => !p.done) && (W.all || [me()]).every((P) => Math.hypot(c.x - P.x, c.z - P.z) > 420 && net.hidden(c.x, c.z, P.x, P.z))) { if (c.home) { c.off = null; c.mode = 'away'; c.until = t + R.range(25, 60); c.x = 9999; c.flash = 0; } else c.gone = true; } } }
      }
      for (let i = cars.length - 1; i >= 0; i--) if (cars[i].gone) cars.splice(i, 1);
      for (const b of bins) if (b.done && !cars.some((c) => c.kind === 'garbage')) b.done = false;
    },
    through, box, get t() { return t; },
    /** Somebody parks at the curb and stays (play/rivaltown.js): the middle of the car and which way it points. Set gone to take it away. */
    park({ kind, x, z, h, col }) { const c = add(kind, { mode: 'parked', until: Infinity, col, h }); return A.put(c, x, z, h); },
    /** The same car somewhere else: play/rayman.js drives his own. */
    put(c, x, z, h) { const d = c.L / 2 - c.K.fo; c.h = h; c.fx = x - Math.sin(h) * d; c.fz = z - Math.cos(h) * d; c.rx = c.fx + Math.sin(h) * c.K.wb; c.rz = c.fz + Math.cos(h) * c.K.wb; settle(c); return c; },
    /** Parked car number i (as in street.cars) has been shoved: traffic has to know. */
    moved(i, x, z, rot) { const o = still[i]; if (!o) return; o.x = x; o.z = z; o.rot = rot; for (const Q of roads) Q.own = Q.sig = null; },
  };
  // Open with the street already busy, not empty.
  for (let k = 0; k < 5; k++) through(R.pick(['sedan', 'suv', 'pickup', 'hatch', 'van']));
  return A;
}
export { ROAD };

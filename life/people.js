// life/people.js — the neighbours. They come out of front doors and go back in through them, so
// nobody ever appears out of thin air. Walkers, a jogger, a dog walker, a kid on a bike who
// stops to watch, somebody mowing, drivers, and the customer. Plain data.
import { clamp, stream, lotToWorld, headTo, toward, wrap, gapTo, lerp, WALK, ROAD } from './town.js';
import { mover, go, goBy, walk, face } from './mover.js';
import { tumble, step as fall } from './tumble.js';

const CUT = 1.9;                                      // width of one pass of the mower

export function makePeople(T, seed, { emit = () => {} } = {}) {
  const R = stream(seed, 'people'), S = T.street, people = [], doors = new Map(), homes = T.homes.filter((h) => h.ok && Math.abs(h.u) < 285), cust = T.customer; let t = 0, id = 1, nextOut = 3;
  const add = (role, o = {}) => { const p = Object.assign(mover(0, 0, 0), { id: id++, role, seed: (seed * 31 + id * 977) >>> 0, pose: 'idle', carry: null, mode: 'idle', mt: 0, y: 0, pace: 4.4, who: 'person', r: 1.1, hidden: false, look: 0, wave: 0 }, o); people.push(p); return p; };
  const set = (p, mode, o) => { p.mode = mode; p.mt = 0; if (o) Object.assign(p, o); };
  const doorOf = (h) => { let d = doors.get(h); if (!d) doors.set(h, d = { home: h, open: 0, want: 0, x: h.door[0], z: h.door[1], y: h.porchY, rot: h.lot.rot, col: h.doorCol }); return d; };
  const busy = (h) => people.some((p) => p.home === h && (p.mode === 'exit' || p.mode === 'enter'));

  /** Step out of the house. Then next() says what to do. */
  function exit(p, h, next) { p.home = h; p.x = h.inside[0]; p.z = h.inside[1]; p.h = h.out; p.y = h.porchY; p.v = 0; p.hidden = false; p.free = true; p.next = next; set(p, 'exit'); p.path = null; const d = doorOf(h); d.want = 1; emit('screenDoor', { x: d.x, z: d.z, gain: 0.7 }); }
  /** Go home: walk to the steps, up, and in. */
  function goHome(p, h, then) { p.home = h; p.then = then; p.free = false; if (go(T, p, ...h.foot, 'person')) set(p, 'toDoor'); else { p.free = true; goBy(p, [h.foot]); set(p, 'toDoor'); } }
  const porchY = (h, x, z) => { const front = (z - h.top[1]) * -h.side, L = Math.max(0.5, Math.abs(h.foot[1] - h.top[1])); return h.porchY * clamp(1.08 - front / L * 1.25, 0, 1); };

  const inWay = (p, c) => { for (let d = 2; d <= 30; d += 3) { const x = p.x - Math.sin(p.h) * d, z = p.z - Math.cos(p.h) * d; if (T.onRoad(x, z) < ROAD && Math.abs(x - c.x) < 24 && gapTo({ x: c.x, z: c.z, hx: c.W / 2, hz: c.L / 2, rot: c.h }, x, z) < 2.6) return true; } return false; };
  const safeToCross = (p, W) => !W.cars.some((c) => c.mode !== 'parked' && c.mode !== 'away' && Math.abs(c.x - p.x) < 45 && Math.abs(c.z - p.z) < 45 && inWay(p, c)) && !W.cars.some((c) => c.mode !== 'parked' && c.mode !== 'away' && c.v > 1.5 && Math.abs(c.x - p.x) < 20 + c.v * 4.2 && Math.abs(c.z - p.z) < 60 && ((p.x - c.x) * -Math.sin(c.h) + (p.z - c.z) * -Math.cos(c.h)) * (c.back ? -1 : 1) > -8 && Math.abs((p.x - c.x) * Math.cos(c.h) - (p.z - c.z) * Math.sin(c.h)) < 22);
  /** Walk the path, but look both ways first. */
  function stroll(p, dt, W, speed, o = {}) {
    if (p.path) { const r0 = T.onRoad(p.x, p.z), fx = p.x - Math.sin(p.h) * 3, fz = p.z - Math.cos(p.h) * 3; if (r0 > ROAD + 0.2 && T.onRoad(fx, fz) < ROAD + 0.2 && !safeToCross(p, W)) { p.waiting = true; walk(T, p, dt, 0.001, o); p.v = Math.max(0, p.v - 14 * dt); return false; } if (r0 < ROAD) speed *= 1.25; }
    p.waiting = false; return walk(T, p, dt, speed, { others: W.crowd, ...o });
  }
  /** Back on his feet: on with what he was doing. */
  function onward(p) {
    if (p === mowHand && p.mow && /^(mow|cord)$/.test(p.mode)) { const b = behind(p.mow.mower); p.free = false; if (!go(T, p, ...b, 'person')) { p.free = true; goBy(p, [b]); } set(p, 'toMower'); return; } if (!p.path || !p.goal || p.free) return; const g = p.goal; if (!go(T, p, ...g, 'person')) goBy(p, [g]);
  }
  /** Looks the other way: P is somebody they would rather not see. */
  const turnAway = (p, P) => { p.lookAt = { x: 2 * p.x - P.x, z: 2 * p.z - P.z }; p.shy = true; };
  const gaitPose = (p) => (p.v > 8 ? 'run' : p.v > 0.4 ? 'walk' : 'idle');

  // ── Lawns that need cutting ──
  const lawns = []; for (const h of homes) if (h !== cust && Math.abs(h.u) < 210) { const l = lawnOf(h); if (l) lawns.push(l); }
  lawns.sort((a, b) => (Math.abs(a.home.u - cust.u) + (a.home.side === cust.side ? 60 : 0)) - (Math.abs(b.home.u - cust.u) + (b.home.side === cust.side ? 60 : 0))); lawns.splice(3);
  function lawnOf(h) {                                // biggest clear rectangle of front lawn, in lot feet
    const L = h.lot, H = L.house, w = L.w / 2, c = 1.5, nx = Math.floor((L.w - 3) / c), nz = Math.floor((-Math.max(...H.vols.map((v) => v.z1)) + 8) / c), free = [], sx = h.porch.stair ?? H.door.x;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = -w + 1.5 + (i + 0.5) * c, z = -1 - (j + 0.5) * c, [a, b] = lotToWorld(L, x, z); free.push(!(x > H.drive.x0 - 1.6 && x < H.drive.x1 + 1.6) && Math.abs(x - sx) > 3 && !H.vols.some((v) => x > v.x0 - 2 && x < v.x1 + 2 && z < v.z1 + 5.5) && !(z < h.porch.z1 + 5 && x > h.porch.x0 - 2 && x < h.porch.x1 + 2) && !(L.beds || []).some((q) => x > q.x0 - 1.4 && x < q.x1 + 1.4 && z < q.z1 + 1.6) && !T.solids.some((o) => Math.abs(o.x - a) < 40 && gapTo(o, a, b) < 3.2)); }
    let best = null; const up = new Int32Array(nx); for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) up[i] = free[j * nx + i] ? up[i] + 1 : 0; for (let i = 0; i < nx; i++) { let m = 99; for (let k = i; k < nx && up[k]; k++) { m = Math.min(m, up[k]); const A = m * (k - i + 1); if (m * c > 8 && (k - i + 1) * c > 11 && (!best || A > best.A)) best = { A, i, k, j, m }; } } }
    if (!best) return null; let x0 = -w + 1.5 + best.i * c, x1 = -w + 1.5 + (best.k + 1) * c; const z1 = -1 - (best.j - best.m + 1) * c, z0 = -1 - (best.j + 1) * c, rows = Math.max(2, Math.round((z1 - z0) / CUT)), tight = (x) => { for (let z = z0; z <= z1; z += 1) { const [a, b] = lotToWorld(L, x, z); if (T.solids.some((o) => Math.abs(o.x - a) < 40 && gapTo(o, a, b) < 5.6)) return true; } return false; }; for (let k = 0; k < 5 && tight(x0); k++) x0 += 1; for (let k = 0; k < 5 && tight(x1); k++) x1 -= 1; if (x1 - x0 < 8) return null; return { home: h, lot: L, x0, x1, z0, z1, rows, row: 0, dir: 1, at: 0, done: 0, state: 'long', cuts: [], rev: 0 };
  }
  const lawnAt = (l, x, z) => lotToWorld(l.lot, x, z);

  // ── The regulars ──
  const pick = (not) => { const H = homes.filter((h) => h !== not && h !== cust && !busy(h)); return H.length ? R.pick(H) : null; };
  const wander = (near) => { const side = R.pick([1, -1]); for (let k = 0; k < 9; k++) { const x = clamp((near ?? 0) + R.range(90, 260) * R.pick([1, -1]), -225, 275); if (Math.abs(x - T.cross) < 26) continue; const q = T.nav.nearest(x, side * WALK, 4); if (q) return q; } return [0, WALK]; };
  function strollOut(role) { const h = pick(null); if (!h) return null; const p = add(role, { pace: role === 'jogger' ? R.range(9, 10.5) : R.range(3.9, 4.9), legs: role === 'jogger' ? R.int(3, 5) : R.int(1, 2) }); if (role === 'dogwalker') { p.role = 'walker'; p.dog = { x: h.inside[0], z: h.inside[1], h: 0, v: 0, gait: 0, sniff: 0, kind: R.pick(['small', 'long', 'curly']), col: R.pick(['#f1ede2', '#a8693a', '#2a2a2c', '#c9a06a']) }; p.pace = 3.7; } exit(p, h, () => nextLeg(p)); return p; }
  function nextLeg(p) { p.free = false; if (p.legs-- > 0) { const q = wander(p.x); if (go(T, p, ...q, 'person')) { set(p, 'stroll'); return; } } goHome(p, (!p.cast && pick(null)) || p.home, 'gone'); }

  const kid = add('kid', { bike: true, mode: 'ride', pace: 10.5, seed: seed + 5, pose: 'bike', foot: 0, lean: 0, watchAt: 12, steer: 0, spin: 0, r: 1.5 }); { const q = T.nav.nearest(clamp(cust.u + 130, -220, 180), -cust.side * WALK, 8) || [0, WALK]; kid.x = q[0]; kid.z = q[1]; kid.h = Math.PI / 2; go(T, kid, ...wander(kid.x), 'person'); }
  const mowHand = add('walker', { mode: 'wait', hidden: true, seed: seed + 9, mow: null }); let mowAt = 2;
  const customer = add('customer', { mode: 'inside', hidden: true, seed: seed + 3, home: cust, cast: cust.lot.who }); customer.x = cust.inside[0]; customer.z = cust.inside[1];
  const win = (() => { const H = cust.lot.house, w = H.windows.filter((q) => q.face === 'f' && q.y < 11 && q.w > 2.8 && Math.abs(q.x - H.door.x) > 3).sort((a, b) => b.w - a.w)[0]; if (!w) return null; const [x, z] = lotToWorld(cust.lot, w.x, w.z + 0.06); return { x, z, y: w.y, w: w.w, h: w.h, rot: cust.lot.rot, peek: 0, want: 0, side: R.pick([1, -1]), wave: 0, look: 0, until: 4 }; })();
  let comeOut = 34, cheer = 0;

  // ── What each one is doing ──
  function mowing(p, dt, W) {
    if (p.mode === 'wait') { if ((mowAt -= dt) < 0 && W.time > 8 && W.time < 20.5 && !W.wet && A.level > 0.3) { const l = lawns.find((q) => q.state === 'long'); if (!l || busy(l.home)) { mowAt = 10; return; } p.mow = l; const D = l.lot.house.drive, gx = D.x0 > l.x1 ? l.x1 + 1.5 : l.x0 - 1.5; l.start = lawnAt(l, clamp(gx, l.x0 - 2, l.x1 + 2), l.z1 - CUT / 2); l.dir = D.x0 > l.x1 ? -1 : 1; l.mower = { x: l.start[0], z: l.start[1], h: headTo(...dirOf(l, l.dir)), on: 0, rev: 0 }; exit(p, l.home, () => { p.free = false; go(T, p, ...behind(l.mower), 'person'); set(p, 'toMower'); }); } return; }
    const l = p.mow, M = l?.mower;
    if (p.mode === 'toMower') { if (stroll(p, dt, W, 4.6, { stop: 0.7 })) { set(p, 'cord'); p.pulls = 0; } p.pose = gaitPose(p); }
    else if (p.mode === 'cord') { p.x += (behind(M)[0] - p.x) * Math.min(1, dt * 3); p.z += (behind(M)[1] - p.z) * Math.min(1, dt * 3); p.h = toward(p.h, M.h, dt * 5); p.v = 0; p.pose = 'pull'; if (p.mt > 0.9 + p.pulls * 0.9 && p.pulls < 2) { p.pulls++; emit('starter', { x: M.x, z: M.z, gain: 0.5, rate: 1.5 }); } if (p.mt > 3) { M.on = 1; set(p, 'mow', { turn: 0 }); p.free = true; } }
    else if (p.mode === 'mow' && W.wet) { M.on = 0; M.load = 0; l.state = 'left'; set(p, 'wipe'); }      // rain: he leaves it as it is
    else if (p.mode === 'mow') {
      const z = l.z1 - (l.row + 0.5) * (l.z1 - l.z0) / l.rows, from = l.dir > 0 ? l.x0 : l.x1, to = l.dir > 0 ? l.x1 : l.x0; p.pose = 'mow';
      if (p.turn > 0) {                               // swing it round at the end of the row
        p.turn -= dt; const k = 1 - Math.max(0, p.turn) / 1.7, e = k * k * (3 - 2 * k), z0 = l.z1 - (l.row - 0.5) * (l.z1 - l.z0) / l.rows, [x, zz] = lawnAt(l, from - l.dir * 1.1 * Math.sin(Math.PI * e), lerp(z0, z, e)); const a = headTo(...dirOf(l, -l.dir)); M.x = x; M.z = zz; M.h = a + Math.PI * e * l.dir * 1; M.load = 0.25; if (p.turn <= 0) M.h = headTo(...dirOf(l, l.dir));
      } else {
        l.at = Math.min(Math.abs(to - from), l.at + 3.7 * dt); const x = from + l.dir * l.at, [mx, mz] = lawnAt(l, x, z); M.x = mx; M.z = mz; M.h = headTo(...dirOf(l, l.dir)); M.load = 0.75; l.rev++;
        if (l.at >= Math.abs(to - from)) { l.row++; l.at = 0; l.dir *= -1; if (l.row >= l.rows) { l.state = 'cut'; M.on = 0; M.load = 0; set(p, 'wipe'); } else p.turn = 1.7; }
      }
      const [bx, bz] = behind(M), ox = p.x, oz = p.z; p.x += (bx - p.x) * Math.min(1, dt * 12); p.z += (bz - p.z) * Math.min(1, dt * 12); p.h += wrap(M.h - p.h) * Math.min(1, dt * 12); p.v = Math.min(4.2, Math.hypot(p.x - ox, p.z - oz) / dt); p.vx = (p.x - ox) / dt; p.vz = (p.z - oz) / dt;
    } else if (p.mode === 'wipe') { p.v = 0; p.pose = p.mt > 1.2 && p.mt < 3 ? 'wave' : 'idle'; { const Q = W.whom(p).s; face(p, Q.x, Q.z, dt, 2); } if (p.mt > 4) { const q = T.nav.nearest(p.x, p.z, 12); if (q) { p.x = q[0]; p.z = q[1]; } goHome(p, l.home, 'mowdone'); } }
    return;
  }
  const dirOf = (l, d) => { const [a, b] = lawnAt(l, 0, 0), [c, e] = lawnAt(l, d, 0); return [c - a, e - b]; };
  const behind = (M) => [M.x + Math.sin(M.h) * 3.7, M.z + Math.cos(M.h) * 3.7];

  /** Whoever is nearest and not sitting in the truck, if there is one. */
  const afoot = (p, W) => { const L = W.all.filter((q) => !/^(truck|ride)$/.test(q.mode)); return W.whom(p, L.length ? L : W.all); };
  function biking(p, dt, W) {
    const Q = afoot(p, W), P = Q.s, pd = Q.d; p.pose = 'bike'; p.watchAt -= dt;
    if (p.mode === 'ride') {
      const h0 = p.h, done = stroll(p, dt, W, p.pace, { turn: 3, acc: 5, stop: 2.4 }); p.lean += (clamp(wrap(p.h - h0) / dt * p.v * 0.035, -0.4, 0.4) - p.lean) * Math.min(1, dt * 5); p.foot = Math.max(0, p.foot - dt * 2.5); if (p.waiting) p.foot = Math.min(1, p.foot + dt * 6);
      if (p.watchAt < 0 && pd < 95 && P.mode !== 'truck') { const s = Math.sign(p.z) || 1, q = T.nav.nearest(clamp(P.x + R.range(-9, 9), -225, 275), s * WALK, 8); if (q && go(T, p, ...q, 'person')) set(p, 'comeSee'); else p.watchAt = 8; } else if (done) { go(T, p, ...wander(p.x), 'person'); if (R.chance(0.3)) emit('bikeBell', { x: p.x, z: p.z }); }
    } else if (p.mode === 'comeSee') { if (stroll(p, dt, W, p.pace, { turn: 3, acc: 6, stop: 1.6 }) || p.mt > 20) { set(p, 'watch', { hold: R.range(13, 24), path: null }); if (R.chance(0.6)) emit('bikeBell', { x: p.x, z: p.z }); } p.foot = Math.max(0, p.foot - dt * 3); p.lean *= 1 - dt * 4; }
    else { walk(T, p, dt, 0); p.foot = Math.min(1, p.foot + dt * 4); p.lean = -0.1 * p.foot; p.lookAt = P; if (p.mt > 3 && p.mt < 5.2 && pd < 60) p.pose = 'wave'; if (p.mt > p.hold || pd > 120) { p.watchAt = R.range(30, 60); go(T, p, ...wander(p.x), 'person'); set(p, 'ride'); } }
    p.spin += p.v * dt; p.steer = clamp(p.lean * 1.4, -0.5, 0.5);
  }

  /** A post that is plainly wrong: out they come to look at it. */
  let odd = null; const door = { x: cust.foot[0], z: cust.foot[1] };
  function customerDoes(p, dt, W) {
    if (p.away && p.mode === 'inside') { if (win) { win.want = 0; win.wave = 0; win.peek += -win.peek * Math.min(1, dt * 2.4); } return; }      // Career: nobody home today (play/moods.js)
    if (odd && (odd.t -= dt) <= 0) odd = null; const Q = W.whom(p.mode === 'inside' ? door : p).s, P = odd && (p.mode === 'watch' || p.mode === 'visit') ? { ...Q, x: odd.x, z: odd.z } : Q; comeOut -= dt; cheer = Math.max(0, cheer - dt);
    if (win) { win.until -= dt; if (p.mode !== 'inside') win.want = 0; else if (win.until < 0) { win.want = win.want ? 0 : 1; win.until = win.want ? R.range(5, 12) : R.range(6, 16); win.side = R.pick([1, -1]); } win.peek += (win.want - win.peek) * Math.min(1, dt * 2.4); const a = wrap(headTo(P.x - win.x, P.z - win.z) - (win.rot + Math.PI)); win.look = clamp(-a, -1, 1); win.wave = win.want && Math.hypot(P.x - win.x, P.z - win.z) < 45 && win.until < 4 && win.until > 1.5 ? 1 : 0; }
    if (p.mode === 'inside') { if (comeOut < 0 && (!win || win.peek < 0.1 || (win.want = 0)) && !busy(cust) && W.time > 7 && W.time < 22 && Math.hypot(P.x - cust.foot[0], P.z - cust.foot[1]) < 170) exit(p, cust, () => { p.free = false; seek(p, P); }); }
    else if (p.mode === 'visit') { if (stroll(p, dt, W, 4.2, { stop: 1 }) || p.mt > 30) set(p, 'watch', { hold: R.range(16, 30) }); p.pose = gaitPose(p); }
    else if (p.mode === 'watch') {
      walk(T, p, dt, 0); face(p, P.x, P.z, dt, 3); p.lookAt = P; const d = Math.hypot(P.x - p.x, P.z - p.z); p.pose = A.mind?.(p) !== 'cross' && (p.mt < 2.2 || cheer > 0 || (p.mt > 9 && p.mt < 10.6)) ? 'wave' : 'idle'; p.hips = p.mt > 4 ? 1 : 0; { const m = A.mind?.(p); if (p.mt < 4) p.told = false; else if (!p.told) { p.told = true; if (m) A.met?.(p, m); } if (m === 'cross' && p.mt > 5) { face(p, 2 * p.x - P.x, 2 * p.z - P.z, dt, 4); turnAway(p, P); } }
      if (d < 4.2) { const q = T.nav.nearest(p.x + (p.x - P.x) / d * 6, p.z + (p.z - P.z) / d * 6, 6); if (q && go(T, p, ...q, 'person')) set(p, 'visit', { mt: 20 }); } else if (p.mt > p.hold || d > 60) { if (d < 60 && R.chance(0.4)) seek(p, P); else goHome(p, cust, 'inside'); }
    }
  }
  function seek(p, P) { for (let k = 0; k < 10; k++) { const a = R.range(0, 6.28), r = R.range(11, 17), x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; if (T.nav.open(x, z) && T.onRoad(x, z) > 21 && T.nav.sight(x, z, P.x, P.z) && go(T, p, x, z, 'person')) { set(p, 'visit'); return; } } const f = cust.foot, q = T.nav.nearest(f[0] + R.range(-6, 6), f[1] + -cust.side * 3, 8); if (q && go(T, p, ...q, 'person')) set(p, 'visit'); else goHome(p, cust, 'inside'); }

  const beside = (c, side, back = 0) => [c.x + Math.cos(c.h) * side * (c.W / 2 + 1.5) + Math.sin(c.h) * back, c.z - Math.sin(c.h) * side * (c.W / 2 + 1.5) + Math.cos(c.h) * back];
  const A = {
    people, doors, lawns, window: win, level: 1, kid, customer, mowHand,
    /** For play/folks.js: somebody new, still indoors, and how anybody here gets about. */ hire: (role) => add(role, { hidden: true, pace: 4.6 }), kit: { exit, goHome, stroll, gaitPose, set, busy, go, walk, face, turnAway }, /** Set by play/locals.js: what they think of you ('happy', 'cross' or nothing), which of you is nearest, and that they met you. */ mind: null, near: null, met: null,
    /** The seed the next one out will have (see add), so the drawing can have the body ready. */
    get nextSeed() { return (seed * 31 + (id + 1) * 977) >>> 0; },
    /** The bus let a kid off. */
    busDoor(bus, home) { const p = add('kid', { pace: 5.2, carry: 'bag' }); [p.x, p.z] = beside(bus, 1, -bus.L / 2 + 5); p.y = 0.6; p.h = bus.h - Math.PI / 2; goHome(p, home && !busy(home) ? home : pick(null) || cust, 'gone'); p.pace = 5.2; },
    /** Somebody parked. They get out and go in. */
    arrived(car) { const h = car.home; const p = add('walker', { pace: 4.4, fromCar: car }); [p.x, p.z] = beside(car, -1, -1); p.h = car.h - Math.PI / 2; goHome(p, h, 'gone'); if (R.chance(0.5)) p.carry = 'bag'; },
    /** Off his feet (mayhem/street.js decides when). A kid never is. */
    knock(p, o) { if (p.role === 'kid' || p.bike || p.hidden || p.fall || p.mode === 'getIn') return false; p.fall = tumble(o); p.v = 0; p.wave = 0; if (p === mowHand && p.mow?.mower) { p.mow.mower.on = 0; p.mow.mower.load = 0; } return true; }, doorOf,
    /** Look at that post. */
    tut(d) { odd = { x: d.x, z: d.z, t: 40 }; comeOut = Math.min(comeOut, 0.5); },
    cheer() { cheer = 5; comeOut = Math.min(comeOut, 0.5); },
    /** Walk somebody out to a car that is about to leave. */
    driver(car) { const h = car.home; if (busy(h)) return false; const p = add('walker', { pace: 4.6 }); exit(p, h, () => { p.free = false; go(T, p, ...beside(car, -1, -1), 'person'); set(p, 'toCar'); p.car = car; }); return true; },
    update(dt, W) {
      t += dt; W.crowd = [...people.filter((p) => !p.hidden), ...W.all.map((q) => ({ x: q.x, z: q.z, r: 1.2 })), ...(W.dog ? [W.dog] : [])];
      const out = people.filter((p) => !p.hidden && (p.mode === 'stroll' || p.mode === 'exit' || p.mode === 'toDoor') && p !== customer && p !== mowHand).length, day = W.time > 6 && W.time < 22.5 ? (W.wet ? 0.5 : 1) : 0.15;
      if ((nextOut -= dt) < 0) { nextOut = R.range(7, 18); if (out < Math.round(5 * A.level * day)) { const jog = people.some((p) => p.role === 'jogger'), dw = people.some((p) => p.dog); strollOut(!jog && R.chance(0.5) ? 'jogger' : !dw && R.chance(0.6) ? 'dogwalker' : 'walker'); } }
      for (const p of people) {
        p.mt += dt; p.lookAt = null; p.shy = false; if (p.hidden && p.mode !== 'wait' && p.mode !== 'inside') continue;
        if (p.fall) { if (fall(p, dt, { open: T.nav.open, ground: T.ground, emit })) onward(p); if (p.dog) p.dog.v = 0; continue; }
        if (p === kid) { biking(p, dt, W); p.y = T.ground(p.x, p.z); continue; }
        if (p.mode === 'task' && p.task) { p.y = T.ground(p.x, p.z); p.task(p, dt, W); if (p.dog) leash(p, dt, W); continue; }      // somebody with something to do at the Project (play/folks.js)
        if (p.mode === 'exit') { const h = p.home, d = doorOf(h); if (p.mt > 0.45 && !p.path) goBy(p, [h.sill, h.top, h.foot]); if (p.path && walk(T, p, dt, 3.6, { turn: 6, stop: 0.7, ease: false })) { p.free = false; p.y = 0; d.want = 0; p.next(); } else { if (p.path && p.i > 1) d.want = 0; p.y = porchY(h, p.x, p.z); } p.pose = gaitPose(p); }
        else if (p.mode === 'toDoor') { if (stroll(p, dt, W, p.pace > 8 ? p.pace * 0.8 : p.pace, { stop: 0.9 })) { if (busy(p.home)) { p.mt = 0; } else { p.free = true; goBy(p, [p.home.top, p.home.sill, p.home.inside]); set(p, 'enter'); } } p.pose = gaitPose(p); p.y = T.ground(p.x, p.z); }
        else if (p.mode === 'enter') { const h = p.home, d = doorOf(h); if (p.i >= 2) d.want = 1; const at = Math.hypot(p.x - h.sill[0], p.z - h.sill[1]), hold = at < 1.4 && d.open < 0.7 && p.i === 3; const done = hold ? (p.v = 0, false) : walk(T, p, dt, 3.2, { turn: 7, stop: 0.6, ease: false }); p.y = porchY(h, p.x, p.z); p.pose = gaitPose(p); if (done) { d.want = 0; emit('screenDoor', { x: d.x, z: d.z, gain: 0.8 }); p.free = false; if (p.then === 'gone') p.gone = true; else if (p.then === 'inside') { p.hidden = true; set(p, 'inside'); comeOut = R.range(60, 120); } else { p.hidden = true; set(p, 'wait'); mowAt = R.range(25, 60); } } }
        else if (p.mode === 'stroll') { const sn = p.dog && p.dog.sniff > 0; const done = stroll(p, dt, W, sn ? 0.01 : p.pace); if (sn) p.v = Math.max(0, p.v - 12 * dt); p.pose = gaitPose(p); p.y = T.ground(p.x, p.z); const P = A.near?.(p) || W.whom(p).s, d = Math.hypot(P.x - p.x, P.z - p.z); if (d < 26 && p.role !== 'jogger') { const m = A.mind?.(p); if (m === 'cross') turnAway(p, P); else p.lookAt = P; if (!p.said && d < 20) { p.said = true; if (m !== 'cross') p.wave = m === 'happy' ? 2.8 : 1.6; A.met?.(p, m); } } if (done) nextLeg(p); }
        else if (p.mode === 'toCar') { if (stroll(p, dt, W, p.pace, { stop: 1.2 }) || p.mt > 25) { set(p, 'getIn'); emit('carDoor', { x: p.x, z: p.z }); } p.pose = gaitPose(p); p.y = T.ground(p.x, p.z); }
        else if (p.mode === 'getIn') { const c = p.car, k = clamp(p.mt / 0.7, 0, 1); if (p.bx === undefined) { p.bx = p.x; p.bz = p.z; } const bx = p.bx, bz = p.bz; p.x = lerp(bx, c.x - Math.cos(c.h) * 1, k); p.z = lerp(bz, c.z + Math.sin(c.h) * 1, k); p.y = -1.6 * k; p.h = toward(p.h, c.h, dt * 6); p.pose = 'drive'; if (k >= 1) { c.ready = true; p.gone = true; } }
        else if (p === mowHand) { mowing(p, dt, W); if (p.mode !== 'exit') p.y = T.ground(p.x, p.z); }
        else if (p === customer) { customerDoes(p, dt, W); if (p.mode !== 'exit') p.y = T.ground(p.x, p.z); }
        if (p.wave > 0) { p.wave -= dt; p.pose = p.v > 0.4 ? 'walk' : 'wave'; }
        if (p.dog) leash(p, dt, W);
      }
      for (let i = people.length - 1; i >= 0; i--) if (people[i].gone) people.splice(i, 1);
      for (const d of doors.values()) d.open += clamp(d.want - d.open, -dt * 2, dt * 2.6);
    },
  };
  /** Something stands in the way of that dog: behind whoever holds the lead, or along the side of it. */
  function roundIt(d, p, st) { const w = headTo(p.x - d.x, p.z - d.z), can = (a) => { const x = d.x - Math.sin(w + a) * st, z = d.z - Math.cos(w + a) * st; if (!T.nav.open(x, z)) return false; d.x = x; d.z = z; return true; }; for (const a of [0, 0.6, -0.6, 1.2, -1.2, 1.6, -1.6]) if (can(a)) { d.h = toward(d.h, w + a, 0.13); return; } }
  /** The other dog, on its lead. */
  function leash(p, dt) {
    const d = p.dog; d.sniffAt = (d.sniffAt ?? R.range(8, 20)) - dt; if (d.sniff > 0) { d.sniff -= dt; d.v = 0; return; } if (d.sniffAt < 0 && p.mode === 'stroll' && T.onRoad(p.x, p.z) > 20) { d.sniffAt = R.range(14, 34); d.sniff = R.range(2, 4); return; }
    const out = p.mode === 'exit' || p.mode === 'enter', k = out ? -2.4 : 3.6, sx = out ? 0.2 : 1.6, tx = p.x - Math.sin(p.h) * k + Math.cos(p.h) * sx, tz = p.z - Math.cos(p.h) * k - Math.sin(p.h) * sx, dx = tx - d.x, dz = tz - d.z, L = Math.hypot(dx, dz), v = Math.min(9, L * 3.2); if (L > 0.15) { d.h = toward(d.h, headTo(dx, dz), dt * 8); const st = Math.min(L, v * dt), nx = d.x + dx / L * st, nz = d.z + dz / L * st, free = out || T.nav.open(nx, nz) || !T.nav.open(d.x, d.z); if (free) { d.x = nx; d.z = nz; } else roundIt(d, p, st); d.v = v; } else d.v = 0; d.gait += d.v * dt; d.y = out ? p.y : T.ground(d.x, d.z);
  }
  return A;
}

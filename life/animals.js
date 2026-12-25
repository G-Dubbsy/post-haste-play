// life/animals.js — birds on the wires, fences and lawns that go up when you walk into them,
// a squirrel, a cat who lives on a step, and geese when the season is right. Plain data.
import { clamp, stream, lotToWorld, headTo, toward, wrap, TAU } from './town.js';
import { mover, go, walk, face } from './mover.js';

const KINDS = { sparrow: { s: 0.62, col: '#8a6a4a', belly: '#cfc3ae', v: 30 }, robin: { s: 0.85, col: '#4d4a48', belly: '#c4602f', v: 30 }, chickadee: { s: 0.55, col: '#5d6166', belly: '#e8e2d4', v: 28 }, cardinal: { s: 0.85, col: '#c0281f', belly: '#cf4a35', v: 28 }, dove: { s: 1.05, col: '#a3978a', belly: '#cbb9a8', v: 34 }, crow: { s: 1.6, col: '#16171b', belly: '#1d1f24', v: 34 }, gull: { s: 2, col: '#e9ebee', belly: '#f7f7f5', v: 30 }, goose: { s: 2.7, col: '#6d5d4b', belly: '#c9bda8', v: 46 } };

export function makeAnimals(T, seed, { emit = () => {} } = {}) {
  const S = T.street, R = stream(seed, 'animals'), birds = []; let t = 0, songAt = 2, geeseAt = R.range(50, 110), strollAt = 40;

  // ── Places to land ──
  const wires = [], tops = [], lawns = [];
  const poles = S.poles.filter((p) => Math.abs(p.u) < 330).map((p) => { const q = T.place(p.u, p.v); return { x: q.x, z: q.z, y: T.height(q.x, q.z), line: p.line || 0 }; }).sort((a, b) => a.x - b.x);
  for (let i = 0; i < poles.length - 1; i++) { const a = poles[i], b = poles[i + 1]; if (b.x - a.x > 150 || a.line !== b.line) continue; for (const [y, off, sag] of [[34.4, -3.8, 2.4], [34.4, 1.6, 2.4], [34.4, 3.8, 2.4], [30.2, 0, 2.9], [24.4, 0.4, 2.2], [22.8, -0.4, 2.6]]) wires.push((k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k + y - 4 * sag * k * (1 - k) + 0.05, z: a.z + (b.z - a.z) * k + off, perch: 'wire', h: 0 })); }
  for (const l of T.homes) for (const f of l.lot.fences || []) { if (f.kind === 'hedge') continue; const [ax, az] = lotToWorld(l.lot, ...f.a), [bx, bz] = lotToWorld(l.lot, ...f.b), y = f.high || { wood: 6.05, chain: 4.1, picket: 3.6, rail: 4.05, iron: 5.05 }[f.kind] || 5; tops.push((k) => ({ x: ax + (bx - ax) * k, y, z: az + (bz - az) * k, perch: 'fence', h: headTo(bz - az, -(bx - ax)) })); }
  for (let i = 0; i < 500 && lawns.length < 60; i++) { const x = R.range(-200, 280), z = R.range(-125, 125); if (T.nav.open(x, z) && T.onRoad(x, z) > 28 && T.nav.open(x + 4, z) && T.nav.open(x - 4, z)) lawns.push({ x, z }); }
  const jit = (c, r) => { for (let k = 0; k < 8; k++) { const x = c.x + R.range(-r, r), z = c.z + R.range(-r, r); if (T.nav.open(x, z)) return { x, y: 0, z, perch: 'ground', h: R.range(0, TAU) }; } return { x: c.x, y: 0, z: c.z, perch: 'ground', h: 0 }; };

  // A flock moves as one: they all pick spots around the same place.
  const flocks = []; const flock = (kind, n, like) => { const f = { kind, like, spot: null, next: 0, birds: [] }; for (let i = 0; i < n; i++) { const b = { kind, K: KINDS[kind], f, x: 0, y: 0, z: 0, h: 0, mode: 'sit', t: R.range(0, 5), T: 1, a: null, b: null, flap: R.range(0, 6), open: 0, dip: 0, turn: 0, s: KINDS[kind].s * R.range(0.92, 1.08), delay: 0 }; birds.push(b); f.birds.push(b); } flocks.push(f); settle(f, true); return f; };
  function choose(f, W) {
    const P = W?.threats || [], safe = (p) => !P.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 26);
    for (let k = 0; k < 14; k++) { const pick = R.pick(f.like), line = pick === 'wire' && wires.length ? R.pick(wires) : pick === 'fence' && (W?.fenceTop?.length || tops.length) ? (W?.fenceTop?.length && R.chance(0.6) ? R.pick(W.fenceTop) : tops.length ? R.pick(tops) : null) : null; if (line) { const at = R.range(0.1, 0.9); if (safe(line(at))) return { line, at }; } else if (pick === 'ground' && lawns.length) { const c = R.pick(lawns); if (safe(c)) return { c }; } }
    return { c: lawns[0] || { x: 0, z: 40 } };
  }
  const place = (s, i, n) => (s.line ? (() => { const p = s.line(clamp(s.at + (i - n / 2) * R.range(0.012, 0.024), 0.02, 0.98)); if (p.perch === 'wire') p.h = R.chance(0.5) ? 0 : Math.PI; else p.h += R.chance(0.5) ? 0 : Math.PI; p.h += R.range(-0.5, 0.5); return p; })() : jit(s.c, 6));
  function settle(f, now, W) { f.spot = choose(f, W); f.next = t + R.range(14, 45); f.birds.forEach((b, i) => { const to = place(f.spot, i, f.birds.length); if (now) { Object.assign(b, { x: to.x, y: to.y, z: to.z, h: to.h, mode: 'sit', perch: to.perch }); } else fly(b, to, R.range(0, 0.35)); }); }
  function fly(b, to, delay = 0) { const d = Math.hypot(to.x - b.x, to.z - b.z); b.a = { x: b.x, y: b.y, z: b.z }; b.b = to; b.mode = 'wait'; b.delay = delay; b.t = 0; b.T = Math.max(0.9, d / b.K.v); b.bow = R.range(-0.18, 0.18) * d; b.rise = clamp(d * 0.16, 4, 20); }
  flock('sparrow', 7, ['wire', 'wire', 'ground', 'fence']); flock('sparrow', 5, ['fence', 'ground', 'wire']); flock('robin', 1, ['ground', 'ground', 'fence']); flock('robin', 1, ['ground', 'fence']); flock('crow', 2, ['wire', 'ground']); flock('dove', 2, ['wire', 'ground']); flock('cardinal', 1, ['fence', 'wire']); flock('chickadee', 2, ['fence', 'wire']);
  const high = [0, 1, 2].map((i) => ({ kind: i ? 'gull' : 'crow', K: KINDS[i ? 'gull' : 'crow'], cx: R.range(-160, 220), cz: R.range(-160, 160), r: R.range(60, 130), y0: R.range(85, 150), w: R.range(0.16, 0.24) * R.pick([1, -1]), ph: R.range(0, 6), x: 0, y: 0, z: 0, h: 0, flap: 0, open: 1, roll: 0, glide: true, s: KINDS[i ? 'gull' : 'crow'].s }));
  const geese = { on: false, t: 0, list: Array.from({ length: 9 }, (_, i) => ({ kind: 'goose', K: KINDS.goose, i, x: 0, y: -500, z: 0, h: 0, flap: i, open: 1, roll: 0, s: KINDS.goose.s })) };

  // ── The squirrel ──
  const trees = S.trees.filter((q) => q.near && q.s > 0.55 && Math.abs(q.x) < 280 && Math.abs(q.z) < 120 && !(Math.abs(q.z) < 21 && T.onRoad(q.x, q.z) < 17));
  const c0 = T.customer.lot, home = [...trees].sort((a, b) => Math.hypot(a.x - c0.x, a.z - c0.z) - Math.hypot(b.x - c0.x, b.z - c0.z))[2] || trees[0] || { x: 0, z: 40, s: 1 };
  const sq = Object.assign(mover(home.x + 5, home.z + 3), { who: 'dog', mode: 'ground', mt: 0, until: 2, up: 0, y: 0, tree: home, a: 0, hop: 0, climb: 0, flick: 0 });
  function squirrel(dt, W) {
    sq.mt += dt; const scare = W.threats.some((o) => Math.hypot(o.x - sq.x, o.z - sq.z) < (o.dog ? 24 : 12)); sq.flick = Math.max(0, sq.flick - dt * 2); if (R.chance(dt * 0.7)) sq.flick = 1;
    if (sq.mode === 'ground') {
      if (scare) { const near = trees.map((q) => ({ q, d: Math.hypot(q.x - sq.x, q.z - sq.z) - 0.6 * Math.min(...W.threats.map((o) => Math.hypot(o.x - q.x, o.z - q.z))) })).sort((a, b) => a.d - b.d)[0]; sq.tree = near ? near.q : sq.tree; sq.mode = 'flee'; sq.path = null; sq.up = 0; go(T, sq, sq.tree.x, sq.tree.z); emit('squirrel', { x: sq.x, z: sq.z }); return; }
      const done = walk(T, sq, dt, 9, { acc: 40, turn: 9, stop: 0.8 }); sq.up += ((done && sq.mt > 0.5 ? 1 : 0) - sq.up) * Math.min(1, dt * 6); if (done && sq.mt > sq.until) { sq.mt = 0; sq.until = R.range(1.2, 4.5); const a = R.range(0, TAU), q = R.range(3, 11), x = sq.x + Math.cos(a) * q, z = sq.z + Math.sin(a) * q; if (Math.hypot(x - sq.tree.x, z - sq.tree.z) < 34 && T.onRoad(x, z) > 18 && T.nav.sight(sq.x, sq.z, x, z)) { go(T, sq, x, z); } else go(T, sq, sq.tree.x + R.range(-7, 7), sq.tree.z + R.range(-7, 7)); }
    } else if (sq.mode === 'flee') { const d = Math.hypot(sq.tree.x - sq.x, sq.tree.z - sq.z); if (walk(T, sq, dt, 24, { acc: 80, turn: 12, stop: 2.2, ease: false }) || d < 2.6) { sq.mode = 'climb'; sq.mt = 0; sq.path = null; sq.a = Math.atan2(sq.z - sq.tree.z, sq.x - sq.tree.x); sq.r0 = d; sq.y = 0.2; } if (sq.mt > 8) sq.mode = 'ground'; }
    else if (sq.mode === 'climb' || sq.mode === 'down') {
      const r = 0.82 * sq.tree.s, up = sq.mode === 'climb', top = 13 * sq.tree.s; sq.r0 = Math.max(r, (sq.r0 || r) - dt * 8); sq.y = clamp(sq.y + (up ? 15 : -11) * dt, 0.2, top); sq.a += dt * 0.9; sq.x = sq.tree.x + Math.cos(sq.a) * sq.r0; sq.z = sq.tree.z + Math.sin(sq.a) * sq.r0; sq.climb = up ? 1 : -1; sq.h = headTo(sq.tree.x - sq.x, sq.tree.z - sq.z); sq.v = 12;
      if (up && sq.y >= top) { sq.mode = 'tree'; sq.mt = 0; sq.until = R.range(9, 20); } if (!up && sq.y <= 0.21) { sq.mode = 'ground'; sq.y = 0; sq.climb = 0; sq.mt = 0; sq.until = 1; const n = T.nav.nearest(sq.x + Math.cos(sq.a) * 2, sq.z + Math.sin(sq.a) * 2, 8); if (n) { sq.free = true; sq.path = [[sq.x, sq.z], n]; sq.i = 1; } }
    } else if (sq.mode === 'tree') { sq.v = 0; const o = W.threats.length && W.threats.slice(0, W.all.length).reduce((a, q) => (Math.hypot(q.x - sq.x, q.z - sq.z) < Math.hypot(a.x - sq.x, a.z - sq.z) ? q : a)); if (o) { const away = Math.atan2(sq.tree.z - o.z, sq.tree.x - o.x); sq.a += clamp(wrap(away - sq.a), -1.5 * dt, 1.5 * dt); } const r = 0.82 * sq.tree.s; sq.x = sq.tree.x + Math.cos(sq.a) * r; sq.z = sq.tree.z + Math.sin(sq.a) * r; sq.h = headTo(sq.tree.x - sq.x, sq.tree.z - sq.z); if (R.chance(dt * 0.12)) emit('squirrel', { x: sq.x, z: sq.z, y: sq.y }); if (sq.mt > sq.until && !W.threats.some((q) => Math.hypot(q.x - sq.x, q.z - sq.z) < 26)) sq.mode = 'down'; }
    if (sq.mode === 'ground' && !sq.path) sq.free = false; sq.hop += sq.v * dt;
  }

  // ── The cat ──
  const catHome = T.homes.filter((h) => h.ok && h !== T.customer && h.porchY > 0.6).sort((a, b) => Math.hypot(a.lot.x - c0.x, a.lot.z - c0.z) - Math.hypot(b.lot.x - c0.x, b.lot.z - c0.z))[0] || T.homes[0];
  const P = catHome.porch, step = lotToWorld(catHome.lot, clamp((P.stair ?? 0) + 2.9, P.x0 + 0.8, P.x1 - 0.8), P.z1 - 0.9);
  const cat = Object.assign(mover(step[0], step[1], catHome.out), { who: 'cat', y: P.y, home: catHome, step, sit: 1, groom: 0, arch: 0, sleep: 0, look: 0, flick: 0, mode: 'sit', mt: 0, until: 6, gait: 0 });
  function catting(dt, W) {
    cat.mt += dt; const dog = W.dog, dd = dog ? Math.hypot(dog.x - cat.x, dog.z - cat.z) : 99; let sit = 1, groom = 0, arch = 0, sleep = 0, at = dd < 60 ? dog : null; const Q = W.whom(cat), pd = Q.d; if (pd < 24 && pd < dd) at = Q.s;
    if (cat.mode === 'sit') { if (dd < 15) { cat.mode = 'arch'; cat.mt = 0; emit('meow', { x: cat.x, z: cat.z, rate: 0.72 }); } else if (cat.mt > cat.until) { cat.mt = 0; cat.mode = R.pick(['sit', 'groom', 'groom', 'sleep', 'stroll']); cat.until = R.range(6, 14); if (cat.mode === 'stroll') { const g = [catHome.foot[0] + R.range(-9, 9), catHome.foot[1] + R.range(0, 6) * -catHome.side]; if (dd < 70 || !T.nav.open(...g)) cat.mode = 'sit'; else { const [sx, sz] = catHome.foot; cat.path = [[cat.x, cat.z], catHome.top, [sx, sz], g]; cat.i = 1; cat.free = true; cat.goal = g; cat.back = false; } } else if (pd < 18 && R.chance(0.6)) emit('meow', { x: cat.x, z: cat.z }); } }
    else if (cat.mode === 'groom') { groom = 1; if (cat.mt > 5 || dd < 18) { cat.mode = 'sit'; cat.mt = 0; } } else if (cat.mode === 'sleep') { sleep = 1; sit = 0; at = null; if (cat.mt > cat.until * 2 || dd < 18) { cat.mode = 'sit'; cat.mt = 0; } }
    else if (cat.mode === 'arch') { sit = 0; arch = 1; at = dog; if (dog) face(cat, dog.x, dog.z, dt, 3); if (dd > 24 && cat.mt > 2) { cat.mode = 'sit'; cat.mt = 0; } }
    else if (cat.mode === 'stroll') { sit = 0; const run = dd < 34; if (run && !cat.back) { cat.back = true; cat.path = [[cat.x, cat.z], catHome.foot, catHome.top, step]; cat.i = 1; } if (walk(T, cat, dt, run ? 17 : 2.6, { turn: 6, stop: 0.4 })) { if (!cat.back) { sit = 1; if (cat.mt > 14) { cat.back = true; cat.path = [[cat.x, cat.z], catHome.foot, catHome.top, step]; cat.i = 1; } } else { cat.mode = 'sit'; cat.mt = 0; cat.free = false; } } const f = Math.hypot(cat.x - catHome.foot[0], cat.z - catHome.foot[1]), tp = Math.hypot(cat.x - catHome.top[0], cat.z - catHome.top[1]), L = Math.hypot(catHome.foot[0] - catHome.top[0], catHome.foot[1] - catHome.top[1]); const front = (cat.z - catHome.top[1]) * -catHome.side; cat.y = front > 0 ? P.y * clamp(1 - front / L * 1.15, 0, 1) : P.y; void f; void tp; }
    if (cat.mode === 'sit' && cat.mt < 1.5) cat.h = toward(cat.h, catHome.out, dt * 3); const e = (k, v, r) => { cat[k] += (v - cat[k]) * Math.min(1, dt * r); }; e('sit', sit, 5); e('groom', groom, 4); e('arch', arch, 9); e('sleep', sleep, 2); let l = 0; if (at) l = clamp(wrap(headTo(at.x - cat.x, at.z - cat.z) - cat.h), -1.3, 1.3); e('look', l, 4); cat.flick += dt * (arch ? 9 : 2.2); cat.gait += cat.v * dt;
  }

  const SONG = [['robin', 4, 11, 5], ['robin', 17, 21.5, 6], ['cardinal', 5, 12, 3], ['chickadee', 7, 18, 3], ['sparrow', 6, 20, 5], ['dove', 5.5, 11, 2], ['dove', 17, 20, 2], ['crow', 8, 18, 1.4]];
  function update(dt, W) {
    t += dt; for (const f of flocks) {
      const c = f.birds[0]; let scare = null; for (const b of f.birds) if (b.mode === 'sit' || b.mode === 'hop') for (const o of W.threats) { const r = (o.r || 11) * (b.perch === 'wire' ? 0 : b.perch === 'fence' ? 0.75 : 1); if (Math.hypot(o.x - b.x, o.z - b.z) < r) { scare = o; break; } }
      if (scare) { emit('flutter', { x: c.x, y: c.y, z: c.z, gain: 0.5 + f.birds.length * 0.08 }); settle(f, false, W); } else if (t > f.next && !f.birds.some((b) => b.mode === 'fly' || b.mode === 'wait')) settle(f, false, W);
      for (const b of f.birds) {
        if (b.mode === 'wait') { b.delay -= dt; if (b.delay <= 0) b.mode = 'fly'; }
        else if (b.mode === 'fly') {
          b.t += dt; const k = Math.min(1, b.t / b.T), e = k * k * (3 - 2 * k) * 0.5 + k * 0.5, A = b.a, B = b.b, dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz) || 1, s = Math.sin(Math.PI * k), x0 = b.x, z0 = b.z; b.x = A.x + dx * e - dz / L * b.bow * s; b.z = A.z + dz * e + dx / L * b.bow * s; b.y = A.y + (B.y - A.y) * e + b.rise * Math.pow(s, 0.8); const h = headTo(b.x - x0, b.z - z0), dh = wrap(h - b.h); b.h += clamp(dh, -9 * dt, 9 * dt); b.roll = clamp(dh * 2, -0.6, 0.6); b.open = 1; b.flap += dt * (b.K.s > 1.2 ? 26 : 48) * (k < 0.25 || k > 0.85 ? 1 : 0.25 + 0.75 * (Math.sin(b.t * 6 + b.bow) > -0.2)); if (k >= 1) { b.mode = 'sit'; b.perch = B.perch; b.x = B.x; b.y = B.y; b.z = B.z; b.h = B.h; b.t = R.range(0, 2); b.hops = null; }
        } else {
          b.open = Math.max(0, b.open - dt * 5); b.roll = 0; b.t -= dt; b.dip = Math.max(0, b.dip - dt * 3.5);
          if (b.hops) { b.hops.t += dt / 0.22; const k = Math.min(1, b.hops.t); b.x = b.hops.x + (b.hops.X - b.hops.x) * k; b.z = b.hops.z + (b.hops.Z - b.hops.z) * k; b.y = Math.sin(Math.PI * k) * 0.35; if (k >= 1) { b.hops = null; b.y = 0; } }
          else if (b.t < 0) { b.t = R.range(0.25, 1.9); const q = R.next(); if (b.perch === 'ground') { if (q < 0.45) b.dip = 1; else if (q < 0.9) { b.h += R.range(-1, 1); const X = b.x - Math.sin(b.h) * 0.8, Z = b.z - Math.cos(b.h) * 0.8; if (T.nav.open(X, Z)) b.hops = { x: b.x, z: b.z, X, Z, t: 0 }; } } else if (q < 0.3) b.h += R.range(-0.4, 0.4); b.turn = R.range(-0.9, 0.9); }
        }
      }
    }
    for (const b of high) { b.ph += b.w * dt; b.x = b.cx + Math.cos(b.ph) * b.r; b.z = b.cz + Math.sin(b.ph) * b.r; b.y = b.y0 + Math.sin(b.ph * 2.3) * 9; b.h = headTo(-Math.sin(b.ph) * b.w, Math.cos(b.ph) * b.w); b.roll = b.w > 0 ? -0.35 : 0.35; b.flap += dt * (Math.sin(b.ph * 5) > 0.6 ? 14 : 0); }
    if (W.night < 0.6 && (geeseAt -= dt) <= 0 && !geese.on) { geese.on = true; geese.t = 0; geese.h = R.range(0, TAU); geese.y = R.range(95, 130); geese.ox = R.range(-50, 90); geese.oz = R.range(-40, 40); geeseAt = R.range(160, 300); geese.honk = 0; }
    if (geese.on) { geese.t += dt; const fx = -Math.sin(geese.h), fz = -Math.cos(geese.h), q = -900 + geese.t * 48; geese.honk -= dt; if (geese.honk < 0) { geese.honk = R.range(0.5, 2.4); const g = R.pick(geese.list); emit('goose', { x: g.x, y: g.y, z: g.z }); } for (const g of geese.list) { const side = g.i % 2 ? 1 : -1, row = Math.ceil(g.i / 2), w = Math.sin(geese.t * 0.7 + g.i) * 1.2; g.x = geese.ox + fx * (q - row * 8.5 + w) - fz * side * row * 7; g.z = geese.oz + fz * (q - row * 8.5 + w) + fx * side * row * 7; g.y = geese.y + Math.sin(geese.t * 0.9 + g.i * 1.7) * 1.5; g.h = geese.h; g.flap += dt * 17; } if (q > 950) { geese.on = false; for (const g of geese.list) g.y = -500; } }
    squirrel(dt, W); catting(dt, W);
    // Somebody is always singing, depending on the hour.
    if ((songAt -= dt) < 0) { const hr = W.time, on = SONG.filter(([, a, b]) => hr > a && hr < b), tot = on.reduce((s, o) => s + o[3], 0); songAt = on.length ? R.range(1.1, 5) * (hr < 9 ? 0.6 : hr > 18 ? 0.8 : 1.2) / (W.wet ? 0.4 : 1) : 6; let q = R.next() * tot; const pick = on.find((o) => (q -= o[3]) < 0); if (pick) { const own = birds.filter((b) => b.kind === pick[0] && b.mode === 'sit'), tr = R.pick(trees.length ? trees : [home]), at = own.length && R.chance(0.45) ? R.pick(own) : { x: tr.x, y: 18, z: tr.z }; emit(pick[0], { x: at.x, y: at.y, z: at.z }); if (at.K) at.sing = 1; } }
    void strollAt;
  }
  return { birds, high, geese, squirrel: sq, cat, trees, update, KINDS };
}

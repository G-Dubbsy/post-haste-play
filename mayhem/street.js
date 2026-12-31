// mayhem/street.js: who gets knocked over on the street, who gets out of the way, and what it costs you. The rules are in knock.js.
//   Works on every mayhem level with no physics: neighbours tumble by life/tumble.js. The crew's own falls stay in people.js.
//   The host decides. The friend's computer only keeps the dog and the kids clear of what is on HIS screen, and stops his machine for somebody lying down.
//
//   const street = makeStreetKnocks({ life, crash, me, machines, trailer, crew, mh, duo, guest, level, fine, say });
//   street.step(H);     after everything has moved
import { on, emit } from '../shared/bus.js';
import { tierOf, throwOf, makeTab, makeGuard, makeMovers, gapOf, turnAway, mostFor, billText } from './knock.js';
import { lying } from '../life/tumble.js';
import { shape } from '../actors/carts.js';

const { sin, cos, abs, min, max, hypot, sign, exp } = Math;
export function makeStreetKnocks({ life, crash, me, machines, trailer = null, crew = () => [], mh = () => null, duo = null, guest = false, level = () => 1, fine = () => {}, say = () => {} }) {
  const { T, people, dog, animals, cars, opt } = life, open = (x, z) => T.nav.open(x, z), moving = makeMovers(), guard = makeGuard({ open }), minds = new Map(), beep = new Map(); let t = 0, wild = [], safe = [], list = [];
  const tab = makeTab({ tell: (d) => emit('sorry', d) }), truck = machines.find((m) => m.kind === 'truck'), driver = (m) => (me.on === m ? 'you' : m.taken ? duo?.mates.find((q) => q.machine === m)?.local || 'pal' : null);
  on('sorry', (d) => { if (d.who !== 'you') return; if (d.cost) fine(d.cost); const s = billText(d); if (s) say(s); });

  // ── What is moving ──
  const long = { auger: 6.1, loader: 9.6, ex: 4.7 };                           // how far out front the bit, the forks and the boom reach
  /** What people have in their hands and push or carry: a wheelbarrow, a gate or a roll between two. Everybody steps aside for it, nobody ever goes down because of it. One that has no room to step aside stops the wheelbarrow. */
  const LOAD = { gate: [2, 2.6], roll: [2.6, 1.2] };
  function carts(L) {
    const mine = [me.state, ...(duo?.mates || []).map((q) => q.state)]; mine.forEach((s, i) => { const b = s && s.mode === 'walk' && shape(s); if (b) L.push({ id: `cart${i}`, cart: s, ...b }); });
    for (const p of mh()?.pairs || []) if (LOAD[p.kind] && Number.isFinite(p.x)) L.push({ id: `pair${p.id}`, cart: p, x: p.x, z: p.z, h: p.heading, hx: LOAD[p.kind][0], hz: LOAD[p.kind][1] });
  }
  function boxes() {
    const L = []; carts(L); for (const m of machines) { const s = m.state, hz = m.solid?.hz ?? 4, f = max(hz, long[m.kind] || 0), o = (f - hz) / 2, sn = sin(s.heading), cs = cos(s.heading); L.push({ id: m.kind, m, who: driver(m), x: s.x - sn * o, z: s.z - cs * o, h: s.heading, hx: m.solid?.hx ?? 2, hz: (f + hz) / 2 }); const w = m.whip?.(); if (w) L.push({ id: 'arm', m, who: driver(m), x: w.x, z: w.z, r: 1.6 }); }
    if (trailer?.solid && trailer.obj?.visible !== false) L.push({ id: 'trailer', m: truck, who: driver(truck), x: trailer.solid.x, z: trailer.solid.z, h: trailer.state.heading, hx: trailer.solid.hx, hz: trailer.solid.hz });
    for (const c of cars.cars) if (c.mode !== 'away' && !c.gone) L.push({ id: `car${c.id}`, x: c.x, z: c.z, h: c.h, hx: c.W / 2, hz: c.L / 2, car: 1 });
    for (const b of crash?.rolling || []) if (b.o) { const q = crash.whole(b); L.push({ id: `prop${b.n}`, x: q.x, z: q.z, h: q.h, hx: b.W / 2, hz: b.L / 2, car: 1 }); }
    for (const o of opt.movers?.() || []) L.push({ id: 'delivery', x: o.x, z: o.z, h: o.h, hx: o.W / 2, hz: o.L / 2, car: 1 });
    for (const p of mh()?.people || []) if (p.doll && p.mode === 'floppy') { const [x, , z] = p.doll.hips; L.push({ id: `body${p.id}`, x, z, r: 1.7, body: 1 }); }
    return L;
  }

  // ── Who never gets hit ──
  // the dog and the kids see it coming sooner than a grown-up does, so they can run clear instead of jumping
  const AHEAD = 1.6, RUNS = 27, small = (ref, r) => { const b = mind(ref, r, RUNS); b.ahead = AHEAD; return b; };
  const mind = (ref, r, top) => { let b = minds.get(ref); if (!b) minds.set(ref, b = { ref, at: ref, r, top, mem: {}, off: { x: 0, z: 0 }, raw: { x: 0, z: 0 } }); b.seen = t; return b; };
  function innocents() {
    const L = [small(dog.d, 1.7)]; for (const p of people.people) { if (p.hidden) continue; if (p.role === 'kid') L.push(small(p, p.bike ? 2.3 : 1.2)); if (p.dog) L.push(small(p.dog, 1.5)); } const c = animals?.cat; if (c && c.mode === 'stroll') L.push(small(c, 1.1)); L.push(...cows()); return L;
  }
  // the cows (life/herd.js): the same rule. They have their own idea of where there is room, so their guard is the herd's
  const cows = () => life.herd?.cows.map((c) => { const b = life.herd.being(c); minds.set(c, b); b.off ||= { x: 0, z: 0 }; b.raw ||= { x: 0, z: 0 }; b.seen = t; return b; }) || [];
  function shield(dt) { guard.step(dt, list, safe.filter((b) => !b.cow)); const L = safe.filter((b) => b.cow); if (L.length) for (const m of life.herd.shield(dt, list, L)) guard.hard.add(m); }
  /** A cow is big: you walk round her, not through her. */
  function roundCows() { const s = me.state; if (s.mode !== 'walk' || s.busy || s.path) return; for (const b of safe) if (b.cow) for (const k of [-1.9, 1.7]) { const c = b.at, dx = s.x - c.x - sin(c.h) * k, dz = s.z - c.z - cos(c.h) * k, d = hypot(dx, dz); if (d < 1.9 && d > 1e-3) { s.x += dx / d * (1.9 - d); s.z += dz / d * (1.9 - d); } } }
  opt.boxes = () => list.filter((m) => !m.cart || /^cart/.test(m.id));      /* a wheelbarrow in a player's hands too: a driver goes round it */
  opt.crew = () => crewOf();
  const grown = (p) => !p.hidden && p.role !== 'kid' && !p.bike && p.mode !== 'getIn' && p.mode !== 'enter' && p.mode !== 'exit';
  const crewOf = () => { const M = mh(), L = []; if (M?.people?.length) { for (const p of M.people) if (p.kind === 'crew' && p.mode === 'free' && !p.pair && !p.barrow) L.push(p.st); } else for (const c of crew()) L.push(c.state || c.st); return L; };
  /** The crew keep a heading, not an h. */
  function crewMind(s) { const b = mind(s, 1.05, 34); if (b.at === s) b.at = { x: 0, z: 0, h: 0, v: 0 }; b.at.x = s.x; b.at.z = s.z; b.at.h = s.heading; return b; }

  // ── People ──
  function hit(p, m, tier) {
    const g = gapOf(m, p.x, p.z), v = m.foot ? m.v : hypot(m.vx, m.vz), l = v || 1, ux = m.vx / l, uz = m.vz / l, side = (p.x - m.x) * -uz + (p.z - m.z) * ux < 0 ? -1 : 1, nx = g.nx, nz = g.nz; if (m.vx * nx + m.vz * nz < 1.2) return;      // it is going away from him
    const push = throwOf(tier, v, level(), ux, uz, side), who = m.who; if (!people.knock(p, { v: push, tier, from: [m.x, m.z] })) return;
    emit('knock', { who: `n${p.id}`, by: who || m.id, how: 'machine', speed: v, x: p.x, y: 4, z: p.z, q: min(1, 0.2 + v / 45) }); if (!m.foot) emit('panel', { x: p.x, y: 2, z: p.z, q: min(0.8, v / 50) }); if (tier === 'launch') emit('whoosh', { x: p.x, y: 5, z: p.z, q: 1 });
    if (m.foot) { if (m.id === 'you') { me.state.vx *= 0.3; me.state.vz *= 0.3; } } else if (m.m) m.m.state.speed *= tier === 'launch' ? 0.93 : 0.7; tab.person(who, tier); M_count(who);
  }
  const M_count = (who) => { const n = mh()?.count; if (!n || !who || !level()) return; n.knocks++; n.by[who] = (n.by[who] || 0) + 1; };
  /** Somebody lying in front of it: it stops. */
  function halt(p, pad = 0) {
    for (const b of list) {
      const m = b.m; if (!m || b.id === 'arm' || (guest ? me.on !== m : m.taken)) continue; const s = m.state, v = s.speed; if (abs(v) < 0.3) continue; const go = sign(v), sn = sin(b.h), cs = cos(b.h), dx = p.x - b.x, dz = p.z - b.z; if (abs(dx) > 60 || abs(dz) > 60) continue; const lx = dx * cs - dz * sn, f = -(dx * sn + dz * cs) * go, gap = f - b.hz - pad; if (abs(lx) > b.hx + 2.4 + pad * 0.6 || gap < -b.hz || gap > v * v / 110 + 6) continue;
      const most = mostFor(gap); if (abs(v) > most) { if (abs(v) - most > 2 && !(beep.get(m) > t)) { beep.set(m, t + 1); emit('screech', { who: m.kind, x: s.x, y: 1, z: s.z, q: min(1, abs(v) / 35) }); } s.speed = go * most; }
    }
  }
  /** The dog or a kid right in front of it and no time left to run: the brakes go on by themselves, hard. */
  function slam(a, r, dt) {
    for (const b of list) {
      const m = b.m; if (!m || b.id === 'arm' || (guest ? me.on !== m : m.taken)) continue; const s = m.state, v = abs(s.speed); if (v < 5) continue; const go = sign(s.speed), sn = sin(b.h), cs = cos(b.h), dx = a.x - b.x, dz = a.z - b.z; if (abs(dx) > 40 || abs(dz) > 40) continue; const lx = dx * cs - dz * sn, gap = -(dx * sn + dz * cs) * go - b.hz - r; if (abs(lx) > b.hx + r + 0.6 || gap < -b.hz || gap > 1 + v * 0.13) continue;
      s.speed = go * max(4, v - 260 * dt); if (!(beep.get(m) > t)) { beep.set(m, t + 1.2); emit('screech', { who: m.kind, x: s.x, y: 1, z: s.z, q: min(1, v / 35) }); }
    }
  }
  /** Somebody had to be shoved out of its way: it stands still, on the page of the one who pushes it. */
  const halted = (s) => { if (s === me.state && s.bar) { s.bar.v = 0; s.vx = s.vz = 0; } };
  /** Going in or out of a front door they keep to the steps and cannot step aside: the wheelbarrow waits for them. */
  const doors = () => { const c = list.find((m) => m.cart === me.state); if (c && me.state.bar?.v > 0) for (const p of people.people) if (!p.hidden && (p.mode === 'enter' || p.mode === 'exit') && abs(p.x - c.x) < 6 && abs(p.z - c.z) < 6 && gapOf(c, p.x, p.z).gap < 1.4) return halted(c.cart); };
  function grownUps(dt) {
    const feet = moving2([{ id: 'you', st: me.state }, ...(duo?.mates || []).map((q) => ({ id: q.local, st: q.state }))], dt), all = [...list, ...feet], easy = [], down = []; for (const m of all) m.tier = m.car || m.body || m.cart || m.push ? 'aside' : tierOf(m.v, level(), m.foot);
    const slow = list.filter((m) => m.tier === 'aside'), near = (p, m, r) => abs(p.x - m.x) < r && abs(p.z - m.z) < r;
    for (const p of people.people) {
      if (!grown(p)) continue; if (p.fall) { halt(p); const b = mind(p, 1.1, 30); b.r = lying(p) ? 2 : 1; b.look = false; if (p.fall.phase !== 'fly') down.push(b); continue; }
      let gone = false; for (const m of all) { if (m.tier === 'aside' || m.v < 1 || !near(p, m, 30) || gapOf(m, p.x, p.z).gap > (m.foot ? 0.9 : 1.1)) continue; hit(p, m, m.tier); if (p.fall) { gone = true; break; } } if (gone) continue;
      const b = mind(p, 1.05, level() <= 0 ? 42 : 20); b.r = 1.05; b.look = true; easy.push(b);
    }
    for (const s of crewOf()) easy.push(crewMind(s)); if (easy.length) { guard.step(dt, slow, easy); for (const b of guard.hard) if (b.cart) halted(b.cart); const kin = easy.concat(safe.filter((b) => b.ref.role)); for (const b of kin) b.look = false; guard.step(dt, feet.filter((m) => m.tier === 'aside'), kin); for (const b of kin) b.look = true; } for (const b of easy) if (b.at !== b.ref) { const s = b.ref; if (b.at.x !== s.x || b.at.z !== s.z) { s.x = b.at.x; s.z = b.at.z; } }
    if (down.length) guard.step(dt, list, down);
  }
  const footStep = makeMovers(), moving2 = (l, dt) => footStep(l.filter((q) => q.st.mode === 'walk' && !q.st.busy).map((q) => ({ id: q.id, who: q.id, x: q.st.x, z: q.st.z, r: 0.8, foot: 1, push: !!shape(q.st) })), dt);

  // ── Flying things go round the dog and the kids ──
  function loose() {
    const M = mh(); if (!M?.things?.size || guest) return; for (const q of M.things.values()) {
      if (!q.awake || !q.body?.setLinvel || q.K?.lite || hypot(...q.vel) < 3 || q.data?.pusher) continue; const c = q.cur; let near = false; for (const b of safe) if (abs(b.at.x - c[0]) < 7 && abs(b.at.z - c[2]) < 7) near = true; if (!near) continue; const v = q.body.linvel(), p = { x: c[0], z: c[2], vx: v.x, vz: v.z }; if (turnAway(p, (q.K?.long || 0) / 2 + (q.K?.r || 0.5), safe)) { q.body.setLinvel({ x: p.vx, y: max(v.y, 1), z: p.vz }, true); q.body.setTranslation({ x: p.x, y: c[1], z: p.z }, true); }
    }
  }
  if (crash) { crash.turn = (p, r) => turnAway(p, r, safe); if (!guest) crash.paid = (who, n, kind) => tab.thing(who, n, kind); }
  // the crew's falls are mayhem's: count the sorry here
  on('knock', (d) => { if (guest || d.far || d.how !== 'machine' || !/^crew/.test(d.who) || !/^(you|pal\d?)$/.test(d.by || '')) return; tab.person(d.by, tierOf(d.speed, level())); });

  // ── The goose ── she can be bumped. She does not forget it.
  function goose() {
    const G = mh()?.troubles, gs = G?.state?.gs; if (!gs?.active || !G.bumpGoose) return; for (const m of [...list, ...wild]) { if (m.car || m.body || m.v < 1 || gapOf(m, gs.x, gs.z).gap > 0.8) continue; const tier = tierOf(m.v, level(), m.foot); if (tier === 'aside') continue; const g = gapOf(m, gs.x, gs.z); if (m.vx * g.nx + m.vz * g.nz > 1) G.bumpGoose(m.vx, m.vz, m.who, tier); }
  }
  /** The dog may be busy with somebody's glove: then mayhem/troubles.js says where he is, so tell it too. */
  const glove = () => { const dg = mh()?.troubles?.state?.dg, d = dog.d; if (!guest && dg?.active && d.mode === 'glove') { dg.x = d.x; dg.z = d.z; } };

  function step(dt) {
    t += dt; if (guest) for (const b of minds.values()) { b.at.x = b.ref.x; b.at.z = b.ref.z; } list = moving(boxes(), dt); safe = innocents(); wild = [];
    for (const b of safe) { b.x0 = b.at.x; b.z0 = b.at.z; } for (const b of safe) { if (b.cow) halt(b.at, b.r - 1.1); else slam(b.at, b.r, dt); } shield(dt); doors(); roundCows(); for (const b of guard.hard) if (b.cart) halted(b.cart); else if (b.m && b.id !== 'arm' && (guest ? me.on === b.m : !b.m.taken)) b.m.state.speed *= 0.15; if (guest) for (const b of safe) { b.off.x += b.at.x - b.x0; b.off.z += b.at.z - b.z0; b.busy = b.at.x !== b.x0 || b.at.z !== b.z0; if (!b.busy) { const k = exp(-dt * 2.2); b.off.x *= k; b.off.z *= k; } }
    if (guest) { for (const p of people.people) if (p.fall && lying(p)) halt(p); } else { grownUps(dt); loose(); goose(); tab.step(dt); } glove(); if (minds.size > 60) for (const [k, b] of minds) if (b.seen !== t) minds.delete(k);
  }
  /** After the street has moved: nobody is ever drawn inside anything. */
  function after() {
    if (!list.length) return; if (!guest) { const down = []; for (const p of people.people) if (lying(p)) { const b = mind(p, 2, 30); b.r = 2; b.look = false; down.push(b); } if (down.length) guard.step(0, list, down); } if (guest) for (const b of safe) { b.raw.x = b.at.x; b.raw.z = b.at.z; b.at.x += b.off.x; b.at.z += b.off.z; } shield(0); if (guest) for (const b of safe) { b.off.x = b.at.x - b.raw.x; b.off.z = b.at.z - b.raw.z; } glove();
  }
  opt.guard = after;
  return { step, after, reset: tab.reset, tab: tab.T, guard, get safe() { return safe; }, get movers() { return list; }, rows() { const n = tab.T; return [['Apologies', n.sorry], ['Things sent flying', n.things], ['Bill for all that', n.cost ? `-$${n.cost}` : 0]].filter((r) => r[1]); } };
}

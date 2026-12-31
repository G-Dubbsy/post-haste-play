// play/folks.js: the people who have something to do with the Project. Notes: plans/NEXT-people.md. The people themselves are the ones on the street (life/people.js),
// so everybody sees the same ones; what they are up to here is worked out by the host and told to the others in one short line of text (pack, hear).
//
//   the customer    comes out when you arrive and walks the line with whoever comes along; comes to look at a third and at two thirds, and at the end. What they see,
//                   and what goes on right in front of them, makes the tip
//   a neighbour     comes over and stands on the line to talk. No work right there until somebody asks them to move, or they have had enough
//   the kid's ball  lands in an open hole. Throw it back before the concrete goes in: $10. Bury it: it costs you a new one
//   a cow           on the farm: one that got out and stands on the line stops that stretch until somebody walks her off it (life/herd.js)
//   the end         everything is up: the customer comes out and waits at the front, and he tells them he is done, there or at the door (play/handover.js)
//   Bernie, Dot and Agnes, and everybody whose fence you built (play/locals.js): on the street, at the door, as the neighbour who comes to talk, and as the customer with their own words
//   the works yard  a foreman is the customer there, and a few people go about their work in it (play/yardhands.js)
//   Picketly        the other company at work on a lot now and then: a pink van, two people in pink and a crooked fence (play/rivaltown.js)
//   Inspector Ray   on a commercial or pool Project he drives up, walks the line and holds up a green or a red board (play/rayman.js)
//   the big truck   somebody has something to say about it and about whoever drives it (play/roast.js): when it pulls up, now and then later, and at the shop while it is loaded
// The neighbour and the ball only where people live: not at the farm, not in the industrial yard.
//
//   const F = makeFolks({ S, life, me, haul, hud, cam, scene, y, duo, seed, get yard, get build, get fence, get level, get playing })
// With pointing on (?point=1, play/aim.js) the circle lands on them and Space deals with them: ask the neighbour to move, throw the ball back, walk the cow off, show the customer
// the work, tell the helper which tool to bring. The work on the fence comes before the cow, the customer and the helper (last), so nobody standing about ever takes Space from it.
//   F.step(dt, input) every fixed step     F.draw(dt) once a frame     F.choices() for play/pick.js and play/grabs.js     F.settle() the tip, once
//   F.tips[lot key] = dollars: the tip of every Project done since the page opened, for the day sheet
//   F.pack() / the text now.pf     F.act(v, n) something another player did: { ask: 1 }, { ball: 1 }, { g: step }
// Calm: the customer only. Nobody is ever hurt. Any number of players: everything goes by `players()`.
import * as THREE from 'three';
import { stream } from '../gen/rand.js';
import { on, emit } from '../shared/bus.js';
import { whom, WHOM } from '../life/whom.js';
import { E } from '../shared/press.js';
import { makeBring } from './bring.js';
import { makeRoast, ROAST } from './roast.js';
import { makeCrowd } from './crowd.js';
import { makeYardHands } from './yardhands.js';
import { makeGang, GANG_SAY } from './gang.js';
import { makeOrders } from './orders.js';
import { lift } from '../shared/rise.js';
import { makeLocals } from './locals.js';
import { makeRival } from './rivaltown.js';
import { makeRayman } from './rayman.js';
import { makeRivalView } from './rivalview.js';
import { makeOutMen } from './outmen.js';
import { makeOutView } from './outview.js';

const { hypot, min, max, round, sin, PI } = Math, clamp = (v, a, b) => max(a, min(b, v));
/** Guesses, all of them. tip: of what the fence paid, at the very best. walk: extra for walking the line along. ball: for throwing it back, and for burying it. */
export const FOLK = { tip: 0.1, walk: 0.02, most: 0.14, ball: 10, buried: 15, room: 5.5, looks: [0.33, 0.66], first: [70, 130], gap: { some: [200, 320], full: [90, 160] }, odds: { some: 0.5, full: 0.9 }, times: { some: 1, full: 3 }, thrown: { some: 0.6, full: 1 }, balls: { some: 1, full: 2 }, cow: 7, stay: 80, linger: 45, again: 20, long: 220 };
const SAY = {
  hello: ['Hello! Come along, I will show you where it goes', 'There you are. Walk the line with me?'], way: ['This way', 'Along here', 'It goes down here'], gate: ['And the gate goes here, please'], end: ['That is all of it. Thanks for walking it with me'], alone: ['I will leave you to it, then'],
  good: ['That looks great. Keep going like that', 'Now that is a straight fence'], fair: ['Coming along nicely', 'Not bad at all'], ray: ['The inspector is not done with it yet', 'What does the inspector say?'], poor: ['Hmm. Is that one meant to look like that?', 'I hope the rest goes better'],
  nice: ['Oh, very nice', 'Look at that!'], ouch: ['Ooh. That did not look right', 'Was that supposed to happen?'], tip: ['Lovely. Here is a little extra', 'I am very happy with it. This is for you'], none: ['Well. It is a fence', 'It is up. That is something'],
  bare: ['There is nothing to see yet. Show me when a post is up'],
  allup: ['Is that all of it? Tell me when you are happy with it', 'All up already? Have a last look, I will wait here'], before: ['Wonderful. The inspector still has to look it over'],
  chat: ['What does a fence like that cost?', 'I built one myself once. It fell over', 'Is this going to be loud?', 'You missed a spot. Only kidding', 'How deep are those holes?', 'My cousin does fences too', 'I give it ten years', 'Nice truck'], sorry: ['Oh! Sorry, I am in your way', 'Right, right. I will let you work'], bored: ['Well, I should get back'],
  fetch: ['On it', 'I will get it', 'Coming up'], loaded: ['It is in', 'Loaded. Drive it', 'There you go, it is in'], last: ['That was my last one. Call me for more', 'Last one is in. Shout when you want more'], here: ['Here you go', 'There you are', 'One of these?'],
  ...GANG_SAY,
  ball: ['My ball! It went in your hole', 'Can I have my ball back?'], thanks: ['Thank you!', 'Nice throw!'], buried: ['My ball is in there...'],
};
/** What the customer makes of quality q, 0..1. */
export const liked = (q) => (q >= 0.85 ? 1 : q >= 0.72 ? 0.65 : q >= 0.55 ? 0.3 : 0);
/** The tip in dollars. looks: what they made of it each time, walked: did somebody walk the line with them, seen: -1..1 what happened in front of them. */
export const tipOf = (money, looks, walked, seen) => { const a = looks.length ? looks.reduce((s, v) => s + v, 0) / looks.length : 0; return a <= 0 ? 0 : max(0, round(max(0, money) * clamp(FOLK.tip * a + (walked ? FOLK.walk : 0) + 0.02 * clamp(seen, -1, 1), 0, FOLK.most) / 5) * 5); };

export function makeFolks(X) {
  const { S, life, me, haul, hud, cam, scene, duo } = X, boss = !duo?.guest, A = life.state.people, T = life.state.T, st = me.state, R = stream(X.seed, 'folks');
  let fence = null, t = 0, tour = 0, looks = [], look = 0, walked = false, came = false, seen = 0, react = 0, paid = null, ends = false, given = false, luck = [1, 1], talk = null, talks = 0, next = 0, ball = null, balls = 0, ballAt = 0, handed = null, upSaid = false, heardIt = null, line = null, showT = 0, shown = 0, tryT = 0, n = 0, text = '', heard = null, bubT = 0;
  const tab = { ball: 0 }, B = () => X.build, full = () => X.level >= 1, rate = () => (full() ? 'full' : 'some');
  const players = () => [st, ...(duo?.mates || []).map((m) => m.state)].filter((s) => s && s.x !== undefined);
  /** The player nearest to a place, or, with q, the one q has to do with: the nearest, or whoever just did something (life/whom.js). saw: q turns to him for that long. */
  const nearest = (x, z, q = null) => whom(q || { x, z }, players()), saw = (q, s, left = WHOM.secs) => { if (q && s) q.did = { s, left }; }, seated = (s) => /^(truck|ride)$/.test(s.mode);
  const say = (p, k, secs = 3.6) => { if (/^(hello|way|gate|end|alone)$/.test(k) && p.cast !== 'ray' && (B().done || X.yard?.up)) return; /* it is all up: nobody shows him any more where it goes */ line = { id: p === 'T' ? 'T' : p.tag ? p.tag : p === A.customer ? 'C' : p === A.kid ? 'K' : p.id, t: R.pick((p.cast || p.home || !SAY[k] ? locals.words(p, k) : null) || (p.role === 'customer' && mood?.say[k]) || SAY[k] || [k]), n: ++n, secs }; }, who = (id) => (id === 'T' ? helper() : /^O/.test(id) ? out.at(id) : /^H\d/.test(id) ? gang.at(+id.slice(1)) : id === 'C' ? A.customer : id === 'K' ? A.kid : A.people.find((p) => p.id === id));
  const helper = () => { const o = X.help?.tidy?.person.obj; return o ? { x: o.position.x, z: o.position.z, y: o.position.y } : null; };
  const bring = makeBring(X, { say, ask: (v) => duo.ask('folk', v) });      // the helper brings the tool you need
  const gang = makeGang(X, { say, ask: (v) => duo.ask('folk', v) });      // the hired crew does real work
  const orders = makeOrders((n) => gang.tap(n));
  const roast = makeRoast(X.seed), jest = { arrive: false, more: false, luck: [1, 1, 1], later: 1e9, up: false, driver: null, at: null, atT: 0, shop: 0, shopT: 0 };
  const home = () => { const h = T.homeOf(S.customer); return h?.ok ? h : null; }, street = () => !S.customer.field && !S.customer.works && !S.customer.place, crowd = makeCrowd({ S, life: life.state, seed: X.seed }), tips = {}; let boss2 = null, mood = null;      // mood: Career's (play/moods.js), null in Quick Build      // Career: the next Project's customer is somebody else
  const customer = () => { const h = home(); if (!h || mood?.home === false) return null; if (h === T.customer) return A.customer; if (!boss2 || boss2.home0 !== h) { boss2 = A.hire('customer'); boss2.home0 = h; boss2.cast = h.lot.who || (h.lot.works ? 'foreman' : undefined); boss2.mode = 'inside'; boss2.hidden = true; } if (!A.people.includes(boss2)) A.people.push(boss2); return boss2; };

  /** Somebody goes through a list: { go: [x, z] } walk there, { do(p, dt, secs) } until it says true, { say }. Then home again. */
  function send(p, h, list, asked = false) {
    const back = p.role === 'customer' ? 'inside' : 'gone';
    const start = () => { p.free = false; p.path = null; p.linger = false; p.task = run; A.kit.set(p, 'task'); }; let i = 0, s = 0, off = false;
    const run = (q, dt, W) => {
      const k = list[i]; if (!k) { q.task = null; q.hips = 0; A.kit.goHome(q, h, back); return; } s += dt; q.lookAt = null; q.hips = 0; const go = () => { i++; s = 0; off = false; q.path = null; };
      if (k.stop?.()) { i = list.length; return; }
      if (k.go) { if (k.meet?.(q, dt)) { A.kit.walk(T, q, dt, 0); q.pose = q.v > 0.4 ? 'walk' : k.poseIn(q); return; } if (!off) { off = true; if (!A.kit.go(T, q, ...k.go, 'person')) { go(); return; } } const there = A.kit.stroll(q, dt, W, k.pace || 4.8, { stop: 1 }); q.pose = A.kit.gaitPose(q); if (there || s > 75) go(); return; }
      if (k.say) { say(q, k.say); go(); return; } A.kit.walk(T, q, dt, 0); q.pose = 'idle'; if (!k.do || k.do(q, dt, s)) go();
    };
    if (p.mode === 'inside' || p.mode === 'new') { if (A.kit.busy(h)) return false; A.kit.exit(p, h, start); return true; } if (p.fall || !(p.linger || /^(visit|watch)$/.test(p.mode) || (asked && p.mode === 'toDoor'))) return false; start(); return true;
  }
  const facing = (q, dt, x, z) => { A.kit.face(q, x, z, dt, 3); q.lookAt = { x, z }; };
  /** A place k feet along side s, off feet inside the line. */
  const at = (s, k, off) => [s.ax + s.ux * k + s.nx * off, s.az + s.uz * k + s.nz * off], openAt = (p) => { const q = T.nav.nearest(p[0], p[1], 7); return q && [q[0], q[1]]; };

  /** Inspector Ray holds up the red board, or is still looking: nobody has a word of praise for the fence until he has passed it. */
  const failing = () => /^(look|fail)$/.test(X.yard?.ray?.st || '');
  const locals = makeLocals({ S, life: life.state, seed: X.seed, send, openAt, nearest, say: (...a) => say(...a), quality: () => quality(), failing, quiet: () => quiet(), get co() { return X.co; }, get fence() { return fence; }, get done() { return B().done; } });
  const rival = makeRival({ S, life: life.state, seed: X.seed, world: X.world, nearest, boss, say: (...a) => say(...a), quiet: () => quiet(), get co() { return X.co; } }), rivalView = makeRivalView({ scene, life: life.state, rival });      // Picketly, the other company, at work in town
  const NOTYET = { progress: 0, done: false };      // he drives up once they have been told, not before (play/handover.js)
  const rayman = boss && X.career ? makeRayman({ S, life: life.state, nearest, players, truck: X.truck, say: (...a) => say(...a), quiet: () => quiet(), get fence() { return X.fence; }, get build() { return X.yard?.hand && !X.yard.hand.old && !X.yard.told && !X.build.done ? NOTYET : X.build; }, get yard() { return X.yard; } }) : null;      // Inspector Ray in person
  const hands = makeYardHands({ S, life: life.state, seed: X.seed, nearest, say: (...a) => say(...a), quiet: () => quiet(), get fence() { return X.fence; }, get spots() { return X.yard?.lay?.spots; } });      // the works yard: people about their work
  // ── The crew on a call of its own (Career, play/outplay.js) ──
  const out = makeOutMen({ S, life: life.state, world: X.world, nearest, players, boss, say: (...a) => say(...a), quiet: () => quiet(), truck: X.truck, get outs() { return X.outs; }, get co() { return X.co; } }), outView = makeOutView({ scene, y: X.y, out }), opt = life.state.opt; let ways = null;
  /** The cars of the town stop for their truck too: whoever else says what moves, theirs come on top. */
  opt.parked = () => { const L = out.stood(), tr = haul.trailer; if (tr && Math.abs(tr.state.speed || 0) < 0.6) L.push(...tr.parts.filter((o) => o.x !== undefined)); return L; };
  const alsoOurs = () => { if (opt.movers === ways) return; const was = opt.movers; ways = () => [...(was?.() || []), ...out.movers()]; opt.movers = ways; };
  // ── The big truck (play/roast.js) ──
  const rateNow = () => (!X.level ? 'calm' : rate()), quiet = () => !line || line.left <= 0, driver = (q = null) => { const K = X.truck?.state; return players().includes(jest.driver) ? jest.driver : q ? nearest(q.x, q.z, q).s : K ? nearest(K.x, K.z).s : st; };      // nobody has driven yet: whoever stands there
  /** Is there still one to come of this kind: 'arrive', 'more'? */
  const due = (k) => !jest[k] && roast.on(X.truckId) && jest.luck[k === 'arrive' ? 0 : 1] < ROAST[k][rateNow()] && quiet();
  const tease = (p, who, k) => { if (k) jest[k] = true; jest.at = p; jest.atT = ROAST.secs; say(p, roast.line(who), ROAST.secs); }, voice = (p) => (p === A.kid ? 'kid' : p.role !== 'customer' ? 'any' : S.customer.field ? 'farmer' : 'customer');
  /** They turn to whoever drives it, arm out. */
  const atDriver = (q, dt) => { const d = driver(q); facing(q, dt, d.x, d.z); const k = ROAST.secs - jest.atT; q.hips = k > 2.6 ? 1 : 0; q.pose = k > 0.4 && k < 2.6 ? 'point' : 'idle'; };
  /** On the way to say hello: first a word about the truck. */
  const aboutTruck = () => ({ do: (q, dt, s) => { if (s < dt * 1.5) { const d = driver(q); if (!due('arrive') || hypot(d.x - q.x, d.z - q.z) > 70) return true; tease(q, voice(q), 'arrive'); } atDriver(q, dt); return s > ROAST.secs - 0.6; } });
  /** Somebody walking by stops, says it and walks on. */
  function stopAndSay(p, k) { const { mode, path, i, goal } = p; p.path = null; A.kit.set(p, 'task'); let s = 0; p.task = (q, dt) => { s += dt; A.kit.walk(T, q, dt, 0); atDriver(q, dt); if (s > ROAST.secs) { q.task = null; q.hips = 0; A.kit.set(q, mode, { path, i, goal }); } }; tease(p, 'any', k); }
  /** Anybody close enough to whoever drives it, and with nothing better to do. */
  function passerBy(k) {
    const d = driver(), by = (p, r = ROAST.near) => !p.hidden && !p.fall && hypot(p.x - d.x, p.z - d.z) < r, c = customer(), L = A.people.filter((p) => p.role === 'walker' && p.mode === 'stroll' && !p.dog && T.onRoad(p.x, p.z) > 20 && by(p)).map((p) => () => stopAndSay(p, k));
    if (A.kid.mode === 'watch' && by(A.kid)) L.push(() => { saw(A.kid, d, ROAST.secs); tease(A.kid, 'kid', k); }); if (k === 'more' && c?.linger && by(c, 30)) L.push(() => tease(c, voice(c), k)); if (!L.length) return false; roast.R.pick(L)(); return true;
  }
  /** At the shop, while the truck is loaded: one of the yard crew comes out to have a look. */
  function shopTalk(dt) {
    if (!haul.load?.shop) { jest.shop = 0; return; } if (!jest.shop) { jest.shop = roast.R.next() < ROAST.shop[rateNow()] ? 1 : 3; jest.shopT = roast.R.range(4, 12); } if (jest.shop !== 1 || !roast.on(X.truckId) || (jest.shopT -= dt) > 0 || !quiet()) return; jest.shopT = 3;
    const lot = (S.sites || []).find((l) => l.shop), h = lot && T.homeOf(lot), t0 = X.truck?.state, d = driver(); if (!h || !t0 || A.kit.busy(h) || hypot(d.x - t0.x, d.z - t0.z) > 90) return; const k = hypot(h.foot[0] - t0.x, h.foot[1] - t0.z) || 1, g = openAt([t0.x + (h.foot[0] - t0.x) / k * 17, t0.z + (h.foot[1] - t0.z) / k * 17]); if (!g) return;
    const p = A.hire('crew'); p.mode = 'new'; jest.shop = 2; if (!send(p, h, [{ go: g, pace: 6 }, { do: (q, dt1, s) => { if (!q.told) { if (!quiet()) return s > 12; q.told = true; q.out = s + ROAST.secs; tease(q, 'crew'); } atDriver(q, dt1); return s > q.out; } }])) { p.gone = true; jest.shop = 3; }
  }
  /** Who drives the truck, and has he just climbed down from it at the Project? */
  function behindWheel() {
    const m = me.on === X.truck ? { state: st } : (duo?.mates || []).find((q) => q.machine && q.machine === X.truck); if (m) { jest.driver = m.state; jest.up = true; return; } if (!jest.up) return; jest.up = false;
    if (nearest(S.customer.x, S.customer.z).d < 170 && roast.R.next() < 0.5 && due('arrive')) passerBy('arrive');
  }

  // ── The customer ──
  /** Stands about for a bit before going in again: the time to show them something. */
  const linger = () => ({ do: (q, dt, s) => { const m = nearest(q.x, q.z, q), d = driver(q); if (due('arrive') && hypot(d.x - q.x, d.z - q.z) < 45) tease(q, voice(q), 'arrive');      /* at a farm the truck stands too far off for it at the hello */ q.linger = s < FOLK.linger && m.d < 70; q.hips = 1; if (jest.at === q && jest.atT > 0) atDriver(q, dt); else { q.pose = 'idle'; facing(q, dt, m.s.x, m.s.z); } return !q.linger; } });
  /** A long line, at the farm: the first stretch together, then an arm down the line and the rest in words. */
  function showLong(p, h, total) {
    const Z = fence.sides, f = h.foot, c = nearest(...f).s, end = (s, k) => at(s, k, 5), gap = (q) => hypot(q[0] - c.x, q[1] - c.z) + 0.5 * hypot(q[0] - f[0], q[1] - f[1]), back = gap(end(Z.at(-1), Z.at(-1).len - 3)) < gap(end(Z[0], 3)), W = back ? [...Z].reverse() : Z, s0 = W[0], along = (s, k) => (back ? s.len - k : k), feet = (v) => max(5, round(v / 5) * 5);
    let gate = null; { let d = 0; for (const s of W) { for (const k of s.runs) { const r = fence.runs[k]; if (r.gate) gate ??= { d: d + along(s, r.s0 + r.len / 2), first: s === s0 }; } d += s.len; } } const near = gate?.first && gate.d < 75, first = min(s0.len - 3, near ? gate.d : 45), A = openAt(end(s0, along(s0, 3))), Bq = openAt(end(s0, along(s0, first))); if (!A || !Bq) return false;
    const ux = back ? -s0.ux : s0.ux, uz = back ? -s0.uz : s0.uz, s1 = W[1], turn = s1 && ((back ? -1 : 1) * (-uz * s1.ux + ux * s1.uz) > 0 ? 'right' : 'left'), corner = at(s0, along(s0, s0.len), 0), rest = `${s1 ? `From here to the corner, ${feet(s0.len - first)} ft, then ${turn} for ${W.length > 2 ? 'the rest of it' : `another ${feet(s1.len)}`}` : `From here straight on, another ${feet(s0.len - first)} ft`}${gate && !near ? `. The gate goes ${feet(gate.d)} ft from the start` : ''}`;
    let came = 0; const pace = 6.6;
    return send(p, h, [{ go: A, pace }, aboutTruck(), { do: (q, dt, s) => { const m = nearest(q.x, q.z, q).s; if (s < dt * 1.5) say(q, 'hello', 4); facing(q, dt, m.x, m.z); q.pose = s < 2 ? 'wave' : 'idle'; return s > 2.6; } }, { go: Bq, pace: 5.4 },
      { do: (q, dt, s) => { const m = nearest(q.x, q.z, q); if (s < dt * 1.5 && near) say(q, 'gate', 3); facing(q, dt, m.s.x, m.s.z); if (m.d < 30 && s > (near ? 2.6 : 0.8)) { came = 1; return true; } return s > 9; } },
      { do: (q, dt, s) => { if (!came) return true; if (s < dt * 1.5) say(q, rest, 7); facing(q, dt, ...corner); q.lookAt = null; if (s > 0.7) q.pose = 'point'; return s > 6.5; } },
      { do: (q, dt, s) => { if (s < dt * 1.5) { walked = !!came; say(q, came ? 'end' : 'alone', 4); if (came) emit('perfect', { x: q.x, z: q.z }); } const m = nearest(q.x, q.z, q).s; facing(q, dt, m.x, m.z); return s > 2.6; } }, linger()]);
  }
  function showLine(p, h) {
    const total = fence.sides.reduce((a, s) => a + s.len, 0); if (total > FOLK.long && !fence.closed) return showLong(p, h, total);
    const P = []; fence.sides.forEach((s, i) => { if (!i) P.push([at(s, 3, 5), null]); for (const k of s.runs) { const r = fence.runs[k]; if (r.gate) P.push([at(s, r.s0 + r.len / 2, 5.5), 'gate']); } if (!(i % 3 && i < fence.sides.length - 1 && s.len < 13 && s.posts.some((k) => fence.posts[k].bend))) P.push([at(s, s.len - 4, 5), null]); });      // a curve in short pieces: not a stop at every one
    const f = h.foot, d = (q) => hypot(q[0][0] - f[0], q[0][1] - f[1]); if (d(P[0]) > d(P.at(-1))) P.reverse(); const c = nearest(...f).s, L = [], by = openAt([c.x + (f[0] - c.x) * 0.25, c.z + (f[1] - c.z) * 0.25]); let alone = 0, came = 0; const pace = clamp(total / 30, 4.8, 6.4);      // the longer the line, the brisker
    const stop = () => alone > 1;
    if (by) L.push({ go: by, pace }); L.push(aboutTruck(), { do: (q, dt, s) => { const m = nearest(q.x, q.z, q).s; if (s < dt * 1.5) say(q, 'hello', 5); facing(q, dt, m.x, m.z); q.pose = s < 2 ? 'wave' : 'idle'; return s > 3; } });
    P.forEach(([p0, k], i) => { const g = openAt(p0); if (!g) return; L.push({ go: g, stop, pace }, { stop, do: (q, dt, s) => { const m = nearest(q.x, q.z, q), near = m.d < 30; if (s < dt * 1.5 && (k || i % 2)) say(q, k || 'way', 2.6); facing(q, dt, ...(near && s > 1.2 ? [m.s.x, m.s.z] : p0)); if (near && s > 1.6) { came++; alone = 0; return true; } if (s > 9) { alone++; return true; } return false; } }); });
    L.push({ do: (q, dt, s) => { if (s < dt * 1.5) { walked = came >= max(2, (L.length - 1) / 4) && alone < 2; say(q, walked ? 'end' : 'alone', 4); if (walked) emit('perfect', { x: q.x, z: q.z }); } const m = nearest(q.x, q.z, q).s; facing(q, dt, m.x, m.z); return s > 2.6; } }, linger());
    for (const k of L) if (k.stop) k.stop = () => stop() && (say(p, 'alone', 4), true); return send(p, h, L);
  }
  /** How good what stands is, 0..1. What is not built yet does not count against it. */
  const quality = () => { const L = [...fence.posts.filter((p) => p.state === 'set').map((p) => p.q), ...fence.bays.map((b) => max(b.q || 0, b.kept || 0)).filter((q) => q > 0)].filter((q) => q >= 0); return L.length ? L.reduce((a, q) => a + q, 0) / L.length : B().hits ? B().sumQ / B().hits : 0; };
  function takeALook(p, h, by = null) {
    const up = fence.posts.filter((q) => q.state === 'set'), w = by || nearest(p.x, p.z).s, q0 = up.length ? up.reduce((a, q) => (hypot(q.x - w.x, q.z - w.z) < hypot(a.x - w.x, a.z - w.z) ? q : a)) : null; if (!q0) return false; const s = fence.sides.find((k) => k.posts.includes(q0.id)), k = clamp((q0.x - s.ax) * s.ux + (q0.z - s.az) * s.uz, 2, s.len - 2), g = openAt(at(s, k, 7)); if (!g) return false;
    return send(p, h, [{ go: g, pace: 6 }, { do: (q, dt, sec) => { facing(q, dt, q0.x, q0.z); q.hips = 1; if (sec > (by ? 1.2 : 2.4) && !q.saw) { q.saw = 1; const v = liked(quality()); if (failing()) { say(q, 'ray', 5); return false; } if (!by || !shown++) looks.push(v); saw(q, by, 9); say(q, v >= 1 ? 'good' : v > 0 ? 'fair' : 'poor', 5); } if (sec > 6) { q.saw = 0; return true; } return false; } }, linger()], !!by);
  }
  /** The customer, when they are out and have time to be shown something. */
  const idle = () => { const p = customer(); return p && !p.hidden && !p.fall && !B().done && !X.yard?.up && t > showT && (p.linger || /^(visit|watch|toDoor)$/.test(p.mode)) ? p : null; };
  /** Come and look at this: the post nearest to whoever asks. The first time counts for the tip, after that it is only what they say. */
  function show(by) { const p = idle(), h = home(); if (!p || !h) return; showT = t + FOLK.again; if (!fence.posts.some((q) => q.state === 'set')) say(p, 'bare', 4); else takeALook(p, h, by); }
  /** Something went very well or very badly, and the customer is standing right there. */
  function graded(step, x, z, by = null) { const p = customer(); if (!p || p.hidden || react > 0 || (step !== 4 && step > 1) || hypot(p.x - x, p.z - z) > 40 || paid !== null || (step === 4 && failing())) return; react = 11; const N = nearest(x, z); saw(p, by || (N.d < 25 ? N.s : null)); seen = clamp(seen + (step === 4 ? 0.25 : -0.35), -1, 1); say(p, step === 4 ? 'nice' : 'ouch', 2.6); }

  // ── The neighbour who comes to talk ──
  /** On the line, near where somebody is at work, where something is still to be done. */
  function spotOnLine() { const m = players()[R.int(0, players().length - 1)], C = []; for (const s of fence.sides) for (const i of s.posts) { const p = fence.posts[i]; if (p.state === 'set' && !fence.runs.some((r) => r.posts?.includes(i) && !r.gate && r.mesh?.state !== 'tight')) continue; const d = hypot(p.x - m.x, p.z - m.z); if (d > 6 && d < 45) C.push([d, p]); } C.sort((a, b) => a[0] - b[0]); for (const [, p] of C) { const q = T.nav.nearest(p.x, p.z, 2.6); if (q) return [q[0], q[1]]; } return null; }
  function visitor() {
    const c = home() || { u: S.customer.u, lot: S.customer }, H = T.homes.filter((h) => h !== c && h.ok && !h.lot.field && !A.kit.busy(h) && hypot(h.foot[0] - S.customer.x, h.foot[1] - S.customer.z) < 330).sort((a, b) => hypot(a.foot[0] - S.customer.x, a.foot[1] - S.customer.z) - hypot(b.foot[0] - S.customer.x, b.foot[1] - S.customer.z)), h = locals.near(S.customer.x, S.customer.z) || H[R.int(0, min(3, H.length) - 1)], g = spotOnLine(); if (!h || !g) return false;
    const p = locals.dress(A.hire('walker'), h); p.mode = 'new'; let far = 0; const V = { p, on: false, asked: false }; if (!send(p, h, [{ go: g }, { do: (q, dt, s) => { V.on = true; const m = nearest(q.x, q.z, q); facing(q, dt, m.s.x, m.s.z); q.pose = s % 8 < 1.6 ? 'wave' : 'idle'; if (s < dt * 1.5 && due('more')) tease(q, 'any', 'more'); else if (s < dt * 1.5 || s % 8 < dt) say(q, 'chat', 4.6); far = m.d > 60 ? far + dt : 0; if (V.asked) { say(q, 'sorry', 3); return true; } if (s > FOLK.stay || far > 12) { say(q, 'bored', 3); return true; } return false; } }, { do: () => { V.on = false; talk = null; return true; } }])) { p.gone = true; return false; } talk = V; return true;
  }
  /** Is somebody standing on this bit of the line? For duo/work.js: { name } or null. */
  const inWay = (x, z, task) => {
    const p = standing(); if (p && hypot(p.x - x, p.z - z) < FOLK.room) return { name: 'neighbour', folk: true, x: p.x, z: p.z, say: 'Ask the neighbour to move. They are on the fence line' };
    const H = S.customer.field && life.state.herd; if (!H) return null; const r = task?.run, sd = r?.mesh ? fence.sides[r.side] : null;      // wire: a cow anywhere along that stretch. Anything else: one right here
    for (const c of H.cows) { if (!c.out) continue; const k = sd ? clamp((c.x - sd.ax) * sd.ux + (c.z - sd.az) * sd.uz, r.s0, r.s0 + r.len) : 0; if ((sd ? hypot(sd.ax + sd.ux * k - c.x, sd.az + sd.uz * k - c.z) : hypot(c.x - x, c.z - z)) < FOLK.cow) return { name: 'cow', folk: true, x: c.x, z: c.z, say: 'Walk the cow off the fence line first' }; } return null;
  };
  const standing = () => (boss ? (talk?.on ? talk.p : null) : heard?.t ? who(heard.t) || null : null);

  // ── The ball ──
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshLambertMaterial({ color: '#e8452f' })); orb.castShadow = true; orb.visible = false; scene.add(orb);
  const holeOf = (o) => fence.posts[o.p], still = (p) => p?.state === 'hole' && !(p.fill > 0.02), fly = (o, ax, az, ay, bx, bz, by) => Object.assign(o, { ax, az, ay, bx, bz, by, t: 0, f: 1.3 + hypot(bx - ax, bz - az) / 90 });
  function throwIn() {
    const k = A.kid; if (k.hidden || k.fall) return false; const L = fence.posts.filter((p) => still(p) && p.hole?.open !== false && nearest(p.x, p.z).d > 9 && nearest(p.x, p.z).d < 90 && hypot(p.x - k.x, p.z - k.z) < 260); if (!L.length) return false; const p = R.pick(L);
    ball = fly({ p: p.id, s: 'in', n: ++n }, k.x, k.z, 4, p.x, p.z, -0.25); say(k, 'ball', 5); k.path = null; A.kit.set(k, 'watch', { hold: 45 }); balls++; return true;
  }
  /** Back to the kid, from the hands of whoever stands at s. */
  function throwBack(s) { if (ball?.s !== 'lie') return false; const k = A.kid; ball = fly({ p: ball.p, s: 'back', n: ++n }, s.x, s.z, 4.5, k.x, k.z, 3); if (boss) { saw(k, s); say(k, 'thanks', 3); } return true; }
  const pay = (v, say0) => { B().money += v; emit('money', { amount: v, x: st.x, y: 4, z: st.z }); hud.say(say0, 3); };
  const DO = {
    show() { if (boss) show(st); else { duo.ask('folk', { show: 1 }); if (heard) heard.c = 0; } },
    cow(i) { const H = life.state.herd; if (boss) H?.shoo(H.cows[i], 'you'); else duo.ask('folk', { cow: i }); emit('moo', { x: H.cows[i].x, z: H.cows[i].z }); },
    ask() { const p = standing(); if (!p) return; if (boss) { talk.asked = true; saw(p, st); } else duo.ask('folk', { ask: 1 }); },
    ball() { if (ball?.s !== 'lie') return; if (boss) throwBack(st); else { duo.ask('folk', { ball: 1 }); ball.s = 'gone'; } tab.ball += FOLK.ball; pay(FOLK.ball, `You threw the ball back. $${FOLK.ball} from the kid's folks`); },
  };
  const dist = (x, z) => hypot(x - st.x, z - st.z);

  function reset() { fence = X.fence; mood = X.mood || null; A.customer.away = mood?.home === false && home() === T.customer; t = 0; tour = 0; looks = []; look = 0; walked = false; came = false; seen = 0; react = 0; showT = 0; shown = 0; paid = null; ends = false; given = false; { const D = stream(X.seed, `folks/${S.customer.key}`); luck = [D.next(), D.next()]; Object.assign(jest, { arrive: false, more: false, luck: [D.next(), D.next()], later: D.range(...ROAST.later), at: null, atT: 0 }); } ball = null; balls = 0; tab.ball = 0; next = ballAt = 0; if (talk) talk.asked = true; talks = 0; line = null; }
  function host(dt) {
    const b = B(), P = b.progress || 0, h = home(), p = customer(); react = max(0, react - dt); if (X.yard?.told && !b.done && heardIt !== X.yard) { heardIt = X.yard; if (X.yard.ray && isOut(p)) say(p, 'before', 5); } if (haul.drive?.on || (!t && players().every(seated))) return; if (!t && nearest(S.customer.x, S.customer.z).d > (S.customer.field ? 420 : 170)) return; t += dt;
    if (b.done) { if (!ends) { ends = true; F.settle(B().money + (duo?.earned || 0)); if (paid && !given && !duo) /* with two it is shared out on the finished card (duo/game.js), in Career too */ pay(paid, `The customer adds a $${paid} tip`); given = true; if (p && !p.hidden && p.mode !== 'exit' && p.mode !== 'enter') say(p, paid > 0 ? 'tip' : 'none', 6); else look = 9; } else if (look === 9 && p && !p.hidden && p.mode === 'watch') { look = 10; say(p, paid > 0 ? 'tip' : 'none', 6); } return; }
    if (p && h && (tryT -= dt) <= 0) { tryT = 0.5; if (X.yard?.up && X.yard.hand && !X.yard.told) { meet(p, h); return; }
      if (!tour && t > 1.5) { if (P > 0.1) tour = 1; else if (showLine(p, h)) { tour = 1; came = true; } }
      else { const at1 = mood?.looks || FOLK.looks; if (look < at1.length && P >= at1[look] && !failing() && takeALook(p, h)) look++; }
    }
    if (t > jest.later && P < 0.95) { jest.later = t + 2; if (due('more')) passerBy('more'); }
    if (!X.level || !street()) return;
    if (!next && P > 0.03) { next = t + R.range(...FOLK.first); ballAt = t + R.range(40, 110); }
    if (next && t > next && !talk && P < 0.9) { if (talks >= FOLK.times[rate()] || luck[0] >= FOLK.odds[rate()]) next = 1e9; else if (visitor()) { talks++; next = t + R.range(...FOLK.gap[rate()]); } else next = t + 9; }
    if (ballAt && t > ballAt && !ball && P < 0.9) { if (balls >= FOLK.balls[rate()] || luck[1] >= FOLK.thrown[rate()]) ballAt = 1e9; else ballAt = t + (throwIn() ? R.range(110, 220) : 5); }
  }
  const F = {
    tab, bring, gang, tips, locals, rival, rayman, out, /** Whoever is out on a call, drawn: for the tools in their hands. */ get outCrew() { return outView.crew; }, outView, get luck() { return luck; }, get tip() { return paid || 0; }, get walked() { return walked; }, /** They came out to walk the line, and nobody came along or showed them anything. */ get ignored() { return came && !walked && !shown; }, get looks() { return looks; }, get ball() { return ball; }, get talk() { return talk; }, crowd, hands, jest, inWay, standing,
    /** For a check: bring one of them on now. */ now: (k) => (k === 'talk' ? visitor() : k === 'ball' ? throwIn() : 0),
    step(dt, input) {
      if (X.fence !== fence) reset(); atTheEnd(); for (const p of A.people) if (p.did && (p.did.left -= dt) <= 0) p.did = null; B().folk = inWay; if (boss) { crowd.step(life.state.opt.time); hands.step(dt, life.state.opt.time); jest.atT -= dt; behindWheel(); shopTalk(dt); host(dt); locals.step(dt); rayman?.step(dt); } else listen(dt); rival.step(dt); if (X.outs) { alsoOurs(); if (!boss) out.hear(duo.now.ot); out.step(dt); } bring.wish(input); bring.step(dt); gang.pointed(X.pick?.now?.key, input); gang.step(dt);
      if (ball) { ball.t += dt; if (ball.t > ball.f) { if (ball.s === 'in') { ball.s = 'lie'; emit('postDrop', { x: ball.bx, y: 0, z: ball.bz, q: 0.3, far: 1 }); if (dist(ball.bx, ball.bz) < 120) hud.say("The kid's ball is in one of your holes. Get it out before the concrete goes in", 5); } else if (ball.s === 'back') ball = null; } if (boss && ball?.s === 'lie' && !still(holeOf(ball))) { ball = null; say(A.kid, 'buried', 5); pay(-FOLK.buried, `The ball is in there for good. $${FOLK.buried} for a new one`); } }
      if (input?.use?.pressed && E.on && !E.point && String(E.key).startsWith('folk:')) { input.use.pressed = false; F.choices().find((c) => c.key === E.key)?.do(); }
    },
    /** What there is to do about them from here. do(): it is done (play/grabs.js). */
    choices() {
      const L = [], p = standing(); if (p && dist(p.x, p.z) < 11) L.push({ key: 'folk:ask', x: p.x, z: p.z, y: 7, r: 2, w: -2, say: 'Ask them to move', do: DO.ask });
      if (ball?.s === 'lie' && dist(ball.bx, ball.bz) < 8) L.push({ key: 'folk:ball', x: ball.bx, z: ball.bz, y: 2.6, r: 1, w: -2, say: 'Throw it back', do: DO.ball }); L.push(...tellings()); if (!E.point) return L;
      if (S.customer.field) (life.state.herd?.cows || []).forEach((c, i) => { if (c.out && dist(c.x, c.z) < 14) L.push({ key: `folk:cow${i}`, x: c.x, z: c.z, y: 5, round: 8, ring: 4.2, last: true, stops: (o) => inWay(o.pt.x, o.pt.z, o.q)?.name === 'cow', say: 'Walk her off', do: () => DO.cow(i) }); });      // she keeps her distance, so from a bit further away
      const c = boss ? idle() : heard?.c ? who(heard.c) : null; if (c && !X.yard?.up && dist(c.x, c.z) < 9) L.push({ key: 'folk:show', x: c.x, z: c.z, y: 4, last: true, say: 'Show the work', do: DO.show });
      const m = helper(), id = m && dist(m.x, m.z) < 9 && bring.offer(); if (id) L.push({ key: 'folk:bring', x: m.x, z: m.z, y: 4, last: true, say: `Bring me ${X.kit.nameOf(id)}`, do: () => bring.ask() }); else if (m && dist(m.x, m.z) < 9 && bring.post()) L.push({ key: 'folk:bring', x: m.x, z: m.z, y: 4, last: true, say: 'Bring posts to the pounder', do: () => bring.ask() }); L.push(...gang.choices()); return L;
    },
    /** The fence is done: what the customer adds. Shared out evenly among the players (duo/game.js); alone it is all his. Asked twice, paid once. */
    settle(all = B().money) {
      if (paid !== null) return paid; looks.push(liked(quality())); paid = customer() || S.customer.shop || S.customer.works ? round(tipOf(all, looks, walked, seen) * (mood?.tip ?? 1) / 5) * 5 : 0; tips[S.customer.key] = paid; return paid;
    },
    rows: () => [['Tip from the customer', paid && !duo && !X.career ? `$${paid}` : 0], ['Ball thrown back', tab.ball ? `$${tab.ball}` : 0]],
    /** i: his number, id: his letter on the line. */
    act(v, i = 1, id = 'g') { if (!boss) return; const him = (duo?.mates || []).find((m) => m.n === i); if (v?.ask && talk?.on) { talk.asked = true; saw(talk.p, him?.state); } if (v?.call) bring.call(v.call, id); if (v?.man !== undefined) gang.order(v.man, v.o); if (v?.hear !== undefined) gang.hear(v.hear, him?.state); if (v?.show) show(him?.state || st); if (v?.told && X.yard?.tellDone?.()) saw(customer(), him?.state); if (v?.cow !== undefined) { const H = life.state.herd, c = H?.cows[v.cow]; if (c) H.shoo(c, him?.local || 'pal'); } if (v?.ball) throwBack(him?.state || st); if (v?.g !== undefined) graded(v.g, v.x, v.z, him?.state); },
    pack() { const h = bring.pack(), g = gang.pack(), o = { ...(h.length ? { h } : null), ...(g.length ? { g } : null), l: line && [line.id, line.t, line.n, line.secs], t: talk?.on ? talk.p.id : 0, ...(X.yard?.up ? { d: ((p) => (!isOut(p) ? 0 : p === A.customer ? 'C' : p.id))(customer()) } : null), c: ((p) => (!p ? 0 : p === A.customer ? 'C' : p.id))(idle()), b: ball && [ball.n, ball.p, ball.s, ...[ball.ax, ball.az, ball.ay, ball.bx, ball.bz, ball.by].map((q) => round(q * 10) / 10)] }; return { pf: JSON.stringify(o), ot: X.outs ? out.pack() : 0 }; },
    draw(dt) {
      rivalView.draw(cam); outView.draw(dt, cam);
      { const m = gang.menu; orders.show(m, !!m?.touch); }
      orb.visible = !!ball && ball.s !== 'gone'; if (orb.visible) { const k = min(1, ball.t / ball.f), g = (x, z) => X.y(x, z); orb.position.set(ball.ax + (ball.bx - ball.ax) * k, g(ball.ax, ball.az) * (1 - k) + g(ball.bx, ball.bz) * k + ball.ay * (1 - k) + ball.by * k + sin(PI * k) * 13, ball.az + (ball.bz - ball.az) * k); if (k < 1) orb.rotation.x += dt * 9; }
      if (line && line.n !== bubT) { bubT = line.n; tag.textContent = line.t; line.left = line.secs; } const p = line && line.left > 0 ? who(line.id) : null; if (line) line.left -= dt; const show = p && !p.hidden && lift(v3.set(p.x, (p.y || 0) + (p.role === 'kid' ? 5.9 : 7.4), p.z)).distanceTo(cam.position) < 150 && v3.project(cam).z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
      tag.style.opacity = show ? 1 : 0; if (show) tag.style.transform = `translate(${round((v3.x + 1) / 2 * innerWidth)}px,${round((1 - v3.y) / 2 * innerHeight)}px) translate(-50%,-100%)`;
    },
  };
  /** Not the host: what the host said last. */
  function listen() {
    const s = duo.now.pf; if (!s || s === text) return; text = s; heard = JSON.parse(s); bring.unpack(heard.h); gang.unpack(heard.g); const l = heard.l, b = heard.b; if (l && l[2] !== line?.n) line = { id: l[0], t: l[1], n: l[2], secs: l[3] };
    if (!b) ball = ball?.s === 'back' ? ball : null; else if (b[0] !== ball?.n) { ball = fly({ n: b[0], p: b[1], s: b[2] }, b[3], b[4], b[5], b[6], b[7], b[8]); if (b[2] === 'lie') ball.t = 99; } else if (ball.s !== 'gone' || b[2] === 'back') ball.s = b[2];
  }
  const v3 = new THREE.Vector3(), tag = document.createElement('div'); tag.className = 'folk'; tag.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none;z-index:3;transition:opacity .2s;max-width:260px;padding:7px 12px;border-radius:12px;background:rgba(251,247,236,.95);color:#23303a;font-weight:600;font-size:15px;line-height:1.25;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.25)'; (document.getElementById('view') || document.body).append(tag);      // in #view, with the picture: the boards, the plate and the close-up lie over what somebody says
  let gAt = -9; on('grade', (d) => { if (d.far || (d.step !== 4 && d.step > 1)) return; const x = d.x ?? st.x, z = d.z ?? st.z; if (boss) graded(d.step, x, z); else if (performance.now() / 1000 - gAt > 4) { gAt = performance.now() / 1000; duo.ask('folk', { g: d.step, x: round(x), z: round(z) }); } });

  // ── The end: telling them (play/handover.js) ──
  /** Out of the house and on their feet. */
  function isOut(p) { return !!p && !p.hidden && !p.fall && !/^(inside|new|exit|enter)$/.test(p.mode); }
  /** Who it is for, in his words. */
  function whose() { const C = S.customer; return C.field ? 'farmer' : C.works ? 'foreman' : C.place ? 'caretaker' : 'homeowner'; }
  /** The one he can tell, when they are out: the host knows, the others are told (pack). */
  function outside() { const p = boss ? customer() : heard?.d ? who(heard.d) : null; return boss ? (isOut(p) ? p : null) : p && !p.hidden && !p.fall ? p : null; }
  /** In front of the door, where he can always walk to. */
  function doorstep() { const h = T.homeOf(S.customer), C = S.customer, q = h?.foot || [C.x, C.z]; return { x: q[0], z: q[1] }; }
  /** They come out and wait a few feet from the door until somebody tells them. */
  function meet(p, h) {
    if (p.waits === X.yard && p.mode === 'task') return; const k = hypot(h.foot[0] - h.door[0], h.foot[1] - h.door[1]) || 1, ux = (h.foot[0] - h.door[0]) / k, uz = (h.foot[1] - h.door[1]) / k, g = openAt([h.foot[0] + ux * 6, h.foot[1] + uz * 6]) || h.foot, Y = X.yard; let off = 0, after = 0, said = false;
    const gone = () => { p.waits = null; return true; };
    if (send(p, h, [{ go: g, pace: 5.4 }, { do: (q, dt, s) => {
      const m = nearest(q.x, q.z, q), n = m.d < 110; facing(q, dt, ...(n ? [m.s.x, m.s.z] : [q.x + ux * 20, q.z + uz * 20])); if (X.yard !== Y) return gone();
      if (!said && n && !Y.told) { said = true; say(q, 'allup', 5); } if (B().done) { q.hips = 0; q.pose = after < 2.4 ? 'wave' : 'idle'; return (after += dt) > 9 && gone(); }
      off = Y.up ? 0 : off + dt; q.hips = 1; q.pose = m.d < 60 && s % 11 < 1.8 ? 'wave' : 'idle'; return off > 25 && gone();
    } }], true)) p.waits = Y;
  }
  /** What there is to press: at the one who waits, and at the door. */
  function tellings() {
    const H = X.yard?.hand, L = []; if (!H?.open) return L; const p = outside(), d = doorstep(), none = mood?.home === false, go = () => { if (X.yard.tellDone()) { if (boss) saw(p, st); if (none) hud.say('You left a note on the door', 4); } };
    if (p && dist(p.x, p.z) < 9) L.push({ key: 'folk:told', x: p.x, z: p.z, y: 5, r: 2, w: -1, last: true, say: `Tell the ${whose()} you're done`, do: go });
    if (dist(d.x, d.z) < 9) L.push({ key: 'folk:door', x: d.x, z: d.z, y: 4, r: 2, w: -1, last: true, say: none ? 'Leave a note: you are done' : 'Tell them you\'re done', do: go }); return L;
  }
  /** Every page: where the arrow of that line points, and a word the moment the last piece is in. */
  function atTheEnd() {
    const Y = X.yard, H = Y?.hand; if (!H) return; if (handed !== Y) { handed = Y; upSaid = false;
      H.where = () => { const p = outside(), d = doorstep(), C = S.customer; return p && hypot(p.x - d.x, p.z - d.z) < 60 ? { x: p.x, y: 7.5, z: p.z, say: whose()[0].toUpperCase() + whose().slice(1) } : { x: d.x, y: 5, z: d.z, say: C.works ? 'Office door' : C.place ? 'Door' : 'Front door' }; };
      H.words = () => { const w = mood?.home === false ? 'Nobody is home: leave a note at the front door that you\'re done' : `Tell the ${whose()} you're done`; return st.carry === 'barrow' ? `Put the wheelbarrow down first. ${w}` : w; };      // with a wheelbarrow in his hands there is nothing to press at the door (play/grabs.js)
      H.hold = (s) => !!rayman && (s < 1 || (!!rayman.car && !rayman.there)); }
    if (H.open && !upSaid && !haul.drive?.on) { upSaid = true; hud.say('That is all of it. Look it over, fix what you like, and tell them when you\'re done', 6); }
  }
  return F;
}

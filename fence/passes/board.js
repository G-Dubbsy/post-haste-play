// fence/passes/board.js — wood fence: nail the boards on, along the run, in a rhythm. No three.js.
//
// You walk the run by yourself with the nailer. A ring comes up on every board: tap ACT as the gun reaches it. On the beat
// the board goes on tight (or at its picket gap) and straight; early and it crowds the last one and sits crooked; late and it
// leaves a gap and leans the other way. Meanwhile the board tops wander off the string line: W / S keep them on it.
// Since 2026-12-26 (fence/vary.js): no ring on every board. Hold ACT and walk: the boards go on one after another, and with each one the gun creeps further off its mark.
// Let go for a moment and it settles. In the groove it creeps much slower. With ?vary=0 it is a tap a board.
// What you did stays in the fence: b.wb holds [gap in inches (+ wider, - crowded), lean in degrees, top in inches (+ high)] for
// each board of the bay, 99 where none is on yet. b.pan = 1 once a board is on (it is a wall then); b.q when the bay is full.
// Two players can each take part of the same run (from, to: bays, in run order).
// Since round 30, for a player on his own feet (handy() in fence/now/grammar.js): onHisFeet(), at the end of this file. Everybody else gets what stands above it, unchanged.
import { clamp, lane, brake, wob, stride, tapped, handOn, shaky } from './common.js';
import { beatQ, beatBands, fallBands, note, row, tighten } from '../grade.js';
import { standOn } from '../route.js';
import { boardsIn } from '../wood.js'; import { VARY, how as how1, count, isShort } from '../vary.js';
import { GRADES, PERFECT, LETGO } from '../grade.js'; import { handy, bandsOf, quickOf, toward, gradeAt, logPress, bestSide } from '../now/grammar.js'; import { BOARD, SIGN, GRAB, LANE as WALK } from '../now/dials.js'; import { toolOf } from '../now/tool.js';

const LANE = 2.1, HAND = 1.0, EMPTY = 99;
/** How good one board is from what it left behind. */
export const boardQ = (dx, dy, w = 0.2, spot = 1) => 0.62 * beatQ(dx / 12, w, spot) + 0.38 * clamp(1 - Math.max(0, Math.abs(dy) - 0.35) / 1.6);
/** Is every board of this bay on? */
export const bayFull = (b) => !!b.wb?.length && b.wb.every((v, i) => i % 3 || v !== EMPTY);
/** The bay's quality from its boards and its stringers. */
export function bayQ(b) { let a = 0, n = 0; for (let i = 0; i < b.wb.length; i += 3) { a += boardQ(b.wb[i], b.wb[i + 2]); n++; } return clamp(0.35 * (b.wsq ?? 0.7) + 0.65 * (n ? a / n : 0)); }

export function makeBoard(ctx, run, rev = false, { from = 0, to = run.bays.length } = {}) {
  const foot = !!ctx.foot?.(), f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), ids = run.bays.slice(from, to);
  // the beats: every board of the bays in hand, in the order you walk to them
  const beats = []; let pitch = 0;
  run.bays.forEach((id, j) => {
    if (j < from || j >= to) return; const b = f.bays[id], list = boardsIn(f.spec, b.len); if (!b.wb?.length || b.wb.length !== list.length * 3) b.wb = list.flatMap(() => [EMPTY, 0, 0]);
    list.forEach((o, k) => { const s = run.at[j] + o.s; beats.push({ b, k, s: rev ? run.len - s : s, layer: o.layer, n: list.length }); }); pitch += b.len / list.length;
  });
  beats.sort((a, c) => a.s - c.s); pitch = ids.length ? pitch / ids.length : 0.45;
  const W = Math.min(0.2, pitch * 0.42), base = 36 / Math.max(1, beats.length / Math.max(1, ids.length));      // about $36 a bay, however many boards it takes
  let i0 = beats.findIndex((o) => o.b.wb[o.k * 3] === EMPTY); if (i0 < 0) i0 = beats.length;
  const P = { kind: 'board', wood: true, phase: 'nail', run, side, progress: i0 / Math.max(1, beats.length), done: i0 >= beats.length, hand: -2, beats, i: i0, beat: beats[i0] || null, count: beats.length, t: 0, slow: 0, top: 0, lift: 0, w: W, pitch, from, to };
  let spot = 1; const D = VARY.board, G = { d: 0, sgn: 1, fire: 0, n: 0, worst: 1, on: false }; P.gun = G; const seed = run.id * 17 + from * 5 + 3, from0 = beats[Math.min(i0, beats.length - 1)]?.s ?? 0;
  P.enter = (st) => { standOn(f, L, st, LANE); return L.at(clamp(from0 - HAND, -HAND, L.len - 0.6), L.st * LANE); };
  const finish = () => { P.done = true; P.progress = 1; P.beat = null; if (run.bays.every((id) => bayFull(f.bays[id]))) { run.wood.bd = true; run.panel.fin = true; } };
  if (P.done) finish();

  const land = (o, err, how, say = null) => {      // say: { q, quiet } from onHisFeet(): what it is worth, if that is known, and whether a word goes with it
    const b = o.b, at = o.k * 3, dx = clamp(err * 12, -1.6, 2.2), lean = clamp(err * 12 * 2.4, -7, 7) * (how === 'late' ? 1 : 1), dy = clamp(P.top, -3, 3), q = say?.q !== undefined ? say.q : how === 'hit' ? boardQ(dx, dy, W, spot) : how === 'late' ? 0.12 : 0.2;
    b.wb[at] = Math.round(dx * 100) / 100; b.wb[at + 1] = Math.round(lean * 10) / 10; b.wb[at + 2] = Math.round(dy * 100) / 100; b.wb = b.wb.slice(); b.bn = Array.from({ length: o.n }, (_, i) => (i === o.k ? Math.round(q * 100) / 100 : b.bn?.[i] ?? 1));      // a new list, so the link sees the change
    b.pan = 1; run.panel.any = true; P.i++; P.beat = beats[P.i] || null; P.progress = P.i / beats.length;
    const [x, z] = L.at(o.s); ctx.hit(q, base, { x, y: f.spec.height + 0.8, z }, say ? say.quiet : how === 'late' && 'late'); ctx.emit(ctx.has?.('nailer') === false ? 'knockNail' : 'nail', { x, y: f.spec.height * 0.6, z, q, board: true }); ctx.kick(q > 0.6 ? 0.05 : 0.18);
    if (bayFull(b)) { b.q = bayQ(b); b.rail = b.mesh = 1; ctx.emit('railJoin', { x, y: f.spec.height * 0.5, z, q: b.q, wood: true }); }
    if (!P.beat) finish(); return q;
  };
  if (handy(ctx, run)) return onHisFeet(ctx, run, { f, L, P, beats, W, land, finish, from, to, rev, seed });
  /** The end of one long press: that is one go, as good as its worst board. */
  const letUp = () => { if (G.on && G.n) count(ctx, 'board', G.worst); G.on = false; G.n = 0; G.worst = 1; };

  P.update = (dt, { input, player }) => {
    if (P.done) return;
    P.t += dt; P.slow = Math.max(0, P.slow - dt);
    const s = L.along(player); if (!foot) P.hand = s + HAND;
    player.mode = 'walk'; player.pose = 'tie'; player.carry = ctx.has?.('nailer') === false ? 'hammer' : 'nailer';
    // the tops wander; W / S hold them on the string
    const my = foot ? 0 : input.my || 0; if (foot) P.top = 0; else { P.lift += my * dt * 5.5; P.top = wob(seed, P.t * 0.5) * (1.4 + 1.6 * f.hard) + Math.sin(P.t * 0.37 + seed) * 0.6 + P.lift; P.lift = clamp(P.lift, -6, 6); }
    if (!G.on) P.how = how1(ctx, 'board'); const run1 = P.how !== 'old', pace = ctx.pace?.('board') ?? 1, v = P.pitch * (2.2 + 0.8 * ctx.flow()) * (P.slow > 0 ? 0.4 : 1) * pace;
    const b = P.beat; if (!b) return finish();
    if (foot) P.hand = stride(P, L, player, v * (run1 ? D.walk : 1.25), HAND, b.s, beats[P.i - 1]?.s); else player.path = { ...L.path(-HAND - 0.3, L.len + 0.5, L.st * LANE, P.i > i0 ? v : brake(b.s + 0.02 - P.hand, 6)), auto: true };      // the first one waits for you
    if (!foot && P.i === i0 && P.hand > b.s + 0.5) { player.path = { ...L.path(L.len + 2, -HAND - 0.3, -L.st * LANE, 6), auto: true }; return; }        // started past it: back up
    const HD = handOn(ctx, 'board'); spot = HD.spot; if (run1) return hold(dt, input, player, HD, pace, s); const err = P.hand - b.s + shaky(HD, seed + P.i, P.t, W); P.err = err;      // a rusty nailer jumps about in his hand
    if (foot) { if (tapped(ctx, P, input, err, Math.max(W, 0.3), 0.25)) count(ctx, 'board', land(b, err, 'hit')); } else if (input.act?.pressed && err > -P.pitch * 0.6) land(b, err, 'hit');
    else if (P.i > i0 && (err > W * 1.4 || (s > L.len + 0.3 && (P.end = (P.end || 0) + dt) > 0.6))) { note('late'); land(b, W * 1.4, 'late'); P.slow = 0.35; ctx.miss(); }      // went past it: the gun fires late and leaves a gap
  };
  /** Held down: a board every so often, as long as the next one is in reach. */
  function hold(dt, input, player, HD, pace, s) {
    const b = P.beat, off = P.err = P.hand - b.s, down = !!input.act?.down, near = Math.abs(off) < D.reach && (!foot || P.reach || P.easy); G.fire -= dt; if (input.act?.pressed) G.arm = true; if (!down) G.arm = false; if (G.arm && near) G.on = true;      // held on the way up to the next board counts too
    if (!down) { letUp(); G.d = Math.max(0, G.d - D.back * dt); if (G.d < 0.02) G.sgn = wob(seed, P.i * 1.7) < 0 ? -1 : 1; }
    if (G.on && down && G.fire <= 0 && (foot ? near : off > -0.12)) {
      P.begun = true; P.easy = false; P.from = null; P.took = -9; P.last = P.t; const q = land(b, G.sgn * G.d * W, 'hit'); G.n++; G.worst = Math.min(G.worst, q); G.fire = 1 / ((D.rate + D.flow * ctx.flow()) * pace);
      G.d += D.step * (1 + 0.45 * wob(seed + 9, P.i * 2.3)) * (1 + D.jump * HD.jump) * (P.how === 'short' ? D.short : 1); if (!P.beat) letUp();
    } else if (!foot && P.i > i0 && (off > Math.max(W * 1.4, P.pitch * 0.9) || (s > L.len + 0.3 && (P.end = (P.end || 0) + dt) > 0.6))) { note('late'); land(b, W * 1.4, 'late'); P.slow = 0.35; ctx.miss(); }
  }
  P.guide = () => {
    const b = P.beat; if (!b) return { x: 0, z: 0, label: '' }; const [x, z] = L.at(b.s), off = Math.abs(P.top) > 0.7;
    if (P.how && P.how !== 'old') { const B = tighten(beatBands(1), spot); return { x, z, y: f.spec.height - 0.4, label: G.d > B[0] ? 'Let go a moment!' : '', on: true, vary: { k: 'creep', v: G.d, bands: B, on: G.on, near: Math.abs(P.err ?? 9) < D.reach }, live: foot ? null : [row('Tops', P.top, fallBands(0.35, 1.6))], ...(G.d > B[0] ? null : { key: ['Space', P.how === 'short' ? 'hold and walk: they go on one after another' : 'hold and walk. Let go for a moment before the gun runs off'] }), or: foot ? null : ['W S', 'keep the tops on the string'] }; }
    return { x, z, y: f.spec.height - 0.4, label: P.waits ? 'Nail the first board' : foot ? 'Board' : off ? (P.top > 0 ? 'Tops high: S' : 'Tops low: W') : 'Board', close: clamp(1 - Math.abs(P.err ?? 9) / 3), err: P.err, bands: tighten(beatBands(W), spot), live: foot ? null : [row('Tops', P.top, fallBands(0.35, 1.6))], ring: true, on: true, key: ['Space', 'tap as the nailer reaches each board'], or: foot ? null : ['W S', off ? `tops ${P.top > 0 ? 'high' : 'low'}: back on the string` : 'keep the tops on the string'] };
  };
  P.cam = () => ({ dist: 10, height: f.spec.height + 1.6, yaw: -0.5 * L.st, look: { x: L.at(P.hand + 2)[0], y: f.spec.height - 1.2, z: L.at(P.hand + 2)[1] }, k: 2.6 });
  Object.defineProperty(P, 'waits', { get: () => P.i === i0 });
  P.pause = () => true;
  P.lane = L;
  return P;
}

// ---- On his own feet (plans/NEXT-fun.md 3.6)
// He holds the walk key and Space. The boards go on BOARD.rate a second, and he walks at exactly that pace, held on the line (st.lane, actors/player.js), so the next board is always in reach.
// An arc on the nailer fills as he goes. Full is a mark: at every post, and in between. There he lets go for a moment and presses again. How near he was to the mark is how the board at the mark
// goes on, and how straight the next ones are. Holding past it stops nothing: they only go on more and more crooked until he lets go.
const REACH = HAND, SLACK = 0.6, NEAR = 3;      // ft his hands are in front of him; how much further they may get before they wait for him (a cart in his way); so close to the last board they do not wait: a corner stops his feet before his hands
const PULL = 1.2, LEAST = 0.3, MOST = 1.8;      // his feet keep up with his hands: so much faster or slower for every foot he is off, and never outside these parts of the pace
const AWAY = 7, CRAWL = 0.35, AHEAD = 0.8;      // ft off the work (off his hands, once he is going: a bay that is on already is just walked by) and it lets go. The gun waits: ft/s he still goes, and so many feet, then he stands
const CATCH_UP = 0.1, TAIL = 5, OUTSIDE = 100;  // seconds between two boards that were left behind while Space was up; what it costs marksIn() to have no mark at the very end, and to have two too close or too far apart
const EDGE = [0, ...beatBands(1), 1.4];

/** Where a bay wants its marks: its two posts, and as many in between as it takes. One, half way, in a bay of 8 ft. n: boards in it. Parts of the bay. */
export const partsOf = (n) => (n <= BOARD.most ? 1 : Math.max(2, Math.ceil(n / BOARD.most)));
/**
 * Which boards have a mark: as near to the wanted places as can be with 6 to 9 boards from one to the next, counted from the first board. at: feet along the lane of every board still to go on. spots: feet of the wanted places.
 * Returns places in at. The last board has one too, unless fewer than 6 are left for it: then the end comes without (tail).
 */
export function marksIn(at, spots, pitch) {
  const n = at.length, v = pitch * BOARD.rate, lo = BOARD.least / BOARD.rate - 0.04, hi = BOARD.most / BOARD.rate + 0.04, far = at.map((s) => (Math.min(...spots.map((p) => Math.abs(p - s))) / pitch) ** 2), sum = [0], from = [-1];
  const gap = (a, b) => { const c = b - a, t = (at[b] - at[a]) / v; return c >= BOARD.least && c <= BOARD.most && t >= lo && t <= hi ? 0 : OUTSIDE + Math.abs(c - BOARD.least); };
  for (let k = 1; k < n; k++) { sum[k] = Infinity; for (let a = Math.max(0, k - 2 * BOARD.most); a < k; a++) { const c = sum[a] + gap(a, k) + far[k]; if (c < sum[k]) { sum[k] = c; from[k] = a; } } }
  let end = n - 1, least = n > 1 ? sum[n - 1] : Infinity; for (let k = Math.max(0, n - 1 - BOARD.most); k < n - 1; k++) { const c = sum[k] + TAIL; if (c < least) { least = c; end = k; } }
  const out = []; for (let k = end; k > 0; k = from[k]) out.unshift(k); return { marks: out, tail: end < n - 1 || n === 1 };
}

function onHisFeet(ctx, run, { f, L, P, beats, W, land, finish, from, to, rev, seed }) {
  let T = toolOf(ctx, 'board'), v = P.pitch * BOARD.rate * T.pace;      // the nailer in his hands, or hammer and nails: how fast the boards go on
  const y = Math.min(f.spec.height - 0.7, 4.6), end = beats.at(-1)?.s ?? 0, open = beats.map((o, i) => i).filter((i) => beats[i].b.wb[beats[i].k * 3] === EMPTY);      // some may be on already from the other end
  // ---- the marks
  const spots = []; for (let j = from; j < to; j++) { const b = f.bays[run.bays[j]], n = partsOf(b.wb.length / 3); for (let k = 0; k <= n; k++) { const s = run.at[j] + b.len * k / n; spots.push(rev ? run.len - s : s); } }
  const found = open.length ? marksIn(open.map((i) => beats[i].s), spots, P.pitch) : { marks: [], tail: false }, M = found.marks.map((k) => ({ i: open[k], s: beats[open[k]].s, bay: beats[open[k]].b, tail: false, step: -1 }));
  if (found.tail) M.push({ i: beats.length, s: end, bay: beats.at(-1).b, tail: true, step: -1 });      // the last few boards: nothing to let go for, the arc is full when it is done

  const ring = { to: 0, lead: 1, x: 0, y, z: 0, big: 1 }, last = { step: 0, side: 0, age: 9, to: 0, miss: false, n: 0, x: 0, y, z: 0, big: 1, lead: 1, hold: 1 };
  const now = { job: 'board', name: 'Nail the boards', how: 'hold', state: 'start', i: 0, marks: [], bands: [[0, 0, 0, 0], [0, 0, 0, 0]], hold: null, lit: 0, last: null, run: 0, hot: false, dots: [], sum: null, shot: null, left: '', say: '' };
  const lane = { ox: L.ox, oz: L.oz, ux: L.ux, uz: L.uz, nx: 0, nz: 0, r: LANE, v, lo: 0, hi: L.len, hold: true, steer: false, grab: null, push: 0, fwd: 0 };
  let begun = false, armed = false, was = false, m = 0, hand = (P.beat?.s ?? 0) - REACH, sWas = 0, far = REACH + SLACK, up = 0, idle = 0, fire = 0, begin = 0, late = 0, ticked = -1, soon = null, early = false;      // early: that is what the last mark was. soon: he has let go in the second half of this breath and pressed again before the mark, so many ms from it. armed: Space has been up since the start press. up: seconds it is up now. begin: where this breath began, feet
  let off = 0, sgn = wob(seed, 0) < 0 ? -1 : 1, past = 0, inRow = 0, sumQ = 0, sumN = 0, missed = 0, quick = 1;      // off: how far off the boards of this breath go on, in windows. past: he held on over a mark, and this many went on since
  Object.assign(P, { now, walks: true, frame: false, marks: M }); if (!P.done) P.hand = hand;

  const where = (o, s) => { const [x, z] = L.at(s); o.x = x; o.z = z; return o; }, place = () => ({ x: ring.x, y, z: ring.z });
  const aim = () => { const b = bandsOf(T.win(BOARD.best), { wide: 1 / quick }); for (let e = 0; e < 2; e++) for (let k = 0; k < 4; k++) now.bands[e][k] = b[e][k]; now.hot = isShort(ctx, 'board'); };
  /** In the groove (play/groove.js) the boards go on faster with every breath, and he walks with them. PERFECT is as many inches as ever, so it is over sooner. */
  const tune = (dt) => { const to = quickOf(ctx, 'board', T.win(BOARD.best)[0]); if (to === quick) return; quick = toward(quick, to, dt); v = P.pitch * BOARD.rate * T.pace * quick; aim(); };
  const dots = () => { const b = (M[m] || M.at(-1))?.bay; now.dots.length = 0; for (const o of M) if (o.bay === b && !o.tail) now.dots.push(o.step); };
  /** One that somebody else put on in the meantime is passed over. */
  const skip = () => { while (P.beat && P.beat.b.wb[P.beat.k * 3] !== EMPTY) P.beat = beats[++P.i] || null; if (!P.beat && !P.done) finish(); };
  const put = () => { land(P.beat, sgn * (past ? BOARD.run * past++ : off) * W, 'hit', { quiet: true }); fire = CATCH_UP / quick; skip(); };

  /** The end of a breath. ms: how far from the mark he let go, below 0 is too soon. null: he did not. */
  function judge(ms) {
    const o = M[m], g = ms === null ? { step: 0, side: soon === null ? 1 : -1 } : gradeAt(ms, now.bands, late), step = ms === null ? 0 : Math.max(1, g.step), side = step === PERFECT ? 0 : g.side, q = GRADES[step].q, B = now.bands[ms < 0 ? 0 : 1], k = PERFECT - step;
    while (P.beat && P.i < o.i) put();      // two may be waiting still: he pressed again only just before the mark
    const e = Math.abs(ms ?? 0), into = step ? clamp((e - (k ? B[k - 1] : 0)) / (B[k] - (k ? B[k - 1] : 0))) * 0.98 : 0.5, err = (EDGE[k] + (EDGE[k + 1] - EDGE[k]) * into) * (ms < 0 ? -1 : 1) * W;      // as far off in inches as he was in time, so the board and the word say the same
    o.step = step; sumQ += q; sumN++; if (ms === null) { missed++; logPress('board', now.bands[1][3], 0); ctx.emit('pieceMiss', place()); } else logPress('board', ms, step); inRow = step === PERFECT ? inRow + 1 : 0;
    Object.assign(last, { step, side, age: 0, to: (o.s - hand) / v, x: ring.x, z: ring.z, lead: ring.lead, hold: 1 + (ms ?? soon ?? now.bands[1][3]) / 1000 / ring.lead }); last.n++; now.last = last;
    off = step === PERFECT ? 0 : BOARD.off; sgn = -sgn; past = ms === null ? Math.max(1, past) : 0; begin = o.s; early = ms === null && soon !== null; soon = null; m++; note(side ? LETGO[side < 0 ? 0 : 1] : '');
    if (P.i === o.i && P.beat) { land(P.beat, err, 'hit', { q, quiet: false }); fire = CATCH_UP / quick; skip(); } count(ctx, 'board', q); aim(); dots();
  }

  function start(player) {
    begun = true; T = toolOf(ctx, 'board'); v = P.pitch * BOARD.rate * T.pace; tune(9); lane.v = v; now.tool = T.title; const s = L.along(player), r = (player.x - L.ox) * L.rx + (player.z - L.oz) * L.rz; if (Math.abs(r) > 0.5) L.st = r < 0 ? -1 : 1;
    lane.nx = L.rx * L.st; lane.nz = L.rz * L.st; lane.lo = Math.min(0, P.beat.s) - REACH; lane.grab = { s: s + clamp(clamp(P.beat.s - REACH, lane.lo, lane.hi) - s, -GRAB.slide, GRAB.slide), t: GRAB.secs }; where(ring, P.beat.s); ctx.emit('jobOpen', place()); aim(); dots();
  }
  function shut(player) { now.state = 'done'; now.left = 'Left off here'; now.marks.length = 0; now.hold = null; now.lit = 0; P.quit = true; if (player?.lane === lane) player.lane = null; ctx.emit('jobLater', { ...place(), text: now.left }); }
  function over(player) {
    now.state = 'done'; now.marks.length = 0; now.hold = null; now.lit = 0; now.say = ''; if (player.lane === lane) player.lane = null; const bays = new Set(M.filter((o) => !o.tail).map((o) => o.bay)); for (const o of M) if (o.step === 0) bays.delete(o.bay);
    now.sum = { missed, clean: bays.size, best: bestSide(ctx, 'board', sumQ, sumN) }; ctx.emit('jobDone', place());
  }

  P.leave = (player) => { if (!P.done && !P.quit) shut(player); };
  P.update = (dt, { input, player }) => {
    if (P.done || P.quit) return; if (P.fresh && begun && !lane.grab) P.fresh = false;      // the start press counts for boards: the plate says hold Space and walk, so he who does just that gets boards as soon as he stands there
    P.t += dt; last.age += dt; if (begun) tune(dt); T.spent(); late = input.late || 0; player.mode = 'walk'; player.pose = 'tie'; player.carry = ctx.has?.('nailer') === false ? 'hammer' : 'nailer'; player.path = null;
    const held = !!(input.act?.down || input.alt?.down); if (!held) armed = true; const down = armed && held; if (!begun) start(player); player.lane = lane;
    skip(); if (P.done) return over(player); while (M[m] && M[m].i < P.i) { m++; soon = null; }      // somebody else has put that board on: what he did before it is not told at the next
    const s = L.along(player), r = (player.x - L.ox) * L.rx + (player.z - L.oz) * L.rz; if (lane.push >= WALK.away - 1e-6 || Math.abs(r) > AWAY || s < (now.state === 'go' ? Math.min(hand, P.beat.s) : P.beat.s) - AWAY || s > L.len + AWAY) return shut(player);
    if (now.state === 'start') { lane.hold = true; if (down && !lane.grab) { now.state = 'go'; hand = begin = P.beat.s; far = Math.max(REACH + SLACK, hand - s + 0.3); lane.hold = false; put(); } }      // the first board goes on with the press
    else step(dt, s, down);
    was = down; sWas = s; P.hand = hand; if (P.done) return over(player); shown(dt);
  };

  function step(dt, s, down) {
    // his hands go at the pace of the boards, his feet keep up with them
    up = down || was ? 0 : up + dt; fire -= dt; const waits = up > BOARD.lift + dt / 2, d = v * dt; if (lane.fwd > 0 && !lane.hold && !waits) { const o = hand - s; hand += o <= far || (end - hand < NEAR && o < REACH + NEAR) ? d : Math.min(d, Math.max(0, s - sWas)); }
    far = Math.max(REACH + SLACK, Math.min(far, hand - s + 0.3)); const e = hand - REACH - s; lane.hold = waits && e <= -AHEAD; lane.v = waits ? CRAWL : v * clamp(1 + PULL * e, LEAST, MOST); idle = lane.fwd > 0 ? 0 : idle + dt;
    const o = M[m], ms = o ? (hand - o.s) / v * 1000 : -1e9; if (o && !o.tail && ms >= 0 && ticked !== m) { ticked = m; ctx.emit('tick', place()); }
    if (was && !down) { if (o && !o.tail) { if (ms >= -(BOARD.lift + 2 * dt) * 1000) judge(ms); else if (hand - begin > (o.s - begin) / 2) soon = ms; } past = 0; }      // up again within half a second is nothing, but one that reaches over the mark is the one for the mark. One that was too soon even for that costs nothing by itself, but if he then holds on over the mark it is what he is told
    else if (o && !o.tail && down && ms > now.bands[1][3] + late + 0.5) judge(null);
    if (P.beat && down && fire <= 1e-6 && P.beat.s <= hand + 1e-6 && !(M[m] && P.i >= M[m].i)) put();
  }

  /** The arc goes with the nailer: it is on the fence, where his hands are. */
  function shown() {
    const o = M[m], go = now.state === 'go'; where(ring, go ? hand : P.beat.s); now.i = m; now.run = inRow; now.marks.length = 0; now.lit = 0; now.hold = null; if (!o) return;
    ring.lead = Math.max(0.3, (o.s - begin) / v); if (!go) ring.lead = Math.max(0.3, (o.s - P.beat.s) / v); ring.to = go ? (o.s - hand) / v : ring.lead; now.marks.push(ring); if (go) { now.hold = Math.max(0, 1 - ring.to / ring.lead); const ms = -ring.to * 1000; if (!o.tail) now.lit = ms >= -now.bands[0][0] && ms <= now.bands[1][0] ? 2 : ms >= -SIGN.half && ms < 0 ? 1 : 0; }
    now.say = !go ? (P.t > 2.5 ? 'Hold <b>Space</b> and walk' : '') : past ? (early ? 'That was too soon. Let go of <b>Space</b> now' : 'Let go of <b>Space</b> for a moment') : up > BOARD.lift + 0.1 ? 'Hold <b>Space</b>' : idle > 1 ? 'Walk along, <b>Space</b> down' : '';
  }
  const G = { x: 0, y, z: 0, on: true, label: '', now }; P.guide = () => { G.x = ring.x; G.z = ring.z; return G; };
  P.cam = () => ({ dist: 10, height: f.spec.height + 1.6, yaw: -0.5 * L.st, look: { x: L.at(hand + 2)[0], y: f.spec.height - 1.2, z: L.at(hand + 2)[1] }, k: 2.6 }); P.pause = () => true; P.lane = L; Object.defineProperty(P, 'waits', { get: () => now.state === 'start' });
  if (P.done) now.state = 'done'; else shown(); return P;
}

// fence/now/grammar.js: the rules every walking fence job shares (ties, hog rings, rail). The count-in, his hand along the line, the windows and the grades, pieces held back, and the
// job that closes itself. No three.js, no page. Every number is in dials.js. Used only where handy() is true: the old passes (fence/passes/ties.js ...) carry on for everybody else.
//
//   const R = makeRun({ ctx, job: 'ties', name: 'Tie the mesh', pieces, i0, L, commit, close });  P.now = R.now;
//   in P.update:   const hit = R.step(dt, input, player);  P.hand = R.hand;  if (R.quit) P.quit = true;  if (R.done) ...the run is finished.  The sound of a piece belongs in commit, before ctx.hit (passes/now/ties.js is the pattern)
//
// pieces, in the order he walks them. Only s has to be there:
//   { s,            feet along the lane
//     win,          its windows: one list of four, or [early, late] (left out: the job's own)
//     narrow,       makes every window smaller (slack mesh)       least: [PERFECT, GOOD] never go under this, ms
//     big,          how big its ring is (a post 1.35)             sway: feet the ring sways on screen. It never moves the moment itself
//     bay,          which bay it is in: a number or the bay itself, for the dots, the clean bays and the notes
//     x, y, z,      where its ring is drawn (left out: on the line, 4 ft up)
//     q,            what it got before, for the ones before i0
//     plant,        true, for the last one: he is not to press as he comes by, he stops there and is planted, and what he does then is the pass's (the cut at the end of the rail). No ring, nothing to miss.
//                   reach: how far in front of him it is when he stands there (left out: the job's reach). R.step gives { piece, i, plant: true } once, and R.settle(q) puts it in the books. If it is the only one left there is no count-in either
//     later }       true: a press on it is not put in the books by the run. The pass does that itself, with R.settle(q), when the jaws are shut or the saw is through
// commit(piece, q, how)  the pass's own score() or land(): one number per piece, in order. how: 'hit' (the word is already with fence/grade.js) or 'miss' (q 0, nothing was pressed).
//                        It pays (ctx.hit) and counts for the groove (count in fence/vary.js). The run does neither.
//                        A miss is quiet: ctx.hit(0, pay, at, true), or its word is said in place of the one for the press that comes with it.
// P.leave = (player) => R.leave(player): duo/work.js calls it when he stops with E, falls, or runs out of something, so that says "Left off here" too. After R.quit or R.done it does nothing.
// close()                the job shut itself, or he pushed away from the fence. The open pieces stay open.
// Also: pace, reach, lead, side (how far off the fence he walks), all from dials.js if left out; far: ft his hand may be short of the reach at the first piece before his feet set off slowly (HEAVY); perk (over 1: a tool that makes PERFECT wider); later: true for every piece; seed, for the sway.
// In now, besides what NEXT-fun.md 4.3 names: i (which piece marks[0] is), left ('Left off here' once it is given up), and in last: n (goes up with every new one), miss (nothing was pressed: the grey
// ring), and x, y, z, big, lead of the ring it froze.
// The run sends 'jobOpen', 'tick', 'pieceMiss', 'jobDone' and 'jobLater'. The sound of a piece and its note are the pass's: note(k, clean) is the pitch. Read R.clean at the first piece of a bay and keep it for that bay: at its last piece the bay is counted already when commit comes.
import { vary, groove, GROOVE as DEAL } from '../../play/groove.js';
import { GRADES, PERFECT, stepOf, zone, note as say } from '../grade.js';
import { toolOf } from './tool.js';
import { START, SIGN, LANE, MISS, PERK_WIDE, NOTES, TIES, RINGS, RAIL, GRAB } from './dials.js';

const { abs, min, max, sin, sign } = Math, clamp = (v, a, b) => max(a, min(b, v));

/** ?beat=0 in the address: the fence jobs as they were in round 29. */
export const beatOn = !(typeof location !== 'undefined' && /[?&]beat=0(&|$)/.test(location.search || ''));
/** Does the new version of a job run? Only for a player on his own feet, never for a crew man, the page's own test player or from the lift. */
export const handy = (ctx, run = null) => vary.on && beatOn && !!ctx?.foot?.() && !run?.up;

/** What the groove calls a job (play/groove.js). */
const GROOVE = { ties: 'tie', rings: 'ring', cut: 'rail', fwire: 'wire', clip: 'staple' }, grooveOf = (job) => GROOVE[job] || job;
export const inGroove = (ctx, job) => groove.short(ctx.me, grooveOf(job));
/** How much faster his next piece goes in the groove, 1 out of it. half: ms PERFECT reaches either way at the plain speed (a pull: how far a tap goes, 1 = as far as PERFECT is wide). */
export const quickOf = (ctx, job, half) => groove.quick(ctx.me, grooveOf(job), half, job === 'clip' ? job : undefined);
/** The same for his feet, and for whatever goes by the beat of them. secs: between his two closest presses, at the plain speed. */
export const feetOf = (quick, secs = Infinity) => max(1, min(quick, DEAL.feet, secs / DEAL.gap));
/** From one speed to the next, over a moment and not in a jump: a ring that is closing already does not skip. */
export const toward = (was, to, dt) => (to > was ? min(to, was + dt * 1.5) : max(to, was - dt * 5));

/**
 * How far off the moment PERFECT, GOOD, OKAY and BAD end, [early, late], in ms. win: one list or [early, late]. wide: PERFECT that much wider. narrow: all four that much smaller, but PERFECT and GOOD
 * never under least. half: nothing reaches further than this, ms (half way to the next piece), one number or [before, after].
 */
export function bandsOf(win, { wide = 1, half = Infinity, narrow = 1, least = null } = {}) {
  const two = Array.isArray(win[0]) ? win : [win, win];
  return two.map((w, e) => { const h = Array.isArray(half) ? half[e] : half; let was = 0; return w.map((v, k) => (was = min(h, max(was, v * narrow, least?.[k] || 0) * (k ? 1 : wide)))); });
}
/** How much wider PERFECT is with a tool that helps (perk over 1). In the groove it is what it always is. */
export const wideOf = (perk = 1) => (perk > 1 ? PERK_WIDE : 1);
/** The grade of a press ms from the moment (below 0 is early). late: ms forgiven after it, because a slow picture showed him the moment late. side: -1 too soon, 1 too late, 0 PERFECT. step 0: outside every window. */
export function gradeAt(ms, bands, late = 0) {
  const v = ms > 0 ? max(0, ms - clamp(late || 0, 0, MISS.late)) : ms, step = zone(v, bands); return { step, side: step === PERFECT ? 0 : v < 0 ? -1 : 1, q: GRADES[step].q };
}
/** The pitch of the k-th piece of a bay, as a rate. clean: bays he has just done in a row with nothing left off (R.clean). From the third on it is an octave up. */
export const note = (k, clean = 0) => 2 ** ((NOTES[k % NOTES.length] + 12 * Math.floor(k / NOTES.length) + (clean >= 2 ? 12 : 0)) / 12);

/** The last 200 presses of each job: { job, ms, step }, ms before anything is forgiven. play/presslog.js reads it. */
export const presses = [];
const KEEP = 200, kept = {};
function log(job, ms, step) { presses.push({ job, ms: Math.round(ms), step }); if ((kept[job] = (kept[job] || 0) + 1) > KEEP) { kept[job]--; presses.splice(presses.findIndex((p) => p.job === job), 1); } }

/** The best he has done on a side of each job since the game was opened, by player: the average quality. */
const best = new Map(), ENOUGH = 5;      // a side shorter than this many pieces sets no record
/** The press log and the best side, for a job that keeps its own time and has no makeRun (passes/board.js). sum: of the qualities of n pieces. */
export const logPress = log;
export function bestSide(ctx, job, sum, n) { if (n < ENOUGH) return false; const key = `${ctx.me ?? '-'} ${job}`, a = sum / n, b = best.get(key); best.set(key, max(a, b ?? 0)); return b !== undefined && a > b + 1e-6; }

const DIAL = { ties: TIES, rings: { ...RINGS, win: [RINGS.early, RINGS.late] }, rail: { ...RAIL } };
const GRACE = 0.25;      // seconds after he sets off in which the hand goes at the set speed already, while his feet are still getting up to it (0.12 s): so the first gap is as long as the others
const SLACK = 0.6;       // ft the hand may be off the job's reach for good. Inside it nothing is eased, so every gap is the same
const CORNER = 1.6, GENTLE = 0.018;      // up to this much more than SLACK (a side that starts in a corner: the fence round it stops the slide of the start) is eased so slowly that no gap is 2% off: this part of the pace. More than that goes at LANE.off
const HEAVY = 2.6;        // a job that reaches far ahead, begun in a corner: his hand is further back than SLACK + CORNER and can't be eased there unnoticed. The hand keeps the beat from the first piece on and his feet set off slowly until it is where it belongs: by HEAVY ft short he goes at LEAST of the pace, and he picks up evenly from there
const LEAST_LEAD = 0.45;  // in the groove a ring is never up for less than this part of what it is up otherwise
const LEAST = 0.15, BEHIND = 1.1;      // BEHIND: ft before the first piece his lane begins (or the reach, if that is less). A slide back to a longer reach may go past it
const AHEAD = 1.5;       // ft past the reach that setting off again and again can bring the hand
const AWAY = 7;          // ft: carried this far off the line, or this far back from the work, and it lets go (as in fence/passes/common.js)

export function makeRun({ ctx, job, name = '', how = 'press', pieces, i0 = 0, pace, reach, lead, L, commit = () => {}, close = () => {}, seed = 0, perk = 1, side, later = false, far = SLACK + CORNER }) {
  const D = DIAL[job] || DIAL.ties, tool = toolOf(ctx, job), K = tool.pace, SLOW = min(1, K), RING = START.ring / SLOW, TICK = START.tick / SLOW, OFF = LANE.off * K, PACE = (pace ?? D.pace) * K; pace = PACE; reach ??= D.reach; const LEAD = (lead ?? D.lead) / SLOW; lead = LEAD; side ??= D.lane;      // the level of the tool in his hands: everything that goes by the clock goes at its pace, and what is in feet stays. SLOW: with a slow one the rings close as slowly as he walks, with a fast one they stay up as long as ever
  const n = pieces.length, at = pieces.map((p) => { const [x, z] = L.at(p.s); return [p.x ?? x, p.y ?? 4, p.z ?? z]; }), got = pieces.map((p, i) => (i < i0 && p.q >= 0 ? stepOf(p.q) : -1)), missed = new Set();      // got: the step each one came to, -1 open. missed: bays with one left off
  pieces.forEach((p, i) => { if (i < i0 && !(p.q > 0)) missed.add(p.bay); });
  const M = [0, 1].map(() => ({ to: 0, lead, x: 0, y: 0, z: 0, big: 1 })), last = { step: 0, side: 0, age: 9, to: 0, miss: false, n: 0, x: 0, y: 0, z: 0, big: 1, lead }, held = [], stats = { missed: 0, clean: 0, best: false };
  const DUE = [0, 1, 2].map(() => ({ from: 0, to: 0 }));
  const now = { job, name, how, state: 'start', i: i0, marks: [], bands: [[0, 0, 0, 0], [0, 0, 0, 0]], hold: null, lit: 0, last: null, run: 0, hot: false, dots: [], sum: null, shot: null, left: '', due: [], tool: tool.title, pace, speed: K };      // tool: what the plate calls the one in his hands. pace: ft/s his hand goes. speed: the tool's part in it
  const lane = { ox: L.ox, oz: L.oz, ux: L.ux, uz: L.uz, nx: 0, nz: 0, r: side, v: pace, lo: 0, hi: 0, hold: true, steer: false, grab: null, push: 0, fwd: 0 };
  let i = i0, t = 0, open = false, armed = false, stay = false, backing = 0;      // armed: Space has been up since the start press. backing: seconds he has been pushing straight back with Space up, planted
  let T = 0, empty = 0, any = false;                                   // the count-in: seconds into this round, rounds in a row with no press, was there one in this round
  let vh = 0, floor = -1e9, sWas = null, on = 0, fresh = false, ease = OFF, heavy = false;        // heavy: his feet are still setting off (HEAVY). vh: where the hand would be if it could go back past what is done. on: seconds since he set off. ease: ft/s, picked while he stands and then kept, so the beat has one tempo
  const plant = (k) => !!pieces[k]?.plant, brakes = () => pace * LANE.down / 2, short = (p) => (p.plant ? p.reach ?? reach : reach);      // short: how far before it his feet are.
  // brakes: ft his feet need to stop
  const near2 = pieces.reduce((m, p, k) => (k && !p.plant ? min(m, (p.s - pieces[k - 1].s) / PACE) : m), Infinity);      // seconds between the two closest, at the plain pace
  let wait = null, sumQ = 0, sumN = 0, clean = 0, bandI = -1, bandW = 0, quick = 1, ticked = -1, late = 0;      // wait: a press the pass still has to settle

  const R = {
    now, held, stats, tool, hand: 0, state: 'start', quit: false, done: n <= i0, combo: 0, to: 0,
    /** The piece he is at, or null. */ get next() { return pieces[i] || null; }, get i() { return i; }, /** Bays in a row with nothing left off, up to now. */ get clean() { return clean; },
    /** Seconds until his hand is at piece k (left out: the next one), below 0 when it is past; null when there is none. For the close-up: unlike marks it knows what is still far off. */ secs(k = i) { return k < n ? secs(pieces[k].s) : null; },
    /** The hold of the lane (5.1): on, and he stands still until it is off again, whatever he presses. Walking off is a push straight back with Space up: A and D are the blade's, and with Space down he is busy. E leaves it too. */
    holdHim(player, yes) { stay = !!yes; put(player); },
    /** For a piece that is graded later (later: true): it is done now, and this is what it came to. Left out: what the press was. */
    settle(q = wait?.q) {
      if (!wait) return; const w = wait, k = stepOf(q); wait = null; if (k < PERFECT) R.combo = 0; else if (w.piece.plant) R.combo++; now.last = last; got[w.i] = k; book(w.piece, q, 'hit'); Object.assign(last, { step: k, age: 0, miss: false }); last.n++; if (k === PERFECT) last.side = 0; dots();
    },
    /** He leaves it here: soft sound, "Left off here". What was held back is thrown away and stays open. */
    leave(player = null) { if (R.done || R.quit) return; shut(player); },
    step(dt, input, player) { late = clamp(input?.late || 0, 0, MISS.late); return step(dt, input, player); },
  };
  /** One step. Returns null, or { piece, i, step, q, side, ms } for a press that landed. */
  function step(dt, input, player) {
    if (R.done || R.quit) { last.age += dt; return null; } t += dt; last.age += dt; tool.spent();
    const act = input?.act, alt = input?.alt, down = !!(act?.down || alt?.down), tap = armed && !!(act?.pressed || alt?.pressed); if (!down) armed = true;
    tune(open ? dt : 9); if (!open) start(player); put(player);
    const s = L.along(player), r = (player.x - L.ox) * L.rx + (player.z - L.oz) * L.rz, back = min(pieces[i]?.s ?? 1e9, pieces[i - 1]?.s ?? 1e9);
    backing = stay && !down && abs(input?.my || 0) > 2 * abs(input?.mx || 0) ? backing + dt : 0; if (stay) lane.push = min(lane.push, backing); if (lane.push >= LANE.away - 1e-6 || abs(r) > AWAY || s < back - AWAY || s > L.len + AWAY) { shut(player); return null; }
    let hit = null; if (R.state === 'start') hit = plant(i) ? stand(player) : count(dt, tap, player); else hit = go(dt, tap, s, player);
    if (R.quit) return null; if (i >= n && !wait) finish(player); else { if (R.state === 'start') lane.hold = true; else lane.hold = stay; signs(); beside(L.along(player)); } return hit;
  }

  function start(player) {
    open = true; const p = pieces[i], s = L.along(player), r = (player.x - L.ox) * L.rx + (player.z - L.oz) * L.rz; if (abs(r) > 0.5) L.st = r < 0 ? -1 : 1;      // he works from the side he stands on, whatever there is behind him
    lane.lo = min(0, p.s) - min(reach, BEHIND); lane.hi = plant(n - 1) ? pieces[n - 1].s - short(pieces[n - 1]) : L.len; const to = clamp(p.s - short(p), min(0, p.s) - reach, lane.hi) - s;
    lane.grab = { s: s + clamp(to, -GRAB.slide, GRAB.slide), t: GRAB.secs }; sWas = s; R.hand = p.s - pace * RING / quick; ctx.emit('jobOpen', place(i)); dots();
  }
  const place = (k) => ({ x: at[k][0], y: at[k][1], z: at[k][2] });
  function put(player) { const d = L.st || 1; lane.nx = L.rx * d; lane.nz = L.rz * d; lane.hold = R.state === 'start' || stay; lane.steer = stay; if (player) player.lane = lane; }

  /** Only the one he is planted at is left: he is slid to it, and walks what the slide does not reach. */
  function stand(player) { if (lane.grab && t < GRAB.secs + 0.2) return null; R.state = now.state = 'go'; sWas = L.along(player); vh = R.hand = sWas + reach; return null; }
  /** He comes to it: his feet stop as his hands get there. */
  function planted(s) {
    const p = pieces[i], b = short(p); if (s < p.s - b - brakes() && p.s + reach - b - vh > 0.02) return null; books(); stay = true; wait = { piece: p, i, q: GRADES[PERFECT].q }; const hit = { piece: p, i, plant: true }; next(); return hit;
  }
  /** Held still. The ring closes, a moment of nothing, and round again. */
  function count(dt, tap, player) {
    const was = T, p = pieces[i]; T += dt * quick; for (const k of [RING - TICK, RING]) if (was < k && T >= k) ctx.emit('tick', place(i));
    const ms = (T - RING) * 1000 / quick; R.hand = p.s + pace * min(0, ms / 1000); vh = p.s + pace * ms / 1000; R.to = -ms / 1000;
    if (tap) { any = true; const g = gradeAt(ms, bandsFor(i), late); if (g.step >= 2) { R.state = now.state = 'go'; vh = R.hand = p.s + ms / 1000 * pace; floor = min(p.s, vh); sWas = L.along(player); ease = easeOf(vh - sWas); heavy = vh - sWas - reach < -far; on = 0; fresh = true; return land(g, ms); } }
    if (T >= RING + START.rest - 1e-9) { T -= RING + START.rest; empty = any ? 0 : empty + 1; any = false; if (empty >= START.rounds) shut(player); }
    return null;
  }

  /** Walking: the hand goes with his feet, what he went by is held back, and a press is for the piece the hand is at. */
  function go(dt, tap, s, player) {
    move(dt, s); if (plant(i)) return planted(s);
    if (i < n) { const to = secs(pieces[i].s); if (to <= 0 && ticked < i) { ticked = i; ctx.emit('tick', place(i)); } }
    while (i < n && !plant(i) && -secs(pieces[i].s) * 1000 > bandsFor(i)[1][3] + late + 0.5) {
      held.push(pieces[i]); got[i] = 0; lost(i); R.combo = 0; mark(0, 1, true, i); ctx.emit('pieceMiss', place(i)); next();
      if (held.length >= MISS.close) { i -= held.length; for (let k = i; k < i + held.length; k++) got[k] = -1; shut(player); return null; }
    }
    let hit = null;
    if (tap && i < n) {      // past the last one there may be a cut going on: its presses are the pass's
      R.settle(); books(); { const ms = -secs(pieces[i].s) * 1000, g = gradeAt(ms, bandsFor(i), late); if (g.step >= 1) hit = land(g, ms); else ctx.emit('tick', { ...place(i), gain: 0.5 }); }
    }
    if (i >= n && !wait) books(); return hit;
  }
  /** Where the hand is. It moves with his feet. off: how far in front of them it is; it drifts to the job's reach, slowly, and not at all once it is close. */
  function move(dt, s) {
    const vs = (s - sWas) / dt, walks = lane.fwd > 0 && !lane.hold, off0 = vh - sWas, end = pieces[n - 1].s; sWas = s; on = walks ? on + dt : 0; if (!walks) { fresh = false; ease = easeOf(vh - s); } let d = vs * dt, clock = false;
    if (heavy) { if (walks) d = on <= GRACE ? pace * dt : min(pace * dt, d * pace / lane.v); const short = reach - (vh + d - s); heavy = short > 0.02; lane.v = heavy ? pace * max(LEAST, 1 - Math.sqrt(short / HEAVY)) : pace; }
    else if (walks && d < pace * dt) {
      if (on <= GRACE && (fresh || off0 < reach + AHEAD)) d = pace * dt;
      else if (end - vh < RAIL.over && off0 < reach + RAIL.over) { d = pace * dt; clock = true; }      // the last piece may be nearer the corner than he can get: the hand goes on by the clock
    }
    vh += d; const e = vh - s - reach; if (!clock && !heavy && d > 0 && abs(e) > SLACK) vh -= sign(e) * min(abs(e) - SLACK, ease * d / pace);
    R.hand = max(floor, vh); if (i > 0) floor = max(floor, min(pieces[i - 1].s, R.hand));
  }
  const easeOf = (off) => (abs(off - reach) - SLACK <= CORNER ? GENTLE * pace : OFF);
  /** Seconds until the hand is at x, at the set speed and with what is still to be eased away counted in. Below 0: past it. */
  function secs(x) {
    if (R.state === 'start') return (RING - T) / quick + (x - pieces[i].s) / pace; const d = x - vh, e = sWas === null ? 0 : vh - sWas - reach, m = abs(e) - SLACK; if (heavy || d <= 0 || m <= 0) return d / pace;
    const v = pace - sign(e) * ease, T1 = m / ease, t1 = d / v; return t1 <= T1 ? t1 : T1 + (d - v * T1) / pace;
  }

  function land(g, ms) {
    const k = i, p = pieces[k], own = !(p.later ?? later); log(job, ms, g.step); mark(g.step, g.side, false, k, -ms / 1000); R.combo = g.step === PERFECT ? R.combo + 1 : 0; got[k] = g.step; next();
    if (own) { say(g.side < 0 ? 'too soon' : g.side > 0 ? 'too late' : ''); book(p, g.q, 'hit'); } else wait = { piece: p, i: k, q: g.q }; return { piece: p, i: k, step: g.step, q: g.q, side: g.side, ms };
  }
  const book = (p, q, how) => { sumQ += q; sumN++; commit(p, q, how); };
  /** What was held back goes in the books: nothing for it, oldest first. */
  function books() { for (const p of held) { stats.missed++; say(''); book(p, 0, 'miss'); } held.length = 0; }
  const lost = (k) => { missed.add(pieces[k].bay); clean = 0; };
  /** On to the next piece. A bay that ends with nothing left off is a clean one. */
  function next() { const b = pieces[i].bay; i++; if ((i >= n || pieces[i].bay !== b) && !missed.has(b)) { stats.clean++; clean++; } dots(); }
  function mark(step, side, miss, k, to = 0) { Object.assign(last, { step, side, miss, to, age: 0, big: pieces[k].big || 1, lead }, place(k)); last.n++; now.last = last; }

  function shut(player) { held.length = 0; wait = null; R.quit = true; R.state = 'shut'; now.marks.length = 0; now.lit = 0; now.left = 'Left off here'; lane.hold = false; if (player?.lane === lane) player.lane = null; dots(); ctx.emit('jobLater', { ...place(min(i, n - 1)), text: now.left }); close(); }
  function finish(player) {
    R.done = true; R.state = now.state = 'done'; now.marks.length = 0; now.lit = 0; const key = `${ctx.me ?? '-'} ${job}`, a = sumQ / max(1, sumN), b = best.get(key); if (sumN >= ENOUGH) { stats.best = b !== undefined && a > b + 1e-6; best.set(key, max(a, b ?? 0)); }
    now.sum = { missed: stats.missed, clean: stats.clean, best: stats.best }; now.run = R.combo; if (player.lane === lane) player.lane = null; ctx.emit('jobDone', place(n - 1));
  }

  // ---- in the groove (GROOVE in play/groove.js): the ring closes faster with every piece, and his feet and the beat with it as far as two hands can follow. PERFECT is as big a part of the ring as ever, so it is over that much sooner. One left off, and it is all as it was
  /** How fast it is to go now. */
  function goal() { if (held.length || i >= n || !inGroove(ctx, job)) return 1; const p = pieces[i], b = bandsOf(tool.win(p.win || D.win), { wide: wideOf(perk), narrow: p.narrow || 1, least: tool.least(p.least) }); return quickOf(ctx, job, (b[0][0] + b[1][0]) / 2); }
  function tune(dt) { quick = toward(quick, goal(), dt); now.pace = pace = PACE * feetOf(quick, near2); lead = min(LEAD, max(LEAD * LEAST_LEAD, LEAD / quick)); if (!heavy) lane.v = pace; }
  // ---- what is shown
  function bandsFor(k) {
    now.hot = inGroove(ctx, job) && !held.length; const w = wideOf(perk) / quick; if (bandI === k && bandW === w) return now.bands;
    const p = pieces[k], gap = (a, b) => (a && b && !b.plant ? abs(b.s - a.s) / pace * 500 : Infinity); bandI = k; bandW = w; const b = bandsOf(tool.win(p.win || D.win), { wide: w, narrow: p.narrow || 1, least: tool.least(p.least), half: [gap(pieces[k - 1], p), gap(p, pieces[k + 1])] });
    for (let e = 0; e < 2; e++) for (let j = 0; j < 4; j++) now.bands[e][j] = b[e][j]; return now.bands;
  }
  function signs() {
    now.i = i; now.run = R.combo; const m = now.marks; m.length = 0; now.lit = 0; if (i >= n || plant(i)) return; const b = bandsFor(i); R.to = secs(pieces[i].s); const idle = R.state === 'start' && -R.to * 1000 > b[1][2] + late;      // the rest between two rounds: nothing at all
    if (!idle) for (let k = i; k < n && !plant(k) && m.length < 2; k++) { const to = secs(pieces[k].s), p = pieces[k]; if (to > lead) break; const o = M[m.length], w = p.sway ? sin(t * 6.3 + p.s + seed) * p.sway : 0; o.to = to; o.lead = lead; o.big = p.big || 1; o.x = at[k][0] + L.ux * w; o.y = at[k][1]; o.z = at[k][2] + L.uz * w; m.push(o); }
    const ms = -R.to * 1000; if (m.length) now.lit = ms >= -b[0][0] && ms <= b[1][0] ? 2 : ms >= -SIGN.half && ms < 0 ? 1 : 0;
  }
  /** now.due: the next three pieces and where he stands to them, s: his feet now. to: how far ahead of his feet the piece is as he presses it. from: and as its turn comes. In feet, below 0 he is past it. So the sign knows beforehand which pieces he will cover (fence/nowsign.js). */
  function beside(s) {
    const D = now.due, start = R.state === 'start'; D.length = 0; if (i >= n) return; const off = start ? pieces[i].s - (lane.grab ? lane.grab.s : s) : vh - s, slow = start ? reach - off > far : heavy, rate = start ? easeOf(off) : ease;
    for (let k = i; k < n && !plant(k) && D.length < 3; k++) {
      const go = max(0, start ? pieces[k].s - pieces[i].s : pieces[k].s - vh), t = go / pace, e = off - reach, o = DUE[D.length]; let to = off;      // go: feet his hand still has to go
      if (go && slow) { const top = HEAVY * (1 - LEAST) ** 2, lack = max(0, -e), fast = min(go, max(0, lack - top) / (1 - LEAST)); to = reach - max(0, Math.sqrt(lack - fast * (1 - LEAST)) - (go - fast) / 2 / Math.sqrt(HEAVY)) ** 2; }      // the sums of move()
      else if (go) { to += start ? pace * LANE.up / 2 : 0; if (abs(e) > SLACK) to -= sign(e) * min(abs(e) - SLACK, rate * t); }
      o.to = to; o.from = D.length ? D[D.length - 1].to + pieces[k].s - pieces[k - 1].s : to; D.push(o);
    }
  }
  function dots() { const a = now.dots, k0 = min(i, n - 1), b = pieces[k0]?.bay; a.length = 0; for (let k = 0; k < n; k++) if (pieces[k].bay === b) a.push(got[k]); }
  return R;
}

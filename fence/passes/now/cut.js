// fence/passes/now/cut.js: the last rail cut to length, for a player on his own feet (plans/NEXT-fun.md 3.4). He stands at the end post. A and D slide the blade to the line, holding Space takes it down through the pipe,
// A and D keep it on the line, and he lets go as the end drops. Part of the rail (rail.js beside this makes one when he gets there): it knows nothing of the run, it only says how the cut came out.
// No three.js. How it goes through steel and where to stop: fence/now/cutmath.js. The picture of it: view/shots/cut.js, which draws `shot` and decides nothing.
//
//   const C = makeCutNow({ ctx, run, at: [x, y, z], end: 'plain' | 'loop' | 'swivel', seed, held });      held: A or D is still down from walking
//   const out = C.step(dt, input)      once a step. null, or once, in the step he lets go: { q, step, stop, line, ms, off, word }: the quality, its grade, the grade of the stop and of the line, how many ms from right through, how far off the line on average, what to say
//   C.fallen   the piece is off (from here on the rail is as long as it should be)       C.over   the show is over, he may go
//   C.shot     for the window (NEXT-fun.md 4.3)      C.going  the blade has been in the steel      C.lit  time to let go      C.quiet()  the saw stops here      C.drop()  held too long and the piece has let go: what it is worth, for when he leaves just then. null: it still hangs on
//
// The blade is pulled off the line now and then: a row of pulls, made when he gets there. Each has a side, a strength and a time, and the blade leans that way CUT.ahead seconds before it goes.
import { steelAt, depthAt, secsOf, stopBands } from '../../now/cutmath.js'; import { CUT } from '../../now/dials.js'; import { gradeAt, wideOf, presses } from '../../now/grammar.js';
import { VARY } from '../../vary.js'; import { handOn } from '../common.js'; import { GRADES, PERFECT, zone } from '../../grade.js'; import { LEVELS, TOP } from '../../../play/toolrules.js'; import { lookOf } from '../../../shared/rust.js';

/** The saw in the window is the one in his hands: the company's own level of it, and where nobody has levels the plain red one, which this finish is nearest to (shared/skins.js). */
const PLAIN = 3;
const { abs, min, max, sign, sin, cos, PI, round, floor } = Math, clamp = (v, a, b) => max(a, min(b, v)), near = (v, to, by) => (v < to ? min(to, v + by) : max(to, v - by));
/** EDGE: how far off the line it can get. JERK: seconds a jerk takes. TURN: seconds the lean takes to come up, on top of CUT.ahead. KEY: how far a stick has to go to be a push. DROP: seconds from the last steel to the piece being off, LAND: and to the ground (fence/offcut.js). DEEP: points in the path. CLEAN: how much of his wander is left in the end that lies there, by the grade of the line: a straight cut looks straight, a crooked one stays as he steered it. It settles in CALM seconds, while the piece drops. */
const EDGE = 1.3, JERK = 0.05, TURN = 0.1, KEY = 0.3, DROP = 0.1, LAND = 0.5, DEEP = 64, CLEAN = [1, 1, 1, 0.4, 0.08], CALM = 0.15, DT = 1 / 60;

/** Dice of its own, 0..1: the same seed, the same cut. */
const dice = (seed) => { let s = (Math.imul(seed | 0, 2654435761) ^ 0x5bd1e995) >>> 0 || 1; const R = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; R(); R(); return R; };
/** How fast it is pulled at this moment of the cut, x a second. */
export const pullAt = (P, t) => { for (const p of P) if (t >= p.t0 && t < p.t1) return p.side * (p.v + (t < p.t0 + JERK ? p.jerk / JERK : 0)); return 0; };
/** Which way it leans and how much, -1..1: the pull that is on, or the one that comes within CUT.ahead. */
export const leanAt = (P, t) => { for (const p of P) if (t < p.t1) return t >= p.t0 - CUT.ahead - TURN ? p.side * (0.6 + 0.4 * min(1, p.v / CUT.most)) : 0; return 0; };
/** How far off the line it would be on average if nobody touched A or D, begun at x. */
export const idleOff = (P, secs, x = 0) => { let a = 0, n = 0; for (let t = 0; t < secs; t += DT, n++) { a += abs(x); x = clamp(x + pullAt(P, t) * DT, -EDGE, EDGE); } return a / n; };
/**
 * The pulls of one cut: [{ t0, t1, side, v, jerk }]. secs: how long the whole cut takes. jump: how much a worn saw jumps, 0..1. Whoever leaves A and D alone never gets better than OKAY: a row that would let him is thrown away and
 * made again, whether he begins on the line or beside it.
 */
export function pullsOf(seed, secs, jump = 0) {
  const R = dice(seed), at = ([a, b]) => a + (b - a) * R(), D = VARY.cut, need = D.bands[1] + 0.03, from = CUT.off[0], ok = (P) => [0, from, -from, CUT.off[1], -CUT.off[1]].every((x) => idleOff(P, secs, x) > need);
  const row = (change, hard = 1) => { const P = []; let side = R() < 0.5 ? -1 : 1; for (let t = CUT.ahead + TURN + 0.02; t < secs - 0.15;) { const t1 = t + at(CUT.long); P.push({ t0: t, t1, side, v: min(CUT.most, hard * at(CUT.hard) * D.drift * (1 + D.jump * jump)), jerk: CUT.jerk * jump }); const turns = R() < change; if (turns) side = -side; t = t1 + at(turns ? CUT.change : CUT.same); } return P; };
  let P; for (let i = 0; i < 200; i++) if (ok(P = row(i < 40 ? 0.65 : i < 80 ? 0.35 : 0, 1 + i / 150))) break; return P;
}

export function makeCutNow({ ctx, run, at: [x0, y0, z0], end = 'plain', seed = 0, held = false }) {
  const f = ctx.fence, H = handOn(ctx, 'rail'), hack = ctx.has?.('bandsaw') === false, level = LEVELS.findIndex((l) => l.spot === H.spot), lv = level < 0 ? TOP : level, secs = secsOf(lv, hack), bands = stopBands(H.spot, wideOf(ctx, 'cut')), D = VARY.cut, pulls = pullsOf(seed, secs, H.jump), R = dice(seed + 7), strokes = secs / round(secs / CUT.stroke);
  const shot = { tool: { name: hack ? 'hacksaw' : 'bandsaw', lv: lookOf('bandsaw') ?? PLAIN }, d: 0, over: null, x: (R() < 0.5 ? -1 : 1) * (CUT.off[0] + (CUT.off[1] - CUT.off[0]) * R()), lean: 0, path: new Float32Array(DEEP), sag: 0, fell: -1, end, od: f.spec.od.rail, black: f.spec.colour === 'black', stroke: 0.25, bands, secs };
  // t: seconds the blade has run. key: may A and D push (a key that was down when he got here, or that took the blade onto the line, is nothing until it has been up). armed: Space has been up. out: how it came out, since: how long ago
  let t = 0, key = !held, armed = false, beside = true, off = 0, at63 = 0, hum = 0, runs = false, out = null, since = 0, landed = false; const place = { x: x0, y: y0, z: z0 };

  const C = { shot, secs, pulls, bands, get going() { return t > 0; }, get out() { return out; }, get off() { return t > 0 ? off / min(t, secs) : 0; }, get t() { return t; }, get fallen() { return shot.fell >= DROP; }, /** He leaves with the end off already and nothing said about it yet: graded as it is. */ drop: () => (!out && shot.fell >= 0 ? graded(shot.over ?? 0, 0) : null), get over() { return !!out && shot.fell >= CUT.show && since >= 0.5; },
    /** The moment to let go is here, or a blink away. */ get lit() { const ms = shot.over ?? (t - secs) * 1000; return t > 0 && !out && ms >= -CUT.light && ms <= bands[1][0]; }, quiet, step };
  function quiet() { if (runs) { runs = false; ctx.emit('sawRun', { ...place, stop: 1 }); } }
  const wrote = (d, x) => { for (const to = floor(d * (DEEP - 1)); at63 <= to; at63++) shot.path[at63] = x; };

  function step(dt, input) {
    const raw = abs(input?.mx || 0) > KEY ? input.mx : input?.pad || 0, act = !!input?.act?.down; if (!raw) key = true; const mx = key ? clamp(raw, -1, 1) : 0; if (!act) armed = true; let done = null;
    if (!out) { if (act && armed) done = saw(dt, mx, input.late); else { quiet(); if (shot.d > 0) done = lift(input?.late); else line(dt, mx); } } else { since += dt; quiet(); if (since <= CALM + dt / 2) { const k = CLEAN[out.line] ** (dt / CALM); shot.x *= k; for (let i = 0; i < DEEP; i++) shot.path[i] *= k; } }
    shot.lean = near(shot.lean, t > 0 && shot.d < 1 && shot.fell < 0 ? leanAt(pulls, t) * CUT.lean : 0, CUT.lean / TURN * dt);
    if (shot.fell >= 0 && !(done && shot.fell === 0)) shot.fell += dt; if (!landed && shot.fell >= LAND) { landed = true; ctx.emit('clang', { x: x0, y: 0.2, z: z0, q: 0.7, cut: 1 }); } return done;
  }
  /** Nothing cut yet: the blade hangs over the pipe and goes where he pushes it. Close to the line it jumps onto it. */
  function line(dt, mx) {
    shot.x = clamp(shot.x + mx * CUT.slide * dt, -EDGE, EDGE); if (abs(shot.x) > CUT.snap) beside = true; else if (beside && mx) { beside = false; key = false; shot.x = 0; ctx.emit('tick', place); }
  }
  /** Space is down: it goes through. */
  function saw(dt, mx, late) {
    const was = min(t, secs); t += dt; runs = true; const T = min(t, secs), k = hack ? T / strokes % 1 : 0; shot.stroke = hack ? (k + 0.75) % 1 : 0.25;
    if (was < secs) {      // a hacksaw bites on its way forward and hardly at all on its way back. Whole strokes take as long as a steady blade
      const p = hack ? T + strokes / (2 * PI) * 0.98 * sin(2 * PI * k) : T; shot.d = T >= secs ? 1 : max(shot.d, min(0.9995, depthAt(p / secs)));
      const go = T - was; shot.x = clamp(shot.x + (pullAt(pulls, was) + mx * D.push) * go, -EDGE, EDGE); off += abs(shot.x) * go; wrote(shot.d, shot.x);
    }
    if (t >= secs) shot.over = (t - secs) * 1000; const [a, b, c] = CUT.sag, L = bands[1]; shot.sag = shot.over !== null ? b + (c - b) * min(1, shot.over / L[0]) : b * max(0, (shot.d - a) / (1 - a));
    const load = shot.d < 1 ? steelAt(shot.d) : shot.fell >= 0 && shot.over > L[1] ? 0.35 : 0.06; ctx.emit('sawRun', { ...place, load, ...(hack ? { hand: 1, gain: 0.25 + 0.75 * max(0, sin(2 * PI * shot.stroke)) } : null) });
    if ((hum -= dt) <= 0) { hum = hack ? 0.42 : 0.3; ctx.emit(hack ? 'hackSaw' : 'bandSaw', { ...place, y: y0 + 0.09 - 0.19 * shot.d, q: 0.7 }); ctx.kick(0.05); }      // what his friends hear, and the sparks on the fence
    if (shot.over !== null && shot.over >= L[0] && shot.fell < 0) shot.fell = 0;      // its last bit of steel lets go by itself
    return shot.over !== null && shot.over >= L[3] - 1e-6 ? graded(L[3], 0) : null;
  }
  /** Space is up with the blade in the pipe. */
  function lift(late) {
    if (shot.over === null && shot.d < CUT.nick) { t = off = shot.d = shot.sag = at63 = 0; shot.path.fill(0); return null; }      // only a scratch: he may line it up again
    return shot.over === null && shot.d < CUT.stay ? null : graded(shot.over ?? (t - secs) * 1000, late);
  }
  function graded(ms, late) {
    const g = gradeAt(ms, bands, late), m = off / min(t, secs), k = zone(m, D.bands), step1 = min(g.step, k); presses.push({ job: 'cut', ms: round(ms), step: g.step }); quiet(); if (shot.fell < 0) shot.fell = 0;
    return out = { q: GRADES[step1].q, step: step1, stop: g.step, line: k, side: step1 === PERFECT ? 0 : g.side, ms, off: m, word: k < g.step ? 'crooked cut' : g.step === PERFECT ? '' : ms < 0 ? 'left too long' : 'cut too short' };
  }
  return C;
}

// fence/passes/farm.js: farm fence, the pieces of work. No three.js. What the fence is made of: fence/farm.js.
//
// Everything lies along the line already (play/farmload.js brings it there), so it is one stretch of work after the other:
//   fset     hold Space to walk the post up and into its hole. Hold to shovel dirt in, A D keep it plumb. Three taps with the digging bar a layer.
//   (the line posts are driven: fence/passes/drive.js, the same as on any other fence)
//   fbrace   lift the rail (hold, let go at the ring), two taps an end with the hammer, then hold to twist the wire. Too far and it breaks. Q: leave it off
//   fwire    staple the wire to the first post, roll it out (W pushes, it picks up speed, S holds it back), stand it up, pick what stretches it (WAYS
//            in fence/farm.js) and stretch it, staple it off. A post with no brace or a loose one goes over as you pull; pull too hard and a brace lets go
//   fclip    three staples on a wood post, two clips on a T-post, the top one first
//   fhot     a tap an insulator, hold to wind the hot wire tight
//   fplug    a tap on the ring plugs it in at the energizer, funplug pulls it out again (what a live one does to you: play/hotwire.js)
//   gate     fence/passes/gate.js with a chain at the end of it
// For the pretend players (fence/farmbots.js) every pass says P.mode: walk, hold (let go at 1), beat (tap on 0), fill, twist, roll, pull, none.
import { clamp, lerp, near, ramp, wob, lane, pullTo, AWAY, handOn, stretch, pullJump, makeCrank, tapPace } from './common.js'; import { standOn } from '../route.js'; import { VARY, how, count, squeeze, squeezeQ } from '../vary.js';
import { beatQ, fallQ, beatBands, fallBands, row, note as say, LETGO, tighten, inBands, zone, PERFECT, GRADES } from '../grade.js';
import { pullQ, pullWord, PULL, pullScale, pullScaleOf, words, makeLock, flung, capped, inTune, beside } from './mesh.js'; import { handy, inGroove, quickOf, feetOf, toward, bandsOf, gradeAt } from '../now/grammar.js'; import { toolOf } from '../now/tool.js'; import { PULL as DIAL, STAPLE, CLIP, START, GRAB } from '../now/dials.js';
import { makeFling, flingOf } from './fling.js';
import { makeGate } from './gate.js';
import { leanRight, setLeanRight, missOf, lineQ, D2R } from '../model.js';
import { FARM, dugOnes, bracesOf, braceAt, braceHold, giveOf, openBrace, WAYS, wayOf, HOT, plugAt, rollOut } from '../farm.js';

const { hypot, min, max, abs, sin, cos, sign, sqrt, PI } = Math;
/** Every number to tune. Guesses until the owner says how his crews do it. */
export const WORK = {
  back: 11, carry: 7.5,                          // walking, feet a second
  layers: { big: 3, brace: 2 }, shovel: 1.7, tamps: 3, beat: 0.62,      // layers of dirt in a hole, seconds to shovel one in, blows a layer, seconds between blows
  twist: 0.5, snap: 1.3,                         // how fast the brace wire tightens, and where it breaks
  push: 2.4, coast: 0.8, hold: 5.5, away: 8.8, cruise: 7,      // the roll: how fast it picks up, slows by itself, slows when you hold it back; past `away` ft a second it is gone
  pull: 0.32, break: 1.24, pop: 1.1, weak: 0.72, // the come-along; a brace weaker than `weak` lets go when the pull passes `pop`
};
const PAY = { tip: 10, big: 34, brace: 24, rail: 14, spike: 5, twist: 26, tie: 5, roll: 0, up: 16, pull: 3.4, staple: 4, clip: 5, ins: 6, wind: 30, plug: 20 }, NEAR = 1.2, SLIPS = [0.32, 0.6], TOP3 = [3.7, 2.3, 0.9];      // SLIPS: where a rusty come-along jumps a tooth, the same as on chain link (mesh.js)

/** What every farm pass shares: walking up to things, standing at them, holding to lift. */
function core(ctx, kind, side, more) {
  const f = ctx.fence, foot = !!ctx.foot?.(), P = { kind, side, progress: 0, done: false, phase: 'walk', mode: 'walk', t: 0, err: null, lift: 0, help: 0, near: 99, lane: lane(f, side), foot, walks: false, ...more }; let leg = null, grab = 9.5, best = 1e9, slid = 0, last = 0;
  /** Walk to (x, z). by himself when auto, else W. True when he is there. */
  P.walk = (player, x, z, auto = false, v = WORK.back) => {
    const d = hypot(x - player.x, z - player.z); P.near = d; if (foot) {      // he goes there himself, and it takes hold of him for the last few feet
      P.mode = 'walk'; player.mode = 'walk'; player.facing = 0; slid = d < grab ? slid + max(0, P.t - last) : 0; last = P.t;
      if (d < NEAR || slid > 1.4) { player.path = { ax: player.x, az: player.z, bx: x, bz: z, side: 0, max: 0 }; P.walks = false; leg = null; grab = 4.6; best = 1e9; slid = 0; return true; }
      if (d > grab) { leg = null; player.path = null; player.top = 14; P.walks = true; P.want = () => ({ x, z }); best = min(best, d); if (d > best + 16) P.quit = true; return false; }
      P.walks = false; auto = true; v = 8;
    } P.near = d; P.mode = 'walk'; player.mode = 'walk'; player.facing = 0;
    if (d < NEAR) { player.path = { ax: player.x, az: player.z, bx: x, bz: z, side: 0, max: 0 }; leg = null; return true; }
    if (!leg || hypot(leg.bx - x, leg.bz - z) > 0.5) leg = { ax: player.x, az: player.z, bx: x, bz: z };
    player.path = { ...leg, side: 0, to: 1, max: min(v * (0.9 + 0.2 * ctx.flow()), sqrt(26 * d) + 0.6), auto }; return false;
  };
  /** Face the work and stand still. */
  P.stand = (player, x, z) => { leg = null; P.walks = false; player.path = { ax: player.x, az: player.z, bx: x, bz: z, side: 0, max: 0 }; player.mode = 'walk'; };
  P.pause = () => true;
  P.cam = () => ({ dist: 11, height: 5.6, yaw: -0.5 * P.lane.st, look: P.look || null, k: 2.3 });
  return P;
}
/**
 * A player on his own feet, at the staples, the clips and the wire (P.N, handy() in fence/now/grammar.js): nobody walks him. Where the work takes hold of him he is slid GRAB.slide ft along the fence at the most.
 * When he is not there yet (it let go and threw him, the brace is up the line) he walks, and nothing he does drops the work: only E.
 */
const NEAR1 = 6.6;
function ownFeet(P) {
  let goal = null, first = true;
  P.walk = (player, x, z) => {
    const L = P.lane, off = (q) => (q.x - L.ox) * L.rx + (q.z - L.oz) * L.rz, d = hypot(x - player.x, z - player.z); P.near = d; P.mode = 'walk'; player.mode = 'walk'; player.facing = 0; if (!goal || hypot(goal.x - x, goal.z - z) > 0.5) goal = { x, z, to: null }; if (goal.to && hypot(goal.to[0] - player.x, goal.to[1] - player.z) > goal.d + 1) goal.to = null;
    if (!goal.to) {
      if (!(d < (first ? NEAR1 : 5) && (first || abs(L.along({ x, z }) - L.along(player)) <= GRAB.slide))) { player.path = null; player.top = 14; P.walks = true; P.onIt = false; P.want = () => ({ x, z }); first = false; return false; }
      goal.to = beside(L, player, L.along({ x, z }), off({ x, z })); goal.d = hypot(goal.to[0] - player.x, goal.to[1] - player.z); goal.t = P.t; first = false;
    }
    P.walks = false; const dx = goal.to[0] - player.x, dz = goal.to[1] - player.z, q = hypot(dx, dz); if (q < 0.3 || P.t - goal.t > 1) { goal.d = 0.5; P.onIt = false; player.path = { ax: player.x, az: player.z, bx: x + L.ux * 0.01, bz: z + L.uz * 0.01, side: 0, max: 0 }; return true; }
    P.onIt = true; player.path = { ax: player.x - dx / q, az: player.z - dz / q, bx: goal.to[0] + dx / q * 0.02, bz: goal.to[1] + dz / q * 0.02, side: 0, max: min(12, sqrt(40 * q) + 0.6), auto: true }; return false;
  };
}
const blankNow = (job, how, n) => ({ job, name: '', how, state: 'start', i: 0, marks: [], bands: [[0, 0, 0, 0], [0, 0, 0, 0]], hold: null, lit: 0, last: null, run: 0, hot: false, dots: Array(n).fill(-1), sum: null, shot: null, left: '', say: '' });
const blankLast = (lead) => ({ step: 0, side: 0, age: 9, to: 0, miss: false, n: 0, x: 0, y: 0, z: 0, big: 1, lead });
/**
 * Three staples in a wood post (NEXT-fun.md 3.7). at: [x, y, z] of each. k0: how many are in. One clock for all of them: the first is due at STAPLE.first, then one every STAPLE.every. A press is for the one it is near.
 * One he lets go by is left proud and the count goes on. No press at all: round again, and after START.rounds of that it lets go of him with nothing in the books. done(k, q, miss): one staple, in order.
 */
function nails(ctx, at, k0, done, now0 = null) {
  const tool = toolOf(ctx, 'staple'), K = tool.pace, LEAD = 1.1 / K, EVERY = STAPLE.every / K, WIN = tool.win(STAPLE.win);      // the hammer's level: the count goes at its pace
  const n = at.length, now = now0 || blankNow('staple', 'press', n), last = blankLast(LEAD), M = at.map((p) => ({ to: 0, lead: LEAD, x: p[0], y: p[1], z: p[2], big: 1 })), held = []; let t = -1, quick = 1, i = k0, any = false, rounds = 0, missed = 0, runs = 0, ticked = k0 - 1, armed = false; for (let k = 0; k < k0; k++) now.dots[k] = 3;
  const place = (k) => ({ x: at[k][0], y: at[k][1], z: at[k][2] }), due = (k) => STAPLE.first / K + (k - k0) * EVERY, mark = (k, step, side, miss, to) => { Object.assign(last, place(k), { step, side, miss, to, age: 0 }); last.n++; now.last = last; now.dots[k] = step; }; now.tool = tool.title;
  const S = {
    now, quit: false, done: k0 >= n, age(dt) { last.age += dt; },
    step(dt, act, help, late) {
      if (S.done || S.quit) return; tool.spent(); quick = toward(quick, quickOf(ctx, 'staple', WIN[0]), t < 0 ? 9 : dt); const c = feetOf(quick, EVERY), lead = LEAD / quick;      // in the groove (play/groove.js): the count goes faster, c, and the ring closes faster still
      if (t < 0) { t = 0; ctx.emit('jobOpen', place(i)); } else t += dt * c; if (!act?.down) armed = true; last.lead = lead;
      const b = bandsOf(WIN, { wide: (help ? STAPLE.help : 1) / quick, half: EVERY * 500 / c }); for (let e = 0; e < 2; e++) for (let j = 0; j < 4; j++) now.bands[e][j] = b[e][j]; now.hot = inGroove(ctx, 'staple'); now.state = 'go';
      if (i < n && ticked < i && t >= due(i)) { ticked = i; ctx.emit('tick', place(i)); }
      while (i < n && (t - due(i)) * 1000 / c > b[1][3] + late + 0.5) { held.push(i); runs = 0; mark(i, 0, 1, true, 0); if (any) ctx.emit('pieceMiss', place(i)); i++; if (any) book(); }
      if (i < n && armed && act?.pressed) { const ms = (t - due(i)) * 1000 / c, g = gradeAt(ms, b, late); if (g.step >= 1) { any = true; book(); mark(i, g.step, g.side, false, -ms / 1000); runs = g.step === PERFECT ? runs + 1 : 0; const k = i++; say(g.side < 0 ? 'too soon' : g.side > 0 ? 'too late' : ''); done(k, g.q, false); } }
      now.i = min(i, n - 1); now.run = runs; now.marks.length = 0; now.lit = 0;
      if (i >= n) { if (!any) { if (t < due(n - 1) + START.rest + WIN[3] / 1000) return; if (++rounds >= START.rounds) { S.quit = true; return; } held.length = 0; i = k0; ticked = k0 - 1; t = 0; for (let k = k0; k < n; k++) now.dots[k] = -1; return; } S.done = true; now.state = 'done'; now.sum = { missed, clean: 0, best: false }; ctx.emit('jobDone', place(n - 1)); return; }
      for (let k = i; k < n; k++) { M[k].to = (due(k) - t) / c; M[k].lead = lead; if (M[k].to <= lead) now.marks.push(M[k]); } const ms = (t - due(i)) * 1000 / c; now.lit = ms >= -b[0][0] && ms <= b[1][0] ? 2 : ms < 0 && ms >= -140 ? 1 : 0;
    },
  };
  function book() { for (const k of held) { missed++; say(''); done(k, 0, true); } held.length = 0; }
  return S;
}
/** Clips on a T-post (3.7): hold, the arc fills in CLIP.fill seconds (longer with worse pliers), let go when it is full. A touch is nothing. Held CLIP.most seconds too long it is on, badly. There is no clock on it until he holds. */
function twists(ctx, at, k0, done, now0 = null) {
  const tool = toolOf(ctx, 'clip'), FILL = CLIP.fill / tool.pace, WIN = tool.win(CLIP.win), n = at.length, now = now0 || blankNow('clip', 'hold', n), last = { ...blankLast(FILL), hold: 1 }, M = { to: 0, lead: FILL, x: 0, y: 0, z: 0, big: 1 }; let i = k0, held = -1, quick = 1, open = false, armed = false, idle = 0, full = false; for (let k = 0; k < k0; k++) now.dots[k] = 3; const place = (k) => ({ x: at[k][0], y: at[k][1], z: at[k][2] }); now.tool = tool.title;
  const S = {
    now, quit: false, done: k0 >= n, age(dt) { last.age += dt; },
    step(dt, act, help, late) {
      if (S.done) return; tool.spent(); if (!open) { open = true; ctx.emit('jobOpen', place(i)); } if (!act?.down) armed = true; now.state = 'go';
      // in the groove the arc fills faster
      quick = toward(quick, quickOf(ctx, 'clip', WIN[0]), held < 0 ? 9 : dt); const b = bandsOf(WIN, { wide: (help ? STAPLE.help : 1) / quick }); M.lead = last.lead = FILL / quick; for (let e = 0; e < 2; e++) for (let j = 0; j < 4; j++) now.bands[e][j] = b[e][j]; now.hot = inGroove(ctx, 'clip');
      if (held < 0) { idle += dt; if (armed && act?.pressed) { held = 0; full = false; } } else if (act?.down) held += dt * quick; let over = held < 0 ? 0 : (held - FILL) * 1000 / quick;
      if (held >= FILL && !full) { full = true; ctx.emit('tick', place(i)); }
      if (held >= 0 && (!act?.down || over >= CLIP.most * 1000)) {
        const h = held / FILL; held = -1; idle = 0; armed = !act?.down; if (over >= -b[0][3]) { const g = gradeAt(over, b, late), step = max(1, g.step); Object.assign(last, place(i), { step, side: g.side, miss: false, to: 0, age: 0, hold: h }); last.n++; now.last = last; now.dots[i] = step; say(g.side < 0 ? LETGO[0] : g.side > 0 ? LETGO[1] : ''); const k = i++; done(k, GRADES[step].q, false); }
      }
      now.i = min(i, n - 1); now.marks.length = 0; now.hold = null; now.lit = 0; if (i >= n) { S.done = true; now.state = 'done'; now.sum = { missed: 0, clean: 0, best: false }; ctx.emit('jobDone', place(n - 1)); return; }
      Object.assign(M, place(i)); now.marks.push(M); if (held >= 0) { now.hold = held / FILL; over = (held - FILL) * 1000 / quick; M.to = -over / 1000; now.lit = over >= -b[0][0] && over <= b[1][0] ? 2 : 0; } else M.to = -idle;
    },
  };
  return S;
}
/** How long a stretch of farm wire is the middling one, for a pull (STRETCH, common.js): the runs are longer here. fast: the quickest a machine comes up. */
const EVEN = 110, FAST = 1.6, STEADY = { spot: 1, jump: 0 };
/** Hold to lift, let go when the ring closes. Returns how good it was, or null while it is still going on. */
function lifting(P, act, dt, k = 0.75, room = 1, jump = 0) { if (act.down) P.lift = min(1.5, P.lift + dt * (k + 0.35 * P.help - 0.2 * P.lift)); else if (P.lift < 0.7) P.lift = max(0, P.lift - dt * 1.2); const v = P.lift - 1 + jump; P.err = v * 2.4; P.mode = 'hold'; if (act.down || P.lift < 0.7) return null; const q = fallQ(v, 0.04 + 0.04 * P.help, 0.22, LETGO); return room === 1 ? q : inBands(q, v * 2.4, tighten(LIFT(P), room)); }
/** The scale the ring shows: for a lift, for a tap in time, for a post that leans, for the roll. */
const LIFT = (P) => fallBands(0.04 + 0.04 * P.help, 0.22, 2.4), BEAT = (P) => beatBands(0.23 + 0.1 * P.help), PLUMB = fallBands(0.7, 5.3), ROLLED = [0.4, 0.625, 0.94, 1.25], ROLL = 0.18;
/** Blows that come round by themselves: tap as each one lands. Returns how good it was, or null. Off the ring, or gone past, it lands badly and he carries on. once: gone past, it just comes round again. */
function beats(P, act, dt, every = WORK.beat, w = 0.23, once = false) {
  P.beat = (P.beat ?? 0) + dt; P.err = (P.beat - every) * 2.2; P.mode = 'beat';
  if ((act.pressed && P.beat > 0.2) || (P.err > 0.8 && !once)) { const q = beatQ(P.err, w + 0.1 * P.help); P.beat = 0; return q; } if (P.err > 0.8) P.beat = 0; return null;
}
/** A staple (fence/vary.js): hold to swing the hammer back, let go at the top. In the groove one tap as the ring closes, and it comes round quicker. Returns how good it was, or null. */
function staple(ctx, P, act, dt, every) {
  const D = VARY.staple; if (!P.sw) { P.how = how(ctx, 'staple'); P.job = 'staple'; } let q = null;
  if (P.how !== 'full') q = beats(P, act, dt, P.how === 'short' ? D.again : every);
  else { P.mode = 'hold'; P.beat = 0; if (!P.sw && act.pressed) P.sw = { k: 0 }; P.lift = P.sw?.k || 0; P.err = (P.lift - 1) * 2.4; if (P.sw) { const k = squeeze(P.sw, act, dt * (1 + 0.35 * P.help), D); P.lift = P.sw.k; if (k !== null) { P.sw = null; P.lift = 0; if (k) q = squeezeQ(k, D); } } }
  if (q !== null) count(ctx, 'staple', q); return q;
}
/** What the screen shows for it. */
const stapleSays = (P, old, more) => (P.how !== 'full' ? { ring: true, err: P.err, bands: BEAT(P), key: ['Space', old] } : { on: true, vary: { k: 'dial', v: P.sw?.k || 0, bands: VARY.staple.bands, on: !!P.sw, near: true }, ...(P.sw && P.sw.k > 1 - VARY.staple.bands[0][0] ? { label: 'Let go!' } : { key: ['Space', `hold to swing the hammer back, let go in the bright part (${more})`] }) });
/** Where he is to go. When he does his own walking the words only show while he has to. */
const to = (P, w) => (P.foot ? { label: P.walks ? w[0].toUpperCase() + w.slice(1) : '' } : { key: ['W', w] });
/** Which side of the fence he walked up on: he works from there. 1 is the inside. */
const sideOf = (sd, st) => (st && (st.x - sd.ax) * sd.nx + (st.z - sd.az) * sd.nz < -0.3 ? -1 : 1);
const inside = (sd, x, z, d = 1.9) => [x + sd.nx * d, z + sd.nz * d], Y = (y) => max(0.6, y);

// ── 1. The big posts and the brace posts: in the hole first, then the dirt back, tamped ──
export function makeFSet(ctx, side, taken = null) {
  const f = ctx.fence, only = ctx.aim?.post || null, all = dugOnes(f, side), open = () => all.filter((p) => (p.state === 'hole' || p.state === 'post') && !taken?.(p) && (!only || p === only)), count = all.filter((p) => p.state !== 'set').length;
  const P = core(ctx, 'fset', side, { count, post: open()[0] || null, lean: 0, fill: 0 }), L = P.lane; P.done = !P.post; P.progress = P.done ? 1 : 0;
  let leanV = 0, q0 = 0.8, qs = [], wait = 0, spade = 0, first = true, drop = 0; const layers = (p) => WORK.layers[p.ft] || 3;
  /** The nearest one still to do. */
  const next = (st) => { const o = open(); let b = null, bd = 1e9; for (const p of o) { const d = hypot(p.x - st.x, p.z - st.z); if (d < bd) { bd = d; b = p; } } P.post = b; P.progress = 1 - all.filter((p) => p.state !== 'set').length / max(1, count); P.phase = 'walk'; P.lift = 0; if (!b) { P.done = true; P.progress = 1; } };
  const spot = (p) => { const s = clamp(L.ofPost(p) - 1.6, 0.4, max(0.5, L.len - 0.4)); return L.at(s, L.st * 1.9); };
  P.enter = (st) => { if (P.foot) standOn(f, L, st, 1.9); return P.post ? spot(P.post) : L.at(2, L.inR * 2); };
  const start = (p) => { P.lean = p.state === 'post' ? leanRight(p, L.ux, L.uz) : 0; leanV = 0; qs = p.firmQ || (p.firmQ = p.firm != null ? [p.firm] : []); P.beat = 0; P.n = 0; P.fill = (p.fill || 0) * layers(p) - (p.lay || 0); P.lift = p.tip != null && p.state === 'post' ? 1 - p.tip : 0; P.phase = p.state === 'post' && !(p.tip > 0) ? (P.fill >= 1 ? 'tamp' : 'fill') : 'tip'; };
  const finish = (p) => {
    const plumb = 1 - ramp(abs(P.lean), 0.7, 6), firm = qs.length ? qs.reduce((a, b) => a + b, 0) / qs.length : 0.5, q = clamp(0.5 * plumb + 0.36 * firm + 0.14 * q0); setLeanRight(p, abs(P.lean) < 0.3 ? 0 : P.lean, L.ux, L.uz);
    Object.assign(p, { state: 'set', fill: 1, tip: 0, drop: 0, high: 0, firm, setQ: q, q: (0.3 * (p.digQ ?? q) + 0.7 * q) * lerp(0.5, 1, lineQ(p)) }); if (ctx.who !== undefined) p.who = ctx.who;
    if (p.lean > 5) ctx.emit('crooked', { x: p.x, y: 3, z: p.z, q: lineQ(p), lean: p.lean }); ctx.emit('postSet', { x: p.x, y: 0.1, z: p.z, q, terminal: p.terminal }); ctx.hit(q, PAY[p.ft] || 24, { x: p.x, y: FARM.top[p.ft] + 0.8, z: p.z });
  };
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; P.err = null; P.help = ctx.help?.() || 0; if (first) { first = false; next(player); if (P.done) return; }
    const act = input.act || {}, p = P.post; player.carry = null; if (p.state === 'set' || (taken?.(p) && P.phase === 'walk')) return next(player); P.look = { x: p.x, y: 2.4, z: p.z };
    if (P.phase === 'walk') { const [x, z] = spot(p); player.pose = 'walk'; if (P.walk(player, x, z)) { start(p); wait = 0.15; } return; }
    P.stand(player, p.x, p.z); if (wait > 0) { wait -= dt; P.mode = 'none'; player.pose = 'set'; return; }
    if (P.phase === 'tip') {                                     // up off the grass, over the hole, and in it goes
      player.pose = 'set'; const q = lifting(P, act, dt, 0.7); if (P.lift > 0.02 && p.state === 'hole') { p.state = 'post'; p.fill = p.fill || 0; p.lay = p.lay || 0; } p.tip = max(0, 1 - P.lift);
      if (q !== null) { q0 = q; p.tip = 0; p.state = 'post'; drop = 0.22; p.drop = 1; P.lean = (wob(p.id + 5, 2.2) > 0 ? 1 : -1) * (1.5 + 4 * (1 - q)) + leanRight(p, L.ux, L.uz) * 0.4; leanV = sign(P.lean) * 12; ctx.hit(q, PAY.tip, { x: p.x, y: 5.4, z: p.z }); ctx.emit('postDrop', { x: p.x, y: 0, z: p.z, q: 1, terminal: true }); ctx.kick(0.5); P.phase = 'fill'; wait = 0.3; }
      return;
    }
    if (p.drop > 0) { drop -= dt; p.drop = max(0, drop / 0.22); }
    // it stands loose in the hole: A D (or W S from the side) keep it plumb, and every tamped layer holds it more
    const free = 1 / (1 + 2.2 * (p.lay || 0) + 0.8 * clamp(P.fill)), mx = push(input, L);
    leanV += (mx * 70 * free * (1 + 0.4 * P.help) + wob(p.id + 11, P.t * 0.9) * 15 * free * (1 - 0.5 * P.help) + P.lean * 1.6 * free) * dt; leanV -= leanV * (4 + 5 * (p.lay || 0)) * dt; P.lean = clamp(P.lean + leanV * dt, -13, 13); if (abs(P.lean) >= 13) leanV = 0; setLeanRight(p, P.lean, L.ux, L.uz);
    const N = layers(p);
    if (P.phase === 'fill') {
      P.mode = 'fill'; player.pose = 'dig'; player.carry = 'shovel';
      if (act.down) { P.fill = min(1, P.fill + dt / WORK.shovel * (1 + 0.8 * P.help) * (1 + 0.2 * ctx.flow()) * (ctx.pace?.('fset') ?? 1)); spade -= dt; if (spade <= 0) { spade = 0.42; ctx.emit('dirt', { x: p.x, y: 0.2, z: p.z, q: 0.7, soil: p.ground.soil, color: p.ground.dirt }); } } else player.pose = 'idle';
      p.fill = min(1, ((p.lay || 0) + P.fill) / N); if (P.fill >= 1) { P.phase = 'tamp'; P.n = 0; P.beat = 0; wait = 0.15; } return;
    }
    player.pose = 'pry'; player.carry = 'bar'; player.gas = clamp(1 - abs(P.err ?? 0)); const q = beats(P, act, dt);
    if (q !== null) {
      qs.push(q); ctx.grade(q, { x: p.x, y: 2.6, z: p.z }); p.firm = qs.reduce((a, b) => a + b, 0) / qs.length; P.n++; leanV += wob(p.id + 3, qs.length * 1.7) * 9 * (1.2 - q) * free; ctx.emit('bite', { x: p.x, y: 0.1, z: p.z, q: 0.3 + 0.5 * q, post: true }); ctx.kick(0.1 + 0.12 * q);
      if (P.n >= WORK.tamps) { p.lay = (p.lay || 0) + 1; P.fill = 0; if (p.lay >= N) { finish(p); next(player); } else P.phase = 'fill'; wait = 0.12; }
    }
  };
  /** What the post is worth: plumb, how firm it is tamped, how it went in. The live word and the pay both come from here. */
  const worth = () => clamp(0.5 * (1 - ramp(abs(P.lean), 0.7, 6)) + 0.36 * (qs.length ? qs.reduce((a, b) => a + b, 0) / qs.length : 1) + 0.14 * q0), scale = () => ({ live: [row('Plumb', P.lean, PLUMB)], sofar: worth() });
  P.guide = () => {
    const p = P.post; if (!p) return { x: 0, z: 0, label: '' }; const at = { x: p.x, y: 0.4, z: p.z }, lean = P.lean, N = layers(p), or = abs(lean) > 1.6 ? { or: ['A D', lean > 0 ? 'push it left, it is leaning' : 'push it right, it is leaning'] } : {};
    if (P.phase === 'walk') return { ...at, ...to(P, p.ft === 'big' ? 'to the next big post' : 'to the next brace post'), mark: [p.x, 3, p.z, p.ft === 'big' ? 'Big post' : 'Brace post'] };
    if (P.phase === 'tip') return { ...at, y: 3, ring: true, err: P.err, bands: LIFT(P), hold: true, ...(P.lift >= 0.7 && abs(P.lift - 1) < 0.08 ? { label: 'Let go!' } : { key: ['Space', 'hold to walk the post up. Let go when the ring closes'] }) };
    if (P.phase === 'fill') return { ...at, fill: p.fill, lean, on: true, ...scale(), key: ['Space', `hold to shovel the dirt back in (layer ${min(N, (p.lay || 0) + 1)} of ${N})`], ...or };
    return { ...at, ring: true, err: P.err, bands: BEAT(P), lean, on: true, ...scale(), key: ['Space', `tamp it with the bar, tap on the ring (${P.n + 1} of ${WORK.tamps})`], ...or };
  };
  return P;
}
/** The push follows the picture, the way fence/passes/set.js does it: A D while the lean runs across the screen, W S once the camera has come round. */
let deepOn = false;
function push(input, L) { const y = input.yaw; if (typeof y !== 'number') return input.mx || 0; const rx = -L.uz, rz = L.ux, a = cos(y) * rx - sin(y) * rz, b = -sin(y) * rx - cos(y) * rz; if (deepOn ? abs(a) > 0.8 : abs(a) < 0.6) deepOn = !deepOn; return (deepOn ? input.my || 0 : input.mx || 0) * ((deepOn ? b : a) < 0 ? -1 : 1); }

// ── the brace wire: hold to twist. Used for a new brace, and to put one right that let go ──
function twisting(ctx, P, b, act, dt, at) {
  P.mode = 'twist'; const was = P.T; if (act.down) { P.T += dt * WORK.twist * (P.T < 0.5 ? 1.25 : lerp(1.1, 0.5, ramp(P.T, 0.5, 1))) * (1 + 0.5 * P.help) * (ctx.pace?.('fbrace') ?? 1); P.click = (P.click || 0) - dt; if (P.click <= 0) { P.click = 0.16; ctx.emit('ratchet', { ...at, q: clamp(P.T), wire: 1 }); } }
  b.tw = P.T; P.err = (P.T - 1) * 2.2; if (P.T >= WORK.snap) { P.T = 0; b.tw = 0; ctx.miss(0.5, 'too tight, it broke'); ctx.kick(0.5); ctx.emit('creak', { ...at, q: 1 }); ctx.emit('digNote', { text: 'The brace wire broke. New wire, and not so tight' }); return -1; }
  if (P.T > 1.12 && was <= 1.12) ctx.emit('creak', { ...at, q: 0.7 }); if (act.down || P.T < 0.78) return null; say(pullWord(P.T)); return pullQ(P.T);
}
const TWIST = PULL.map((l) => l.map((v) => v * 2.2)), twistWords = (P) => (P.T > 1.08 ? { label: 'Let go! It is going to break!' } : P.T > 0.95 ? { label: 'Now! Let go' } : { key: ['Space', P.T > 0.15 ? 'keep twisting. Let go when the ring closes' : 'hold to twist the brace wire tight'] });

// ── 3. The braces ──
export function makeFBrace(ctx, side) {
  const f = ctx.fence, only = ctx.aim?.brace || null, all = bracesOf(f, side), can = (b) => openBrace(b) && (!only || b === only) && f.posts[b.a].state === 'set' && f.posts[b.b].state === 'set', count = all.filter(openBrace).length;
  const P = core(ctx, 'fbrace', side, { count, brace: all.find(can) || null, T: 0, k: 0 }), L = P.lane; P.done = !P.brace; P.progress = P.done ? 1 : 0; let wait = 0, first = true;
  const A = (b) => f.posts[b.a], Bp = (b) => f.posts[b.b], mid = (b) => [(A(b).x + Bp(b).x) / 2, (A(b).z + Bp(b).z) / 2];
  const next = (st) => { let n = null, bd = 1e9; for (const b of all) if (can(b)) { const [x, z] = mid(b), d = hypot(x - st.x, z - st.z); if (d < bd) { bd = d; n = b; } } P.brace = n; P.phase = 'walk'; P.lift = 0; P.progress = 1 - all.filter(openBrace).length / max(1, count); if (!n) { P.done = true; P.progress = 1; } };
  const skip = (b, st) => { b.state = 'skip'; b.lift = 0; ctx.miss(0.6, null); ctx.emit('digNote', { text: 'No brace on this end. Mind it when you stretch the wire' }); next(st); };
  let sg = 1; const ins = (x, z, d) => inside(side, x, z, d * sg);
  P.enter = (st) => { if (P.foot) sg = sideOf(side, st); const [x, z] = P.brace ? mid(P.brace) : L.at(2); return ins(x, z, 2.2); };
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; P.err = null; P.help = ctx.help?.() || 0; if (first) { first = false; next(player); if (P.done) return; }
    const act = input.act || {}, b = P.brace, [mx, mz] = mid(b); player.carry = null; if (!openBrace(b)) return next(player); P.look = { x: mx, y: 2.2, z: mz };
    if (P.phase === 'walk') {
      const [x, z] = ins(mx, mz, 2.1); player.pose = 'walk'; if (P.near < 9 && input.alt?.pressed && b.state === 'none') return skip(b, player);
      if (P.walk(player, x, z)) { P.T = 0; P.beat = 0; P.k = b.sp || 0; P.lift = b.state === 'none' ? b.lift || 0 : 1; P.phase = b.state === 'none' ? 'lift' : b.sp < 2 && b.state !== 'pop' ? 'spike' : 'wrap'; P.wrap = 0; wait = 0.12; } return;
    }
    if (P.phase === 'lift') {
      if (input.alt?.pressed && P.lift < 0.3) return skip(b, player); P.stand(player, mx, mz); player.pose = 'rail'; if (wait > 0) { wait -= dt; P.mode = 'none'; return; } const q = lifting(P, act, dt, 0.8); b.lift = min(1, P.lift);
      if (q !== null) { b.lift = 1; b.state = 'rail'; b.sq = q; b.sp = 0; P.k = 0; P.beat = 0; ctx.hit(q, PAY.rail, { x: mx, y: 5, z: mz }); ctx.emit('postDrop', { x: mx, y: FARM.braceY, z: mz, q, gate: true }); ctx.kick(0.25); P.phase = 'spike'; wait = 0.15; } return;
    }
    if (P.phase === 'spike') {                                   // two spikes an end, the big post first
      const o = P.k < 1 ? A(b) : Bp(b), n = P.k < 1 ? Bp(b) : A(b), d = hypot(n.x - o.x, n.z - o.z) || 1, [x, z] = ins(o.x + (n.x - o.x) / d * 1.1, o.z + (n.z - o.z) / d * 1.1, 1.8); player.pose = 'tie'; player.carry = 'hammer';
      if (!P.walk(player, x, z, true)) return; P.stand(player, o.x, o.z); if (wait > 0) { wait -= dt; P.mode = 'none'; return; } const q = beats(P, act, dt, 0.55);
      if (q !== null) { P.k += 0.5; b.sp = P.k; b.sq = (b.sq * (P.k * 2) + q) / (P.k * 2 + 1); ctx.hit(q, PAY.spike, { x: o.x, y: FARM.braceY + 1.2, z: o.z }); ctx.emit('knockNail', { x: o.x, y: FARM.braceY, z: o.z, q }); ctx.kick(0.1); if (P.k >= 2) { P.phase = 'wrap'; P.wrap = 0; } else if (P.k === 1) wait = 0.1; } return;
    }
    const [x, z] = ins(mx, mz, 1.7); player.carry = null;
    if (P.phase === 'wrap') { player.pose = 'stoop'; if (!P.walk(player, x, z, true)) return; P.stand(player, mx, mz); P.mode = 'none'; P.wrap += dt * (1 + 0.6 * P.help); b.tw = min(0.04, P.wrap * 0.04); if (P.wrap > 1.1) { P.phase = 'twist'; P.T = 0.02; ctx.emit('railStep', { x: mx, y: 2, z: mz, q: 0.6 }); } return; }      // the wire goes round both posts, top of the one to the foot of the other
    P.stand(player, mx, mz); player.pose = 'tie'; player.carry = 'twiststick'; const q = twisting(ctx, P, b, act, dt, { x: mx, y: 2, z: mz }); if (q === -1) { P.phase = 'wrap'; P.wrap = 0; return; }
    if (q !== null) { b.state = 'done'; b.q = clamp(0.35 * b.sq + 0.65 * q); ctx.hit(q, PAY.twist, { x: mx, y: 5, z: mz }); ctx.emit('railJoin', { x: mx, y: 2, z: mz, q }); ctx.kick(0.3); next(player); }
  };
  P.guide = () => {
    const b = P.brace; if (!b) return { x: 0, z: 0, label: '' }; const [x, z] = mid(b), at = { x, y: 2.2, z };
    if (P.phase === 'walk') return { ...at, ...to(P, b.state === 'pop' ? 'back to the brace that let go' : 'to the brace'), mark: [x, 4.6, z, 'Brace'], ...(P.near < 9 && b.state === 'none' ? { or: ['Q', 'leave this one off'] } : {}) };
    if (P.phase === 'lift') return { ...at, y: 3.2, ring: true, err: P.err, bands: LIFT(P), hold: true, ...(P.lift >= 0.7 && abs(P.lift - 1) < 0.08 ? { label: 'Let go!' } : { key: ['Space', 'hold to lift the brace rail. Let go when the ring closes'], ...(P.lift < 0.3 ? { or: ['Q', 'leave this one off'] } : {}) }) };
    if (P.phase === 'spike') { const o = P.k < 1 ? A(b) : Bp(b); return P.err == null ? { x: o.x, y: 3.3, z: o.z, label: P.walks ? 'Now the other end of the brace' : '', ...(P.walks ? { mark: [o.x, 4.6, o.z, 'Spike it here'] } : {}) } : { x: o.x, y: FARM.braceY, z: o.z, ring: true, err: P.err, bands: BEAT(P), key: ['Space', 'spike the rail to the post, tap on the ring'] }; }
    if (P.phase === 'wrap') return { ...at, label: 'The brace wire goes on' }; return { ...at, y: 1.9, ring: true, err: P.err, bands: TWIST, hold: true, live: [row('Tight', P.T - 1, PULL, { fill: true })], ...twistWords(P) };
  };
  return P;
}

// ── 4. The wire ──
export function makeFWire(ctx, run, rev = false) {
  const f = ctx.fence, side = f.sides[run.side], M = run.mesh, back = M.state !== 'none' ? !!M.from : rev, L = lane(f, side, back, run.s0, run.s0 + run.len), posts = run.posts.map((i) => f.posts[i]), bays = run.bays.map((i) => f.bays[i]); if (back) { posts.reverse(); bays.reverse(); }
  const at = back ? run.at.map((s) => run.len - s).reverse() : [...run.at], start = posts[0], end = posts[posts.length - 1], r = L.inR, RL = r * 3.1, eB = () => braceAt(f, run, back ? 0 : 1), sB = () => braceAt(f, run, back ? 1 : 0), hold = (e) => braceHold(f, run, e ? (back ? 0 : 1) : (back ? 1 : 0));
  const N = handy(ctx, run), P = core(ctx, 'fwire', side, { run, N, m: M.rolled || 0, d: 0, dv: 0, v: 0, T: M.T || 0, k: 0, lane: L, rev: back }), base = [leanRight(start, L.ux, L.uz), leanRight(end, L.ux, L.uz)];
  let wait = 0, qs = [], sumD = 0, bi = 1, idle = 0, held = false, creak = 0, click = 0, fl = null, snapAt = 0, passed = 0, got = 0, G = pullScale(run.len, handOn(ctx, 'fwire'), EVEN), note = 0, turned = false, C = makeCrank(), coast = 0, teeth = 0, squeal = 0, rustle = 0, told = false;
  P.way = max(0, WAYS.findIndex((w) => w.id === M.way)); P.done = M.state === 'tight'; P.progress = P.done ? 1 : 0; P.phase = { none: 'tie0', rolling: M.over ? 'fetch' : 'roll', limp: M.up >= 1 ? 'pick' : 'up', pull: 'pick', snap: 'tie1' }[M.state] || 'tie0';
  const tool = toolOf(ctx, 'fwire'), K = N ? makeLock('fwire', tool) : null; let S = null, T0 = 0, N1 = null; if (M.state === 'none') flung.delete(M); if (N) { ownFeet(P); if (P.phase === 'tie0') P.now = N1 = blankNow('staple', 'press', 3); }      // T0: the tension it starts from, S: the staples he is at (nails)
  if (N && M.state === 'pull' && !wayOf(M).back) { T0 = M.T; if (M.way) P.phase = 'rig'; P.T = 0; }      /* only the come-along keeps what it had: a machine locks by itself from 0.7 on, so it starts slack, as it always did */ else if (M.state === 'pull') { M.state = 'limp'; M.T = P.T = 0; } if (M.state === 'limp' && M.up < 1) M.up = 0; if (M.state === 'snap') { P.pullQ = pullQ(M.T, G.bands); M.front = run.len; for (const b of bays) if (b.meshQ === undefined) { b.tension = clamp(M.T, 0, 1.2); b.mesh = 1; b.meshQ = b.q = P.pullQ; } }      // taken over while it hums: the bays it had not reached
  while (bi < at.length - 1 && P.m > at[bi]) bi++; sumD = M.drift.reduce((a, d) => a + abs(d), 0); P.rollQ = M.drift.length ? clamp(1.25 - sumD / M.drift.length * 0.8) : 0.8;
  const spot0 = L.at(1.3, r * 1.9), spotE = L.at(L.len - 0.1, r * 1.4), midOf = (b) => { const a = f.posts[b.a], c = f.posts[b.b]; return [(a.x + c.x) / 2, (a.z + c.z) / 2]; };
  P.enter = () => (P.phase === 'tie0' ? spot0 : P.phase === 'roll' ? L.at(max(0.5, P.m - 2.4), RL) : P.phase === 'fetch' ? L.at(clamp(P.m, 1, L.len - 1), RL) : spotE);
  /** What the posts at both ends do while it is pulled this hard: nothing much with a good brace, over they go without one. */
  const give = (T) => { const over = max(0, T - G.edge) * 26, e = giveOf(hold(1), end.firm, T) + over + ramp(T, 0.85, 1) * 0.5, s = giveOf(hold(0), start.firm, T) * 0.7; end.pull = { deg: e, ux: -L.ux, uz: -L.uz }; start.pull = { deg: s, ux: L.ux, uz: L.uz }; P.give = e; return e; };
  /** What went over stays over. */
  const keep = () => { for (const [p, b, w] of [[end, base[1], -1], [start, base[0], 1]]) { const deg = p.pull?.deg || 0; p.pull = null; if (deg < 0.8) continue; const k = sin(b * D2R), x = w * L.ux * sin(deg * D2R) + L.rx * k, z = w * L.uz * sin(deg * D2R) + L.rz * k; p.lean = Math.asin(min(0.5, hypot(x, z))) / D2R; p.leanDir = Math.atan2(-x, -z); p.q *= clamp(1 - (deg - 0.8) * 0.05, 0.4, 1); p.jolt = f.t; } };
  const fastAt = (p, n) => { p.fast = max(p.fast || 0, n); };

  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; P.err = null; P.help = ctx.help?.() || 0; const act = input.act || {}, s = L.along(player); player.carry = null; player.mode = 'walk'; P.look = null; K?.age(dt); S?.age(dt);
    if (wait > 0) { wait -= dt; P.mode = 'none'; if (P.phase !== 'roll') player.pose = 'idle'; return; }
    if (P.phase === 'tie0' || P.phase === 'tie1') {              // three staples: the end of the wire goes round the post and is nailed off
      const p = P.phase === 'tie0' ? start : end, [x, z] = P.phase === 'tie0' ? spot0 : L.at(L.len - 1.2, r * 1.8); P.look = { x: p.x, y: 2.4, z: p.z }; player.pose = 'tie'; player.carry = 'hammer'; if (!P.walk(player, x, z, true)) { player.carry = null; return; } P.stand(player, p.x, p.z); if (N) { nailed(dt, act, input, p, player); return; }
      P.y = TOP3[min(2, P.k)]; const q = staple(ctx, P, act, dt, 0.55); if (q === null) return; qs.push(q); if (P.how === 'full') wait = VARY.staple.rest; P.k++; fastAt(p, P.k); ctx.hit(q, PAY.tie, { x: p.x, y: 5.3, z: p.z }); ctx.emit('knockNail', { x: p.x, y: P.y, z: p.z, q }); ctx.kick(0.1);
      if (P.k < 3) return; tied(p, player); return;
    }
    /** The three staples of an end, for a player on his feet. */
    function nailed(dt, act, input, p, player) {
      S ||= nails(ctx, TOP3.map((y) => [p.x, y, p.z]), 0, (k, q, miss) => { qs.push(q); count(ctx, 'staple', q); P.k = k + 1; fastAt(p, P.k); if (!miss) { ctx.emit('knockNail', { x: p.x, y: TOP3[k], z: p.z, q }); ctx.kick(0.1); } ctx.hit(q, PAY.tie, { x: p.x, y: 5.3, z: p.z }, miss || undefined); }, N1); N1 = null;
      P.now = S.now; P.mode = 'none'; S.step(dt, act, P.help, clamp(input.late || 0, 0, 30)); P.y = TOP3[min(2, S.now.i)]; if (S.quit) { P.quit = true; return; } if (S.done) { S = null; tied(p, player); }
    }
    function tied(p, player) { const mean = qs.reduce((a, b) => a + b, 0) / qs.length; p.fl = qs; qs = []; P.k = 0; p.fq = mean; wait = 0.25;
      if (P.phase === 'tie0') { Object.assign(M, { state: 'rolling', from: back ? 1 : 0, rolled: 0, slack: 0.9 + run.len * 0.006, drift: [0], T: 0, front: 0, snapT: 0, tremble: 0, up: 0, tied: mean, off: 0, over: 0, rollD: 0 }); P.phase = 'roll'; P.m = 0; P.v = 0; }
      else { M.state = 'tight'; M.front = run.len; P.done = true; P.progress = 1; player.facing = 0; }
    }
    if (N && !/^(tie0|tie1|pull|snap)$/.test(P.phase)) P.now = null;
    if (P.phase === 'roll' && P.m < rollOut(L.len)) { P.m = rollOut(L.len); while (M.drift.length <= P.m) M.drift.push(0); M.rolled = P.m; }      // the roll stands that far down the line: he never starts with his legs in it
    if (P.phase === 'roll' && P.foot) {                          // he walks behind it and pushes: it picks up speed. Let off and he holds it back. Too fast and it is gone
      P.mode = 'roll'; player.pose = 'pull'; if (!P.on1) { if (N && !P.from1) P.from1 = beside(L, player, clamp(P.m - 2.4, 0.5, L.len), RL); if (!pullTo(P, player, ...(P.from1 || L.at(clamp(P.m - 2.4, 0.5, L.len), RL)), dt)) return; P.from1 = null; P.on1 = true; P.v = 0; }
      const side0 = (player.x - L.ox) * L.rx + (player.z - L.oz) * L.rz - RL, gap = P.m - 2.4 - s, on = gap < 2.4 && abs(side0) < 2.6 && (!N || gap > -3), off1 = N && (abs(side0) >= 2.6 || gap <= -3), go = clamp(-(sin(player.heading) * L.ux + cos(player.heading) * L.uz), 0, 1) * (player.speed || 0), push = on && go > max(0.8, P.v * 0.6);
      P.v = clamp(P.v + ((push ? WORK.push * (1 + 0.5 * P.help) : on ? -WORK.hold : -WORK.coast * 2) + 0.5 * wob(run.id + 9, P.m * 0.05) * (P.v > 1 ? 1 : 0)) * dt, 0, 14); P.m = min(L.len, max(P.m + P.v * dt, off1 ? 0 : s + 1.9)); P.off1 = off1;
      player.path = null; player.facing = 0; player.top = gap < 0 ? max(2, P.v * 0.9) : on ? P.v + 1.2 : max(9, P.v + 3); P.walks = true; /* right up against it he still walks fast enough to get it going */ P.want = () => { const [x, z] = L.at(L.len, RL); return { x, z, h: Math.atan2(-L.ux, -L.uz) }; };
      while (bi < at.length - 1 && P.m > at[bi]) { P.dv += (wob(run.id * 3 + bi, 4.4) > 0 ? 1 : -1) * 1.3; bi++; } if (!off1) P.d = clamp(side0, -1.9, 1.9); P.dv -= P.dv * 2.4 * dt; const off = (P.dv + wob(run.id + 31, P.m * 0.13) * 1.1 * clamp(P.v / 5)) * dt; if (on) { player.x += L.rx * off; player.z += L.rz * off; }
      if (!N && (abs(side0) > AWAY || gap > 34 || s < -AWAY)) { P.quit = true; return; } rolling(player); return;
    }
    if (P.phase === 'roll') {                                    // W pushes and it picks up speed. S holds it back. Let it get away and it goes without you
      P.mode = 'roll'; const my = input.my || 0, mx = input.mx || 0, two = P.help, top = WORK.away + 1.2 * two; player.pose = 'pull';
      P.v = clamp(P.v + ((my > 0.3 ? WORK.push * (1 + 0.5 * two) : my < -0.3 ? -WORK.hold : -WORK.coast) + 0.5 * wob(run.id + 9, P.m * 0.05) * (P.v > 1 ? 1 : 0)) * dt, 0, 14);
      P.m = min(L.len, P.m + P.v * dt); player.path = { ...L.path(-3, L.len + 3, RL, P.v < 0.05 ? 0 : clamp(P.v + (P.m - 2.4 - s) * 3, 0, 15)), auto: true };
      while (bi < at.length - 1 && P.m > at[bi]) { P.dv += (wob(run.id * 3 + bi, 4.4) > 0 ? 1 : -1) * 1.5; bi++; }
      P.dv += (mx * 12 + wob(run.id + 31, P.m * 0.13) * 6 * clamp(P.v / 5)) * dt; P.dv -= P.dv * 2.4 * dt; P.d = clamp(P.d + P.dv * dt, -1.9, 1.9); if (abs(P.d) >= 1.9) P.dv *= -0.2; rolling(player); return;
    }
    /** It went a bit further: where the wire lies now, how straight, and what that does. */
    function rolling(player) { const top = WORK.away + 1.2 * P.help;
      while (M.drift.length <= P.m) { M.drift.push(P.d * r); sumD += abs(P.d); M.slack = min(4.6, M.slack + max(0, abs(P.d) - 0.3) * 0.05); } M.rolled = P.m; M.rollD = P.d * r;
      rustle -= dt * clamp(P.v / 5); if (rustle <= 0 && P.v > 1) { rustle = 0.34; const [x, z] = L.at(P.m, RL); ctx.emit('meshStep', { x, y: 0.5, z, q: 0.7 }); }
      bays.forEach((b, i) => { b.mesh = clamp((P.m - at[i]) / (at[i + 1] - at[i])); }); P.progress = 0.05 + 0.4 * P.m / L.len;
      if (P.m >= L.len - 0.02) { P.v = 0; P.rollQ = clamp(1.25 - sumD / M.drift.length * 0.8 - 0.12 * (P.lost || 0)); ctx.hit(P.rollQ, run.len * PAY.pull * ROLL, { x: end.x, y: 5, z: end.z }); M.state = 'limp'; M.up = 0; P.phase = 'up'; P.lift = 0; ctx.emit('railStep', { x: end.x, y: 1, z: end.z, q: 0.6, rig: true }); return; }
      if (P.v > top && L.len - P.m > 9) { P.far = min(L.len - P.m - 1.5, 16 + (P.v - top) * 4 + 8 * wob(run.id + 5, P.m) ** 2); P.phase = 'away'; P.go = 0; P.from = P.m; P.lost = (P.lost || 0) + 1; ctx.miss(0.4, 'too fast'); ctx.kick(0.4); ctx.emit('whoosh', { x: player.x, y: 2, z: player.z, q: 0.7 }); ctx.emit('rollAway', { x: player.x, y: 2, z: player.z, d: P.far }); ctx.emit('digNote', { text: 'It got away on you!' }); }
    }
    if (P.phase === 'away') {                                    // off it goes, down the line, and falls over
      P.mode = 'none'; if (P.foot) { player.path = null; player.top = 14; P.walks = true; const [x, z] = L.at(P.from + P.far - 2, RL); P.want = () => ({ x, z }); } else P.stand(player, ...L.at(P.from + P.far, RL)); player.pose = 'idle'; P.go += dt / 1.7; const e = 1 - (1 - clamp(P.go)) ** 2; M.off = P.far * e; if (P.go >= 1) { M.off = P.far; M.over = 1; P.phase = 'fetch'; P.lift = 0; const [x, z] = L.at(P.from + P.far, RL); ctx.emit('thud', { x, y: 0.4, z, q: 0.8 }); } return;
    }
    if (P.phase === 'fetch') {                                   // walk after it, and stand it up on its edge again. The wire it left behind lies loose
      const to = min(L.len - 0.5, (M.rolled || 0) + (M.off || 0)), [x, z] = L.at(clamp(to - 2, 0.5, L.len), RL), c = L.at(to, RL); P.look = { x: c[0], y: 1, z: c[1] }; player.pose = 'walk'; if (P.lift === 0 && !P.walk(player, x, z)) return; P.stand(player, ...c); player.pose = 'set';
      const q = lifting(P, act, dt, 0.8); if (q === null) return; P.m = to; while (M.drift.length <= P.m) { const v = wob(run.id + 3, M.drift.length * 0.2) * 1.3; M.drift.push(v); sumD += abs(v); } M.rolled = P.m; M.slack = min(4.6, M.slack + 0.5); M.off = 0; M.over = 0; P.v = 0; P.d = 0; P.dv = 0; P.on1 = false; while (bi < at.length - 1 && P.m > at[bi]) bi++; P.lift = 0; P.phase = 'roll'; ctx.kick(0.2); return;
    }
    if (P.phase === 'up') {                                      // the whole length up off the grass and against the posts, from this end back
      P.look = { x: end.x, y: 1.6, z: end.z }; player.pose = 'rail'; if (P.lift === 0 && !P.walk(player, ...spotE, true)) return; P.stand(player, ...L.at(L.len - 6, 0)); const q = lifting(P, act, dt, 0.75); P.progress = 0.48; M.lift = min(1, P.lift);
      if (q !== null) { P.upQ = q; ctx.hit(q, PAY.up, { x: end.x, y: 5, z: end.z }); ctx.emit('meshStep', { x: end.x, y: 2, z: end.z, q }); P.phase = 'rise'; } return;
    }
    if (P.phase === 'rise') { P.mode = 'none'; player.pose = 'rail'; P.stand(player, ...L.at(L.len - 6, 0)); const was = M.up; M.up = min(1, M.up + dt / 1.6); if (floor3(was) !== floor3(M.up)) { const [x, z] = L.at(L.len * (1 - M.up)); ctx.emit('meshStep', { x, y: 2, z, q: 0.6 }); } P.progress = 0.5 + 0.08 * M.up; if (M.up >= 1) P.phase = 'pick'; return; }
    if (P.phase === 'pick') {                                    // what is it stretched with: A D to look at them, Space takes it
      P.look = { x: end.x, y: 2.4, z: end.z }; player.pose = 'walk'; if (!P.walk(player, ...spotE, true)) return; P.stand(player, end.x, end.z); P.mode = 'pick'; player.pose = 'idle'; const d = abs(input.mx || 0) > 0.4 ? sign(input.mx) : 0;
      if (d && !turned) { P.way = (P.way + d + WAYS.length) % WAYS.length; ctx.emit('step', { surface: 'concrete', x: player.x, y: 3, z: player.z, q: 0.4 }); } turned = !!d; if (act.pressed) { M.way = WAYS[P.way].id; P.phase = 'rig'; P.rigT = 0; } return;
    }
    if (P.phase === 'fling') { P.mode = 'none'; if (fl.step(dt)) return; fl = null; P.phase = N ? 'rig' : 'pick'; P.rigT = N ? wayOf(M).rig - 0.4 : P.rigT; }
    if (P.phase === 'rig') { P.mode = 'none'; P.look = { x: end.x, y: 2.4, z: end.z }; P.gap = M.gap = M.slack; player.pose = 'walk'; if (!P.walk(player, ...spotE, true)) { P.mode = 'none'; return; } P.stand(player, end.x, end.z); const W = wayOf(M); player.pose = 'tie'; player.carry = W.back ? null : 'comealong'; P.rigT = (P.rigT || 0) + dt * (1 + 0.6 * P.help); if (P.rigT > W.rig && (!W.back || !f.hitched || f.hitched(run) || P.rigT > 16)) { coast = 0; teeth = 0; P.phase = 'pull'; P.T = 0; held = false; if (N) { got = P.T = T0; T0 = 0; C.reset(); K.clear(); if (!W.back) ctx.emit('jobOpen', grip()); } ctx.emit('railStep', { x: end.x, y: 2.5, z: end.z, q: 0.7, rig: true }); } return; }      // the stretcher bar on the wire, the come-along between it and the post, or the machine backed up to it (f.hitched: it is there, play/pullrig.js)
    if (P.phase === 'mend') {                                    // the brace that let go: twist its wire tight again, then back to the pull
      const b = P.pop, [mx, mz] = midOf(b), [x, z] = inside(side, mx, mz, 1.8); P.look = { x: mx, y: 2, z: mz }; if (!P.on) { player.pose = 'walk'; if (!P.walk(player, x, z)) return; P.on = true; P.save = P.T; P.T = 0.02; } P.stand(player, mx, mz); player.pose = 'tie'; player.carry = 'twiststick';
      const q = twisting(ctx, P, b, act, dt, { x: mx, y: 2, z: mz }); if (q === -1) { P.T = 0.02; wait = 0.8; return; } if (q !== null) { b.state = 'done'; b.q = clamp(max(0.3, 0.35 * b.sq + 0.65 * q)); b.back = 1; ctx.hit(q, PAY.twist * 0.4, { x: mx, y: 5, z: mz }); ctx.emit('railJoin', { x: mx, y: 2, z: mz, q }); P.on = false; P.phase = 'rig'; P.rigT = 0.9; P.T = 0; M.T = 0; end.pull = start.pull = null; } return;
    }
    if (P.phase === 'pull') {
      P.stand(player, end.x, end.z); const W = wayOf(M), rig = W.back > 0, own = N && !rig ? pullScaleOf(run.len, tool, EVEN) : null, Q = own ? inTune(ctx, 'fwire', tool, 0.46 * WORK.pull * W.pull * own.S.rate * tool.pace, own.bands) : null, pace = Q ? Q.pace : tapPace(ctx.pace?.('fwire') ?? 1); if (N && !rig) tool.spent(); P.mode = rig ? 'pull' : 'crank'; player.pose = rig ? (act.down ? 'wave' : 'idle') : C.on && got > 0 ? 'pull' : 'idle';      // a machine: hold. By hand: tap, it runs back between taps
      player.carry = rig ? null : 'comealong'; if (!rig) coast = 0; else if (act.down) coast = W.run; else coast = max(0, coast - dt); const on = rig ? act.down || coast > 0 : !C.still, H = rig ? STEADY : N ? { spot: tool.wide, jump: tool.shake, tap: Q.tap } : handOn(ctx, 'fwire'); G = own || pullScale(run.len, H, EVEN); P.now = N && !rig ? K.now : null; const size = rig ? min(FAST, G.S.rate) : G.S.rate; if (P.T === 0 && got) { got = 0; C.reset(); }
      if (P.job !== 'wire' || (got <= 0 && !act.down)) { P.how = how(ctx, 'wire'); P.job = 'wire'; } if (N && !rig) P.how = 'old'; const HM = VARY.mesh; P.dn = act.down ? (P.dn || 0) + dt : 0; let locked = false; const one = !rig && P.how === 'short' && P.dn > 0, keepIt = !rig && P.how === 'full' && P.dn > HM.hold && got > 0.1;
      if (keepIt || one) {      // he holds the tension: nothing runs back, a rusty come-along gives a little. In the groove it pulls while he holds
        const k = (got < 0.45 ? 1.25 : lerp(1.25, 0.46, ramp(got, 0.45, 0.95))) * WORK.pull * W.pull * size * (1 + 0.9 * P.help) * pace; C.since = 0; C.t += dt * (one ? 1 : H.jump); got = clamp(got + (one ? k : -HM.slip * H.jump) * dt, 0, WORK.break); if (one && (click -= dt) <= 0) { click = 0.24; ctx.emit('pull', { x: end.x, y: 2.5, z: end.z, q: clamp(P.T), over: P.T > 1.05 }); }
        P.T = clamp(got + pullJump(H, run.id + 13, C.t, got) * (1 - clamp(P.lock || 0)), 0.001, WORK.break); M.state = 'pull'; idle = 0; player.pose = 'pull'; if (keepIt) { P.lock = P.T >= HM.from ? (P.lock || 0) + dt / HM.lock : 0; locked = P.lock >= 1; }
      } else if (!rig && P.how === 'short') { C.since += dt; idle += dt; if (P.T >= HM.from) locked = true; else { got = max(0, got - 0.25 * dt); P.T = max(0.001, got); } }
      else if (rig ? on && got < WORK.break : got > 0 || act.pressed || C.on) { const k = (got < 0.45 ? 1.25 : lerp(1.25, 0.46, ramp(got, 0.45, 0.95))) * WORK.pull * W.pull * size * (1 + (rig ? 0.15 : 0.9) * P.help) * (rig ? 1 : pace); const move = rig ? k * dt : C.step(dt, act.pressed, k, H, G.bands, got); got = rig ? got + move : clamp(got + (N ? K.slip(move) : move), 0, WORK.break); const r = rig || !C.on ? 0 : ctx.rough?.('fwire') || 0; if (r) { if (P.t > squeal) { squeal = P.t + 0.5 / r; ctx.emit('squeak', { x: end.x, y: 2.5, z: end.z, q: 0.6, low: 1, gain: r }); } if (r >= 1 && got > SLIPS[teeth]) { teeth++; got -= 0.08; ctx.emit('ratchet', { x: end.x, y: 2.5, z: end.z, q: 0.8 }); ctx.kick(0.3); } } P.T = clamp(got + pullJump(H, run.id + 13, rig ? P.t : C.t, got) * (N && !rig ? 1 - K.full : 1), 0.001, WORK.break); if (N && !rig && act.pressed) ctx.emit('pawl', { ...grip(), q: clamp(P.T) }); M.state = 'pull'; idle = rig ? 0 : C.since; click -= k * dt; if (rig ? click <= 0 : act.pressed) { click = rig ? 0.16 : 0.05; ctx.emit(rig ? 'wireHum' : 'pull', { x: end.x, y: 2.5, z: end.z, q: clamp(P.T), over: P.T > 1.05 }); ctx.kick(0.05 + 0.13 * clamp(P.T)); } } else idle += dt;
      if (rig && held && !on && P.T > 0.15 && P.T < 0.7) { P.T = 0; M.T = 0; M.state = 'limp'; held = false; end.pull = start.pull = null; ctx.kick(0.3); ctx.emit('meshStep', { x: end.x, y: 1, z: end.z, q: 0.2, bump: true }); ctx.emit('digNote', { text: 'Too soon. It ran back slack' }); return; } held = on; if (!keepIt) P.lock = 0;
      const g = give(P.T); M.T = P.T; P.gap = M.gap = M.slack * max(0, 1 - P.T); M.tremble = on ? clamp(P.T) ** 2 : near(M.tremble || 0, 0, dt * 3); P.progress = 0.6 + 0.3 * clamp(P.T); P.err = (P.T - 1) * 2.2;
      if (g > 3 && !told) { told = true; ctx.emit('digNote', { text: eB() && eB().state === 'done' ? 'The end post is going over. The brace is loose' : 'The end post is going over. There is no brace on it' }); }
      if ((got > G.edge || g > 3) && (creak -= dt) <= 0) { creak = 0.4; ctx.emit('creak', { x: end.x, y: 2.5, z: end.z, q: 0.6 }); ctx.kick(0.12); }
      const b = [eB(), sB()].find((k) => k && k.state === 'done' && !k.back && k.q < WORK.weak); if (b && got > WORK.pop) {      // a weak brace goes before the wire does
        const [x, z] = midOf(b); b.state = 'pop'; b.tw = 0; P.pop = b; P.on = false; P.phase = 'mend'; P.T = 0; M.T = 0.25; M.state = 'limp'; M.tremble = 0; end.pull = start.pull = null; end.jolt = start.jolt = f.t; ctx.miss(0.3, 'the brace let go'); ctx.kick(1); ctx.emit('bite', { x, y: 1, z, q: 0, post: true }); ctx.emit('bracePop', { x, y: 2, z }); ctx.emit('twang', { x, y: 2, z, q: 1 }); ctx.emit('digNote', { text: 'The brace let go! Twist its wire tight again' }); return;
      }
      if (got >= WORK.break) return flingNow(player);
      if (N && !rig) { locked = K.step(!!act.pressed, C.since, P.T, G, grip()); K.now.hot = inGroove(ctx, 'fwire'); } const leave = !N && !act.down && abs(input.my || 0) > 0.4 && idle > 0.6 && P.T > 0.2; if (locked || ((rig || (!N && P.how === 'old')) && !on && P.T >= 0.7) || leave) { const worth = N ? capped(M, pullQ(P.T, G.bands)) : pullQ(P.T, G.bands); if (!rig) count(ctx, 'wire', worth); if (N && !rig) { K.lock(worth, grip()); ctx.emit('jobDone', grip()); } M.state = 'snap'; M.snapT = f.t; snapAt = P.t; P.pullQ = worth; M.T = P.T * (1 - 0.3 * clamp(g / 9)); M.tremble = 0; keep(); passed = 0; P.phase = 'snap'; ctx.emit('meshSnap', { x: end.x, y: 2.5, z: end.z, q: P.pullQ, len: run.len, T: P.T, two: P.help ? 1 : 0 }); ctx.kick(0.4 + 0.6 * P.pullQ); }
      return;
    }
    if (P.phase === 'snap') {                                    // it hums tight, all the way down the line
      P.mode = 'none'; const age = P.t - snapAt; M.front = clamp(age / 0.8) * run.len; player.pose = 'idle'; P.stand(player, end.x, end.z); const q = clamp((0.72 * P.pullQ + 0.18 * P.rollQ + 0.1 * (P.upQ ?? 0.8)) * (1 - 0.35 * clamp((P.give || 0) / 10)));
      while (passed < bays.length && M.front >= run.len - at[bays.length - 1 - passed] - 0.01) { const i = bays.length - 1 - passed, b = bays[i]; passed++; b.tension = clamp(M.T, 0, 1.2); b.mesh = 1; b.meshQ = b.q = q; posts[i].jolt = posts[i + 1].jolt = f.t; const [x, z] = L.at((at[i] + at[i + 1]) / 2); say(N && flung.has(M) ? 'it let go once' : pullWord(P.T, G.bands) || ((P.give || 0) > 3 ? 'the end post went over' : '')); ctx.hit(P.pullQ * (1 - 0.35 * clamp((P.give || 0) / 10)), b.len * PAY.pull * (1 - ROLL), { x, y: 5, z }, passed > 1); }
      P.progress = 0.92; if (age > (N ? 1 : 1.3)) { P.phase = 'tie1'; P.k = 0; P.beat = 0; } return;
    }
  };
  function flingNow(player) { keep(); ctx.emit('meshSnap', { x: end.x, y: 2.5, z: end.z, q: 1, len: run.len, T: P.T, two: 0, broke: 1 }); ctx.kick(1.3); ctx.miss(0.2, 'too tight, it let go'); const d = min(flingOf(f.hard, run.len), 26, L.len - 2); P.T = 0; M.T = N ? DIAL.back : 0; M.state = N ? 'pull' : 'limp'; if (N) { flung.add(M); K.clear(); T0 = DIAL.back; got = 0; } M.tremble = 0; held = false; P.flung = (P.flung || 0) + 1; base[1] = leanRight(end, L.ux, L.uz); base[0] = leanRight(start, L.ux, L.uz); fl = makeFling(player, { ux: -L.ux, uz: -L.uz, d }); P.phase = 'fling'; ctx.emit('fling', { x: player.x, y: 3, z: player.z, d, who: 'you' }); }
  /** The handle of the come-along. */
  function grip() { return { x: end.x, y: 3.4, z: end.z }; }
  if (N) P.leave = () => { if (P.done || !P.now) return; P.now.left = 'Left off here'; P.now.marks.length = 0; P.now.hold = null; M.tremble = 0; ctx.emit('jobLater', { x: P.now === K.now ? end.x : (P.look?.x ?? end.x), y: 3, z: P.now === K.now ? end.z : (P.look?.z ?? end.z), text: P.now.left }); };
  P.pause = () => { if (P.phase === 'fling' || P.phase === 'away' || P.phase === 'rise' || P.phase === 'snap') return false; if (P.phase === 'pull' || P.phase === 'mend') { end.pull = start.pull = null; } return true; };
  P.guide = () => {
    const E = { x: end.x, y: 2.5, z: end.z }, [rx, rz] = L.at(P.m, RL);
    if (N && P.phase === 'tie0' && P.walks) return { x: start.x, y: 2, z: start.z, label: 'To the first post' }; if (N && /^tie/.test(P.phase) && P.now) return { x: P.look?.x ?? start.x, y: P.y ?? 2.3, z: P.look?.z ?? start.z, now: P.now };
    if (N && P.walks && /^(up|pick|rig|tie1)$/.test(P.phase)) return { ...E, label: P.flung ? 'Back to the end post. Pull it again' : 'To the end post', mark: [end.x, 5.4, end.z, 'End post'] }; if (N && P.now === K.now && K.shows && P.phase === 'snap') return { ...grip(), label: '', now: K.now };
    switch (P.phase) {
      case 'tie0': return P.err == null ? { x: start.x, y: 2, z: start.z, label: 'To the first post' } : { x: start.x, y: P.y ?? 2.3, z: start.z, ...stapleSays(P, `staple the wire to the post, top first, tap on the ring (${P.k + 1} of 3)`, `${P.k + 1} of 3`) };
      case 'tie1': return P.err == null ? { ...E, label: '' } : { ...E, y: P.y ?? 2.3, ...stapleSays(P, `staple it off, tap on the ring (${P.k + 1} of 3)`, `${P.k + 1} of 3`) };
      case 'roll': return P.off1 && P.v < WORK.away - 1.4 ? { x: rx, z: rz, label: 'Back to the roll' } : { x: rx, z: rz, err: P.d, live: [row('Straight', P.d, ROLLED), row('Speed', P.v, [6.6, 7.4, 8, 8.5], { one: true })], ...(P.v > WORK.away - 1.4 ? { label: P.foot ? 'Too fast! Let off, he holds it back' : 'Too fast! Hold it back with S' } : abs(P.d) > 0.8 ? { label: P.d > 0 ? 'Steer left' : 'Steer right' } : P.foot ? { label: 'Push the roll. Ease off, it picks up speed' } : { key: ['W', 'push the roll. Ease off, it picks up speed'] }) };
      case 'away': return { x: rx, z: rz, label: 'Whoa!' };
      case 'fetch': { const [x, z] = L.at((M.rolled || 0) + (M.off || 0), RL); return P.err == null ? { x, y: 1, z, ...to(P, 'go and get it'), mark: [x, 3, z, 'The roll'] } : { x, y: 1, z, ring: true, err: P.err, bands: LIFT(P), hold: true, ...(P.lift >= 0.7 && abs(P.lift - 1) < 0.08 ? { label: 'Let go!' } : { key: ['Space', 'hold to stand the roll up. Let go when the ring closes'] }) }; }
      case 'up': return P.err == null ? { ...E, label: '' } : { ...E, y: 1.6, ring: true, err: P.err, bands: LIFT(P), hold: true, ...(P.lift >= 0.7 && abs(P.lift - 1) < 0.08 ? { label: 'Let go!' } : { key: ['Space', 'hold to stand the wire up. Let go when the ring closes'] }) };
      case 'rise': return { ...E, label: 'Up it comes' };
      case 'pick': return { ...E, y: 3.2, label: '', key: ['A D', `stretch it with: ${WAYS[P.way].name} (${WAYS[P.way].note})`], or: ['Space', 'use it'] };
      case 'rig': return { ...E, label: wayOf(M).back ? `The ${wayOf(M).name} backs up. Hook it to the stretcher bar` : 'Stretcher bar and come-along go on' };
      case 'mend': { const [x, z] = midOf(P.pop); return P.on ? { x, y: 1.9, z, ring: true, err: (P.T - 1) * 2.2, bands: TWIST, hold: true, live: [row('Tight', P.T - 1, PULL, { fill: true })], ...twistWords(P) } : { x, y: 2, z, ...to(P, 'back to the brace that let go'), mark: [x, 4.6, z, 'Brace let go'] }; }
      case 'pull': return { ...E, T: P.T, gap: P.gap, on: true, live: P.T > 0.05 ? [row('Pull', P.T - 1, G.bands, { fill: true })] : null, ...(wayOf(M).back ? { label: P.T < 0.05 ? `Hold: the ${wayOf(M).name} pulls. It takes a moment to stop` : P.T > G.edge ? 'Let go! Too tight!' : zone(P.T - 1, G.bands) === PERFECT ? 'Now! Let go' : 'Keep going' } : words(P, zone(P.T - 1, G.bands) === PERFECT, G.edge, 'Tap Space to crank it tight', 'Stop! Too tight!')), ...(N && P.now && K.shows ? { y: 3.4, now: K.now } : null) };
      default: return { ...E, label: '' };
    }
  };
  // Rolling: off to the side and behind. Pulling: from inside the field, the end post, its brace and the wire down the line all in the picture.
  P.cam = () => {
    if (P.phase === 'roll' || P.phase === 'away' || P.phase === 'fetch') { const [x, z] = L.at(P.m + 3 + (P.phase === 'away' ? 6 : 0), r * 1.6); return { dist: 14, height: 6, yaw: -0.5 * r, look: { x, y: 1.2, z }, k: 2.4 }; }
    if (P.phase === 'tie0' || P.phase === 'tie1' || P.phase === 'mend') return { dist: 10.5, height: 5.2, yaw: -0.5 * r, look: P.look, k: 2.4 };
    const [x, z] = L.at(L.len - 9, 0), [px, pz] = L.at(L.len + 1, r * 14.5); return { pos: { x: px, y: 5.6, z: pz }, look: { x, y: 1.9, z }, k: 2.8 };
  };
  void note; void PI; return P;
}
const floor3 = (v) => Math.floor(v * 6);

// ── 5. Staples and clips ──
/** Every clip is on: what the bays are worth now. */
export function wrapClips(f, run) { const ps = run.posts.map((i) => f.posts[i]); run.bays.forEach((id, j) => { const b = f.bays[id], q = ((ps[j].fq ?? 0.8) + (ps[j + 1].fq ?? 0.8)) / 2; b.tieQ = q; b.q = clamp(0.5 * (b.meshQ ?? 0.8) + 0.5 * q); }); run.tied = true; }
export function makeFClip(ctx, run, rev = false) {
  const f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), ps = run.posts.map((i) => f.posts[i]), only = ctx.aim?.post || null, todo = ps.slice(1, -1).filter((p) => !(p.fast >= 3) && (!only || p === only)); if (rev) todo.reverse(); const N = handy(ctx, run), P = core(ctx, 'fclip', side, { run, N, count: todo.length, post: todo[0] || null, k: 0, lane: L, rev });
  let n = 0, qs = [], wait = 0; const wrap = () => { if (!only || ps.slice(1, -1).every((p) => p.fast >= 3)) wrapClips(f, run); P.done = true; P.progress = 1; }, steel = (p) => p.ft === 'tee', need = (p) => (steel(p) ? 2 : 3), high = (p, k) => wireAt(p, (steel(p) ? [3.5, 1.1] : [3.8, 2.2, 0.7])[min(k, need(p) - 1)]);
  const next = () => { n++; P.post = todo[n] || null; P.k = 0; qs = []; P.lift = 0; P.beat = 0; P.phase = 'walk'; P.progress = n / todo.length; if (!P.post) wrap(); };
  // a player on his own feet: this one post, and then he goes to the next himself
  let S = null; if (N) { ownFeet(P); if (P.post) P.now = blankNow(steel(P.post) ? 'clip' : 'staple', steel(P.post) ? 'hold' : 'press', need(P.post)); } const over = () => { if (ps.slice(1, -1).every((p) => p.fast >= 3)) wrapClips(f, run); P.done = true; P.progress = 1; };
  function own(dt, input, player, p) {
    S?.age(dt); const T = steel(p), [x, z] = inside(side, p.x, p.z, 1.6 * sg); if (!S && !P.walk(player, x, z)) { player.pose = 'carry'; return; } P.stand(player, p.x, p.z); P.mode = 'none'; const k0 = p.fast ? Math.floor(p.fast / 3 * need(p) + 1e-6) : 0;
    if (!S) { P.phase = T ? 'clip' : 'staple'; qs = (p.fl || []).slice(0, k0); while (qs.length < k0) qs.push(p.fq ?? 0.8); P.k = k0; S = (T ? twists : nails)(ctx, Array.from({ length: need(p) }, (_, k) => [p.x, high(p, k), p.z]), k0, (k, q, miss) => {
      qs.push(q); P.k = k + 1; p.fast = P.k >= need(p) ? 3 : P.k / need(p) * 3; p.fl = qs.slice(); p.fq = qs.reduce((a, b) => a + b, 0) / qs.length; count(ctx, 'staple', q); if (!miss) { ctx.emit(T ? 'tie' : 'knockNail', { x: p.x, y: high(p, k), z: p.z, q }); if (!T) ctx.kick(0.06); } ctx.hit(q, T ? PAY.clip : PAY.staple, { x: p.x, y: 5, z: p.z }, miss || undefined); }, P.now); P.now = S.now; }
    S.step(dt, input.act, P.help, clamp(input.late || 0, 0, 30)); P.y = high(p, S.now.i); player.pose = P.y < 1.4 ? 'stoop' : 'tie'; if (S.quit) P.quit = true; if (S.done) over();
  }
  if (N) P.leave = () => { if (P.done || !P.post) return; P.now.left = 'Left off here'; P.now.marks.length = 0; P.now.hold = null; ctx.emit('jobLater', { x: P.post.x, y: 3, z: P.post.z, text: P.now.left }); };
  let sg = 1; P.enter = (st) => { if (P.foot) sg = sideOf(side, st); const p = P.post || ps[0]; return inside(side, ...L.at(clamp(L.ofPost(p) - 1, 0.5, L.len - 0.5)), 1.7 * sg); };
  P.update = (dt, { input, player }) => {
    if (P.done) return; if (!P.post) return wrap(); P.t += dt; P.err = null; P.help = ctx.help?.() || 0; const act = input.act || {}, p = P.post; if (p.fast >= 3) return N ? over() : next(); P.look = { x: p.x, y: 2.3, z: p.z };
    player.carry = steel(p) ? 'pliers' : 'hammer'; if (N) return own(dt, input, player, p);
    if (P.phase === 'walk') { const [x, z] = inside(side, p.x, p.z, 1.6 * sg); player.pose = 'carry'; if (P.walk(player, x, z)) { P.phase = steel(p) ? 'clip' : 'staple'; wait = 0.1; P.k = p.fast ? Math.floor(p.fast / 3 * need(p)) : 0; P.beat = 0; P.lift = 0; } return; }
    P.stand(player, p.x, p.z); P.y = high(p, P.k); player.pose = P.y < 1.4 ? 'stoop' : 'tie'; if (wait > 0) { wait -= dt; P.mode = 'none'; return; }
    const q = steel(p) ? lifting(P, act, dt, 1.7) : staple(ctx, P, act, dt, 0.5); if (q === null) return; P.lift = 0; qs.push(q); P.k++; p.fast = P.k / need(p) * 3; p.fl = qs.slice(); p.fq = qs.reduce((a, b) => a + b, 0) / qs.length; wait = 0.08;
    ctx.hit(q, steel(p) ? PAY.clip : PAY.staple, { x: p.x, y: 5, z: p.z }); ctx.emit(steel(p) ? 'tie' : 'knockNail', { x: p.x, y: P.y, z: p.z, q }); if (!steel(p)) ctx.kick(0.06); if (P.k >= need(p)) { p.fast = 3; next(); }
  };
  P.guide = () => {
    const p = P.post; if (!p) return { x: 0, z: 0, label: '' }; const at = { x: p.x, y: Y(P.y ?? 2.3), z: p.z }; if (N && S) return { ...at, now: P.now };
    if (P.phase === 'walk') return { ...at, y: 2.3, ...to(P, steel(p) ? 'to the next T-post' : 'to the next wood post'), mark: [p.x, 5.4, p.z, steel(p) ? 'Clip it' : 'Staple it'] }; if (P.err == null) return at;
    return steel(p) ? { ...at, ring: true, err: P.err, bands: LIFT(P), hold: true, ...(P.lift >= 0.7 && abs(P.lift - 1) < 0.1 ? { label: 'Let go!' } : { key: ['Space', `hold to twist the clip on, let go on the ring (${P.k + 1} of 2)`] }) } : { ...at, ...stapleSays(P, `hammer the staple in, tap on the ring (${P.k + 1} of 3)`, `${P.k + 1} of 3`) };
  };
  if (!todo.length) { P.post = null; if (ps.length) { if (run.mesh.state === 'tight') wrap(); } }
  return P;
}

// ── 6. The hot wire: an insulator on every post, one wire, and on it goes ──
export function makeFHot(ctx, run, rev = false) {
  const f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), ps = run.posts.map((i) => f.posts[i]); if (rev) ps.reverse(); const only = ctx.aim?.post || null, open = () => ps.filter((p) => !p.ins), last = only || ps[ps.length - 1], steel = (p) => p.ft === 'tee';
  const P = core(ctx, 'fhot', side, { run, count: open().length, post: open()[0] || null, lane: L, rev }); let wait = 0, qs = run.hotQs || (run.hotQs = []); P.done = run.hot === 2; P.progress = P.done ? 1 : 0;
  const S = stretch(run.len, EVEN); const mean = () => (qs.length ? qs.reduce((a, b) => a + b, 0) / qs.length : 0.8), at = (p) => inside(side, p.x, p.z, 1.6 * sg); let sg = 1; if (only && !only.ins) P.post = only;
  P.enter = (st) => { if (P.foot) sg = sideOf(side, st); return at(P.post || last); };
  P.update = (dt, { player, input }) => {
    if (P.done) return; P.t += dt; P.err = null; P.help = ctx.help?.() || 0; if (only?.ins && open().length) { P.done = true; P.progress = 1; return; } const act = input.act || {}, p = only && !only.ins ? only : open()[0] || null; if (P.post !== p) { P.post = p; P.beat = 0; } const q0 = p || last; P.look = { x: q0.x, y: 3.4, z: q0.z }; player.carry = p ? (steel(p) ? 'pliers' : 'hammer') : 'pliers'; player.pose = 'carry';
    if (wait > 0) { wait -= dt; P.mode = 'none'; player.pose = 'idle'; return; } if (!P.walk(player, ...at(q0))) { P.phase = 'walk'; return; } P.stand(player, q0.x, q0.z); player.pose = 'tie';
    if (p) { P.phase = steel(p) ? 'snapon' : 'nail'; const q = beats(P, act, dt, 0.5); if (q === null) return; p.ins = 1; p.iq = q; qs.push(q); ctx.hit(q, PAY.ins, { x: p.x, y: 5.2, z: p.z }); ctx.emit(steel(p) ? 'tie' : 'knockNail', { x: p.x, y: wireAt(p, HOT.y), z: p.z, q }); P.progress = 0.85 * (1 - open().length / ps.length); P.beat = 0; wait = 0.06; P.lift = 0; if (only) P.done = true; return; }
    P.phase = 'wind'; const q = lifting(P, act, dt, 0.4 * min(2.5, S.rate) + 0.2, S.room, pullJump(STEADY, run.id + 13, P.t, P.lift)); P.progress = 0.86; if (q === null) return; run.hot = 2; run.hotT = q; P.lift = 0; ctx.hit(q, PAY.wind, { x: last.x, y: 5.2, z: last.z }); ctx.emit('ratchet', { x: last.x, y: wireAt(last, HOT.y), z: last.z, q });
    run.hotq = 0.7 * mean() + 0.3 * q; for (const i of run.bays) { const b = f.bays[i]; b.q = 0.92 * (b.q ?? 0.8) + 0.08 * run.hotq; } P.done = true; P.progress = 1; player.facing = 0;
  };
  P.guide = () => {
    const p = P.post || last, at = { x: p.x, y: wireAt(p, HOT.y), z: p.z, label: '' }; if (P.phase === 'walk') return { ...at, y: 3, ...to(P, P.post ? 'to the next post' : 'to the last post'), mark: [p.x, 5.6, p.z, P.post ? 'Insulator' : 'Wind it tight'] };
    if (P.err == null) return at;
    if (P.phase === 'wind') return { ...at, ring: true, err: P.err, bands: tighten(LIFT(P), S.room), hold: true, ...(P.lift >= 0.7 && abs(P.lift - 1) < 0.1 ? { label: 'Let go!' } : { key: ['Space', 'hold to wind the hot wire tight. Let go when the ring closes'] }) };
    return { ...at, ring: true, err: P.err, bands: BEAT(P), key: ['Space', 'put the insulator on, tap on the ring'] };
  };
  return P;
}

// ── 6b. The plug: the last thing on a fence with a hot wire. Anybody can do it, at any time once there is some of it up, and anybody can pull it out again ──
export function makePlug(ctx, side, out = false) {
  const f = ctx.fence, at = plugAt(f), P = core(ctx, out ? 'funplug' : 'fplug', side, { k: 0 }), spot = [at.x + at.nx * 1.7, at.z + at.nz * 1.7], W = { x: at.x, y: 4.6, z: at.z }; P.done = !!f.live !== out; P.look = { x: at.x, y: 2.8, z: at.z };
  P.enter = () => spot;
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; P.err = null; player.carry = null; player.pose = 'idle'; if (!P.walk(player, ...spot, true)) { P.phase = 'walk'; return; } P.stand(player, at.x, at.z); player.pose = 'tie'; P.phase = out ? 'pull' : 'plug';
    if (out) { P.mode = 'none'; if ((P.k += dt) < 0.45) return; f.live = 0; ctx.emit('tie', { x: at.x, y: 2.9, z: at.z, q: 0.6 }); ctx.emit('digNote', { text: 'Unplugged. The fence is safe to work on', who: 'you' }); }
    else { const q = beats(P, input.act || {}, dt, 0.8, 0.23, true); if (q === null) return; if (f.plugPaid) ctx.grade(q, W); else ctx.hit(q, PAY.plug, W); f.plugPaid = 1; f.live = 1; ctx.emit('hotOn', { x: at.x, y: 3, z: at.z }); ctx.emit('digNote', { text: 'It is live. Hands off the top wire!', who: 'you' }); }
    P.done = true; P.progress = 1; player.facing = 0;
  };
  P.guide = () => { const g = { x: at.x + at.nx * 0.6, y: 2.9, z: at.z + at.nz * 0.6, label: '' }; return P.err == null ? g : { ...g, ring: true, err: P.err, bands: BEAT(P), key: ['Space', 'push the plug in, tap as the ring closes'] }; };
  return P;
}

// ── 7. The tube gate: the same four steps as any gate, with pins and a chain ──
export function makeFGate(ctx, run) {
  const P = makeGate(ctx, run, false), say = P.guide, SWAP = [['bottom hinge', 'bottom hinge pin'], ['top hinge', 'top hinge pin'], ['tap as it meets the latch', 'tap to hook the chain as it closes']];
  P.guide = () => { const g = say(); if (g.key) { let t = g.key[1]; for (const [a, b] of SWAP) t = t.replace(a, b); g.key = [g.key[0], t]; } return g; }; return P;
}
export const FARM_MAKERS = { fset: makeFSet, fbrace: makeFBrace, fwire: makeFWire, fclip: makeFClip, fhot: makeFHot, fplug: makePlug, funplug: (c, side) => makePlug(c, side, true), gate: makeFGate };
void missOf;

// ── a post that went in too low takes the wire down with it (fence/farmview.js draws it, the staples, the clips and the insulators go on there) ──
/** Feet a post stands lower than it should. A high one only sticks up. */
export function lowOf(p) { return clamp(-(p.high || 0) / 12, 0, 2.5); }
/** How high the wire that is h feet up on a good post sits on this one: the top wire goes down as much as the post, the bottom one stays off the grass, the others in between. The hot wire is over the top one, so it goes down as much. */
export function wireAt(p, h) { const d = lowOf(p); return d ? h - d * clamp((h - FARM.wireLow) / (FARM.high - FARM.wireLow)) : h; }

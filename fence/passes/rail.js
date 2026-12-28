// fence/passes/rail.js — walk the top rail through the caps. No three.js.
//
// The rail comes in 10 1/2' sticks, each with a necked-down end that goes inside the last one. Posts are
// about 10' apart, so the beat is cap, joint, cap, joint, and the gap between the two opens up as you go.
// Hit ACT as your hands reach each one. The first and last go into the rail ends on the terminal posts,
// and the last stick is cut to fit: it runs past the last post, you hold ACT and the saw goes through it, then it drops into the rail end.
// Since 2026-12-26 (fence/vary.js) the blade pulls off the cut line and A / D keep it there: the grade is the worse of how straight he cut and where he let go. In the groove it keeps to the line by itself.
// The bottom tension wire pays out behind you.
import { clamp, lane, brake, jumps, wob, stride, tapped, wentBy, handOn } from './common.js'; import { standOn } from '../route.js'; import { bent, highOf } from '../model.js'; import { railStop } from '../cure.js'; import { beatQ, firstQ, beatBands, note, tighten, inBands, row, zone, PERFECT, GRADES, stepOf } from '../grade.js'; import { VARY, how as way, count } from '../vary.js'; import { handy } from '../now/grammar.js'; import { makeRailNow } from './now/rail.js';

const LANE = 2.1, HAND = 1.1, CUT = { bandsaw: 1.5, hacksaw: 2 }, LONG = 1.7;

/** Where every cap and joint is, feet from the end he started at. */
export const railAt = (f, run, rev) => { const a = run.at.map((s) => (rev ? run.len - s : s)); for (let s = f.spec.stick; s < run.len - 0.4; s += f.spec.stick) a.push(s); return a.sort((x, y) => x - y); };
/** The last rail, cut to fit: the same bar as pouring concrete. The press at the end post only sets the saw on it, the cut is what is graded. How far off 1 each step ends, [stopped too soon, went too far]. LEAST: before this the saw just rests in the cut. MOST: right through and then some. */
const SAW = [[0.068, 0.14, 0.24, 0.34], [0.111, 0.165, 0.24, 0.315]], LEAST = 0.6, MOST = 1.36;
export const sawQ = (k, bands = SAW) => inBands(k <= 1 ? clamp(1 - (1 - k) / 0.45) : clamp(1 - (k - 1) / 0.42), k - 1, bands);

export function makeRail(ctx, run, rev = false) {
  const N = handy(ctx, run) && makeRailNow; if (N) return N(ctx, run, rev);
  const foot = !!ctx.foot?.(), f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), posts = run.posts.map((i) => f.posts[i]);
  const H = highOf(f, run);
  // Beats, in feet along the run from where you start.
  const beats = [];
  posts.forEach((p, i) => { const s = rev ? run.len - run.at[i] : run.at[i]; beats.push({ kind: p.terminal ? (s < 0.1 ? 'start' : 'end') : 'cap', s, post: p }); });
  for (let s = f.spec.stick; s < run.len - 0.4; s += f.spec.stick) beats.push({ kind: 'joint', s });
  beats.sort((a, b) => a.s - b.s);
  const P = { kind: 'rail', run, side, progress: 0, done: false, hand: -2, beats, i: 0, beat: beats[0], count: beats.length, t: 0, slow: 0, shove: 0 };
  const R = run.rail, old = R.rev === rev && R.done?.length ? R.done : null, i0 = old ? old.length : 0; R.rev = rev; if (!old) { R.sticks = []; R.to = 0; R.wire = 0; R.done = []; }
  const holds = (p) => (p.state === 'set' ? p.setQ ?? 1 : 0.5);      // only a hole there yet, or concrete that is still wet: the rail hangs loose at that spot
  const slopAt = (b) => (b.post ? 1 - holds(b.post) : 1 - Math.min(...[run.bays.map((i) => f.bays[i])[bayOf(b.s)]].flatMap((y) => [holds(f.posts[y.a]), holds(f.posts[y.b])])));
  const bayOf = (s) => { const k = rev ? run.len - s : s; let j = 0; while (j < run.bays.length - 1 && k > run.at[j + 1] + 0.01) j++; return j; };
  for (const b of beats) { b.slop = clamp(slopAt(b) * 1.15); b.w = 1.0 * (1 - 0.5 * b.slop); b.q = -1; }
  let ns = 0;
  // Stick k starts at joint k. The next one is in your hands until you slap it home.
  for (const b of beats) if (b.kind === 'start' || b.kind === 'joint') { b.stick = ns++; if (!old) R.sticks.push({ s0: b.s, s1: run.len, gap: 1, home: false, q: 1, hit: -9 }); }
  if (!old) for (let i = 1; i < R.sticks.length; i++) R.sticks[i - 1].s1 = R.sticks[i].s0;
  if (old) { old.forEach((q, i) => { beats[i].q = q; }); P.i = i0; P.beat = beats[i0] || null; P.progress = i0 / beats.length; R.held = R.sticks.findIndex((o) => !o.home); }
  const from = beats[Math.min(i0, beats.length - 1)].s, stop = railStop(f, run, rev);      // stop: a Project of several days, and the next post has not cured yet
  // The last stick is longer than the gap that is left: over is how much of it sticks out past the end post, until it is cut.
  const tail = R.sticks[R.sticks.length - 1], tool = () => (ctx.has?.('bandsaw') === false ? 'hacksaw' : 'bandsaw'); if (tail && !old) { const o = f.spec.stick - (run.len - tail.s0); tail.over = o > 0.35 ? Math.min(LONG, o) : 0; } P.phase = 'walk'; let cut = null;

  /** Where he stands to start: beside the first post, and never past a corner another side is already built on. */
  P.enter = (st) => { standOn(f, L, st, LANE); return L.at(clamp(from - HAND, 1.3, L.len - 0.6), L.st * LANE); };

  const land = (b, q, how) => {
    b.q = q; P.i++; R.done.push(q); P.beat = beats[P.i] || null; P.progress = P.i / beats.length;
    const [x, z] = L.at(b.s), y = H, good = q > 0.6;
    if (b.kind === 'cap') { b.post.cap = true; b.post.capQ = q; ctx.emit('railStep', { x, y, z, q }); }
    else {
      const st = R.sticks[b.stick]; if (st) { st.home = true; st.q = q; st.hit = f.t; st.gap = 0; R.to = st.s1; R.held = R.sticks.findIndex((o) => !o.home); }
      if (b.kind !== 'joint') { b.post.cap = true; b.post.capQ = q; }
      ctx.emit('railJoin', { x, y, z, q });
    }
    const bay = f.bays[run.bays[bayOf(Math.max(0, b.s - 0.02))]]; (bay.railHits ||= []).push(q);
    for (const id of run.bays) { const y = f.bays[id]; if (y.railHits) { const m = y.railHits.reduce((a, c) => a + c, 0) / y.railHits.length; y.railQ = m; y.sag = (1 - m) * 2.6 * (y.i % 2 ? 1 : -0.6) - bent(f, run, id); } }
    ctx.kick(b.kind === 'cap' ? 0.1 : good ? 0.26 : 0.4); P.shove = 1;
    ctx.hit(q, b.kind === 'cap' ? 9 : 13, { x, y: y + 1.1, z }, how === 'late' ? 'late' : how === 'by'); if (how === 'hit' || how === 'cut') count(ctx, 'rail', q);
  };

  P.update = (dt, { input, player }) => {
    if (P.done) return;
    P.t += dt; P.shove = Math.max(0, P.shove - dt * 5);
    const s = L.along(player); if (!foot) P.hand = s + HAND; P.slow = Math.max(0, P.slow - dt);
    if (cut) {                                                   // through the end of the last stick
      player.mode = 'walk'; player.pose = 'tie'; player.carry = tool(); player.path = L.path(0.9, L.len - 0.9, L.st * LANE, 0); P.err = null; const HD = handOn(ctx, 'rail'), D = VARY.cut, line = cut.how === 'full', saw = tighten(SAW, HD.spot * (cut.how === 'old' ? 1 : D.spot));
      if (input.act?.down) { cut.on = true; cut.k = Math.min(MOST, cut.k + dt / CUT[tool()] * (ctx.pace?.('rail') ?? 1) * (cut.how !== 'old' && cut.k > 1 ? D.ease : 1));
        if (line && cut.k < 1) { cut.x = clamp(cut.x + (wob(run.id + 57, cut.at + P.t * 0.9) * D.drift * (1 + D.jump * HD.jump) + (input.mx || 0) * D.push) * dt, -1.3, 1.3); cut.off += Math.abs(cut.x) * dt; cut.sec += dt; } if ((cut.t -= dt) <= 0) { cut.t = tool() === 'bandsaw' ? 0.3 : 0.42; const [x, z] = L.at(L.len + 0.15, L.st * 0.2); ctx.emit(tool() === 'bandsaw' ? 'bandSaw' : 'hackSaw', { x, y: H, z, q: 0.7 }); ctx.kick(0.05); } }
      P.saw = cut.v = Math.max(0, cut.k + (cut.on ? 0.05 * HD.jump * jumps(run.id + 41, cut.k * 6) * clamp(cut.k * 3) : 0)); cut.bands = saw;      // a rusty saw jumps about in the cut
      if (cut.k >= MOST || (!input.act?.down && cut.v >= LEAST)) { const c = cut; cut = null; P.phase = 'walk'; tail.over = 0; const stop = sawQ(c.v, saw), str = c.how === 'full' ? GRADES[zone(c.off / Math.max(0.01, c.sec), D.bands)].q : 1; note(stepOf(str) < stepOf(stop) ? 'crooked cut' : zone(c.v - 1, saw) === PERFECT ? '' : c.v < 1 ? 'left too long' : 'cut too short'); land(P.beat, Math.min(stop, str), 'cut'); if (!P.beat) fin(); } return;
    }
    player.mode = 'walk'; player.pose = 'rail'; player.carry = P.i ? 'rail' : 'sticks';
    const v = (4.7 + 2.5 * ctx.flow()) * (P.slow > 0 ? 0.3 : 1) * (P.shove > 0.4 ? 0.75 : 1);
    if (foot) P.hand = stride(P, L, player, v, HAND, P.beat.s, beats[P.i - 1]?.s); else player.path = L.path(0.9, L.len - 0.9, L.st * LANE, P.i > i0 ? v : brake(from + 0.05 - P.hand, 8));      // the first one waits for you
    if (!foot && P.i === i0 && P.hand > from + (from < 1.5 ? (P.back ? 2.4 : 4) : P.back ? 0.8 : 1)) { P.back = true; player.path = { ...L.path(L.len + 2, 0.9, -L.st * LANE, 9), auto: true }; return; }        // started past it: walk back to the first post
    if (foot) for (let n = 0; n < 2 && wentBy(P, input, P.beat.w); n++) land(P.beat, 0.12, 'by');      // he went by it: the rail sits crooked there
    const b = P.beat, hit = (q, how) => { if (b.kind === 'end' && tail.over > 0) { cut = { k: 0, v: 0, t: 0, x: 0, off: 0, sec: 0, at: P.t % 50, how: way(ctx, 'rail') }; P.cutting = cut; P.saw = 0; P.phase = 'cut'; } else land(b, q, how); };
    if (b) {
      b.s1 = b.s + (b.slop > 0.25 ? Math.sin(P.t * 5.5) * b.slop * 0.5 : 0);     // a crooked post won't hold its cap still
      const err = P.hand - b.s1; P.err = err;
      R.held = R.sticks.findIndex((q) => !q.home); const st = R.sticks[R.held];
      if (st) st.gap = clamp((st.s0 - P.hand) * 0.3, 0.12, 1.1);
      if (foot) { if (tapped(ctx, P, input, err, b.w)) hit(beatQ(err, b.w), 'hit'); } else if (input.act?.pressed && err > -2.6) {
        if (err > -b.w * 1.35) hit(P.i > i0 ? beatQ(err, b.w) : firstQ(err, b.w), 'hit'); else if (err > -2) { ctx.miss(0.35, 'early'); hit(0.22, 'early'); P.slow = 0.25; }
      } else if (P.i > i0 && (err > b.w || (s > L.len - 1 && (P.end = (P.end || 0) + dt) > 1.1))) { note('late'); hit(0.12, 'late'); P.slow = 0.45; ctx.miss(); }      // he stops short of the corner, so the last one goes by the clock
    }
    R.wire = foot ? Math.max(R.wire || 0, clamp(P.hand, 0, Math.min(run.len, (P.beat?.s ?? run.len) + 1))) : clamp(P.hand, 0, run.len);
    for (let j = 0; j < run.bays.length; j++) { const y = f.bays[run.bays[j]], a = rev ? run.len - run.at[j + 1] : run.at[j], e = rev ? run.len - run.at[j] : run.at[j + 1]; y.rail = clamp((R.to - a) / (e - a)); }
    if (!P.beat) fin(); else if (P.i >= stop) P.done = true;      // as far as it goes today: it hangs there, and goes on from here tomorrow
  };
  const fin = () => { R.held = -1; for (const id of run.bays) f.bays[id].rail = 1; R.to = R.wire = run.len; R.fin = true; P.done = true; P.progress = 1; };
  P.guide = () => {
    const b = P.beat; if (!b) return { x: 0, z: 0, label: '' }; if (cut) { const [x, z] = L.at(L.len + 0.15, L.st * 0.2); return { x, z, y: H + 0.09 - 0.19 * clamp(cut.k), on: true, live: [row('Cut', cut.v - 1, cut.bands || SAW, { fill: true }), ...(cut.how === 'full' ? [row('On the line', cut.x, VARY.cut.bands, { calm: true })] : [])], ...(cut.how === 'old' ? null : { vary: { k: 'cut', v: cut.v, x: cut.x, line: cut.how === 'full', bands: cut.bands || SAW } }), ...(cut.v > (cut.how === 'old' ? 0.97 : 1 - (cut.bands || SAW)[0][0]) ? { label: 'Let go!' } : { key: ['Space', `hold to cut the last rail, with the ${tool() === 'hacksaw' ? 'hacksaw' : 'band saw'}`], ...(cut.how === 'full' ? { or: ['A D', 'keep it on the line'] } : null) }) }; } const [x, z] = L.at(b.s1 ?? b.s); return { x, z, y: H, label: b.kind === 'joint' ? 'Slap the joint' : b.kind === 'cap' ? 'Tap the cap' : b.kind === 'end' && tail.over > 0 ? 'Cut it to fit' : b.post?.slight ? 'Slight bend: into the loop cap' : b.post?.bend ? 'Swivel rail end' : 'Rail end', close: clamp(1 - Math.abs(P.err ?? 9) / 5), err: P.err, bands: beatBands(b.w), ring: true, on: true }; };
  P.cam = () => ({ dist: 10.5, height: H + 2, yaw: -0.52 * L.st, look: { x: L.at(P.hand + 2.5)[0], y: H - 0.9, z: L.at(P.hand + 2.5)[1] }, k: 2.6 });
  Object.defineProperty(P, 'waits', { get: () => P.i === i0 });       // the one that waits for you
  P.lane = L;
  return P;
}

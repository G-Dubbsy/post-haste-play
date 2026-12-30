// fence/passes/now/rail.js: walk the top rail through the caps, for a player on his own feet (plans/NEXT-fun.md 3.3). He holds the walk key and presses Space at every cap and every joint. Two that lie close together are one press:
// clack-clack. At the end post he is planted and cuts the last one to fit (cut.js beside this). Everybody else gets the old pass (fence/passes/rail.js), which has the first line that sends him here.
// Made like ties.js beside this, where THE PATTERN is written down. No three.js.
import { clamp, lane } from '../common.js'; import { standOn } from '../../route.js'; import { bent, highOf } from '../../model.js'; import { railStop } from '../../cure.js'; import { GRADES, note as say } from '../../grade.js'; import { count, NOW_NAMES } from '../../vary.js';
import { makeRun } from '../../now/grammar.js'; import { RAIL } from '../../now/dials.js'; import { toolOf } from '../../now/tool.js'; import { makeCutNow } from './cut.js';

const { max, min } = Math, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
/** LONG, TIGHT: how much of the last rail sticks out past the end post at most, and how little is not worth a cut. BY: what one he left off is worth. TUNE: the notes, one a press. SHAKY: from here a crooked post sways its sign, feet. FAR: as in rings.js, his hands may be this short of the reach at the first cap before his feet set off slowly (a side begun in a corner). PAY as in the old pass. S_HELD: seconds S has to be down at the cut to leave it: it lies between A and D, and he is rocking those. */
const LONG = 1.7, TIGHT = 0.35, BY = GRADES[0].q, TUNE = [0, 4, 7, 9], SHAKY = 0.25, SWAY = 0.1, FAR = 0.6, PAY = { cap: 9, joint: 13, start: 13, end: 13 }, STILL = 0.05, S_HELD = 0.2, NO_KEY = { down: false, pressed: false, released: false, held: 0 };

export function makeRailNow(ctx, run, rev = false) {
  const f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), posts = run.posts.map((i) => f.posts[i]), bays = run.bays.map((i) => f.bays[i]), H = highOf(f, run), W = run.rail;

  // ---- 1. the caps and joints in the order he walks them, as in the old pass, and what was done before
  const beats = []; posts.forEach((p, i) => { const s = rev ? run.len - run.at[i] : run.at[i]; beats.push({ kind: p.terminal ? (s < 0.1 ? 'start' : 'end') : 'cap', s, post: p }); }); for (let s = f.spec.stick; s < run.len - 0.4; s += f.spec.stick) beats.push({ kind: 'joint', s }); beats.sort((a, b) => a.s - b.s);
  const old = W.rev === rev && W.done?.length ? W.done : null, i0 = old ? old.length : 0; W.rev = rev; if (!old) Object.assign(W, { sticks: [], to: 0, wire: 0, done: [] });
  const bayOf = (s) => { const k = rev ? run.len - s : s; let j = 0; while (j < run.bays.length - 1 && k > run.at[j + 1] + 0.01) j++; return j; }, holds = (p) => (p.state === 'set' ? p.setQ ?? 1 : 0.5), slopAt = (b) => 1 - (b.post ? holds(b.post) : min(holds(f.posts[bays[bayOf(b.s)].a]), holds(f.posts[bays[bayOf(b.s)].b])));
  let ns = 0; for (const b of beats) { b.slop = clamp(slopAt(b) * 1.15); if (b.kind === 'start' || b.kind === 'joint') { b.stick = ns++; if (!old) W.sticks.push({ s0: b.s, s1: run.len, gap: 1, home: false, q: 1, hit: -9 }); } } if (!old) for (let i = 1; i < W.sticks.length; i++) W.sticks[i - 1].s1 = W.sticks[i].s0;
  const tail = W.sticks[W.sticks.length - 1]; if (tail && !old) { const o = f.spec.stick - (run.len - tail.s0); tail.over = o > TIGHT ? min(LONG, o) : 0; } W.held = W.sticks.findIndex((o) => !o.home);
  // one press for each, but one for two (or three) that are close together. Not over the place where today's work stops: the next post is still wet (fence/cure.js)
  const stop = railStop(f, run, rev), pieces = [], cuts = (b) => b.kind === 'end' && tail?.over > 0;
  beats.slice(0, max(i0, min(stop, beats.length))).forEach((b, i) => {
    const p = pieces.at(-1), d = p ? b.s - p.s : 9; if (p && i > i0 && !cuts(b) && d < (p.beats.length > 1 ? 0.45 * RAIL.pace : RAIL.pair)) { p.beats.push(b); return; }
    const [x, z] = L.at(b.s); pieces.push({ s: b.s, beats: [b], bay: bays[bayOf(max(0, b.s - 0.02))], x, y: H, z, narrow: 1 - 0.15 * b.slop, least: [RAIL.least, RAIL.least * 2], sway: b.slop > SHAKY ? SWAY : 0, plant: i >= i0 && cuts(b), reach: RAIL.stand, q: old?.[i] ?? -1 });
  });

  const P = { kind: 'rail', run, side, lane: L, phase: 'walk', progress: i0 / beats.length, done: false, walks: true, frame: false, beats, beat: beats[i0] || null, count: beats.length, i: i0, pieces, cut: null, hand: (beats[i0]?.s ?? run.len) - RAIL.reach };
  let up = false, pend = [], wait = 0, stood = 0, away = 0, calm = false;      // stood: seconds he has stood still short of the end post with only the cut left. away: seconds he has held S at the cut, calm: it has been up since he got there.
  // up: the notes are in their second octave. pend: the second clack of a pair. wait: seconds until his feet are still and the cut can open

  // ---- 2. the books, as in the old pass (land() there): one number for each of them, a pair is two
  function inTheBooks(b, q, late = 0) {
    b.q = q; W.done.push(q); P.i++; P.progress = P.i / beats.length; if (b.kind !== 'joint') { b.post.cap = true; b.post.capQ = q; }
    const st = W.sticks[b.stick]; if (st) { Object.assign(st, { home: true, q, hit: f.t + late, gap: 0 }); W.to = st.s1; W.held = W.sticks.findIndex((o) => !o.home); }
    const bay = bays[bayOf(max(0, b.s - 0.02))]; (bay.railHits ||= []).push(q); for (const y of bays) if (y.railHits) { const m = mean(y.railHits); y.railQ = m; y.sag = (1 - m) * 2.6 * (y.i % 2 ? 1 : -0.6) - bent(f, run, y.i); }
  }

  // ---- 3. a press is done: how it sounds and what it pays
  const where = (b, up1 = 1.1) => { const [x, z] = L.at(b.s); return { x, y: H + up1, z }; }, clack = (b, q) => ctx.emit(b.kind === 'cap' ? 'railStep' : 'railJoin', { ...where(b, 0), q });
  function commit(p, q, how) {
    if (how === 'miss') { up = false; for (const b of p.beats) { inTheBooks(b, BY); ctx.hit(0, PAY[b.kind], where(b), true); } count(ctx, 'rail', 0); return; }
    const k = pieces.indexOf(p); flush(); p.beats.forEach((b, i) => { inTheBooks(b, q, i * RAIL.gap); if (i) pend.push({ b, q, t: i * RAIL.gap }); else clack(b, q); });
    if (q >= 0.5) { if (p === pieces.at(-1)) ctx.emit('chord', { rate: up ? 2 : 1, exact: true }); else ctx.emit('note', { rate: 2 ** ((TUNE[k % TUNE.length] + (up ? 12 : 0)) / 12), exact: true }); }      // OKAY or better sings
    p.beats.forEach((b, i) => { if (i) ctx.hit(q, PAY[b.kind], where(b), true); else ctx.hit(q, PAY[b.kind], where(b)); }); count(ctx, 'rail', q); ctx.kick(p.beats[0].kind === 'cap' ? 0.1 : q > 0.6 ? 0.26 : 0.4);
  }
  /** The second clack of a pair, a blink after the first. */
  function flush(dt = 9) { if (!pend.length) return; for (const o of pend) if ((o.t -= dt) <= 1e-6) clack(o.b, o.q); pend = pend.filter((o) => o.t > 1e-6); }

  const R = makeRun({ ctx, job: 'rail', name: NOW_NAMES.rail, pieces, i0: min(i0, pieces.length), L, commit, seed: run.id ?? 0, far: FAR }), now = P.now = R.now;

  // ---- 4. each step
  P.enter = (st) => { standOn(f, L, st, RAIL.lane); return L.at(clamp(P.hand, 0, L.len), L.st * RAIL.lane); };
  P.leave = (player) => { flush(); if (!P.cut) { R.leave(player); return; } P.cut.quiet(); if (!R.quit) booked(P.cut.drop()); if (P.cut.out) { tail.over = 0; R.step(1 / 60, null, player); fin(); } else R.leave(player); };      // it is cut and paid for already: he only did not wait for the end to land, or held on after it had let go
  P.update = (dt, { input, player }) => {
    if (P.done) return; player.mode = 'walk'; player.path = null; flush(dt); if (P.cut) { sawing(dt, input, player); return; }
    player.pose = 'rail'; player.carry = P.i ? 'rail' : 'sticks'; if (R.i % TUNE.length === 0) up = R.clean >= 2;
    const hit = R.step(dt, input, player); P.hand = R.hand; P.quit = R.quit; P.beat = R.next?.beats[0] || null;
    const st = W.sticks[W.held = W.sticks.findIndex((o) => !o.home)]; if (st) st.gap = clamp((st.s0 - P.hand) * 0.3, 0.12, 1.1); W.wire = max(W.wire || 0, clamp(P.hand, 0, min(run.len, (P.beat?.s ?? run.len) + 1)));
    bays.forEach((y, j) => { const a = rev ? run.len - run.at[j + 1] : run.at[j], e = rev ? run.len - run.at[j] : run.at[j + 1]; y.rail = clamp((W.to - a) / (e - a)); });
    stood = !hit && R.next?.plant && R.state === 'go' && (player.speed || 0) < 0.5 ? stood + dt : 0; now.say = stood > 0.6 ? 'Walk to the end post' : '';
    if (hit?.plant) wait = 0.3; if (wait > 0 && ((wait -= dt) <= 0 || (!hit && (player.speed || 0) < STILL))) open(input?.device);
    if (R.done && !pend.length) { if (P.i >= beats.length) fin(); else P.done = true; }      // or as far as it goes today: it hangs there, and goes on from here tomorrow
  };
  /** He stands at the end post: the rail comes out of his hands and the saw into them. */
  function open(device) {
    wait = 0; const b = beats.at(-1), [x, z] = L.at(L.len + 0.15, L.st * 0.2); P.phase = 'cut'; P.cut = makeCutNow({ ctx, at: [x, H, z], end: b.post.slight ? 'loop' : b.post.bend ? 'swivel' : 'plain' }); away = 0; calm = false;
    Object.assign(now, { job: 'cut', name: NOW_NAMES.cut, how: 'steer', state: 'start', shot: P.cut.shot, say: P.cut.say(device), tool: toolOf(ctx, 'cut').title });      // the plate: the job, and under it which saw he has, named as every job names its tool ctx.emit('jobOpen', { x, y: H, z });
  }
  /** At the cut E presses the saw down, as Space does (play/main.js asks before anybody else reads the keys). Triangle, the same button on a controller, still leaves it, and so does S held for a moment. */
  P.keys = (i) => { if (!P.cut || i.device === 'pad' || i.device === 'touch' || !(i.use?.down || i.use?.pressed || i.use?.released)) return i; const down = !!(i.act?.down || i.use.down); return { ...i, act: { down, pressed: !!(i.act?.pressed || i.use.pressed), released: !down, held: max(i.act?.held || 0, i.use.held || 0) }, use: NO_KEY }; };
  /** The cut in the books. */
  function booked(o) { if (!o) return; say(o.word); up = R.clean >= 2; R.settle(o.q); if (now.last) now.last.side = o.side; }
  function sawing(dt, input, player) {
    const C = P.cut, had = !!C.out; player.pose = 'tie'; player.carry = C.shot.tool.name; if (!had) {      // pushing back is nothing by itself here: a stick that is rocked goes a little that way too
      const back = (input?.my || 0) < -0.5 && Math.abs(input?.mx || 0) < 0.3 && !input?.both && input?.device !== 'pad' && input?.device !== 'touch'; if (!back) calm = true; away = back && calm ? away + dt : 0; if (away >= S_HELD) { P.quit = true; return; }
      R.step(dt, input && { ...input, my: 0 }, player); P.quit = R.quit; if (R.quit) { C.quiet(); return; }
    }
    const o = C.step(dt, input); if (now.state !== 'done') now.state = C.going ? 'go' : 'start'; now.say = C.say(input?.device);
    if (o) booked(o); else if (had && now.last) now.last.age += dt;
    if (C.fallen && tail.over > 0) tail.over = 0;      // it drops, here and on every other page
    if (C.over) { R.step(dt, null, player); if (R.done) fin(); }
  }
  const fin = () => { W.held = -1; for (const y of bays) y.rail = 1; W.to = W.wire = run.len; W.fin = true; P.done = true; P.progress = 1; };

  // ---- 5. what is shown. The rail in his hands comes up to the post as the ring closes (fence/view.js, by P.beat and st.gap), so it has no window of its own. The cut has
  const G = { x: 0, y: H, z: 0, on: true, label: '', now };
  P.guide = () => { const C = P.cut, p = R.next || pieces.at(-1); if (C) { const [x, z] = L.at(L.len + 0.15, L.st * 0.2); G.x = x; G.z = z; G.y = H + 0.09 - 0.19 * C.shot.d; } else if (p) { G.x = p.x; G.z = p.z; G.y = H; } return G; };
  return P;
}

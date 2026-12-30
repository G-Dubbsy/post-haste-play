// fence/passes/now/ties.js: tie the mesh to the top rail and the posts, for a player on his own feet (plans/NEXT-fun.md 3.1). He holds the walk key and presses Space as each ring closes.
// A post is one press like any other: its five ties run down it by themselves while he walks on. Everybody else gets the old pass (fence/passes/ties.js), which has the first line that sends him here.
// No three.js. The count-in, the hand, the windows, what is missed and what is shown are the rules' (fence/now/grammar.js). Here is only what is a tie's own.
//
// THE PATTERN, for the other walking jobs (rings.js, rail.js). In this order:
//   1. the list of pieces, out of the old pass, and what he did before (run.tieQ): the two passes carry on for each other
//   2. inTheBooks(): one number for one piece, the old pass's lists and sums
//   3. commit(): what the rules call for every piece, once, in order. The sound of it, THEN its note, THEN the money (ctx.hit), THEN the groove (count). A miss: the money, quiet, and the groove
//   4. update(): feet and hands, whatever runs on by itself, R.step, the end
//   5. shown(): the shot for the close-up, and guide(). next comes from R.secs(k), not from now.marks (those only know what is under a second off). way: -1 when he walks to the left as he sees the fence
import { lane } from '../common.js'; import { standOn } from '../../route.js'; import { lowOf, highOf, odOf } from '../../model.js'; import { count } from '../../vary.js';
import { tieList } from '../ties.js'; import { makeRun, note } from '../../now/grammar.js'; import { TIES, SIGN } from '../../now/dials.js';

const { max, min, floor } = Math, clamp = (v) => max(0, min(1, v)), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
/** SPIN: seconds the hook takes for its turns (down a post it is TIES.zip). LOOK: seconds after that the finished tie still counts as the one in the hook (none for a post: the next press is close behind). FAR: no tie made yet. ONPOST: ties on a post. TALL: how the old pass spaces them. */
const SPIN = 0.16, LOOK = 0.11, FAR = 9, ONPOST = 5, TALL = 5.4, PAY = { tie: 3, post: 9, end: 12 };

export function makeTiesNow(ctx, run, rev = false) {
  const f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), H = highOf(f, run), H0 = lowOf(f, run);

  // ---- 1. the pieces, in the order he walks them
  const list = tieList(f, run, rev), old = run.tieRev === rev && run.tieQ?.length ? run.tieQ : null, i0 = old ? old.length : 0; let step = 0;
  if (!old) { run.tieQ = []; run.tieRev = rev; for (const j of run.bays.keys()) f.bays[run.bays[j]].ties = Array(list.filter((o) => o.bay === j && o.k !== undefined).length).fill(-1); }
  const pieces = list.map((o, i) => {
    const bay = f.bays[run.bays[o.bay]], post = o.post === undefined ? null : f.posts[run.posts[o.post]], [x, z] = L.at(o.s), T = bay.tension, loose = T < 1 ? clamp((0.97 - T) * 2.4) : 0; step = post ? 0 : step + 1;      // loose: the old pass's
    return { s: o.s, bay, post, k: o.k, step: step - 1, x, y: H, z, loose, win: post ? TIES.post : TIES.win, narrow: 1 - TIES.loose * loose, least: loose ? [55, 110] : null, sway: post ? 0 : TIES.sway * loose, big: post ? SIGN.post : 1, q: old?.[i] ?? -1 };
  });

  const P = { kind: 'ties', run, side, lane: L, progress: i0 / pieces.length, done: false, walks: true, frame: false, pieces, zip: null, hand: pieces[min(i0, pieces.length - 1)].s - TIES.reach };
  let up = false, spun = FAR, tail = 0, was = pieces[0];      // up: the notes are in their second octave. spun, tail, was: the last tie he made, how long ago and how it came out

  // ---- 2. the books, as in the old pass (score() there)
  function inTheBooks(p, q) {
    p.q = q; run.tieQ.push(q); P.progress = run.tieQ.length / pieces.length; if (p.post) p.post.tied = q; else p.bay.ties[p.k] = q;
    const all = pieces.filter((o) => o.bay === p.bay); if (all.every((o) => o.q >= 0)) { const b = p.bay; b.tieQ = mean(all.map((o) => o.q)); b.q = clamp(0.22 * (b.railQ ?? 0) + 0.45 * (b.meshQ ?? 0) + 0.33 * b.tieQ); }
  }

  // ---- 3. a piece is done: how it sounds and what it pays
  function commit(p, q, how) {
    inTheBooks(p, q); const pay = !p.post ? PAY.tie : p.post.terminal ? PAY.end : PAY.post, at = { x: p.x, y: H + (p.post ? 1 : 0.7), z: p.z };
    if (how === 'miss') { up = false; ctx.hit(0, pay, at, true); count(ctx, 'tie', 0); return; }
    if (p.post) { zip(0, true); P.zip = { post: p.post, k: 0, n: 0, q }; zip(0); } else ctx.emit('tie', { x: p.x, y: H, z: p.z, q, quick: 1 });
    if (q >= 0.5) { if (p.post) ctx.emit('chord', { rate: up ? 2 : 1, exact: true }); else ctx.emit('note', { rate: note(p.step, up ? 2 : 0), exact: true }); }      // OKAY or better sings
    ctx.hit(q, pay, at); count(ctx, 'tie', q); spun = 0; was = p; tail = q >= 0.8 ? 0 : q >= 0.5 ? 1 : 2;
  }
  /** The five ties of a post, one after the other, the first with the press. all: no waiting (he left, or he is at the next post already). */
  function zip(dt, all = false) {
    const z = P.zip; if (!z) return; z.k = all ? 1 : z.k + dt * K / TIES.zip; const n = min(ONPOST, 1 + floor(z.k * (ONPOST - 1) + 1e-6));
    while (z.n < n) { z.n++; z.post.ties = z.n; if (!all) ctx.emit('tie', { x: z.post.x, y: H0 + (H - H0) * (1 - z.n / TALL), z: z.post.z, q: z.q, zip: z.n, quick: 1 }); } if (z.k >= 1) P.zip = null;
  }

  const R = makeRun({ ctx, job: 'ties', name: 'Tie the mesh', pieces, i0, L, commit, perk: f.perk?.ties ?? 1, seed: run.id ?? 0 }); P.now = R.now; const K = R.tool.pace;      // the pliers' pace: the hook turns by it, and the ties run down a post by it
  R.now.zip = TIES.zip / K; R.now.shot = { tool: { name: 'twister' }, post: false, posts: [false, false], way: 1, spin: 0, next: [null, null], loose: 0, tail: 0, od: f.spec.od.rail, odPost: 0, black: f.spec.colour === 'black' };

  // ---- 4. each step
  P.enter = (st) => { standOn(f, L, st, TIES.lane); return L.at(max(0, P.hand), L.st * TIES.lane); };
  P.leave = (player) => { zip(0, true); if (run.tieQ.length >= pieces.length) run.tied = true; R.leave(player); };      // it was the last one: then the job is done, not left off
  P.update = (dt, { input, player }) => {
    if (P.done) return; player.mode = 'walk'; player.pose = 'tie'; player.carry = 'twister'; player.path = null; spun += dt; zip(dt);
    if (R.next?.step === 0) up = R.clean >= 2;      // from the third clean bay in a row the tune is an octave up, and it stays there to the end of the bay
    R.step(dt, input, player); P.hand = R.hand; P.quit = R.quit; shown();
    if (R.done && !P.zip) { run.tied = true; P.progress = 1; P.done = true; }
  };

  // ---- 5. what is shown
  /** The close-up (view/shots/ties.js). spin: 0 the hook waits, over 0 from the picture of the press on, 1 the tie is done, and back to 0. While it is over 0, post, loose and tail are the tie's he has just made, else the next one's.
   *  next: seconds to the next two pieces, null where there is none, as they would be at the pace in dials.js: so the picture is the same with every tool, only slower or faster; posts: is each of them a post. way: -1 when he walks to the left as he sees the fence. */
  function shown() {
    const S = R.now.shot, turns = (was.post ? TIES.zip : SPIN) / K, made = spun < turns + (was.post ? 0 : LOOK / K), p = made ? was : R.next || was, k = R.i; S.spin = made ? min(1, max(0.02, spun / turns)) : 0; S.way = (L.ux * L.rz - L.uz * L.rx) * L.st < 0 ? -1 : 1; S.tail = tail; S.post = !!p.post; S.loose = p.loose; if (p.post) S.odPost = odOf(f, p.post);
    for (let j = 0; j < 2; j++) { { const to = R.secs(k + j); S.next[j] = to === null ? null : to * K; } S.posts[j] = !!pieces[k + j]?.post; }
  }
  const G = { x: 0, y: H, z: 0, on: true, label: '', now: R.now }; P.guide = () => { const p = R.next || was; G.x = p.x; G.z = p.z; return G; };
  shown(); return P;
}

// fence/passes/now/rings.js: hog rings along the bottom wire, for a player on his own feet (plans/NEXT-fun.md 3.2). He holds the walk key, presses Space as each ring's sign closes and keeps it down
// until the pliers click, about a third of a second. After the click he lets go whenever he likes: nothing is graded there. Everybody else gets the old pass (fence/passes/rings.js), which sends him here.
// The press is what is graded. The books, the money and the word come at the click. No three.js. Same shape as ties.js beside it, which has THE PATTERN at its top.
//
//   the squeeze (sq)    from the press to the click: RINGS.shut seconds, RINGS.lateShut after a press that came too late. Never into the time of the next ring: when that one's OKAY opens, the jaws shut at once
//   let go in it        the ring goes on all the same, RINGS.drop steps lower but never under BAD. The first RINGS.forgive times it costs nothing. Either way the plate says to hold on
//   left in it          (E, a fall, a push away from the fence): the ring he had in the jaws goes on as he pressed it
import { lane } from '../common.js'; import { standOn } from '../../route.js'; import { GRADES, BAD, note as say } from '../../grade.js'; import { count } from '../../vary.js';
import { ringList, ringY } from '../rings.js'; import { makeRun, note } from '../../now/grammar.js'; import { RINGS } from '../../now/dials.js';

const { max, min } = Math, clamp = (v) => max(0, min(1, v)), PAY = 3;
/** SNAP: seconds the jaws take for what is left of their way when they shut before their time. TELL: seconds the plate says to hold on. LEAST: how far shut they are on the picture of the press.
 *  FAR: ft his hands may be short of the reach at the first ring. Nearer than that (a corner, a start too far along) his feet set off slowly until they are right: else the sign lies on his own legs all down the side. */
const SNAP = 0.08, TELL = 2.5, LEAST = 0.02, FAR = 0.3;

export function makeRingsNow(ctx, run, rev = false) {
  const f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), Y = ringY(f, run);

  // ---- 1. the pieces, in the order he walks them
  const old = run.ringRev === rev && run.ringQ?.length ? run.ringQ : null, i0 = old ? old.length : 0; let step = 0, was = null; if (!old) { run.ringQ = []; run.ringRev = rev; }
  const pieces = ringList(f, run, rev).map((o, i) => { step = o.bay === was ? step + 1 : 0; was = o.bay; const [x, z] = L.at(o.s); return { s: o.s, bay: f.bays[run.bays[o.bay]], step, x, y: Y, z, q: old?.[i] ?? -1 }; });

  const P = { kind: 'rings', run, side, lane: L, progress: i0 / pieces.length, done: false, walks: true, frame: false, pieces, grip: null, hand: pieces[min(i0, pieces.length - 1)].s - RINGS.reach };      // grip: the ring in the jaws, from the press to the click
  let up = false, sq = null, jaw = 0, free = RINGS.forgive, tell = 0, at = pieces[min(i0, pieces.length - 1)];      // up: the notes are in their second octave. sq: the squeeze, { p, step, side, t, secs, up }. jaw: how far shut the pliers are. free: how often letting go early still costs nothing. at: the last ring he pressed

  // ---- 2. the books, as in the old pass (score() there)
  function inTheBooks(p, q) {
    p.q = q; run.ringQ.push(q); P.progress = run.ringQ.length / pieces.length; const all = pieces.filter((o) => o.bay === p.bay);
    if (all.every((o) => o.q >= 0)) p.bay.q = clamp(0.92 * (p.bay.q || 0) + 0.08 * all.reduce((a, o) => a + o.q, 0) / all.length);
  }

  // ---- 3. a ring is on, or left off: how it sounds and what it pays
  function commit(p, q, how) {
    inTheBooks(p, q); const place = { x: p.x, y: Y + 1.4, z: p.z }, here = { x: p.x, y: Y, z: p.z, q };
    if (how === 'miss') { up = false; ctx.hit(0, PAY, place, true); count(ctx, 'ring', 0); return; }
    ctx.emit('ringShut', here); ctx.emit('tie', { ...here, ring: 1, quick: 1 }); if (q >= 0.5) ctx.emit('note', { rate: note(p.step, sq?.up ? 2 : 0), exact: true });      // OKAY or better sings. The tie is for his figure and for the others: it makes no sound of its own
    say(!sq?.side ? '' : sq.side < 0 ? 'too soon' : 'too late'); ctx.hit(q, PAY, place); count(ctx, 'ring', q);
  }

  const R = makeRun({ ctx, job: 'rings', name: 'Ring the bottom wire', pieces, i0, L, commit, later: true, seed: run.id ?? 0, far: FAR }); P.now = R.now; const K = R.tool.pace;      // the pliers' pace: they shut by it
  R.now.shot = { tool: { name: 'hogrings' }, shut: 0, next: null, ok: true, way: 1, black: f.spec.colour === 'black' };

  // ---- the squeeze
  function begin(hit) { const secs = (hit.side > 0 ? RINGS.lateShut : RINGS.shut) / K; at = hit.piece; sq = { p: at, step: hit.step, side: hit.side, t: 0, secs, up }; P.grip = at; jaw = LEAST; ctx.emit('squeeze', { x: at.x, y: Y, z: at.z, rate: RINGS.shut / secs }); }
  /** The click. early: he let go before it. */
  function click(early = false) {
    let k = sq.step; if (early) { R.now.say = 'Hold till it clicks'; tell = TELL; if (free > 0) free--; else { k = max(BAD, k - RINGS.drop); sq.side = -1; if (R.now.last) R.now.last.side = -1; } } else if (tell > 0) { tell = 0; R.now.say = ''; }
    const p = sq.p, q = GRADES[k].q; if (R.quit) commit(p, q, 'hit'); else R.settle(q); sq = null; P.grip = null; R.now.hold = null;      // the run has let go of him already: it is on all the same
  }
  function squeeze(dt, input) {
    if (!sq) return; const A = input.act, next = R.secs(); sq.t += dt; if (!A?.down || A.pressed) return click(true);
    if (sq.t >= sq.secs - 1e-6 || (next !== null && next * 1000 <= R.now.bands[0][2])) click(); else { R.now.hold = sq.t / sq.secs; jaw = max(LEAST, R.now.hold ** 2 * (3 - 2 * R.now.hold)); }
  }

  // ---- 4. each step
  P.enter = (st) => { standOn(f, L, st, RINGS.lane); return L.at(max(0, P.hand), L.st * RINGS.lane); };
  P.leave = (player) => { if (sq) click(); if (run.ringQ.length >= pieces.length) { run.ringed = true; if (!R.done && !R.quit) R.step(1e-6, {}, player); } R.leave(player); };      // it was the last one: then the job is done, not left off
  P.update = (dt, { input, player }) => {
    if (P.done) return; player.mode = 'walk'; player.pose = 'stoop'; player.carry = 'hogrings'; player.path = null; if (tell > 0 && (tell -= dt) <= 0) R.now.say = ''; if (!sq && jaw > 0) jaw = min(1, jaw + dt / SNAP);
    squeeze(dt, input); if (R.next?.step === 0) up = R.clean >= 2;      // from the third clean bay in a row the tune is an octave up, and it stays there to the end of the bay
    const hit = R.step(dt, input, player); if (hit) { begin(hit); R.now.hold = 0; } P.hand = R.hand; P.quit = R.quit; if (R.quit && sq) click(); shown(); if (R.done) { run.ringed = true; P.progress = 1; P.done = true; }
  };

  // ---- 5. what is shown
  /** The close-up (view/shots/rings.js). shut: of the last press, over 0 from its picture on, 1 at the click, and there it stays until the next press starts it again. next: seconds to the next ring, null after the last. ok: false when the last one was left off. */
  function shown() { const S = R.now.shot; S.shut = jaw; { const to = R.secs(); S.next = to === null ? null : to * K; } S.ok = !R.now.last?.miss; S.way = (L.ux * L.rz - L.uz * L.rx) * L.st < 0 ? -1 : 1; }
  const G = { x: 0, y: Y, z: 0, on: true, label: '', now: R.now }; P.guide = () => { const p = R.next || at; G.x = p.x; G.z = p.z; return G; };
  shown(); return P;
}

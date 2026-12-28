// fence/now/postsigns.js: what the post passes (fence/passes/dig.js, set.js, drive.js) show a player on his own feet, beside what they always showed (plans/NEXT-fun.md 3.8). No three.js.
//
// P.now, which the name plate reads (play/jobplate.js), is there only while there is something to read: what the ground is, a post that goes by the string, one with a ring. Any other post is as it was.
// guide().now is only there while there is a sign on the post: a ring that closes (press), or an arc that fills (let go, or it sets). now.bars: the live scale and the line of keys go with it, unlike at
// the jobs he walks. P.frame: the picture is still the pass's own (P.cam), as it always was for posts.
import { SIGN, POST } from './dials.js';
import { groundOf } from '../vary.js';

const mark = () => ({ to: 0, lead: 1, x: 0, y: 0, z: 0, big: 1 });
/** The two rings there can be at once are made here and written over: pool. */
export const postNow = (job, name, how, win = null) => ({ job, name, how, state: 'go', i: 0, marks: [], bands: win ? [win, win] : [[0, 0, 0, 0], [0, 0, 0, 0]], hold: null, lit: 0, last: null, run: 0, hot: false, dots: [], sum: null, shot: null, left: '', say: '', bars: true, pool: [mark(), mark()] });
/** Put up a ring, or the end of an arc: to seconds from now. */
export function ring(now, to, lead, x, y, z) { const m = now.pool[now.marks.length]; if (!m) return; Object.assign(m, { to, lead, x, y, z }); now.marks.push(m); if (now.marks.length === 1) { const ms = to * 1000, b = now.bands; now.lit = ms <= b[0][0] && ms >= -b[1][0] ? 2 : ms > 0 && ms <= SIGN.half ? 1 : 0; } }
export function clear(now) { now.marks.length = 0; now.hold = null; now.lit = 0; }
/** How that was: it stands still on the post for a moment, with the word beside it. hold: how full the arc was, null for a press. */
export function answer(now, step, side, to, lead, x, y, z, hold = null) { const L = now.last ||= { n: 0 }; Object.assign(L, { step, side, to, lead, x, y, z, hold, big: 1, age: 0, miss: false, n: L.n + 1 }); }
export const older = (now, dt) => { if (now.last) now.last.age += dt; };
/** Is the answer still standing there? */
export const stands = (now) => !!now.last && now.last.age < SIGN.freeze / 1000;

/** What the plate says about the ground before the bit goes in. '': plain, nothing to say. */
const GROUND = { soft: 'Soft. It won\'t stop by itself, let go at the depth', clay: 'Clay. Let off before it grabs', rock: 'Rocks lower down. Hold it steady', roots: 'Roots. Let go when one grabs' };
export const groundSay = (p) => GROUND[groundOf(p)?.kind] || '';

/**
 * For whoever holds a post plumb for somebody who sets it: he has no pass of his own, so this stands in for one, with a plate and the same arc. Nothing new is sent for it: the clock starts when the
 * post is seen to move on the string. held(pal, t): pal as in duo/work.js, t seconds. Gives { kind, now, guide }.
 */
export function makeHeld(f) {
  const now = postNow('held', 'Hold it plumb', 'hold'), G = { x: 0, y: 0, z: 0, label: '', on: true, now: null }, P = { kind: 'held', now, guide: () => G }; let key = '', off = null, from = null;
  return (pal, t) => {
    const p = f.posts[pal.cp], k = `${pal.n}|${pal.cp}|${pal.ph}`; if (k !== key) { key = k; off = null; from = null; } clear(now); G.now = null; if (!p) return P; G.x = p.x; G.y = ARC; G.z = p.z;
    if (pal.ph === 'plumb' && /^set/.test(pal.c || '') && p.off) { off ??= p.off; if (from === null && Math.abs(p.off - off) > 0.04) from = t; if (from !== null) { now.hold = Math.min(1, (t - from) / POST.cure); G.now = now; } } return P;
  };
}
/** Feet over the grass where the arc of a post on the string stands. */
export const ARC = 4.7;

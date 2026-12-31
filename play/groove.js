// play/groove.js: in the groove. Three perfects in a row on one job, and that player's next goes at it are the short one-press version, until one comes out
// less than perfect. No three.js and no page, so the checks run it.
//
//   groove.hit(who, job, grade)    after every graded press
//   groove.end(who, job)          it took him two goes: the groove is over, and the piece keeps its grade
//   groove.short(who, job)         is his next go at that job the short one?
//   groove.streak(who, job)        how many PERFECTs in a row that makes, 0 when he is not in the groove (the number on the mark)
//   groove.quick(who, job, half)   how much faster his next go is than a plain one, 1 or more. half: ms PERFECT reaches to either side of the moment at the plain speed (mesh and wire: how far one tap goes, 1 = as far as PERFECT is wide)
//
// who    the player's number, whoever he is and however many there are. In a pass (fence/passes/) that is ctx.me (duo/work.js). A hired man and a friend's figure have none:
//        with who left out nothing is counted and short() is always false, so the crew never read a player's groove.
// job    a short name: 'dig', 'set', 'drive', 'tie', 'ring', 'rail', 'mesh'. Each has a count of its own.
// grade  the step, 0 REALLY BAD to 4 PERFECT (fence/grade.js). From a quality: stepOf(q).
// The short version is graded too, and tells hit() how it went: a perfect one keeps him in the groove, anything less brings the whole minigame back.
// The mark on screen and the line the first time: play/groovemark.js. It shows by itself for every job.

/**
 * Every number of it. A groove shortens the plain part of a piece to one press, and that press is graded by the plain PERFECT band, never a wider one. The first piece in it goes at the plain speed and every one after that a little faster, so in the end
 * his own hand ends it. Faster is real: the bit sinks, the concrete rises, the ring closes, the hammer swings that much faster, so the same PERFECT is over sooner.
 *   perfects  how many in a row turn it on.
 *   pieces    so many pieces later it is as fast as it gets.
 *   open      how fast that is, job by job: until PERFECT is open for so many ms to either side of the moment (a wide band and a good tool have further to go to that than a rusty one). Out of dev/groove-lasts.mjs: careful hands keep a groove for 4 to 8 pieces, sloppy ones for 1 or 2.
 *   tap       the same for a pull on the come-along, which has no moment to press on: until one tap near the top takes it so many times as far as PERFECT is wide.
 *   least     and never less than this much faster, however small the band is already.
 *   feet      his feet, and what goes by the beat of them, get faster by this much at the most. gap: seconds between two presses, at the least.
 *   steer     and so much where he has to steer against the ground (rock, clay, roots, a post that wants to lean). A driven post: only while the ground is loose round it, and the last bit down to the mark is as quick as any.
 *   once      how near the end letting go and pressing again is a second go at it, feet: one press does it, and with two the groove is over. The piece is graded and paid as it is.
 */
export const GROOVE = { perfects: 3, pieces: 5, open: { dig: 58, set: 68, drive: 75, tie: 32, ring: 32, rail: 32, board: 32, staple: 32, clip: 32 }, tap: { mesh: 1.35, wire: 1.1 }, least: 1.05, feet: 1.35, gap: 0.306, steer: 1.7, once: { dig: 1, drive: 0.6 } };
/** Holes and driven posts slow down near the mark, so that he can stop on it: slow is how much of the speed is left there. quick times as fast at the mark is part that slowing gone (slow), and the rest everything going faster (clock). */
export function share(quick, slow) { const s = Math.min(1, slow * quick ** 0.6); return { slow: s, clock: quick * slow / s }; }

const PERFECT = 4;
/** ?vary=0 in the address: no groove and no varieties, every piece of work as it always was. For comparing. Read it as vary.on. */
export const vary = { on: !(typeof location !== 'undefined' && /[?&]vary=0(&|$)/.test(location.search || '')) };

const men = new Map(), at = (who, make) => { let m = men.get(who); if (!m && make) men.set(who, m = { n: {}, last: null }); return m; };
const nobody = (who) => who === undefined || who === null;

export const groove = {
  hit(who, job, grade) {
    if (nobody(who) || !vary.on) return; const m = at(who, true); m.last = job; m.n[job] = grade === PERFECT ? (m.n[job] || 0) + 1 : 0;
  },
  short(who, job) { return !nobody(who) && vary.on && (at(who)?.n[job] || 0) >= GROOVE.perfects; },
  streak(who, job) { return groove.short(who, job) ? at(who).n[job] : 0; },
  quick(who, job, half = 0, as = job) {
    const n = groove.streak(who, job); if (!n) return 1; const top = Math.max(GROOVE.least, GROOVE.tap[as] ? GROOVE.tap[as] / half : half / GROOVE.open[as]); return top ** Math.min(1, (n - GROOVE.perfects) / GROOVE.pieces);
  },
  /** It took him two goes: the groove on that job is over, whatever the piece was worth. */
  end(who, job) { const m = nobody(who) ? null : at(who); if (m) m.n[job] = 0; },
  /** The job he is at, while he is in the groove on it. Else null. job left out: the one he did last. */
  on(who, job) { const m = nobody(who) ? null : at(who), j = job ?? m?.last; return m && groove.short(who, j) ? j : null; },
  /** Everybody starts over, or one player. */
  clear(who) { if (nobody(who)) men.clear(); else men.delete(who); },
};

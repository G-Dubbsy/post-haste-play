// play/groove.js: in the groove. Three perfects in a row on one job, and that player's next goes at it are the short one-press version, until one comes out
// less than perfect. No three.js and no page, so the checks run it.
//
//   groove.hit(who, job, grade)    after every graded press
//   groove.short(who, job)         is his next go at that job the short one?
//
// who    the player's number, whoever he is and however many there are. In a pass (fence/passes/) that is ctx.me (duo/work.js). A hired man and a friend's figure have none:
//        with who left out nothing is counted and short() is always false, so the crew never read a player's groove.
// job    a short name: 'dig', 'set', 'drive', 'tie', 'ring', 'rail', 'mesh'. Each has a count of its own.
// grade  the step, 0 REALLY BAD to 4 PERFECT (fence/grade.js). From a quality: stepOf(q).
// The short version is graded too, and tells hit() how it went: a perfect one keeps him in the groove, anything less brings the whole minigame back.
// The mark on screen and the line the first time: play/groovemark.js. It shows by itself for every job.

/** perfects: how many in a row turn it on. */
export const GROOVE = { perfects: 3 };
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
  /** The job he did last, while he is in the groove on it. Else null. */
  on(who) { const m = nobody(who) ? null : at(who); return m && groove.short(who, m.last) ? m.last : null; },
  /** Everybody starts over, or one player. */
  clear(who) { if (nobody(who)) men.clear(); else men.delete(who); },
};

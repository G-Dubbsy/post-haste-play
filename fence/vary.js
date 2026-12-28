// fence/vary.js: what keeps a long fence from being the same press all the way: the posts (dig, set, drive) and every kind of work after them. Every number to turn is in VARY. No three.js.
// Which post gets what goes by the post and its ground, so every page and the hired men have the same. ?vary=0 in the address: none of it (play/groove.js).
//
//
//   ties      quick left and right taps twist the tie                       (passes/ties.js)       'tie'
//   rings     squeeze the pliers, let go inside the zone                    (passes/rings.js)      'ring'
//   rail      keep the saw on the cut line, let go when it is through       (passes/rail.js)       'rail'
//   mesh      tap to ratchet it up, then hold the tension till it locks     (passes/mesh.js)       'mesh'
//   boards    hold and the boards go on one after another, let go before the gun runs off  (passes/board.js)  'board'
//   staples   hold to swing the hammer back, let go at the top              (passes/farm.js)       'staple'
//   wire      the same as mesh, with the come-along                         (passes/farm.js)       'wire'
//
// how(ctx, job): 'old' with ?vary=0 in the address (every piece as it was before), 'short' while he is in the groove on that job (play/groove.js: the one-press version), else 'full'.
// The crew men have no groove and always do the full one (fence/bots.js), so every player sees the same work from everybody.
import { groove, vary } from '../play/groove.js';
import { stepOf, zone, note, GRADES, PERFECT } from './grade.js';

/** Every dial of it. Bands are how far off each step ends: PERFECT, GOOD, OKAY, BAD. Past the last it is REALLY BAD. Seconds and feet. */
export const VARY = {
  // ---- the posts
  /** The ground decides (fence/passes/dig.js). How often each comes up is the Project's own ground (LOTS and SOILS in fence/ground.js); loam: how many of the holes in plain ground are soft, 0..1. */
  dig: {
    loam: 0.35,
    /** Goes fast and does not stop by itself: he lets go. feed: how much faster. slow: over the last so many feet it slows down to so much of that. early, late: inches from the depth where PERFECT, GOOD, OKAY and BAD end. most: feet too deep at the very most. */
    soft: { feed: 1.3, slow: [0.7, 0.5], early: [2.6, 7, 14, 24], late: [4, 7.5, 11, 14], most: 1.4 },
    /** In a rock and in old bricks: how much faster while he holds it steady, and how much slower while it leans. */
    rock: { steady: 1.3, shaky: 0.85 },
    /** The first root of a hole grabs the bit, and he backs out (lets go) as the ring closes. wait: seconds until it has closed. w: how wide the window is (beatBands). clean: how much faster the rest goes when he got it. */
    root: { wait: 0.62, w: 0.36, clean: 1.4 },
  },
  /** On the beat (fence/passes/drive.js). share: how many of the driven posts have it. every: on which blow the beat falls, with the gas pounder, the hand driver and the machine. w: the window, as a part of the beat. gain: how much further
   *  that blow goes for a press that is PERFECT, GOOD, OKAY. ground: how much slower the blows come, each that much heavier. quiet: feet before the ring where the beat stops, so he can stop on the mark. keep: beats it goes on after a tap. lift: seconds he may lift his finger to press again. */
  beat: { share: 1, every: { gas: 2, hand: 1, mach: 2 }, w: 0.36, gain: [0.7, 0.45, 0.2], ground: { clay: 1.2, rock: 1.25, fill: 1.15, root: 1.1, sand: 0.92, wet: 0.92 }, quiet: 0.55, keep: 1.45, lift: 0.22 },
  /** Sight the line (fence/passes/set.js), in place of the plumb check. share: how many of the posts between two ends (about one post in five of them all). off: inches it stands out of line at first. nudge: inches a press. again: seconds a held key takes for
   *  the next one. bands: inches off the string where PERFECT, GOOD, OKAY and BAD end. hold: seconds in line and it is done. */
  sight: { share: 0.22, off: [2.2, 4.4], nudge: [0.8, 1.25], again: 0.17, bands: [0.7, 1.5, 2.6, 4], hold: 0.35 },
  /** Two on one post: a second player stands at it with nothing in hand and holds it plumb. bonus: on its quality, for both. near: feet. */
  two: { bonus: 0.07, near: 5 },
  /** In the groove: how much faster the one-press version goes. */
  short: { dig: 1.1, drive: 1.1 },
  // ---- the work after the posts
  /** taps: how many twists a tie takes, post: how many for a post, with five ties on it. gap: seconds from one tap to the next, on average. Loose mesh makes them shorter (loose). hasty: quicker than this and he fumbled it (OKAY).
   *  reach: from how far he can take hold of one. walk: how much quicker he walks between them than with the closing circle. crew: the same for a crew man. short: and for a player in the groove. slow: feet a second while he has one half done. */
  tie: { taps: 2, post: 4, gap: [0.19, 0.27, 0.4, 0.6], loose: 0.35, hasty: 0.07, reach: 1.4, walk: 1.9, crew: 1.3, short: 1.12, slow: 8 },
  /** time: seconds from open to closed just right. bands: parts of that, [let go too soon, held too long]. least: less than this and it only touched it, nothing happens. most: it closes by itself here. */
  ring: { time: 0.24, bands: [[0.14, 0.27, 0.43, 0.6], [0.14, 0.27, 0.43, 0.6]], least: 0.35, most: 1.7, reach: 1.4, walk: 1.75, crew: 1.12, slow: 7.5 },
  /** drift: how hard the blade pulls off the line, jump: how much more a rusty saw does. push: how hard A D pushes back. bands: how far off the line it was on average (1 = the edge of the mark).
   *  spot: how much wider PERFECT is for where he stops than without the line to follow. ease: how much slower it goes once it is through, so there is time to let go. */
  cut: { drift: 1.5, jump: 0.8, push: 2.6, bands: [0.3, 0.5, 0.75, 1], spot: 1.35, ease: 0.6 },
  /** hold: Space down this long is holding, not a tap. lock: hold it this long and it locks. slip: how much a rusty come-along gives while he holds, a second. from: tight enough to lock at all. */
  mesh: { hold: 0.17, lock: 0.45, slip: 0.01, from: 0.8 },
  /** rate: boards a second while he holds, flow: how many more on a good run. step: how far the gun creeps with every board (in windows, the PERFECT spot is 0.3), jump: how much more a rusty nailer creeps. back: how fast it settles once he lets go.
   *  short: how much of the creep is left in the groove. walk: how fast he may walk along. */
  board: { rate: 2.75, flow: 0.95, step: 0.09, jump: 0.6, back: 2.4, short: 0.3, walk: 1.6, reach: 0.8 },
  /** As ring. rest: seconds between two of them. again: in the groove, how soon the ring comes round. */
  staple: { time: 0.2, bands: [[0.14, 0.27, 0.43, 0.6], [0.14, 0.27, 0.43, 0.6]], least: 0.35, most: 1.6, rest: 0.02, again: 0.34 },
};

// ---- the posts
/** Said and shown at the mark. */
const GROUND = { soft: ['Soft', '#ffe27a'], clay: ['Clay', '#ff9a5c'], rock: ['Rock', '#d5dbe2'], roots: ['Roots', '#8fe07a'] }, KIND = { sand: 'soft', wet: 'soft', clay: 'clay', rock: 'rock', fill: 'rock', root: 'roots' };
/** The first words of the hint while he digs there. */
export const GROUND_SAY = { soft: 'Soft. Let go at the depth', clay: 'Clay. Let off before it grabs', rock: 'Rock. Hold it steady', roots: 'Roots. Back out when they grab' };

/** A number 0..1 that belongs to a post: the same on every page. salt: another number, another dice. */
export function dealt(p, salt = 0) {
  let x = (Math.imul(Math.round((p.mx ?? p.x) * 8) | 0, 374761393) ^ Math.imul(Math.round((p.mz ?? p.z) * 8) | 0, 668265263) ^ Math.imul((p.id | 0) + salt * 131 + 7, 1597334677)) | 0; x = Math.imul(x ^ (x >>> 15), 2246822519); x = Math.imul(x ^ (x >>> 13), 3266489917); return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
/** What he digs in there: { kind: 'soft' 'clay' 'rock' 'roots', word, color }, or null for plain ground. */
export function groundOf(p) {
  if (!vary.on || !p?.ground) return null; const s = p.ground.soil, kind = KIND[s] || (s === 'loam' && dealt(p, 1) < VARY.dig.loam ? 'soft' : null); return kind && { kind, word: GROUND[kind][0], color: GROUND[kind][1] };
}
/** Is this one of the posts that go by the string? A post between two ends, with the string up, in a hole that is near enough in line. */
export const sighted = (f, p, side) => vary.on && !p.terminal && !(side.down > 0) && side.posts.indexOf(p.id) > 0 && side.posts.indexOf(p.id) < side.posts.length - 1 && dealt(p, 2) < VARY.sight.share;
/** Does this driven post have the beat? */
export const beaten = (p) => vary.on && dealt(p, 3) < VARY.beat.share;
/** How much slower the blows come in this ground. */
export const beatIn = (p) => (vary.on ? VARY.beat.ground[p?.ground?.soil] || 1 : 1);

/** The groove of whoever does this work (ctx.me, duo/work.js). The hired men have none. */
export const isShort = (ctx, job) => groove.short(ctx.me, job);
export const graded = (ctx, job, q) => groove.hit(ctx.me, job, stepOf(q));

// ---- the work after the posts

export const how = (ctx, job) => (!vary.on ? 'old' : groove.short(ctx.me, job) ? 'short' : 'full');
/** After every graded press: it counts for his groove. */
export const count = (ctx, job, q) => groove.hit(ctx.me, job, stepOf(q));

/** Squeezed shut (rings) or swung back (staples): how good it was to let go at k, 1 is just right. */
export const squeezeQ = (k, D) => { const s = zone(k - 1, D.bands); note(s === PERFECT ? '' : k < 1 ? 'too soon' : 'too long'); return GRADES[s].q; };
/** One squeeze, held down and let go. Returns null while it goes on, 0 when he only touched it, else where he let go. o: { k } or null. */
export function squeeze(o, act, dt, D) { if (act?.down && o.k < D.most) { o.k += dt / D.time; return null; } return o.k < D.least ? 0 : o.k; }

/** How good a tie is, from the seconds between his taps. loose: how loose the mesh is there, 0 to 1. */
export const twistQ = (gap, loose = 0) => { const D = VARY.tie, k = 1 - D.loose * loose, hasty = gap < D.hasty, s = hasty ? 2 : zone(gap, D.gap.map((g) => g * k)); note(s === PERFECT ? '' : hasty ? 'too hasty' : 'too slow'); return GRADES[s].q; };

/**
 * Left and right, tapped. A and D (they also walk him, so a tap close to the work is taken off his feet, and one held down is still walking), L1 and R1 or the d-pad on a controller,
 * the two mouse buttons. Space (or Cross) is always the other side from the last one, so nobody who only knows Space is stuck. Returns -1, 1, or 0 for no tap this step. near: is there something in reach to twist.
 */
export function makeSides() {
  let was = 0, held = 0, ours = false, last = 1;
  return (input, near, dt) => {
    const mx = input.mx || 0, now = mx < -0.55 ? -1 : mx > 0.55 ? 1 : 0; let tap = 0;
    if (now && now !== was) { held = 0; ours = near; if (near) tap = now; } else if (now) held += dt; was = now;
    if (ours && now && held < 0.2) input.mx = 0; else if (!now) ours = false;
    if (near && input.choose) { tap ||= input.choose < 0 ? -1 : 1; input.choose = 0; }
    if (near && !tap) tap = input.act?.pressed ? -last : input.alt?.pressed ? 1 : 0;
    if (tap) last = tap; return tap;
  };
}
/** What to press for it, as the screen says it (play/keys.js turns it into L1 R1 on a controller). */
export const SIDES = 'A, D';
/** The line the first two times he takes the work up (play/hud.js), in place of the old one. */
export const VARY_TIPS = {
  ties: 'Walk along. At each tie go quick, left and right: <b>A, D</b>. A post takes four',
  rings: 'Walk back down the side. At each hog ring <b>hold Space</b>to squeeze it shut and let go in the bright part',
  rail: 'Walk along the rail and tap <b>Space</b>on each ring. The last one you cut to fit',
  mesh: 'Push the roll along, close to the posts. Then keep tapping <b>Space</b>to pull it tight. At the bright spot <b>hold Space</b>till it locks',
  board: '<b>Hold Space</b>and walk along the fence: the boards go on one after another. Let go for a moment before the gun runs off',
  fclip: 'Start at the top. <b>Hold Space</b>and let go: in the bright part for a staple, on the ring for a clip',
};
/** The jobs he walks (guide().now, fence/now/): what they are called, on the name plate (play/jobplate.js) and on the spot that starts them (duo/points.js), and the line the plate has for the first two goes. By now.job. */
export const NOW_NAMES = { ties: 'Tie the mesh', rings: 'Ring the bottom wire', rail: 'Put up the rail', cut: 'Cut the rail', mesh: 'Pull the mesh', fwire: 'Pull the wire', board: 'Nail the boards', staple: 'Staple the wire', clip: 'Clip the wire' };
export const NOW_TIPS = {
  ties: 'Keep walking. <b>Space</b> when the ring closes',
  rings: '<b>Space</b> when the ring closes, hold till it clicks',
  rail: 'Keep walking. <b>Space</b> at every cap and joint',
  cut: '<b>A</b> and <b>D</b> to line up. Hold <b>Space</b>, let go as it drops',
  mesh: 'Tap <b>Space</b>. Stop when it is in the green',
  fwire: 'Tap <b>Space</b>. Stop when it is in the green',
  board: 'Hold <b>Space</b> and walk. Lift at every mark',
  staple: '<b>Space</b>, three times down the post',
  clip: 'Hold <b>Space</b>, let go when it is full',
};

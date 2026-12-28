// fence/now/dials.js: every pace, window and time of the jobs he walks. One file, so tuning is one file. ms unless it says otherwise.
export const START = { ring: 0.9, tick: 0.45, rest: 0.35, rounds: 3, reach: 2.5 };          // seconds, seconds, seconds, rounds, ft
export const SIGN  = { half: 140, freeze: 350, second: 0.34, open: 2.6, post: 1.35, px: 3, line: 3.6, turn: 0.62, grow: 90, flash: 150, faint: 0.2, stay: 0.6 };      // second, turn: how strong and how big the ring after the next one is. grow: ms it takes to come up to full when its turn comes. line: the closing ring, px. flash, faint: a good press is this faint after so many ms. stay: one that was off stays this strong
export const LANE  = { up: 0.12, down: 0.10, side: 2.2, off: 0.35, full: 0.30, keep: 0.25, turn: 50, away: 0.15, round: 0.7 };
export const MISS  = { close: 4, late: 30 };                                                // no press on this many: the job closes. late: most that a slow picture forgives
export const GROOVE_WIDE = 1.15, PERK_WIDE = 1.15;                                          // together never over 1.15
export const NOTES = [0, 2, 4, 7, 9];
export const TIES  = { pace: 4.4, reach: 1.6, lane: 1.9, lead: 0.9, zip: 0.36, win: [65, 120, 170, 210], post: [75, 135, 190, 225], loose: 0.15, sway: 0.12 };
export const RINGS = { pace: 4.6, reach: 2.1, lane: 1.9, lead: 0.9, early: [90, 170, 270, 330], late: [70, 130, 190, 230], shut: 0.30, lateShut: 0.22, drop: 2, forgive: 3, lift: 0.8 };
export const RAIL  = { pace: 6.4, reach: 1.8, stand: 1.1, lane: 2.1, lead: 0.9, win: [60, 120, 190, 270], pair: 2.9, gap: 0.09, least: 55, over: 3 };
export const CUT   = { secs: [5.0, 3.6, 3.1, 2.7, 2.4, 2.2], hack: 1.25, hackLeast: 5.0, base: 0.35, out: 0.83, in: 0.71, stay: 0.6, slide: 1.2, snap: 0.15, ahead: 0.4, lean: 6, wander: 0.6,
  best: [[150, 300, 480, 700], [360, 500, 700, 1000]], rusty: [[110, 260, 520, 900], [250, 420, 700, 1000]], sag: [0.85, 7, 14], fall: 0.18, drop: 1.2, light: 290,
  // the pulls off the line: how hard (parts of VARY.cut.drift), never harder than; seconds each lasts; seconds between two the same way, and two that change sides; the jerk a worn saw starts each with. nick: less than this deep is only a scratch and can be begun again. stroke: seconds of the hacksaw. show: seconds he stands there after the end has dropped
  hard: [0.6, 1], most: 2.0, long: [0.42, 0.75], same: [0.2, 0.4], change: [0.55, 0.75], jerk: 0.12, nick: 0.04, stroke: 0.5, show: 0.95, off: [0.6, 0.9] };
export const PULL  = { show: 0.25, lock: 0.70, least: 0.35, back: 0.60 };
export const BOARD = { rate: 2.75, least: 6, most: 9, best: [100, 180, 260, 340], rusty: [65, 150, 260, 340], off: 0.42, run: 0.35, lift: 0.5 };
export const STAPLE = { first: 0.6, every: 0.5, win: [65, 120, 180, 240], help: 1.25 }, CLIP = { fill: 0.6, win: [70, 130, 200, 280], most: 0.6 };
export const POST  = { beatShare: 0.6, blow: 0.60, beat: [65, 120, 180, 240], root: 0.62, rootWin: [70, 130, 200, 280], cure: 2.1, seen: 0.45 };                  // seen: seconds a ring is there before its blow, or it does not come up
export const LOOK = { small: 0.30, big: 0.57, least: 240, wide: 0.45, at: [0.73, 0.52], cut: [0.68, 0.50], other: 0.27, open: 0.18, openCut: 0.25, shut: 0.15, ratio: 1.5 };   // share of the height (walking jobs, the cut); px; most of the width; middle (share of width, height); the other side; seconds; most picture px per page px
export const GRAB = { slide: 2.5, secs: 0.35 };                                             // ft along the fence he is slid at the start, seconds it takes (R2)

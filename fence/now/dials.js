// fence/now/dials.js: every pace, window and time of the jobs he walks. One file, so tuning is one file. ms unless it says otherwise.
export const START = { ring: 0.9, tick: 0.45, rest: 0.35, rounds: 3, reach: 2.5 };          // seconds, seconds, seconds, rounds, ft
export const SIGN  = { half: 140, freeze: 350, second: 0.34, open: 2.6, post: 1.35, px: 3, line: 3.6, turn: 0.62, grow: 90, flash: 150, faint: 0.2, stay: 0.6 };      // second, turn: how strong and how big the ring after the next one is. grow: ms it takes to come up to full when its turn comes. line: the closing ring, px. flash, faint: a good press is this faint after so many ms. stay: one that was off stays this strong
export const LANE  = { up: 0.12, down: 0.10, side: 2.2, off: 0.35, full: 0.30, keep: 0.25, turn: 50, away: 0.15, round: 0.7 };
export const MISS  = { close: 4, late: 30 };                                                // no press on this many: the job closes. late: most that a slow picture forgives
export const PERK_WIDE = 1.15;                                                               // a tool that helps. The groove makes nothing wider: it makes it faster (GROOVE in play/groove.js)
export const NOTES = [0, 2, 4, 7, 9];
export const TIES  = { pace: 4.4, reach: 1.6, lane: 1.9, lead: 0.9, zip: 0.36, win: [65, 120, 170, 210], post: [75, 135, 190, 225], loose: 0.15, sway: 0.12 };
export const RINGS = { pace: 4.6, reach: 2.1, lane: 1.9, lead: 0.9, early: [90, 170, 270, 330], late: [70, 130, 190, 230], shut: 0.30, lateShut: 0.22, drop: 2, forgive: 3, lift: 0.8 };
export const RAIL  = { pace: 6.4, reach: 1.8, stand: 1.1, lane: 2.1, lead: 0.9, win: [60, 120, 190, 270], pair: 2.9, gap: 0.09, least: 55, over: 3 };
// CUT, the rail cut by rocking the saw. secs: a whole cut with a saw that never slows, rusty to gold. hackSecs: with the hacksaw. Careful hands take about a quarter longer. hackSpot: its bands are those of a saw this good (0.4 rusty, 1 gold)
export const CUT   = { secs: [3.8, 3.1, 2.55, 2.1, 1.75, 1.45], hackSecs: 5.2, hackSpot: 0.55, base: 0.35, out: 0.83, in: 0.71,
  // when to ease off: ms from right through where PERFECT, GOOD, OKAY and BAD end, [before, after]. Before it, only the first number counts: any sooner and it hangs on. light: ms ahead that it lights up. line: how far off level PERFECT, GOOD, OKAY and BAD end
  best: [[150, 300, 480, 700], [360, 500, 700, 1000]], rusty: [[110, 260, 520, 900], [250, 420, 700, 1000]], sag: [0.85, 7, 14], fall: 0.18, drop: 1.2, light: 290, line: { rusty: [0.17, 0.38, 0.76, 0.98], best: [0.34, 0.58, 0.88, 1.04] },
  // his hands. The saw goes from -1 to 1. speed: how fast, a second. turn: seconds to get up to that. reach, follow: a stick this much short of its end is all the way out, and seconds the saw is behind it. short: a stroke bites fully from this far on. push: seconds for his weight to come on.
  // slow: under this part of the speed it stands still. wake, dies: seconds until a band saw runs well, and until it is stuck when it is left standing. home: with keys, how fast his strokes settle round the middle, a second
  speed: { hack: 3.6, band: 4.2 }, home: 1.4, turn: 0.07, reach: 1.08, follow: 0.05, short: 0.4, push: 0.06, slow: 0.3, wake: 0.12, dies: 0.4,
  // level. pull: how hard a stroke pulls the cut to the side it is on, back: how much every stroke brings back, tip: how fast it tips when he leans on it standing still, dig: what every turn with his weight on it adds. edge: as far as it goes. mind: how much of the cut the grade looks back over. lean: degrees the saw leans at 1. show: seconds he stands there after the end has dropped. read: seconds a line on the plate stays at least. stuck: seconds of leaning on it still before it says so. idle: seconds his weight is off, nearly through, before it says to go on
  pull: 0.33, back: 0.16, tip: 1.5, dig: 0.075, edge: 1.3, mind: 0.4, lean: 5, show: 0.95, read: 0.6, stuck: 0.45, idle: 0.35 };
export const PULL  = { show: 0.25, lock: 0.70, least: 0.35, back: 0.60 };
export const BOARD = { rate: 2.75, least: 6, most: 9, best: [100, 180, 260, 340], off: 0.42, run: 0.35, lift: 0.5 };
export const STAPLE = { first: 0.6, every: 0.5, win: [65, 120, 180, 240], help: 1.25 }, CLIP = { fill: 0.6, win: [70, 130, 200, 280], most: 0.6 };
export const POST  = { beatShare: 0.6, blow: 0.60, beat: [65, 120, 180, 240], root: 0.62, rootWin: [70, 130, 200, 280], cure: 2.1, seen: 0.45, act: 0.25 };                  // act: so many seconds before the middle of PERFECT the concrete says to let go. seen: seconds a ring is there before its blow, or it does not come up
export const LOOK = { small: 0.30, big: 0.57, least: 240, wide: 0.45, at: [0.73, 0.52], cut: [0.68, 0.50], other: 0.27, open: 0.18, openCut: 0.25, shut: 0.15, ratio: 1.5 };   // share of the height (walking jobs, the cut); px; most of the width; middle (share of width, height); the other side; seconds; most picture px per page px
export const GRAB = { slide: 2.5, secs: 0.35 };                                             // ft along the fence he is slid at the start, seconds it takes (R2)

// WHAT A BETTER TOOL IS WORTH, for a player on his own feet (fence/now/tool.js reads it; the cut has its own, CUT above). One column a level.
//   pace: how fast the job goes, 1 = the numbers above.   wide: how wide PERFECT and GOOD are, 1 = the numbers above.   shake: how much the pull jumps about, 0 to 1.   tap: how far one tap moves it near the top, in parts of how wide PERFECT is: over 1 a quick tap can jump right over it. Short sides go by this, long ones by the pace.
// Black is the level all the numbers above are written for. Quick Build's good tools have no level: they work like Black. OKAY and BAD stay as they are, but never end before GOOD does.
export const TOOLS = {
  //          Rusty Basic Blue  Red   Black Gold
  walk:  { pace: [0.60, 0.70, 0.80, 0.90, 1.00, 1.20], wide: [0.60, 0.70, 0.80, 0.90, 1.00, 1.25] },                                              // ties, hog rings, staples, clips, boards
  pull:  { pace: [0.50, 0.63, 0.75, 0.87, 1.00, 1.20], wide: [0.50, 0.63, 0.73, 0.83, 1.00, 1.28], shake: [1, 0.72, 0.50, 0.30, 0, 0],
           tap: [1.65, 1.40, 1.18, 1.04, 0.90, 0.61] },         // mesh and farm wire. The level was in here before, stronger than in walk, and that is kept
  heavy: { pace: [0.25, 0.40, 0.55, 0.75, 1.00, 1.20], wide: [0.40, 0.55, 0.70, 0.85, 1.00, 1.25], shake: [1, 0.72, 0.50, 0.30, 0, 0] },         // concrete and the post pounder: the same
};
/** The power tie twister from the shop (fence.perk.ties, play/spend.js perkOf). faster: ties go on so much faster, on top of the level of the hand tools (how much wider it makes PERFECT is PERK_WIDE, above). gap: seconds between two ties with it, at the least: where they would come closer, on a short stretch with good tools, he walks slower there. It is 0.3 and 2% more, because his hand may drift that much ahead of his feet (GENTLE in grammar.js). */
export const POWER = { faster: 1.15, gap: 0.306 };
/** Whose level it is: the big tool (play/toolrules.js), the rows above, what the plate calls it, and what it says when he has not got one. hand: the least pace without the tool, in parts of Black's: boards go on that fast with a hammer, in a career and in Quick Build. Keep it under pace[0] of its row. big null: a job with no tool, never slowed. Pliers, twister and hammer have no level of their own: they go with the come-along. */
export const TOOL_OF = {
  ties:   { big: 'winch', row: 'walk', name: 'tie twister' },
  rings:  { big: 'winch', row: 'walk', name: 'hog ring pliers' },
  staple: { big: 'winch', row: 'walk', name: 'hammer' },
  clip:   { big: 'winch', row: 'walk', name: 'fence pliers' },
  rail:   { big: null },
  cut:    { big: 'bandsaw', row: null, name: 'band saw', bare: 'Hacksaw' },
  mesh:   { big: 'winch', row: 'pull', name: 'come-along' },
  fwire:  { big: 'winch', row: 'pull', name: 'come-along' },
  board:  { big: 'nailer', row: 'walk', name: 'nailer', bare: 'Hammer and nails', hand: 0.5 },
  set:    { big: 'mixbarrow', row: 'heavy', name: 'wheelbarrow', bare: 'Mixing by hand' },
  drive:  { big: 'pounder', row: 'heavy', name: 'gas post pounder', bare: 'Hand driver' },
};

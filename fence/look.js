// fence/look.js: how every mark on the screen looks. One place, so "a bit bigger" or "a bit greener" is one number here. No three.js, no rules, no money.
//   the rings you tap on and the grade words   fence/fx.js
//   the meters                                 fence/gradebar.js
//   the lean you see on the auger              actors/auger.js, actors/excavator.js
//
// One order everywhere, worst to best: red, orange, yellow, green, and in the middle of the green the perfect spot. The perfect spot is told by being
// the BRIGHTEST thing there, not by its colour: whoever cannot tell red from green reads it by brightness and by where it is.

/** On meters and rings: REALLY BAD, BAD, OKAY, GOOD, PERFECT. Muted, all but the last. */
export const TONE = ['#b8443b', '#cb7a36', '#cba83f', '#3c9a5b', '#f3ffe6'];
/** The same five for words, light enough to read small. */
export const WORD_TONE = ['#ff6a5a', '#ffa65c', '#f3d568', '#74dc93', '#f3ffe6'];
/** The soft light round the perfect spot. */
export const GLOW = '#a8ff9e';

export const LOOK = {
  /** size: how tall the letters are, as a part of the picture's height. gap: how far over the work it stands. hold, fade: seconds. */
  word: { size: 0.04, whenSize: 0.6, weight: 700, gap: 0.035, rise: 0.02, hold: 0.75, fade: 0.3,
    /** PERFECT only. best: how much bigger than the rest. edge: the thin dark line round it (the letters are 64 of these tall). glow: the green light behind it once it settles, 0 to 1. shine: seconds of full light first. */
    best: 1.2, edge: 3, edgeColor: '#0d2a18', glow: 0.75, shine: 0.35 },
  /** size: 1 was the old bullseye. line: how thick the thin rings are. target: the bright one. mover: the white one that travels. dot: the one in the middle. back: the shade behind it all, 0 to 1. */
  ring: { size: 0.67, line: 0.022, target: 0.05, mover: 0.028, dot: 0.045, back: 0.26 },
  /** In pixels. main: the first bar, thin: the ones under it. text: the first label, small: the rest. panel: how dark the plate behind it is. shake: how far it moves while it is going wrong. */
  meter: { wide: 210, main: 9, thin: 5, text: 14, small: 12.5, pin: 3, over: 4, panel: 0.44, shake: 1 },
  /** Digging: how the lean of the auger is shown. Degrees off plumb, the same to the left and to the right. What a hole is graded and paid goes by the same four limits (fence/passes/dig.js, worth), taken over the average lean of the whole hole. */
  lean: {
    /** The line is white and glows up to here. Bigger: easier to stay in the white. */
    white: 0.5,
    /** Green up to here. */
    green: 1.3,
    /** Yellow up to here. Past it he is told which way to steer. */
    yellow: 2.5,
    /** Orange up to here. Past it: red. */
    orange: 4.2,
    /** Each colour turns into the next over this much of its own width, so you see it coming. 0: all at once. The white has a sharp edge. */
    blend: 0.5,
    /** How much further over the bit looks than it is. 1: exactly as it is. */
    drawn: 1,
  },
  /** The upright line. thick: middle to edge, feet. glow: how strong the light round it is while it is white, 0 to 1. wide: how far that light reaches to each side, feet. ease: how fast it lights up and goes out. */
  plumb: { thick: 0.03, lit: 0.04, glow: 0.85, wide: 0.42, ease: 14 },
  /** The word for the ground at the next mark (fence/vary.js). size: how tall, as a part of the picture's height. high: feet over the mark. */
  ground: { size: 0.034, high: 2.1 },
};
/**
 * Point at it (play/aim.js, play/grabs.js): the circle in front of you and the ring on everything you can point at. All of it in feet.
 * One number for each thing somebody might ask for: a smaller circle, a brighter ring, another colour.
 */
export const AIM = {
  /** beside: up against the truck or a machine with nothing else there, he can get in from this far off its step (a friend may stand on it). */
  beside: 5,
  /** ahead: how far in front of you the circle is. push: with a wheelbarrow in your hands. size: middle to edge. early: a press this many seconds too soon still counts. */
  ahead: 3.5, push: 6.4, size: 0.6, early: 0.25,
  /** under: how far in he reaches for material that lies under the truck, the trailer or a machine. */
  under: 6,
  /** round: a thing can be pointed at this far outside its own outline. half: how much of a thing's place other kinds may cover. level: this close in height counts as side by side. stay: seconds the lit one is kept where two meet. */
  round: 0.5, half: 0.5, level: 0.08, stay: 0.14,
  /** see: from how far the faint edges show. gap: two spots of work are this far apart at least. pile: with the key held down, the same things this close come along. */
  see: 12, gap: 4, pile: 6,
  /** slide: a wheelbarrow is taken by its grips. From this close to where he stands behind it he takes them at once, from anywhere else he steps round to them first. */
  slide: 2.6,
  /** catch: work on the fence is his from this far, when he roughly faces it and nothing lies under the circle. keep: feet another piece must be nearer before it takes over. */
  catch: 5.5, keep: 1, /** square: where two stretches meet, feet a stretch he looks along counts further off than one he looks square at. */ square: 1.5,
  /** section: the whole piece of fence he points at (play/section.js). line: how strong its edge is, busy: while he works on it, tint: the face of it. friend, friendTint: what the others are at. least, most: the edge in feet, far: how much it grows for each foot away. */
  section: { line: 0.8, busy: 0.3, tint: 0.07, friend: 0.26, friendTint: 0.03, least: 0.05, most: 0.16, far: 0.0032 },
  /** hose: how wide the line along a garden hose is, feet. */
  hose: 0.09, /** With a fence in front of him as well, the circle has to be this close to the hose, feet, or the fence wins. */ hoseOn: 0.3,
  circle: { color: '#ffffff', line: 0.1, rest: 0.4, lit: 0.95, through: 0.5 },
  /** Middle to edge, and the colour, by sort. Each sort has its own shape as well, so nobody has to tell the colours apart. Only for what has no body to light: work on the fence, the step of a machine. */
  r: { tool: 0.9, machine: 1.2, material: 1.2, work: 0.9, other: 1.2, hose: 0.3 },
  color: { tool: '#3f9bff', machine: '#7a3cf0', material: '#e83fb0', work: '#8be9ff', other: '#9fb4c8', /** The tool he needs and hasn't got (play/toolglow.js). */ need: '#ffe14d' },
  faint: 0.34, edge: { tool: 0.65, material: 0.4, other: 0.55 }, lit: 0.95, line: 0.09, glow: 0.3,
  /** Storage: the pad beside the trailer, long and deep. (An orange box is as big as it is painted.) */
  pad: { w: 5.4, d: 3.4 },
  /** Hands full: how long the faint words stay, and how strong. */
  full: { secs: 1.1, opacity: 0.62 },
  /** Where to go next (play/whereto.js): size, how high the little arrow hangs and how far it bounces. */
  go: { r: 1.2, line: 0.12, low: 3, high: 7, near: 0.35, far: 0.95 },
};
/** The lean to draw for a real lean, in degrees. */
export const leanSeen = (d) => d * LOOK.lean.drawn;
/** Where the white, the green, the yellow and the orange end, for zone() in fence/grade.js. */
export const LEAN = [LOOK.lean.white, LOOK.lean.green, LOOK.lean.yellow, LOOK.lean.orange];
/** The colour of the line for a lean: [the step it is in, how far it has turned into the one below, 0 to 1]. */
export const leanTone = (d) => { const e = Math.abs(d), k = LEAN.findIndex((b) => e <= b), i = k < 0 ? 4 : k; if (!i || i > 3) return [4 - i, 0]; const w = LEAN[i] - LEAN[i - 1], n = w * LOOK.lean.blend; return [4 - i, n > 0 ? Math.max(0, (e - LEAN[i] + n) / n) : 0]; };

// fence/grade.js — how well that went, in five steps, the same for every kind of work. No three.js.
//
//   REALLY BAD, BAD, OKAY, GOOD, PERFECT
//
// One scale is used three ways:
//   the target   bands: how far off the middle each step ends, handed to the picture by a pass's guide() (fence/fx.js draws it)
//   the hit      beatQ (a tap against the clock) and fallQ (a hold, a level, a slide) give the quality for how far off it was
//   the pay      build.js ctx.hit pays by the step (GRADES[k].q), and shouts 'grade' { step, when, x, y, z }: the word, the sound
// The colours and sizes of all of it: fence/look.js
// Live work (digging, plumbing, levelling) shows the same scale while it goes on: guide().live = [row(name, how far off, bands), ...]
const abs = Math.abs, max = Math.max, min = Math.min;

/** q: what the step is worth. from: the lowest quality that still counts as it. pay: how much of the price of that piece of work you get. Below 0 it costs you: the material is spoiled. */
export const GRADES = [
  { word: 'REALLY BAD', q: 0.12, from: 0, pay: -0.25, sound: 'gradeAwful' },
  { word: 'BAD', q: 0.37, from: 0.25, pay: 0.15, sound: 'gradeBad' },
  { word: 'OKAY', q: 0.62, from: 0.5, pay: 0.66, sound: 'gradeOkay' },
  { word: 'GOOD', q: 0.86, from: 0.75, pay: 0.87, sound: 'gradeGood' },
  { word: 'PERFECT', q: 1, from: 0.93, pay: 1.25, sound: 'perfect' },
];
export const PERFECT = 4, GOOD = 3, BAD = 1;
/** What a slip costs that spoiled no piece of work by itself (a REALLY BAD out of ctx.miss), in dollars. Slips within SLIP_GAP seconds of the last one paid for are the same trouble and cost nothing more. */
export const SLIP = 2, SLIP_GAP = 6;
/** The step a quality falls in. */
export const stepOf = (q) => { let k = GRADES.length - 1; while (k > 0 && !(q >= GRADES[k].from)) k--; return k; };
/** A quality, moved to what its step is worth. */
export const snap = (q) => GRADES[stepOf(q)].q;

/** Where PERFECT, GOOD, OKAY and BAD end, for a tap against a window `w` wide. Past the last is REALLY BAD. */
export const beatBands = (w) => [0.3 * w, 0.55 * w, 0.85 * w, 1.1 * w];
/** The same for work that is all right within `d` and has gone to nothing `r` further out. k: into the units the picture uses. */
export const fallBands = (d, r, k = 1) => [(d + 0.07 * r) * k, (d + 0.25 * r) * k, (d + 0.5 * r) * k, (d + 0.75 * r) * k];
/** Which step `v` from the middle is in. bands: one list, or [below, above] where the two sides differ. */
export const zone = (v, bands) => { const b = Array.isArray(bands[0]) ? bands[v < 0 ? 0 : 1] : bands, e = abs(v); let k = 0; while (k < 4 && e > b[k]) k++; return 4 - k; };

/** The same scale with a wider or a smaller sweet spot, k times. PERFECT takes all of it, GOOD half, and where OKAY and BAD end stays put: nothing is spoiled any sooner. */
export const tighten = (bands, k) => (k === 1 ? bands : Array.isArray(bands[0]) ? bands.map((b) => tighten(b, k)) : [bands[0] * k, bands[1] * (0.5 + 0.5 * k), bands[2], bands[3]]);
/** A quality worked out some other way, kept inside the step the picture shows. */
export const inBands = (q, v, bands) => { const k = zone(v, bands); return min(k < 4 ? GRADES[k + 1].from - 0.01 : 1, max(GRADES[k].from, q)); };

/** Work that adds up from several things: no PERFECT while this one of them is outside a smaller sweet spot. */
export const capped = (q, v, bands) => (zone(v, bands) === PERFECT ? q : min(q, GRADES[PERFECT].from - 0.01));

// Early or late: noted by whatever worked out the quality, picked up by the ctx.hit or ctx.miss that follows it.
let when = '';
export const note = (w) => { when = w; };
export const takeWhen = () => { const w = when; when = ''; return w; };

/** The quality of a tap `err` away from the middle of a window `w` wide: one of the five. */
export const beatQ = (err, w, spot = 1) => { const k = zone(err, tighten(beatBands(w), spot)); when = k === PERFECT ? '' : err < 0 ? 'early' : 'late'; return GRADES[k].q; };
/** The first beat of a job waits for you: it is never worse than GOOD. */
export const firstQ = (err, w, spot = 1) => max(GRADES[GOOD].q, beatQ(err, w, spot));
/** The quality of being `v` off, all right within `d`, gone `r` further out. says: what to call the two sides, ['too soon', 'too long']. */
export const fallQ = (v, d, r, says = null) => { const q = min(1, max(0, 1 - max(0, abs(v) - d) / r)); when = says && q < GRADES[PERFECT].from ? says[v < 0 ? 0 : 1] : ''; return q; };
export const LETGO = ['too soon', 'too long'];

/**
 * One line of the live scale. at: -1..1 along the bar, every step the same width whatever the units, 0 in the middle of PERFECT.
 * one: true for something that only goes wrong one way (0 is best). fill: it starts empty and fills up. calm: the bar never shakes.
 */
export function row(name, v, bands, { one = false, tip = '', fill = false, calm = false } = {}) {
  const b = Array.isArray(bands[0]) ? bands[v < 0 ? 0 : 1] : bands, e = abs(v), EDGE = [1 / 9, 3 / 9, 5 / 9, 7 / 9, 1]; let k = 0; while (k < 4 && e > b[k]) k++;
  const lo = k ? b[k - 1] : 0, hi = k < 4 ? b[k] : b[3] + (b[3] - b[2]) * 2, a = k ? EDGE[k - 1] : 0, u = a + (EDGE[k] - a) * min(1, (e - lo) / max(1e-6, hi - lo));
  return { name, step: 4 - k, at: v < 0 ? -u : u, one, tip, fill, calm };
}
/** For the finished card: what bad work cost, and how much of it there was. o: { cost, bad, awful }, in dollars less than GOOD work would have made. */
export const costWords = ({ cost = 0, bad = 0, awful = 0 } = {}) => ({ sum: Math.round(cost), money: Math.round(cost) ? `-$${Math.round(cost).toLocaleString('en-CA')}` : '$0', how: [bad && `${bad} BAD`, awful && `${awful} REALLY BAD`].filter(Boolean).join(', ') });
/** The live scale straight from a quality, for work that adds up from several things. */
export const rowQ = (name, q, tip = '') => { const k = stepOf(q), hi = k < 4 ? GRADES[k + 1].from : 1.0001, E = [1, 7 / 9, 5 / 9, 3 / 9, 1 / 9, 0]; return { name, step: k, at: E[k] + (E[k + 1] - E[k]) * min(1, max(0, (q - GRADES[k].from) / (hi - GRADES[k].from))), one: true, tip }; };

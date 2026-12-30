// fence/now/cutmath.js: the sums of the cut (plans/NEXT-fun.md 3.4), in one place for the play (fence/passes/now/cut.js), the close-up (view/shots/cut.js) and the name plate (play/jobplate.js). No three.js, no page.
//
//   steelAt(d)              how much steel the blade is in, 0..1 of the pipe's width, at depth d (0 the top of the pipe, 1 right through)
//   timing(d)               0..1: how much of the whole cut's time has gone at depth d. depthAt(k) is the way back
//   secsOf(lv, hack)        how long a whole cut takes with that level of saw, or with a hacksaw, when it never slows
//   stopBands(spot, wide)   ms from right through where PERFECT, GOOD, OKAY and BAD end: [too soon, too late]. spot: how well the saw lies in his hands (play/toolrules.js)
//   lineBands(spot)         how far off level PERFECT, GOOD, OKAY and BAD end, 0..1.3, with a saw that lies so well in his hands
//   stopsOf(bands, secs)    the gauge of the drop: where its six parts meet, 0..1: not yet, PERFECT, GOOD, OKAY, BAD, REALLY BAD (GRADE_AT). handAt(d, over) is where its hand stands. The first TURN of the way is depth, the rest is the second after it is through
import { CUT } from './dials.js';

const { min, max, sqrt, floor } = Math, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k;

// ── how it goes through a pipe ──
const chord = (r, y) => 2 * sqrt(max(0, r * r - y * y));
export const steelAt = (d) => { const y = CUT.out * (1 - 2 * clamp(d)); return (chord(CUT.out, y) - chord(CUT.in, y)) / (2 * CUT.out); };
const NT = 400, CLOCK = new Float32Array(NT + 1); for (let i = 1; i <= NT; i++) CLOCK[i] = CLOCK[i - 1] + CUT.base + steelAt((i - 0.5) / NT); for (let i = 0; i <= NT; i++) CLOCK[i] /= CLOCK[NT];
export const timing = (d) => { const u = clamp(d) * NT, i = min(NT - 1, floor(u)); return mix(CLOCK[i], CLOCK[i + 1], u - i); };
export const depthAt = (k) => { k = clamp(k); let a = 0, b = NT; while (b - a > 1) { const m = (a + b) >> 1; if (CLOCK[m] <= k) a = m; else b = m; } return (a + (k - CLOCK[a]) / (CLOCK[b] - CLOCK[a])) / NT; };

// ── how long, and where to stop ──
export const secsOf = (lv, hack = false) => { if (hack) return CUT.hackSecs; const a = floor(clamp(lv, 0, 5)); return mix(CUT.secs[a], CUT.secs[min(5, a + 1)], clamp(lv, 0, 5) - a); };
export const stopBands = (spot = 1, wide = 1) => { const k = clamp((spot - 0.4) / 0.6); return [0, 1].map((e) => { const b = CUT.best[e].map((v, i) => mix(CUT.rusty[e][i], v, k)); b[0] = min(b[1], b[0] * wide); return b; }); };
export const lineBands = (spot = 1) => { const k = clamp((spot - 0.4) / 0.6); return CUT.line.best.map((v, i) => mix(CUT.line.rusty[i], v, k)); };

// ── the gauge ──
export const TURN = 0.45;
/** The step of each part of it, -1: not yet. */
export const GRADE_AT = [-1, 4, 3, 2, 1, 0];
export const stopsOf = ([E, L], secs) => { const after = (ms) => TURN + (1 - TURN) * clamp(ms / 1000); return [0, TURN * depthAt(1 - E[0] / 1000 / secs), after(L[0]), after(L[1]), after(L[2]), after(L[3]), 1]; };
export const handAt = (d = 0, over = null) => (over != null && over >= 0 && d >= 0.9999 ? TURN + (1 - TURN) * min(1, over / 1000) : TURN * clamp(d));

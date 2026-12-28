// sound/now/core.js: the sounds of the jobs he walks that are for his own ears: start, end, now, a miss, and the notes.
// All of it is in one key, G: the note, the chord, the start and the end, and `perfect` in recipes.js (G and D). So whatever lands together sounds right together.
//   note    emit('note', { rate: 2 ** (n / 12), exact: true })   n: 0, 2, 4, 7, 9 up the bay, 12 more in the second octave
//   chord   emit('chord', { exact: true })                       the post at the end of the bay. rate: 2 for the second octave
import { buf, add, modal, finish, SR } from '../dsp.js';
import { puff, thud, even } from '../parts.js';

const TAU = Math.PI * 2, G4 = 392;

/** One string, plucked with a thumb: every overtone exactly where it belongs, the high ones gone first. A soft front, 4 ms. */
function string(R, out, t0, f, d, a) {
  const o = Math.round(t0 * SR), n = Math.min(out.length - o, Math.round(d * SR)), up = 0.004 * SR;
  for (let k = 1; k <= 8; k++) {
    const g = a * Math.abs(Math.sin(Math.PI * k * 0.17)) / Math.pow(k, 0.92) * R.range(0.85, 1.15), w = TAU * f * k * (1 + 0.00012 * k * k) / SR, ph = R.next() * TAU, die = 6.9 / (d * SR * 1.05 / (1 + 0.3 * (k - 1)));
    for (let i = 0; i < n; i++) out[o + i] += Math.sin(ph + w * i) * Math.exp(-die * i) * g * (i < up ? 0.5 - 0.5 * Math.cos(Math.PI * i / up) : 1);
  }
}
/** The thumb leaving the string and the box under it. */
const thumb = (R, o, t, g) => { puff(R, o, t, 0.02, 250, 3200, 0.55 * g, (q) => Math.min(1, q / 0.002) * Math.exp(-q * 240)); modal(R, o, t, [[R.range(205, 235), 0.05, 0.5], [R.range(560, 640), 0.03, 0.35]], { hit: 0.004, soft: 2600, g: 0.5 * g }); };
/** A soft knock on a bar of wood that has a note. */
const bar = (R, o, t, f, g) => { const m = buf(0.2); modal(R, m, 0, [[f, 0.15, 0.22], [f * 2.02, 0.11, 0.8], [f * 3.93, 0.07, 0.95], [R.range(900, 1100), 0.02, 0.6]], { hit: 0.003, soft: 5200 }); puff(R, m, 0, 0.022, 250, 3000, 0.8, (q) => Math.min(1, q / 0.0015) * Math.exp(-q * 190)); add(o, even(m), t, g); };

export const HITS = {
  jobOpen: { v: 3, db: -14, near: 400, make(R) {       // two soft knocks on wood, up a fourth: hands on it
    const o = buf(0.18); bar(R, o, 0, G4 * 0.75, 0.9); bar(R, o, 0.082, G4, 1); return finish(even(o, 2), { in: 0.0015, out: 0.04 }); } },
  jobDone: { v: 3, db: -14, near: 400, make(R) {       // the same two, then the octave
    const o = buf(0.36); bar(R, o, 0, G4 * 0.75, 0.9); bar(R, o, 0.082, G4, 1); bar(R, o, 0.165, G4 * 2, 0.9); string(R, o, 0.165, G4, 0.19, 0.16); return finish(even(o, 2), { in: 0.0015, out: 0.06 }); } },
  jobLater: { v: 3, db: -17, near: 400, make(R) {      // the two, going down: left for later
    const o = buf(0.22); bar(R, o, 0, G4, 1); bar(R, o, 0.095, G4 * 0.75, 0.85); return finish(even(o, 2), { in: 0.0015, out: 0.05 }); } },
  tick: { v: 5, db: -20, near: 400, make(R) {          // now: a fingernail on wood, dry
    const o = buf(0.02); modal(R, o, 0, [[R.range(1180, 1260), 0.032, 0.7], [R.range(1950, 2150), 0.028, 0.75], [R.range(3000, 3300), 0.014, 0.45]], { hit: 0.0006, soft: 5200 }); puff(R, o, 0, 0.014, 700, 4200, 0.7, (q) => Math.min(1, q / 0.0008) * Math.exp(-q * 260)); return finish(o, { in: 0.0008, out: 0.007 }); } },
  pieceMiss: { v: 4, db: -16, near: 400, make(R) {     // a glove on dirt: nothing rings
    const o = buf(0.09); thud(R, o, 0, 210, 95, 0.085, 0.5); const m = buf(0.09); modal(R, m, 0, [[R.range(390, 440), 0.05, 0.8], [R.range(640, 720), 0.035, 0.6]], { hit: 0.005, soft: 1600 }); add(o, even(m), 0, 0.6); puff(R, o, 0, 0.07, 300, 1500, 2.6, (q) => Math.min(1, q / 0.003) * Math.exp(-q * 45)); return finish(even(o, 3), { in: 0.002, out: 0.025 }); } },
  note: { v: 6, db: -17, near: 400, make(R) {          // one plucked string
    const o = buf(0.35); string(R, o, 0, G4, 0.62, 0.8); thumb(R, o, 0, 0.45); return finish(even(o, 1.5), { in: 0.003, out: 0.07 }); } },
  chord: { v: 4, db: -18, near: 400, make(R) {         // three strings, one after the other: 0, 4, 7
    const o = buf(0.5); [0, 4, 7].forEach((n, i) => { string(R, o, i * 0.013, G4 * 2 ** (n / 12), 0.95, 0.6); thumb(R, o, i * 0.013, 0.4); }); return finish(o, { in: 0.002, out: 0.12 }); } },
};
export const LOOPS = {};

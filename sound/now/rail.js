// sound/now/rail.js: the cut and the rail: the saw going, the end of the pipe on the ground, a palm on a cap.
import { buf, filter, add, env, modal, noise, looped, drive, clamp, finish, SR } from '../dsp.js';
import { pipe, puff, thud, dirt, even } from '../parts.js';

const TAU = Math.PI * 2, mix = (a, b, k) => a + (b - a) * k;
/** load: how much steel is under the blade, steel(d) of the plan as it is: 0 in the air, 0.145 through the hollow, 0.52 in the walls. */
const HOLLOW = 0.145, WALL = 0.52;
/** How deep the motor is in its work: 0 in the hollow, 1 in the walls. */
const work = (l) => clamp((l - HOLLOW) / (WALL - HOLLOW), 0, 1);
/** Pitch: 1.2 in the air, 1.12 in the hollow, 0.82 in the walls, 0.74 if anybody asks for more. tone: the level of the saw (sound/index.js). */
export const sawPitch = (l) => (l < HOLLOW ? mix(1.2, 1.12, clamp(l / HOLLOW, 0, 1)) : l < WALL ? mix(1.12, 0.82, work(l)) : mix(0.82, 0.74, clamp((l - WALL) / (1 - WALL), 0, 1)));
/** A lap of `sec` with whole turns in it, so it meets itself. */
const whole = (hz, sec) => Math.round(hz * sec) / sec;

export const HITS = {
  clang: { v: 5, db: -9.5, near: 90, make(R) {           // the off-cut lands on its end, and bounces twice
    const o = buf(0.85); let t = 0; [1, 0.45, 0.2].forEach((g, i) => { pipe(R, o, t, R.range(395, 450) * (1 + i * 0.03), 0.34 - i * 0.07, 0.75 * g, 4600); puff(R, o, t, 0.045, 300, 4200, 0.9 * g); thud(R, o, t, 190, 85, 0.1, 0.35 * g); dirt(R, o, t, t + 0.12, () => 160, 500, 2600, 0.2 * g); t += [0.19, 0.12, 0][i] * R.range(0.92, 1.08); });
    return finish(even(o, 5), { out: 0.25 }); } },
  slap: { v: 5, db: -14, near: 30, make(R) {           // a gloved palm sets the cap: a pat, and the cap answers
    const o = buf(0.16); puff(R, o, 0, 0.07, 420, 2800, 2.4, (q) => Math.min(1, q / 0.0015) * Math.exp(-q * 62)); thud(R, o, 0, 230, 120, 0.06, 0.35); modal(R, o, 0.002, [[R.range(560, 650), 0.09, 0.6], [R.range(1350, 1550), 0.07, 0.5], [R.range(2500, 2900), 0.03, 0.2]], { hit: 0.003, soft: 3800, g: 0.16 });
    return finish(even(o, 4), { in: 0.0012, out: 0.04 }); } },
};

// Dials: load (above), tone (the level of the saw), hand: 1 for a hacksaw (no motor; the caller moves `gain` with the stroke).
const turn = (p) => sawPitch(p.load) * (p.tone || 1);
export const LOOPS = {
  sawRun: { near: 80, layers: [
    { db: -19, make(R) {                               // the motor: a hum with a gear whining over it
      const S = 2, hz = whole(126, S), gear = whole(1048, S), slow = whole(4.5, S), who = Array.from({ length: 14 }, (_, k) => [R.next() * TAU, 1 / Math.pow(k + 1, 0.8) * R.range(0.7, 1.2)]);
      return looped(S, (n) => { const o = noise(R, n); for (let i = 0; i < n; i++) { const t = i / SR; let v = o[i] * 0.12; for (let k = 0; k < 14; k++) v += Math.sin(TAU * hz * (k + 1) * t + who[k][0]) * who[k][1]; o[i] = (v + 0.28 * Math.sin(TAU * gear * t + 2.2 * Math.sin(TAU * hz * t))) * (1 + 0.06 * Math.sin(TAU * slow * t)); } return o; }, (x) => { filter(x, 'lp', 2600); filter(x, 'pk', 300, 1, 5); return drive(x, 0.6); }); },
      g: (p) => (p.hand ? 0 : 0.62 + 0.38 * work(p.load)), r: turn },
    { db: -14.6, make(R) {                               // the teeth: quick little bites
      const S = 2.2, bites = whole(58, S), slow = whole(4.1, S), odd = whole(19, S);
      return looped(S, (n) => noise(R, n), (x) => { const n = x.length / 2; filter(x, 'bp', 1750, 0.9); filter(x, 'lp', 4600); for (let i = 0; i < x.length; i++) { const t = (i % n) / SR; x[i] *= 0.6 + 0.3 * Math.sin(TAU * bites * t) + 0.1 * Math.sin(TAU * odd * t) + 0.12 * Math.sin(TAU * slow * t); } return even(x, 3.5); }); },
      g: (p) => (p.load < 0.02 ? 0 : 0.42 + 0.58 * work(p.load)), r: turn },
    { db: -17, make(R) {                               // the pipe singing along
      const S = 2.6, slow = whole(3, S);
      return looped(S, (n) => noise(R, n), (x) => { const n = x.length / 2, s = Float32Array.from(x); filter(x, 'bp', 705, 13); add(x, filter(Float32Array.from(s), 'bp', 1320, 15), 0, 0.7); add(x, filter(s, 'bp', 2080, 14), 0, 0.35); env(x, (t) => 0.85 + 0.15 * Math.sin(TAU * slow * (t % (n / SR)))); return even(x, 2.5); }); },
      g: (p) => (p.load < 0.02 ? 0 : 0.2 + 0.8 * work(p.load)), r: (p) => 0.5 + 0.5 * turn(p) } ] },      // the pipe does not change its note as much as the motor does
};

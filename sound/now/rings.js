// sound/now/rings.js: hog rings along the bottom wire: the pliers squeezing, and the ring shut.
import { buf, filter, add, env, modal, noise, slip, sweep, finish, SR } from '../dsp.js';
import { exp, puff, links, thud, even } from '../parts.js';

const FIFTH = 5 / 12;
export const HITS = {
  /** 0.30 s, up five semitones, 0.3 to full. rate: 0.30 / the time it takes (a late press shuts in 0.22 s). `ringShut` cuts it off by itself. */
  squeeze: { v: 5, db: -16, near: 25, make(R) {
    const L = 0.3, o = buf(L), f = R.range(118, 130), up = (t) => 2 ** (FIFTH * t / L), c = slip(R, o.length, (t) => f * up(t), 0.05), n = noise(R, o.length);
    add(o, sweep(Float32Array.from(c), 'bp', (t) => 640 * up(t), 2.6), 0, 2.4); add(o, sweep(c, 'bp', (t) => 1450 * up(t), 4), 0, 1.3); add(o, sweep(n, 'bp', (t) => 900 * up(t), 1.2), 0, 0.09);
    filter(o, 'lp', 4200); return finish(env(even(o, 2.6), (t) => Math.min(1, t / 0.02) * (0.3 + 0.7 * t / L)), { in: 0.01, out: 0.018 }); } },
  ringShut: { v: 7, db: -13.5, near: 40, make(R) {       // the jaws meet: a hard click, a short ring of the wire
    const o = buf(0.2); modal(R, o, 0, [[R.range(760, 860), 0.055, 1], [exp(R, 1500, 1750), 0.05, 0.9], [exp(R, 2500, 2900), 0.04, 0.55], [exp(R, 4200, 5000), 0.02, 0.25]], { hit: 0.0022, soft: 6500, g: 1.2 }); puff(R, o, 0, 0.03, 500, 5000, 0.8); thud(R, o, 0, 260, 130, 0.05, 0.6);
    modal(R, o, 0.004, [[R.range(1180, 1260), 0.17, 0.25], [R.range(1900, 2050), 0.13, 0.18]], { hit: 0.002, g: 0.8 }); links(R, o, 0.01, 0.13, () => 130, 0.08); return finish(even(o, 7), { in: 0.0008, out: 0.05 }); } },
};
export const LOOPS = {};

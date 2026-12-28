// sound/now/pull.js: the come-along: one tooth of the ratchet for each tap.
import { buf, modal, finish } from '../dsp.js';
import { exp, puff, thud, even } from '../parts.js';

export const HITS = {
  pawl: { v: 6, db: -16, near: 30, make(R) {           // the pawl drops in behind the tooth
    const o = buf(0.085); modal(R, o, 0, [[exp(R, 1150, 1350), 0.03, 1], [exp(R, 2100, 2500), 0.026, 0.8], [exp(R, 3700, 4400), 0.012, 0.3], [R.range(420, 500), 0.035, 0.7]], { hit: 0.0018, soft: 5200, g: 0.55 }); thud(R, o, 0, 230, 120, 0.04, 0.25); puff(R, o, 0, 0.045, 700, 4200, 1.5);
    modal(R, o, R.range(0.016, 0.021), [[exp(R, 1500, 1800), 0.018, 0.35], [R.range(520, 600), 0.02, 0.25]], { hit: 0.0015, soft: 4200 }); return finish(even(o, 3), { in: 0.0008, out: 0.03 }); } },
};
export const LOOPS = {};

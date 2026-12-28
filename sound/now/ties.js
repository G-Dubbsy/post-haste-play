// sound/now/ties.js: one tie on the walk. The `tie` of recipes.js is twist, twist, snip, and its loud part comes 0.23 s in: too late to answer a press.
// These two have it at 0. sound/index.js plays them for emit('tie', { ..., quick: 1 }); the event, the sparks and the figure's hands stay the same.
import { buf, filter, add, env, modal, slip, finish, SR } from '../dsp.js';
import { exp, puff, thud, even } from '../parts.js';

/** The hook spins 2.5 turns in 0.16 s and the wire draws down: a short whirr that rises. */
function whirr(R, o, t, L, from, to, a) {
  const c = slip(R, Math.round(L * SR), (q) => from + (to - from) * q / L, 0.25), f = R.range(1700, 2100); env(c, (q) => Math.min(1, q / 0.012) * Math.pow(Math.max(0, 1 - q / L), 0.8));
  add(o, filter(Float32Array.from(c), 'bp', f, 3), t, 2.2 * a); add(o, filter(c, 'bp', f * 1.7, 4), t, 0.9 * a);
}
export const HITS = {
  tieQuick: { v: 7, db: -23, near: 18, make(R) {       // the hook takes the wire (click), spins, done
    const o = buf(0.17); modal(R, o, 0, [[exp(R, 1450, 1750), 0.03, 0.9], [exp(R, 2900, 3500), 0.022, 0.6], [R.range(620, 720), 0.035, 0.6]], { hit: 0.0018, soft: 6000, g: 1.1 }); puff(R, o, 0, 0.02, 900, 6000, 0.35);
    whirr(R, o, 0.012, 0.13, 210, 390, 0.75); return finish(even(o, 1.8), { in: 0.001, out: 0.03 }); } },
  tieDull: { v: 5, db: -24, near: 18, make(R) {        // the hook slips: a dead clack, and the wire drags
    const o = buf(0.17); modal(R, o, 0, [[R.range(410, 470), 0.035, 0.9], [R.range(820, 960), 0.022, 0.5]], { hit: 0.004, soft: 2200, g: 1.2 }); thud(R, o, 0, 190, 100, 0.06, 0.4); puff(R, o, 0.02, 0.1, 500, 1900, 0.5, (q) => Math.sin(Math.PI * Math.min(1, q / 0.1)));
    return finish(even(o, 1.8), { in: 0.0015, out: 0.04 }); } },
};
export const LOOPS = {};

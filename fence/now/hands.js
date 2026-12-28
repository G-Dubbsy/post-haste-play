// fence/now/hands.js: pretend hands for the new passes, the ones with P.now (fence/now/grammar.js). The page's own bots (fence/bots.js) and the checks press with them. No three.js.
//   const hands = makeHands({ spread: 25, seed: 1 });  const keys = hands(dt, P, player);   keys: { mx, my, act, alt }, like the pretend players of fence/bots.js
// They go by what the pass shows (P.now), never by what is behind it.
import { makeRng } from '../../shared/rng.js';
import { pressHands } from './hands/press.js'; import { meshHands } from './hands/mesh.js'; import { boardHands } from './hands/board.js'; import { postHands } from './hands/posts.js';

/** spread: how far off he presses, ms, one standard deviation (never more than three of them). skip: how many he doesn't press at all, 0..1. */
export const SPREAD = { good: { spread: 25 }, sloppy: { spread: 70 }, bad: { spread: 120, skip: 0.1 } };
const FOR = { mesh: meshHands, fwire: meshHands, board: boardHands, dig: postHands, set: postHands, drive: postHands };      // everything else is pressed on a ring or held on an arc: hands/press.js

/** bias: ms he is late on average (below 0 early). react: ms after the sign lights half up, for hands that only go by the light: then spread is round that. walk: false, and the walk key stays up. */
export function makeHands({ spread = 25, bias = 0, react = null, skip = 0, walk = true, seed = 1 } = {}) {
  const R = makeRng(seed), K = { spread, bias, react, skip, walk, R, off: () => R.bell() * 3 * spread }; let of = null, does = null;
  return (dt, P, player = null, out = { mx: 0, my: 1, act: false }) => {
    const now = P.now || P; if (now !== of || does.job !== now.job) { of = now; does = Object.assign((FOR[now.job] || pressHands)(K), { job: now.job }); }
    out.mx = 0; out.my = walk ? 1 : 0; out.act = false; out.alt = false; does(dt, now, out, P, player); return out;
  };
}

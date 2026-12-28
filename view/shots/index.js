// view/shots/index.js: which stage belongs to which job. A stage is what the round window shows (view/closeup.js). null: that job has no window.
// `test` is only for the viewer (dev/closeup.html): the game never opens it and never warms it.
import { make as ties } from './ties.js';
import { make as rings } from './rings.js';
import { make as cut } from './cut.js';
import { make as pull } from './pull.js';
import { make as test } from './test.js';

export const SHOTS = { ties, rings, cut, pull, test };

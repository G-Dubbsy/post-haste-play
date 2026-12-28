// fence/now/hands/board.js: hands for nailing boards (fence/passes/board.js, onHisFeet). The walk key and Space down, and Space up for a moment at each mark. Reads only now. K: fence/now/hands.js.
/** Seconds Space is up at a mark, and before it goes down for the first time: the press that started the job has to be let go. */
const UP = 0.16;
export function boardHands(K) {
  let up = UP, i = -1, aim = 0, skip = false, done = false, lit = -1, prev = null;
  return (dt, now, out) => {
    const o = now.marks[0]; if (up > 0) { up -= dt; out.act = up <= 0; if (o) prev = o.to; return; } out.act = true; if (!o || now.hold === null) { prev = null; return; }
    if (now.i !== i) { i = now.i; aim = K.bias + K.off(); skip = K.R.chance(K.skip); done = false; lit = -1; }
    if (lit < 0 && now.lit > 0) lit = 0; else if (lit >= 0) lit += dt * 1000;
    const ms = -o.to * 1000, half = prev === null ? dt * 500 : Math.abs(prev - o.to) * 500; prev = o.to;      // the nearest picture to where he means to let go
    if (!done && !skip && now.bands[1][3] > 0 && (K.react === null ? ms >= aim - half : lit >= K.react + aim - half)) { done = true; up = UP; out.act = false; }
  };
}

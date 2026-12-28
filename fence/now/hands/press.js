// fence/now/hands/press.js: hands that hold the walk key down and press as each ring closes (ties, hog rings, rail, staples), keep Space down while an arc fills (hog rings, clips), and saw the end off a
// rail (the cut). Reads only now (NEXT-fun.md 4.3). K: fence/now/hands.js.
export function pressHands(K) {
  let i = -1, was = 9, aim = 0, skip = false, lit = -1, down = 0, held = 0, done = false, cut = null, prev = null;
  /** A new ring, or the same one round again: where he presses this time, ms from the moment. */
  const pick = () => { aim = K.bias + K.off(); skip = K.R.chance(K.skip); lit = -1; done = false; };
  return (dt, now, out) => {
    if (now.how === 'steer') return saw(dt, now, out);
    if (now.hold !== null && now.hold !== undefined && (now.how === 'hold' || down > 0)) {      // an arc: down until it is full, and a moment longer
      if (!held) cut = 0.05 + Math.abs(K.off()) / 1000; held += dt; if (now.hold >= 1) cut -= dt; out.act = cut > 0; if (!out.act) down = 0; return;
    }
    held = 0; const m = now.marks[0]; if (down > 0) { down -= dt; out.act = down > 0; prev = m?.to ?? null; if (m && (now.i !== i || m.to > was + 0.2)) { i = now.i; pick(); } was = m?.to ?? was; return; }
    if (!m) { was = 9; prev = null; i = -1; return; }
    if (now.i !== i || m.to > was + 0.2) { i = now.i; pick(); prev = null; } was = m.to;
    if (lit < 0 && now.lit > 0) lit = 0; else if (lit >= 0) lit += dt * 1000;
    const ms = -m.to * 1000, half = prev === null ? dt * 500 : Math.abs(prev - m.to) * 500; prev = m.to;      // the nearest picture to where he means to press
    if (!done && !skip && (K.react === null ? ms >= aim - half : lit >= K.react + aim - half)) { done = true; down = 0.07; out.act = true; }
  };
  /** The cut: on the line first, then down, pushing against the way it leans, and up when it is through. */
  function saw(dt, now, out) {
    const c = now.shot || {}; out.my = 0; if (cut === null || now.state === 'start' && !held) cut = 0.1 + (K.bias + K.off()) / 1000; const x = (c.x || 0) + (c.lean || 0) * 0.02;
    out.mx = Math.abs(x) > 0.08 ? -Math.sign(x) : 0; held += dt; out.act = held > 0.2 && (c.d > 0 || Math.abs(c.x || 0) < 0.15) && !((c.over ?? -1e9) >= cut * 1000);
  }
}

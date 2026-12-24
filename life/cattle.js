// life/cattle.js — cows in the farms' own pastures (gen/areas.js S.pastures), seen from the road. They graze, look up and stroll. Nothing else in the
// game touches them: there is fence all round, and every cow keeps to her own part of the pasture, so none ever walks into another.
//   const C = makeCattle(S, seed); C.update(t, x, z)  ->  C.cows, those of the pasture closest to (x, z), none when it is far off
// Where a cow is follows from the seed and the clock alone, so there is nothing to send to the friends.
import { stream } from './town.js';

const { sin, cos, min, max, hypot, floor, ceil, round, sqrt, PI, atan2 } = Math, FAR = 640, WALK = 2.2, LOOP = 7, wrap = (a) => atan2(sin(a), cos(a)), ease = (k) => k * k * (3 - 2 * k);
export function makeCattle(S, seed) {
  const high = S.land?.hills?.y;
  const herds = (S.pastures || []).map((P, i) => {
    const R = stream(seed, `cattle/${i}`), pad = 13, w = P.x1 - P.x0 - 2 * pad, d = P.z1 - P.z0 - 2 * pad, n = P.n, nx = max(1, min(n, round(sqrt(n * w / d)))), nz = ceil(n / nx), cells = R.shuffle(Array.from({ length: nx * nz }, (_, k) => k)).slice(0, n);
    return { P, cows: cells.map((k, id) => {
      const cw = w / nx, cd = d / nz, x0 = P.x0 + pad + (k % nx) * cw, z0 = P.z0 + pad + floor(k / nx) * cd, spot = () => [x0 + R.range(min(6, cw / 3), max(cw - 6, cw * 0.6)), z0 + R.range(min(6, cd / 3), max(cd - 6, cd * 0.6))], legs = []; let at = spot(), T = 0; const first = at;
      for (let j = 0; j < LOOP; j++) { const to = j === LOOP - 1 ? first : spot(), l = hypot(to[0] - at[0], to[1] - at[1]), rest = R.range(16, 46), go = l / WALK; legs.push({ a: at, b: to, h: atan2(-(to[0] - at[0]), -(to[1] - at[1])), t0: T, rest, go, l, look: R.chance(0.4) ? R.range(2, rest - 6) : -1 }); T += rest + go; at = to; }
      return { id, legs, T, off: R.range(0, T), x: 0, z: 0, h: 0, v: 0, walk: 0, head: 0, look: 0, flick: 0, state: 'graze' };
    }) };
  });
  const none = []; let cows = none;
  return { herds, get cows() { return cows; }, update(t, x, z) {
    let best = null, bd = FAR; for (const H of herds) { const P = H.P, d = hypot(max(P.x0 - x, x - P.x1, 0), max(P.z0 - z, z - P.z1, 0)); if (d < bd) { bd = d; best = H; } } if (!best) { cows = none; return; } cows = best.cows;
    for (const c of cows) {
      const s = (t + c.off) % c.T, j = c.legs.findIndex((q) => s < q.t0 + q.rest + q.go), L = c.legs[j < 0 ? 0 : j], was = c.legs[(j - 1 + LOOP) % LOOP], e = s - L.t0, k = e < L.rest ? 0 : (e - L.rest) / L.go;
      c.x = L.a[0] + (L.b[0] - L.a[0]) * k; c.z = L.a[1] + (L.b[1] - L.a[1]) * k; c.y = high ? high(c.x, c.z) : 0; c.v = k > 0 ? WALK : 0; c.walk = k * L.l;
      const turn = max(0, min(1, (e - L.rest + 3) / 3)); c.h = was.h + wrap(L.h - was.h) * ease(turn);                      // she turns on the spot, then goes
      const up = L.look >= 0 ? max(0, min(1, (e - L.look) * 1.2, (L.look + 5 - e) * 1.2)) : 0; c.head = max(up, turn); c.look = up * 0.7 * sin(c.id * 2.3); const f = (t * 0.17 + c.id * 0.37) % 1; c.flick = f < 0.27 ? 1.6 - f / 0.17 : 0;
    }
  } };
}

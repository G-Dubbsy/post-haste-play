// gen/ways.js — how far a spot is from the middle of the closest road, in every area of town: the one place that knows where the roads run.
//   roadOf(S)  ->  { d(x, z), country(x, z) }     d: feet; 15 is the road's edge everywhere. Where a street is wider (S.wide) the number is pulled in to match.
const { abs, min, max } = Math, HALF = 15, near = (a, v) => { let b = 1e9; for (const q of a) b = min(b, abs(v - q)); return b; };
export const SHOULDER = 11, BANK = 14.2;      // a country road: asphalt to here, gravel to here, then the grass
/** Which part of town a spot is in: 'farm', 'works' (the industrial blocks, and the shop's own column) or 'homes'. */
export const areaAt = (S, x) => (!S.areas ? 'homes' : x < S.areas.u1 - HALF ? 'farm' : x > S.areas.mixed[0] + 200 ? 'works' : 'homes');
export function roadOf(S) {
  const A = S.areas, T = S.town || S.inner, wide = S.wide || [], zs = [T.v0, 0, T.v1], xs = A ? [A.u0, A.mid, A.u1] : [];
  const country = (x) => !!A && x < A.u1 - HALF;
  return { country, d(x, z) {
    if (country(x)) return min(near(zs, z), near(xs, x)); let d = min(near(T.zs, z), near(T.xs, x));
    for (const q of wide) if (x > q.x0 && x < q.x1) { const e = (z - q.v) * q.side + HALF; if (e > 0 && e < HALF + 8) d = min(d, max(e - (abs(q.z1 - q.z0)), min(e, HALF - 1))); }
    return d;
  } };
}

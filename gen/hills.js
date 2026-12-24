// gen/hills.js: the hills of the country west of town: the main road and the sideroad climb and drop over them. Plain data and maths, no drawing.
//
//   layHills(S)     once everything out there has its place. Sets S.land.hills = { y(x, z), x0, x1, v, stops } and S.lookout = { x, z, side, y }
// The town is level, and so is the field the farmer wants fenced, with the road in front of it: height 0, as it always was. A farm keeps a level yard, at whatever height its hill has.
// The height goes by how far along the main road it is. To the sides a hill rounds off and is down to nothing at the outer roads.
import { stream } from './rand.js';
import { countryOf } from './mountain.js';

/** Everything to change is here. grade: the steepest the main road gets, feet up for each foot along, by the kind of country. high: the most a hill rises, feet. crest: this long a piece without farms gets a top of its own. */
export const HILLS = { grade: { prairie: 0.045, hills: 0.165, mountain: 0.145 }, high: { prairie: 12, hills: 62, mountain: 52 }, crest: 330, side: 0.24, look: { half: 36, from: 14.2, to: 35 } };
const { abs, min, max } = Math, EASE = 0.24;
/** 0 to 1 with a straight middle and soft ends. */
const ramp = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < EASE ? t * t / (2 * EASE * (1 - EASE)) : t > 1 - EASE ? 1 - (1 - t) * (1 - t) / (2 * EASE * (1 - EASE)) : (t - EASE / 2) / (1 - EASE));

export function layHills(S) {
  const A = S.areas; if (!A) return; const { kind } = countryOf(S.seed), R = stream(S.seed, 'hills'), G = HILLS.grade[kind], top = HILLS.high[kind], V = S.inner.v1 - 24, x0 = A.u0 + 60, x1 = A.u1 - 70;
  // level stretches: the farmer's field at 0, the farms, the sideroad's crossing. Where two of them meet they are one
  let L = [{ a: A.u0 - 99, b: x0, h: 0, n: 200 }, { a: x1, b: A.u1 + 99, h: 0, n: 200 }, { a: A.mid - 34, b: A.mid + 34, h: null, n: 60, road: true }];
  for (const l of S.lots) if (l.farmed || (l.customer && !l.slope && l.u < A.u1)) L.push({ a: l.u - l.w / 2 - (l.farmed ? 14 : 40), b: l.u + l.w / 2 + (l.farmed ? 14 : 40), h: l.farmed ? null : 0, n: 262, farm: true });
  if (S.land.rise) { const r = S.land.rise; L.push({ a: r.x - r.w[1], b: r.x + r.w[1], h: 0, n: 262, farm: true }); }      // the sledding hill (gen/slopelot.js) brings its own hill: the ground under it is level
  L.sort((p, q) => p.a - q.a); L = L.reduce((out, q) => { const p = out[out.length - 1]; if (p && q.a < p.b + 60) { p.b = max(p.b, q.b); p.h = p.h === 0 || q.h === 0 ? 0 : null; p.n = max(p.n, q.n); p.farm ||= q.farm; p.road ||= q.road; } else out.push(q); return out; }, []);
  const stops = []; L.forEach((p, i) => { stops.push(p); const q = L[i + 1]; if (!q || q.a - p.b < HILLS.crest) return; const m = (p.b + q.a) / 2 + R.range(-0.1, 0.1) * (q.a - p.b); stops.push({ a: m - 46, b: m + 46, h: null, n: 48, crest: true }); });
  const gapOf = (p, q) => max(0, max(q.a - p.b, p.a - q.b)); for (let k = 0; k < 6; k++) for (let i = 1; i < stops.length; i++) for (const [p, q] of [[stops[i - 1], stops[i]], [stops[i], stops[i - 1]]]) p.n = max(p.n, q.n - gapOf(p, q) * 0.55);      // wide next to narrow: the side of the hill is not a cliff
  // as high as they like, then down again until no road between two of them is too steep
  for (const p of stops) if (p.h === null) { p.free = true; p.h = p.crest ? top * R.range(0.85, 1) : p.road ? top * R.range(0.2, 0.5) : top * R.range(0.15, 0.7); if (p.road) p.h = min(p.h, HILLS.grade.mountain * (V - p.n) * (1 - EASE)); p.h = min(p.h, HILLS.side * (V - p.n) * (1 - EASE)); }
  for (let k = 0; k < 9; k++) for (let i = 1; i < stops.length - 1; i++) if (stops[i].free) for (const o of [stops[i - 1], stops[i + 1]]) { stops[i].h = min(stops[i].h, o.h + G * gapOf(stops[i], o) * (1 - EASE)); }
  // how far to the sides it stays up, and where it is down: no steeper than HILLS.side unless the outer road is in the way
  for (const p of stops) p.m = min(V, p.n + max(170, p.h / ((p.road ? HILLS.grade.mountain : HILLS.side) * (1 - EASE))));
  const y = (x, z) => {
    if (!(x > x0 && x < x1)) return 0; const d = abs(z); if (d >= V) return 0; let i = 0; while (x > stops[i].b) { if (x < stops[i + 1].a) break; i++; }
    const p = stops[i]; if (x <= p.b) return p.h && p.h * (1 - ramp((d - p.n) / (p.m - p.n))); const q = stops[i + 1]; if (!p.h && !q.h) return 0; const t = ramp((x - p.b) / (q.a - p.b)), h = p.h + (q.h - p.h) * t, n = p.n + (q.n - p.n) * t, m = p.m + (q.m - p.m) * t; return h * (1 - ramp((d - n) / (m - n)));
  };
  S.land.hills = { y, x0, x1, v: V, stops, kind };
  // the lookout: at the highest top along the main road, on the side without the poles
  const best = stops.filter((p) => p.crest && p.h > 14).sort((p, q) => q.h - p.h)[0]; S.lookout = null; if (!best) return;
  const K = HILLS.look, side = -S.poleSide, x = (best.a + best.b) / 2; S.lookout = { x, z: side * (K.from + K.to) / 2, side, y: best.h, x0: x - K.half, x1: x + K.half, z0: min(side * K.from, side * K.to), z1: max(side * K.from, side * K.to) };
  const open = (t) => !(t.wild && abs(t.x - x) < 130 && t.z * side > 12 && t.z * side < 330); S.trees = S.trees.filter(open);      // nothing in front of the view: no trees, and nothing taller than hay
  for (const q of S.crops) if (q.x0 < x + 110 && q.x1 > x - 110 && (q.z0 + q.z1) * side > 0) q.kind = 'hay';
  for (const [dx, dz, hx, hz, t, tag] of [[0, 20, K.half, 0.35, 3, 'fence'], [-9, 14, 3, 1.1, 2.4, 'bench'], [9, 14, 3, 1.1, 2.4, 'bench']]) S.lookout.solids = [...(S.lookout.solids || []), { x: x + dx, z: side * (K.from + dz), hx, hz, rot: 0, top: t, tag }];
}

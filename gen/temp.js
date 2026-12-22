// gen/temp.js — the temp fence Project: rented panels round a place that needs closing off. Plain data, no three.js.
// gen/project.js asks for it as the shape 'temp' (&kind=temp on the page address). It borrows the line of another shape
// (the front of the house, the back yard, the shop's yard), keeps it straight with corners, and puts one 12 ft gate on a wheel
// in the middle of the longest side that is not tied into the house.
const WHERE = { front: 'round the front of the house while it is being redone', back: 'round the back yard while the work goes on', compound: "round the shop's yard" };
const { hypot, abs } = Math;

/** base(shape) gives that shape's own layout (or null). */
export function tempLayout(S, R, try_, base) {
  const shop = S.customer.house.layout === 'shop', order = shop ? ['compound'] : R.chance(0.5) ? ['front', 'back'] : ['back', 'front'], kind = order[try_ % order.length];
  const j = base(kind); if (!j) return null; const n = j.pts.length - 1, sides = [];
  for (let k = 0; k < n; k++) { if ((j.gaps || []).includes(k)) continue; const [ax, az] = j.pts[k], [bx, bz] = j.pts[k + 1]; sides.push({ k, len: hypot(bx - ax, bz - az) }); }      // a gap (the house wall) gets no panels
  // the house ends are where the line ties in: never the gate there, it would swing into the wall
  const pick = sides.filter((s) => s.len >= 18 && !(j.house && (s.k === 0 || s.k === n - 1) && n > 2)).sort((a, b) => b.len - a.len)[0] || sides.filter((s) => s.len >= 18).sort((a, b) => b.len - a.len)[0];
  if (!pick) return null; const at = Math.round(pick.len / 2 * 2) / 2;
  return { pts: j.pts, closed: !!j.closed, gaps: j.gaps || [], gates: [{ side: pick.k, at, width: 12 }], gate: '12 ft gate on a wheel, chained and locked', house: j.house, temp: true, where: kind, what: WHERE[kind], mid: j.mid, start: j.start || null, height: shop ? 8 : 6, things: [], fences: [] };
}
void abs;

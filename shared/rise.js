// shared/rise.js: a Project on a hillside. The yard is laid out, built and judged on level paper, as every yard is; the hill is put under it when it is drawn (view/riseshader.js).
// Everything a picture shows goes up by riseAt(x, z) at its own spot. So a post stays plumb, mesh and wire follow the ground between two posts, and in a level town this is 0 everywhere and nothing is different.
// Plain maths, no three.js.
//
//   putRise(S.land.rise)      null: no hill       riseAt(x, z)  feet       slopeAt(x, z, out)  { x, z } feet up for each foot along
//   lift(v)                   for what works out by itself where on the screen a spot is (labels, arrows, the camera): the spot as it is drawn
//   riseGL(at)                the same sum for a shader
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let Q = null;
/** r: { x: the middle, side: 1 or -1, h, d: [foot, top, back edge of the top, down again], w: [half the level width, where it is down] } in feet, d counted from the middle of the road. */
export const riseOf = (r, x, z) => { if (!r) return 0; const d = z * r.side; if (d <= r.d[0] || d >= r.d[3]) return 0; const a = Math.abs(x - r.x); if (a >= r.w[1]) return 0; return r.h * smooth(r.d[0], r.d[1], d) * (1 - smooth(r.d[2], r.d[3], d)) * (1 - smooth(r.w[0], r.w[1], a)); };
export const riseAt = (x, z) => (Q ? riseOf(Q, x, z) : 0);
export const slopeAt = (x, z, out = {}) => { if (!Q) { out.x = out.z = 0; return out; } const e = 1.5; out.x = (riseAt(x + e, z) - riseAt(x - e, z)) / (2 * e); out.z = (riseAt(x, z + e) - riseAt(x, z - e)) / (2 * e); return out; };
export const lift = (v) => { if (Q) v.y += riseAt(v.x, v.z); return v; };
export const hasRise = () => !!Q;
/** Is any of the box from (x0, z0) to (x1, z1) on it? */
export const onRise = (x0, z0, x1, z1) => !!Q && Math.min(x0, x1) < Q.x + Q.w[1] && Math.max(x0, x1) > Q.x - Q.w[1] && Math.max(z0 * Q.side, z1 * Q.side) > Q.d[0] && Math.min(z0 * Q.side, z1 * Q.side) < Q.d[3];
export const putRise = (r) => { Q = r || null; };
export const riseGL = (at) => { if (!Q) return '0.'; const f = (v) => (+v).toFixed(3), d = `${at}.y*${f(Q.side)}`; return `(${f(Q.h)}*smoothstep(${f(Q.d[0])}, ${f(Q.d[1])}, ${d})*(1.-smoothstep(${f(Q.d[2])}, ${f(Q.d[3])}, ${d}))*(1.-smoothstep(${f(Q.w[0])}, ${f(Q.w[1])}, abs(${at}.x-(${f(Q.x)})))))`; };

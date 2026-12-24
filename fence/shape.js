// fence/shape.js — where every bit of steel is right now, worked out from the data. No three.js.
// All the sag, lean, wave and snap you can see comes from here, so it can be checked without a picture.
import { fwd, bayAt, railH, odOf, faceOf, lowOf } from './model.js';

const D2R = Math.PI / 180, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

/** Sideways travel per foot of height for a post: its lean, plus any pull or ringing it's going through. */
export function leanOf(f, p, sd) {
  const [lx, lz] = fwd(p.leanDir), t = Math.tan(p.lean * D2R);
  let x = lx * t, z = lz * t;
  if (p.pull) { const k = Math.tan(p.pull.deg * D2R); x += p.pull.ux * k; z += p.pull.uz * k; }
  const age = (f.t || 0) - (p.jolt ?? -99);
  if (age >= 0 && age < 1.4) { const k = 0.02 * Math.exp(-4.2 * age) * Math.sin(42 * age); x += sd.nx * k; z += sd.nz * k; }
  return [x, z];
}
export const sideOf = (f, p) => p.sd ?? (p.sd = f.sides.findIndex((q) => q.posts.includes(p.id)));
/** A point h feet up a post. */
export function postPoint(f, p, h) {
  const sd = f.sides[sideOf(f, p)], o = p.off / 12, [x, z] = leanOf(f, p, sd);
  if (p.driven && p.drop > 0) { const a = p.drop * 0.95, s = Math.sin(a) * h; return [p.x + sd.nx * s, Math.cos(a) * h, p.z + sd.nz * s]; }      // a driven post on its way up: its foot on the mark, its top still out to the side
  return [p.x + sd.nx * o + x * h, h, p.z + sd.nz * o + z * h];
}

/** The top rail at s feet along a run, with every wave and kink it was given. */
export function railAt(f, run, s) {
  const [j, k] = bayAt(run, s), A = f.posts[run.posts[j]], B = f.posts[run.posts[j + 1]], bay = f.bays[run.bays[j]];
  const a = postPoint(f, A, railH(f, A, run.up)), b = postPoint(f, B, railH(f, B, run.up)), w = Math.sin(PI * k);
  const e = k * k * (3 - 2 * k) * 0.35 + k * 0.65;                         // it bends over a high post, it doesn't snap
  let y = mix(a[1], b[1], e) + (bay.sag || 0) / 12 * w, out = (bay.sag || 0) / 18 * Math.sin(2 * PI * k);
  for (const st of run.rail?.sticks || []) if (st.home && st.s0 > 0.1 && st.q < 0.8) { const d = Math.abs((run.rail.rev ? run.len - s : s) - st.s0); if (d < 2) y -= (0.8 - st.q) * 0.22 * (1 - d / 2); }
  if (bay.out) y = mix(y, 0.12, bay.out);                                   // taken down to let a machine out
  const sd = f.sides[run.side]; if (run.tiers > 1) out += faceOf(f) * (mix(odOf(f, A), odOf(f, B), k) - f.spec.od.rail) / 2;      // between big posts the rail sits flush with the side the mesh is on
  return [mix(a[0], b[0], k) + sd.nx * out, y, mix(a[2], b[2], k) + sd.nz * out];
}

/** How far the mesh reaches from the post it started at. */
export function meshEnd(run) {
  const M = run.mesh, L = run.len;
  if (M.state === 'none') return 0;
  if (M.state === 'rolling') return M.rolled * (1 - M.slack / L);
  if (M.state === 'limp' || M.state === 'pull') return L - Math.max(0.1, M.gap ?? M.slack);
  return L - 0.1;
}
/** 1 = hanging limp here, 0 = drum tight. m is feet from where the roll started. */
export function limpAt(f, run, m) {
  const M = run.mesh, e = run.len - m;
  const hang = 1 - 0.34 * clamp(M.T) ** 2, left = clamp((0.96 - M.T) * 1.7, 0, 0.75);
  if (M.state === 'snap') { const k = clamp((M.front - e) / 5 + 0.5); return mix(hang, left, M.front >= run.len ? 1 : k); }
  if (M.state === 'tight') return left;
  return hang;
}

/**
 * A point on the mesh. g = 0..1 along the fabric from where the roll started, v = 0 top .. 1 bottom.
 * Writes x, y, z into out[i], out[i+1], out[i+2].
 */
export function meshPoint(f, run, g, v, out, i = 0) {
  const M = run.mesh, t = f.t || 0, m = g * meshEnd(run), s = M.from ? run.len - m : m, sd = f.sides[run.side];
  const [j, k] = bayAt(run, s), A = f.posts[run.posts[j]], B = f.posts[run.posts[j + 1]], bay = f.bays[run.bays[j]], w = Math.sin(PI * k);
  const L = limpAt(f, run, m), top = railAt(f, run, s), seed = run.id * 31;
  const hA = railH(f, A, run.up), hB = railH(f, B, run.up), face = faceOf(f), low = lowOf(f, run);
  // Wave of the loose fabric: long lazy bellies with ruffles on top of them.
  const belly = 0.5 + 0.5 * Math.sin(s * 0.83 + seed + 1.6 * Math.sin(s * 0.21 + seed)), ruff = Math.sin(s * 2.35 + 2.2 * Math.sin(s * 0.47 + seed));
  const settled = M.state === 'tight' || M.state === 'snap';
  let dip = L * (settled ? 0.42 * w * (0.55 + 0.45 * hash(j + seed)) : (0.28 + 0.95 * w * (0.45 + 0.55 * hash(j + seed)) + 0.12 * ruff));
  let off = L * (settled ? (0.34 * Math.sin(2 * PI * k + j * 2.1) * Math.sin(PI * v) + 0.22 * v) : (0.12 + 0.95 * v * (0.25 + 0.75 * belly) + 0.2 * ruff * (0.45 + 0.55 * v) + 0.34 * belly * Math.sin(PI * v)));
  off += L * 0.085 * Math.sin(t * 2.2 - s * 0.55 + v) * (0.3 + 0.7 * v) * (settled ? 0.4 : 1);                 // a bit of wind
  if (!settled) { const d = M.drift[Math.min(M.drift.length - 1, Math.max(0, Math.floor(m)))] || 0; off += Math.max(-0.05, -d * 0.55) * L; }
  if (M.tremble) { off += M.tremble * 0.045 * Math.sin(t * 74 + s * 3.1) * Math.sin(PI * v); dip += M.tremble * 0.012 * Math.sin(t * 61 + s); }
  // Ties pin the top edge to the rail. A missed one lets it flop.
  if (bay.slump) { dip += bay.slump * w; off += bay.slump * 0.5 * w * (1 - v); }      // a finished one whose ties let go (fence/aged.js)
  const T = bay.ties;
  if (T?.length && T.some((q) => q >= 0)) {
    const n = T.length + 1, c = Math.round(k * n), q = c > 0 && c < n ? T[c - 1] : 1, d = Math.abs(k * n - c);
    if (q > 0) dip *= 0.3; else if (q === 0 && d < 0.75) { const b = 1 - d / 0.75; dip += 0.3 * b; off += 0.3 * b * (1 - v); }
  }
  // The snap: a shiver that runs down the line and dies.
  if (settled) {
    const age = t - M.snapT - (run.len - m) / run.len * 0.8;
    if (age > 0 && age < 2) { const a = Math.exp(-3.4 * age); off += 0.24 * a * Math.sin(38 * age) * Math.sin(PI * clamp(v * 0.9 + 0.05)) * (0.35 + 0.65 * w); dip += 0.05 * a * Math.sin(30 * age); }
  }
  const yTop = top[1] + 0.05 - dip, yBot = low ? low - 0.12 - dip * 0.5 : Math.max(0.03, 0.14 - dip * 0.7), y = mix(yTop, yBot, v);      // a higher one laps over the rail under it
  const a = postPoint(f, A, Math.min(y, hA)), b = postPoint(f, B, Math.min(y, hB)), wTop = (1 - v) ** 3;
  const o = (0.12 + Math.max(-0.05, off) + (run.tiers > 1 ? mix(odOf(f, A), odOf(f, B), k) / 2 - 0.06 : 0)) * -face;
  out[i] = mix(mix(a[0], b[0], k), top[0], wTop) - sd.nx * o;
  out[i + 1] = y;
  out[i + 2] = mix(mix(a[2], b[2], k), top[2], wTop) - sd.nz * o;
  return out;
}

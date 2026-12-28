// sound/parts.js: the pieces the sounds are put together from: a pipe, a weight landing, dirt, a puff of air, mesh, a knock on wood.
// Used by sound/recipes.js and sound/now/*.js.
import { filter, noise, env, ad, add, gain, drive, modal, grains, tick, SR } from './dsp.js';

const TAU = Math.PI * 2;
export const exp = (R, a, b) => a * Math.pow(b / a, R.next());        // even spread by ear, not by number

/** Galvanized pipe. len sets the note, wall its ring. Real pipe rings off-key: 1, 2.76, 5.4, 8.9. */
export function pipe(R, out, t, base, ring, g = 1, soft = 6500) {
  const b = base * R.range(0.96, 1.04), m = [];
  for (const [k, a, d] of [[1, 0.8, 1], [2.76, 1, 0.8], [5.4, 0.75, 0.55], [8.93, 0.45, 0.36], [13.3, 0.25, 0.22]]) {
    m.push([b * k * R.range(0.985, 1.015), ring * d * R.range(0.7, 1.2), a * R.range(0.5, 1.2)]);
    m.push([b * k * R.range(1.008, 1.03), ring * d * R.range(0.5, 1), a * R.range(0.3, 0.7)]);       // out of round: two close notes
  }
  return modal(R, out, t, m, { hit: 0.0025, soft, g });
}
/** Dull weight landing: pitch falls as it lands. */
export function thud(R, out, t, f0, f1, d, a) {
  const n = Math.round(d * SR), o = Math.round(t * SR); let ph = 0;
  for (let i = 0; i < n && o + i < out.length; i++) { const k = i / n, f = f1 + (f0 - f1) * Math.exp(-k * 9); ph += TAU * f / SR; out[o + i] += Math.sin(ph) * Math.exp(-5.5 * k) * Math.min(1, i / 60) * a; }
  const nz = filter(noise(R, n), 'lp', f0 * 3); env(nz, ad(0.002, d * 0.4)); add(out, nz, t, a * 1.1);
}
/** Bits of dirt or stone landing. */
export function dirt(R, out, t0, t1, rate, lo, hi, a) {
  grains(R, out, t0, t1, rate, (t) => { const f = exp(R, lo, hi); tick(out, t, f, R.range(0.002, 0.009) * (1500 / f + 0.5), a * Math.pow(R.next(), 2.2), R.next() * 6); });
}
/** A puff of shaped noise. */
export function puff(R, out, t, d, lo, hi, a, shape = ad(0.004, d)) { const x = noise(R, Math.round(d * SR)); filter(x, 'hp', lo); filter(x, 'lp', hi); env(x, shape); add(out, x, t, a); }
/** Links of chain mesh shaking against each other. */
export function links(R, out, t0, t1, rate, a, ring = 1) {
  grains(R, out, t0, t1, rate, (t) => { const f = exp(R, 1700, 8800), g = a * Math.pow(R.next(), 1.8); tick(out, t, f, R.range(0.012, 0.05) * ring, g, 1); tick(out, t, f * R.range(1.35, 1.7), R.range(0.008, 0.03) * ring, g * 0.7, 2); });
}
/** A knock on a wood post: short, low and dull. */
export const knock = (R, o, t, g) => modal(R, o, t, [[R.range(190, 235), 0.05, 1], [R.range(430, 560), 0.035, 0.7], [R.range(900, 1250), 0.018, 0.4]], { hit: 0.002, g });
/** Every take to the same height, then rounded over (k, how much): as loud as it is meant to be, with no sharp point on it. */
export const even = (x, k = 1.6) => { let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v)); return drive(gain(x, 1 / m), k); };

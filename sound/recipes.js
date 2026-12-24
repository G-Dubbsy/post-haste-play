// sound/recipes.js — how every sound is made. HITS are one-off sounds; LOOPS are beds made
// of layers that rise and fall with what is going on. Every take is a little different.
// `v` is how many takes to make, `db` how loud, `near` how far it carries (feet to half).
import { buf, filter, sweep, noise, pink, brown, env, ad, add, addWrap, drive, modal, grains, tick, pluck, wander, slip, finish, level, looped, gain, clamp, lerp, SR } from './dsp.js';

const TAU = Math.PI * 2;
const exp = (R, a, b) => a * Math.pow(b / a, R.next());        // even spread by ear, not by number

// ── Building blocks ────────────────────────────────────────────────────────
/** Galvanized pipe. len sets the note, wall its ring. Real pipe rings off-key: 1, 2.76, 5.4, 8.9. */
function pipe(R, out, t, base, ring, g = 1, soft = 6500) {
  const b = base * R.range(0.96, 1.04), m = [];
  for (const [k, a, d] of [[1, 0.8, 1], [2.76, 1, 0.8], [5.4, 0.75, 0.55], [8.93, 0.45, 0.36], [13.3, 0.25, 0.22]]) {
    m.push([b * k * R.range(0.985, 1.015), ring * d * R.range(0.7, 1.2), a * R.range(0.5, 1.2)]);
    m.push([b * k * R.range(1.008, 1.03), ring * d * R.range(0.5, 1), a * R.range(0.3, 0.7)]);       // out of round: two close notes
  }
  return modal(R, out, t, m, { hit: 0.0025, soft, g });
}
/** Dull weight landing: pitch falls as it lands. */
function thud(R, out, t, f0, f1, d, a) {
  const n = Math.round(d * SR), o = Math.round(t * SR); let ph = 0;
  for (let i = 0; i < n && o + i < out.length; i++) { const k = i / n, f = f1 + (f0 - f1) * Math.exp(-k * 9); ph += TAU * f / SR; out[o + i] += Math.sin(ph) * Math.exp(-5.5 * k) * Math.min(1, i / 60) * a; }
  const nz = filter(noise(R, n), 'lp', f0 * 3); env(nz, ad(0.002, d * 0.4)); add(out, nz, t, a * 1.1);
}
/** Bits of dirt or stone landing. */
function dirt(R, out, t0, t1, rate, lo, hi, a) {
  grains(R, out, t0, t1, rate, (t) => { const f = exp(R, lo, hi); tick(out, t, f, R.range(0.002, 0.009) * (1500 / f + 0.5), a * Math.pow(R.next(), 2.2), R.next() * 6); });
}
/** A puff of shaped noise. */
function puff(R, out, t, d, lo, hi, a, shape = ad(0.004, d)) { const x = noise(R, Math.round(d * SR)); filter(x, 'hp', lo); filter(x, 'lp', hi); env(x, shape); add(out, x, t, a); }
/** Links of chain mesh shaking against each other. */
function links(R, out, t0, t1, rate, a, ring = 1) {
  grains(R, out, t0, t1, rate, (t) => { const f = exp(R, 1700, 8800), g = a * Math.pow(R.next(), 1.8); tick(out, t, f, R.range(0.012, 0.05) * ring, g, 1); tick(out, t, f * R.range(1.35, 1.7), R.range(0.008, 0.03) * ring, g * 0.7, 2); });
}
/** Voice-like: a buzz pushed through a mouth. f(t) pitch, fm = [[Hz, q, gain], ...] */
function throat(R, d, f, fm, breath = 0.2, rough = 0.06) {
  const n = Math.round(d * SR), src = new Float32Array(n); let ph = 0, j = 1; const nz = pink(R, n);
  for (let i = 0; i < n; i++) { ph += f(i / SR) * j / SR; if (ph >= 1) { ph -= 1; j = 1 + (R.next() - 0.5) * 2 * rough; } const s = ph < 0.6 ? Math.sin(Math.PI * ph / 0.6) : -0.25; src[i] = s * s * Math.sign(s) + nz[i] * breath * (0.4 + (ph < 0.6 ? 0.6 : 0)); }
  const out = new Float32Array(n);
  for (const [hz, q, g] of fm) add(out, filter(Float32Array.from(src), 'bp', hz, q), 0, g);
  return out;
}
/** Whistled note that slides, with a touch of breath. pts = [[t, Hz, loud], ...] */
function whistle(R, out, t0, pts, { h2 = 0.12, buzz = 0, rate = 0, a = 1 } = {}) {
  const T = pts[pts.length - 1][0], n = Math.round(T * SR), o = Math.round(t0 * SR); let ph = 0, k = 0, nz = 0;
  const w = wander(R, 60);
  for (let i = 0; i < n && o + i < out.length; i++) {
    const t = i / SR; while (k < pts.length - 2 && t > pts[k + 1][0]) k++;
    const [ta, fa, la] = pts[k], [tb, fb, lb] = pts[k + 1], u = clamp((t - ta) / (tb - ta || 1), 0, 1);
    const f = fa * Math.pow(fb / fa, u) * (1 + w(t) * 0.006); let g = lerp(la, lb, u * u * (3 - 2 * u));
    if (buzz) g *= 1 - buzz * (0.5 + 0.5 * Math.sin(TAU * rate * t));
    ph += TAU * f / SR; nz += ((R.next() * 2 - 1) - nz) * 0.5;
    out[o + i] += (Math.sin(ph) + h2 * Math.sin(ph * 2 + 1) + nz * 0.05) * g * a;
  }
}

// ── One-off sounds ─────────────────────────────────────────────────────────
/** A knock on a wood post: short, low and dull. */
const knock = (R, o, t, g) => modal(R, o, t, [[R.range(190, 235), 0.05, 1], [R.range(430, 560), 0.035, 0.7], [R.range(900, 1250), 0.018, 0.4]], { hit: 0.002, g });
export const HITS = {
  // Digging
  bite: { v: 6, db: -20, near: 22, make(R) {          // steel teeth into dirt
    const o = buf(0.42); thud(R, o, 0, R.range(120, 150), 48, 0.2, 0.8);
    const s = noise(R, o.length); const w = wander(R, 70); sweep(s, 'bp', (t) => 500 + 900 * Math.exp(-t * 9) + 260 * w(t), 1.1); env(s, (t) => Math.min(1, t / 0.012) * Math.exp(-t * 11) * (0.55 + 0.45 * w(t * 1.7))); add(o, s, 0, 1.6);
    dirt(R, o, 0.01, 0.34, (t) => 420 * Math.exp(-t * 7) + 40, 500, 4200, 0.5); return finish(drive(o, 1.4)); } },
  rock: { v: 5, db: -17, near: 34, make(R) {          // the bit jumps off a stone
    const o = buf(0.7), k = R.int(2, 3); let t = 0;
    for (let i = 0; i < k; i++) { thud(R, o, t, 190, 70, 0.14, 0.7 / (i + 1)); modal(R, o, t, [[exp(R, 620, 900), 0.16, 1], [exp(R, 1500, 2100), 0.12, 0.9], [exp(R, 2900, 3900), 0.09, 0.7], [exp(R, 5200, 7000), 0.05, 0.5]], { hit: 0.004, g: 1.4 / (i + 1) }); puff(R, o, t, 0.05, 1200, 7000, 0.6 / (i + 1)); t += R.range(0.07, 0.13); }
    const g = noise(R, Math.round(0.4 * SR)), w = wander(R, 45); filter(g, 'bp', R.range(1700, 2500), 1.6); env(g, (q) => Math.max(0, w(q)) * Math.exp(-q * 6)); add(o, g, 0.04, 1.6);
    dirt(R, o, 0.05, 0.5, (q) => 130 * Math.exp(-q * 5), 900, 5200, 0.5); return finish(drive(o, 1.6)); } },
  root: { v: 5, db: -19, near: 26, make(R) {          // wood grabs, groans, then lets go
    const o = buf(0.85), g0 = R.range(50, 70), L = R.range(0.36, 0.46), n = Math.round(L * SR);
    const c = slip(R, n, (t) => g0 + 190 * Math.pow(t / L, 2), 0.35); add(o, filter(Float32Array.from(c), 'bp', 420, 3), 0, 5); add(o, filter(Float32Array.from(c), 'bp', 980, 4), 0, 4); add(o, filter(c, 'bp', 1900, 5), 0, 2);
    env(o, (t) => 0.25 + 0.75 * Math.min(1, t / L)); thud(R, o, 0, 110, 55, 0.22, 0.7);
    for (let k = 0; k < 4; k++) { const t = L + k * R.range(0.012, 0.035); modal(R, o, t, [[exp(R, 380, 620), 0.05, 1], [exp(R, 1100, 1700), 0.035, 1], [exp(R, 2500, 4200), 0.02, 0.8]], { hit: 0.002, g: 1.5 / (k + 1) }); }
    thud(R, o, L, 160, 60, 0.2, 0.8); dirt(R, o, L, 0.8, (t) => 190 * Math.exp(-t * 7), 500, 3000, 0.4); return finish(drive(o, 1.3)); } },
  shovel: { v: 6, db: -25, near: 24, make(R) {        // by hand: the blade slides in, and what it lifts lands on the pile
    const o = buf(0.8), s = noise(R, Math.round(0.17 * SR)), L = R.range(0.38, 0.46); sweep(s, 'bp', (t) => 1500 + 5200 * t, 1.3); env(s, (t) => Math.sin(Math.PI * Math.min(1, t / 0.17)) ** 0.7); add(o, s, 0, 0.8);
    thud(R, o, 0.11, 120, 55, 0.1, 0.5); dirt(R, o, 0.02, 0.2, () => 280, 700, 4600, 0.4); thud(R, o, L, 95, 50, 0.12, 0.45); puff(R, o, L, 0.09, 220, 2200, 0.4); dirt(R, o, L, L + 0.3, (t) => 420 * Math.exp(-(t - L) * 9), 350, 3000, 0.6); return finish(o, { out: 0.08 }); } },
  forks: { v: 3, db: -24, near: 45, make(R) {         // oil through the hoses, and the arms come to rest
    const o = buf(1.15), L = 0.8, n = noise(R, Math.round(L * SR)), a = filter(Float32Array.from(n), 'bp', R.range(560, 640), 9), b = filter(Float32Array.from(n), 'bp', R.range(1180, 1360), 11), c = filter(n, 'bp', 2400, 1.2); for (const [x, g] of [[a, 1.6], [b, 1], [c, 0.35]]) { env(x, (t) => Math.min(1, t / 0.06) * Math.min(1, (L - t) / 0.1)); add(o, x, 0, g); }
    thud(R, o, L - 0.04, 120, 58, 0.16, 0.8); modal(R, o, L - 0.04, [[R.range(330, 420), 0.09, 0.7], [R.range(880, 1100), 0.06, 0.6], [R.range(1900, 2500), 0.03, 0.4]], { hit: 0.003, g: 0.6 }); return finish(o, { out: 0.1 }); } },
  ramp: { v: 3, db: -16, near: 55, make(R) {          // the two trailer ramps come down on the ground, one just after the other
    const o = buf(1.3); let t = 0.02; for (const g of [1, 0.8]) { thud(R, o, t, 130, 44, 0.24, 1.2 * g); modal(R, o, t, [[R.range(150, 190), 0.3, 0.7], [R.range(390, 470), 0.24, 0.9], [R.range(820, 990), 0.18, 0.8], [R.range(1700, 2200), 0.1, 0.6], [R.range(3300, 4200), 0.05, 0.4]], { hit: 0.002, soft: 5200, g: 0.8 * g }); puff(R, o, t, 0.06, 300, 5000, 0.9 * g); links(R, o, t + 0.03, t + 0.3, (q) => 160 * Math.exp(-(q - t) * 9), 0.2, 1.4); t += R.range(0.12, 0.2); }
    return finish(drive(o, 1.3), { out: 0.15 }); } },
  hole: { v: 4, db: -22, near: 20, make(R) {          // bit comes up and slings its dirt
    const o = buf(0.95); for (let k = 0; k < 3; k++) { const t = 0.05 + k * R.range(0.11, 0.15); puff(R, o, t, 0.16, 250, 2400, 0.5, ad(0.02, 0.16)); dirt(R, o, t, t + 0.4, (q) => 300 * Math.exp(-q * 8), 300, 2600, 0.7); thud(R, o, t + 0.08, 105, 55, 0.12, 0.35); }
    return finish(o, { out: 0.1 }); } },

  // Setting
  postDrop: { v: 5, db: -18, near: 32, make(R) {      // pipe slides down the hole and lands
    const o = buf(1.15), L = R.range(0.1, 0.15), s = noise(R, Math.round(L * SR)); sweep(s, 'bp', (t) => 1100 + 1800 * t / L, 2.2); env(s, (t) => Math.pow(t / L, 1.5) * 0.5); add(o, s, 0, 0.8);
    thud(R, o, L, 125, 46, 0.26, 1.1); pipe(R, o, L, R.range(205, 250), 0.62, 0.62, 3800); pipe(R, o, L + R.range(0.075, 0.11), R.range(205, 250), 0.35, 0.2, 2600);
    dirt(R, o, L + 0.02, L + 0.4, (t) => 120 * Math.exp(-t * 7), 500, 3000, 0.35); return finish(drive(o, 1.25), { out: 0.15 }); } },
  postSet: { v: 4, db: -19, near: 28, make(R) {       // two knocks and it stands plumb
    const o = buf(0.8); for (const [t, g] of [[0, 0.75], [R.range(0.17, 0.2), 1]]) { thud(R, o, t, 170, 80, 0.12, 0.6 * g); pipe(R, o, t, R.range(255, 300), 0.3, 0.5 * g, 2600); puff(R, o, t, 0.03, 600, 4500, 0.4 * g); }
    return finish(drive(o, 1.2), { out: 0.12 }); } },
  blow: { v: 5, db: -17, near: 60, make(R) {          // the hand driver comes down on the post: steel on steel, the tube rings, the ground takes it
    const o = buf(0.7); modal(R, o, 0, [[R.range(1500, 1800), 0.05, 0.7], [R.range(2900, 3500), 0.035, 0.6], [R.range(5200, 6300), 0.02, 0.4]], { hit: 0.0008, g: 1.1 }); pipe(R, o, 0.002, R.range(420, 520), 0.13, 0.22, 6500); links(R, o, 0.01, 0.16, (t) => 500 * Math.exp(-t * 18), 0.3, 1.5); puff(R, o, 0, 0.06, 500, 8000, 2.2); thud(R, o, 0.004, 130, 52, 0.16, 0.9); dirt(R, o, 0.03, 0.2, (t) => 260 * Math.exp(-t * 9), 500, 3000, 0.25);
    return finish(drive(o, 1.35), { out: 0.12 }); } },
  // the same three for a wood post: a dull knock on end grain, no pipe ringing
  postDropWood: { v: 5, db: -18, near: 32, make(R) {
    const o = buf(0.9), L = R.range(0.08, 0.12); puff(R, o, 0, L, 300, 1800, 0.4); thud(R, o, L, 115, 44, 0.24, 1.1); knock(R, o, L, 0.8); knock(R, o, L + R.range(0.07, 0.1), 0.35);
    dirt(R, o, L + 0.02, L + 0.4, (t) => 130 * Math.exp(-t * 7), 400, 2600, 0.4); return finish(drive(o, 1.25), { out: 0.15 }); } },
  postSetWood: { v: 4, db: -19, near: 28, make(R) {
    const o = buf(0.7); for (const [t, g] of [[0, 0.75], [R.range(0.17, 0.2), 1]]) { thud(R, o, t, 165, 78, 0.12, 0.7 * g); knock(R, o, t, 0.7 * g); puff(R, o, t, 0.03, 400, 3000, 0.4 * g); } return finish(drive(o, 1.2), { out: 0.12 }); } },
  blowWood: { v: 5, db: -17, near: 60, make(R) {
    const o = buf(0.7); knock(R, o, 0, 1.2); modal(R, o, 0.001, [[R.range(1500, 1800), 0.018, 0.25]], { hit: 0.001, g: 0.6 }); puff(R, o, 0, 0.05, 350, 4200, 1.7); thud(R, o, 0.004, 120, 48, 0.18, 1.1); dirt(R, o, 0.03, 0.22, (t) => 260 * Math.exp(-t * 9), 450, 2600, 0.28);
    return finish(drive(o, 1.35), { out: 0.12 }); } },
  pour: { v: 4, db: -22, near: 22, make(R) {          // wet concrete sliding in
    const o = buf(1.5); const w = wander(R, 9), s = pink(R, o.length); sweep(s, 'lp', (t) => 900 + 500 * w(t), 0.8); env(s, (t) => Math.min(1, t / 0.12) * Math.pow(Math.max(0, 1 - t / 1.45), 0.8) * (0.7 + 0.3 * w(t * 2))); add(o, s, 0, 1.4);
    wet(R, o, 0.04, 1.3, (t) => 42 * (1 - t / 1.5), 0.55); dirt(R, o, 0.02, 1.35, (t) => 330 * (1 - t / 1.5), 700, 3800, 0.3);
    for (let k = 0; k < 4; k++) thud(R, o, R.range(0.1, 1.1), R.range(120, 170), 70, 0.16, R.range(0.2, 0.45)); return finish(o, { out: 0.12 }); } },

  // Rail and mesh
  railStep: { v: 6, db: -24, near: 24, make(R) {      // rail sliding through a loop cap
    const o = buf(0.34), L = R.range(0.16, 0.22), s = noise(R, Math.round(L * SR)), w = wander(R, 80), b = R.range(1500, 1900);
    add(o, filter(Float32Array.from(s), 'bp', b, 7), 0, 2); add(o, filter(Float32Array.from(s), 'bp', b * 1.93, 9), 0, 1.7); add(o, filter(s, 'bp', b * 3.1, 6), 0, 1); env(o, (t) => Math.sin(Math.PI * clamp(t / L, 0, 1)) * (0.6 + 0.4 * w(t)));
    pipe(R, o, L * 0.8, R.range(420, 520), 0.13, 0.22, 3500); return finish(o, { out: 0.06 }); } },
  railJoin: { v: 5, db: -18, near: 36, make(R) {      // swaged end driven home: clack, clank
    const o = buf(0.95), t2 = R.range(0.085, 0.12); puff(R, o, 0, 0.06, 1500, 8000, 0.5); pipe(R, o, 0, R.range(330, 380), 0.28, 0.45); pipe(R, o, t2, R.range(300, 345), 0.5, 0.6, 7500); links(R, o, t2, t2 + 0.3, (t) => 160 * Math.exp(-t * 9), 0.25, 1.5); puff(R, o, t2, 0.04, 900, 8000, 0.6); thud(R, o, t2, 210, 95, 0.1, 0.5);
    return finish(drive(o, 1.3), { out: 0.2 }); } },
  meshStep: { v: 7, db: -23, near: 24, make(R) {      // a step's worth of mesh off the roll
    const o = buf(0.5), L = R.range(0.26, 0.34); links(R, o, 0, L, (t) => 900 * Math.pow(Math.sin(Math.PI * clamp(t / L + 0.12, 0, 1)), 1.5) + 60, 0.5); links(R, o, L, 0.46, () => 90, 0.22);
    thud(R, o, R.range(0.03, 0.06), 95, 60, 0.18, 0.35); puff(R, o, 0.02, 0.3, 1500, 6500, 0.22, (t) => Math.sin(Math.PI * clamp(t / 0.3, 0, 1))); return finish(o, { out: 0.08 }); } },
  pull: { v: 6, db: -20, near: 26, make(R, { tight = 0.5 } = {}) { // one stroke of the come-along
    const o = buf(0.62), k = R.int(3, 4), gap = R.range(0.062, 0.078);
    for (let i = 0; i < k; i++) { const t = i * gap * (1 + R.bell() * 0.07); modal(R, o, t, [[exp(R, 1250, 1500), 0.05, 1], [exp(R, 2300, 2900), 0.045, 0.9], [exp(R, 4100, 5200), 0.03, 0.8], [R.range(350, 430), 0.06, 0.8]], { hit: 0.0012, g: 1 }); modal(R, o, t + R.range(0.008, 0.013), [[exp(R, 1700, 2100), 0.03, 0.6], [exp(R, 3300, 3900), 0.02, 0.5]], { hit: 0.001 }); }
    const L = 0.26, c = slip(R, Math.round(L * SR), (t) => 70 + 130 * tight + 160 * t, 0.25); add(o, filter(Float32Array.from(c), 'bp', 900 + 700 * tight, 6), k * gap - 0.05, 2.6); add(o, filter(c, 'bp', 2100 + 800 * tight, 8), k * gap - 0.05, 1.4);
    links(R, o, 0.1, 0.5, (t) => 130 * Math.exp(-t * 5), 0.2); return finish(drive(o, 1.2), { out: 0.08 }); } },
  wireHum: { v: 4, db: -23, near: 40, make(R) {       // a machine leaning on page wire: it hums and ticks as it goes tight
    const o = buf(0.36), c = slip(R, Math.round(0.28 * SR), (t) => 88 + 60 * t, 0.12); add(o, filter(Float32Array.from(c), 'bp', R.range(420, 520), 4), 0.01, 1.8); add(o, filter(c, 'bp', R.range(1200, 1400), 7), 0.01, 0.7); links(R, o, 0.02, 0.26, () => 60, 0.16); return finish(drive(o, 1.2), { in: 0.01, out: 0.08 }); } },
  creak: { v: 4, db: -17, near: 34, make(R) {        // the end post groaning under too much pull: let go!
    const o = buf(0.72), c = slip(R, Math.round(0.58 * SR), (t) => R.range(34, 44) + 70 * t + 14 * Math.sin(t * 11), 0.35); add(o, filter(Float32Array.from(c), 'bp', R.range(600, 760), 5), 0.02, 2.4); add(o, filter(c, 'bp', R.range(1500, 1800), 7), 0.02, 1.1); return finish(drive(o, 1.5), { out: 0.1 }); } },
  meshSnap: { v: 4, db: -13, near: 60, make(R) {      // the whole side goes tight at once
    const o = buf(2.1), T = 0.14;
    const c = slip(R, Math.round(T * SR), (t) => 110 + 900 * Math.pow(t / T, 2), 0.2); env(c, (t) => t / T); add(o, filter(c, 'bp', 1500, 3), 0, 2.2);
    puff(R, o, T, 0.03, 700, 12000, 2.2, ad(0.0006, 0.03)); thud(R, o, T, 150, 52, 0.34, 1.5);
    for (let i = 0; i < 14; i++) { const f = exp(R, 82, 330); pluck(R, o, T + Math.pow(R.next(), 2) * 0.035, f, R.range(0.8, 1.7), 0.95, { bright: R.range(0.45, 0.8), stiff: R.range(0.35, 0.62) }); }   // long wires: the zing runs ahead of the note
    links(R, o, T, 1.5, (t) => 1500 * Math.exp(-t * 4.2) + 20, 0.34, 1.6); pipe(R, o, T + 0.012, 190, 0.8, 0.16, 4200);
    return finish(drive(o, 1.5), { out: 0.35 }); } },
  tie: { v: 7, db: -23, near: 18, make(R) {           // twist, twist, snip
    const o = buf(0.44); let t = 0; for (let k = 0; k < 2; k++) { const L = R.range(0.075, 0.1), up = R.range(260, 420), c = slip(R, Math.round(L * SR), (q) => up + up * 1.3 * q / L, 0.3); env(c, (q) => Math.sin(Math.PI * q / L)); const f = R.range(2300, 3100); add(o, filter(Float32Array.from(c), 'bp', f, 5), t, 3); add(o, filter(c, 'bp', f * 1.8, 5), t, 2); puff(R, o, t, L, 2500, 9000, 0.16, (q) => Math.sin(Math.PI * q / L)); t += L + R.range(0.02, 0.035); }
    modal(R, o, t, [[exp(R, 1500, 1900), 0.028, 0.9], [exp(R, 3600, 4600), 0.03, 1], [exp(R, 6500, 8200), 0.018, 0.7]], { hit: 0.0012, g: 1.6 }); puff(R, o, t, 0.02, 2000, 9000, 0.7); return finish(o, { out: 0.05 }); } },

  // Wood fence (fence/passes/stringer.js, board.js, tops.js)
  nail: { v: 7, db: -21, near: 30, make(R) {          // the nailer: a hiss of air, the driver's clack, the nail into cedar
    const o = buf(0.3); puff(R, o, 0, 0.05, 1800, 9000, 0.5, (q) => Math.exp(-q * 60)); modal(R, o, 0.004, [[exp(R, 2600, 3300), 0.012, 0.8], [exp(R, 5200, 6400), 0.01, 0.5]], { hit: 0.0008, g: 0.9 });
    modal(R, o, 0.008, [[R.range(170, 220), 0.03, 0.6], [R.range(380, 470), 0.028, 0.8], [R.range(820, 1000), 0.022, 0.7], [R.range(1700, 2100), 0.015, 0.5], [R.range(3000, 3600), 0.01, 0.35]], { hit: 0.002, soft: 5200, g: 1 }); puff(R, o, 0.008, 0.035, 300, 3500, 0.9, (q) => Math.exp(-q * 90)); thud(R, o, 0.008, 140, 70, 0.04, 0.4);
    return finish(drive(o, 1.3), { out: 0.04 }); } },
  saw: { v: 4, db: -22, near: 40, make(R) {           // a circular saw through a 4x4: spin up, bite, the offcut drops
    const L = R.range(0.42, 0.5), o = buf(L + 0.35), n = noise(R, Math.round(L * SR)); filter(n, 'hp', 600); sweep(n, 'bp', (t) => 2400 + 900 * Math.min(1, t / 0.08) - 500 * (t / L), 1.4); env(n, (t) => Math.min(1, t / 0.03) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t / L))) * Math.min(1, (L - t) / 0.04)); add(o, n, 0, 1.6);
    const r = noise(R, Math.round(L * SR)); filter(r, 'bp', R.range(330, 420), 3); env(r, (t) => Math.min(1, t / 0.05) * Math.min(1, (L - t) / 0.05)); add(o, r, 0, 1.2); dirt(R, o, 0.05, L, () => 260, 1200, 5200, 0.25);
    modal(R, o, L + 0.06, [[R.range(150, 190), 0.07, 1], [R.range(330, 400), 0.05, 0.7], [R.range(700, 860), 0.03, 0.4]], { hit: 0.003, soft: 3000, g: 0.7 }); thud(R, o, L + 0.06, 120, 60, 0.08, 0.5);
    return finish(drive(o, 1.2), { in: 0.004, out: 0.05 }); } },

  knockNail: { v: 5, db: -23, near: 34, make(R) {     // the slow way (play/toolrules.js): two blows of a hammer, the second one drives it home
    const o = buf(0.62); [[0, 0.7], [R.range(0.24, 0.29), 1]].forEach(([t, a]) => { modal(R, o, t, [[R.range(2300, 2900), 0.02, 0.5], [R.range(4200, 5200), 0.014, 0.3]], { hit: 0.0008, g: 0.7 * a }); modal(R, o, t + 0.002, [[R.range(180, 230), 0.045, 0.8], [R.range(400, 480), 0.035, 0.9], [R.range(860, 1040), 0.024, 0.6]], { hit: 0.002, soft: 4200, g: a }); thud(R, o, t, 150, 70, 0.05, 0.5 * a); });
    return finish(drive(o, 1.2), { out: 0.05 }); } },
  handSaw: { v: 4, db: -25, near: 30, make(R) {       // a hand saw: four strokes, then the offcut drops
    const o = buf(1.15); let t = 0; for (let i = 0; i < 4; i++) { const d = R.range(0.13, 0.17), n = noise(R, Math.round(d * SR)), up = i % 2; filter(n, 'hp', 500); sweep(n, 'bp', (q) => (up ? 1500 : 2300) + 700 * (q / d), 1.1); env(n, (q) => Math.sin(Math.PI * Math.min(1, q / d)) ** 0.7); add(o, n, t, up ? 1 : 1.5); t += d + 0.035; }
    modal(R, o, t + 0.05, [[R.range(150, 190), 0.07, 1], [R.range(330, 400), 0.05, 0.7], [R.range(700, 860), 0.03, 0.4]], { hit: 0.003, soft: 3000, g: 0.7 }); thud(R, o, t + 0.05, 120, 60, 0.08, 0.5);
    return finish(drive(o, 1.15), { in: 0.004, out: 0.05 }); } },

  screw: { v: 5, db: -24, near: 26, make(R) {         // the impact driver: it spins up, then the hammer inside rattles the screw home
    const L = R.range(0.34, 0.4), o = buf(L + 0.08), c = slip(R, Math.round(L * SR), (t) => 240 + 520 * Math.min(1, t / 0.12) - 120 * (t / L), 0.12); env(c, (t) => Math.min(1, t / 0.03) * Math.min(1, (L - t) / 0.04) * 0.7); add(o, filter(c, 'bp', 1500, 1.6), 0, 1.4);
    for (let t = 0.13; t < L; t += R.range(0.017, 0.021)) modal(R, o, t, [[R.range(1500, 1800), 0.012, 0.7], [R.range(3000, 3700), 0.008, 0.5], [R.range(420, 520), 0.014, 0.6]], { hit: 0.0008, g: 0.55 });
    return finish(drive(o, 1.3), { in: 0.004, out: 0.04 }); } },
  ratchet: { v: 5, db: -24, near: 24, make(R) {       // a socket wrench: a pull, the pawl clicking on the way back, a pull
    const o = buf(0.5), click = (t, g) => modal(R, o, t, [[exp(R, 2600, 3200), 0.012, 0.8], [exp(R, 4800, 6000), 0.008, 0.6], [R.range(900, 1100), 0.01, 0.4]], { hit: 0.0006, g }); let t = 0.02;
    modal(R, o, 0, [[R.range(520, 640), 0.05, 0.7], [R.range(1300, 1600), 0.035, 0.5]], { hit: 0.002, soft: 3500, g: 0.9 }); t = 0.11; const gap = R.range(0.02, 0.025); for (let i = 0; i < 9; i++) { click(t, 0.55 + 0.2 * R.next()); t += gap * (1 + R.bell() * 0.08); }
    modal(R, o, t + 0.03, [[R.range(480, 600), 0.06, 0.9], [R.range(1200, 1500), 0.04, 0.6]], { hit: 0.002, soft: 3500, g: 1.1 }); return finish(drive(o, 1.2), { out: 0.05 }); } },
  bandSaw: { v: 4, db: -22, near: 30, make(R) {       // the portable band saw through a steel rail: the motor hums, the blade chews, the pipe rings along with it
    const L = R.range(0.42, 0.48), o = buf(L + 0.08), up = (t) => Math.min(1, t / 0.05) * Math.min(1, (L - t) / 0.09), N = Math.round(L * SR), m = slip(R, N, (t) => 126 + 5 * Math.sin(t * 9), 0.05); env(m, up); add(o, filter(Float32Array.from(m), 'bp', 260, 1.4), 0, 1.5); add(o, filter(m, 'bp', 1050, 3), 0, 0.5);
    const n = noise(R, N); filter(n, 'bp', 2300, 1.1); env(n, (t) => up(t) * (0.55 + 0.45 * Math.sin(t * TAU * 58)) * (0.8 + 0.2 * Math.sin(t * TAU * 4.3))); add(o, n, 0, 1.25); const r = noise(R, N); filter(r, 'bp', R.range(690, 760), 14); env(r, up); add(o, r, 0, 2.2);
    return finish(drive(o, 1.15), { in: 0.01, out: 0.07 }); } },
  zap: { v: 4, db: -14, near: 50, make(R) {           // a live hot wire bites: a crack and a buzz that dies at once
    const o = buf(0.42); puff(R, o, 0, 0.012, 1800, 15000, 2.4, ad(0.0004, 0.012)); const L = 0.22, n = noise(R, Math.round(L * SR)); filter(n, 'bp', 3400, 0.9); env(n, (t) => Math.exp(-t * 16) * (Math.sin(t * TAU * 118) > 0 ? 1 : 0.12)); add(o, n, 0.004, 2); modal(R, o, 0.004, [[R.range(1900, 2200), 0.09, 0.5], [R.range(300, 340), 0.16, 0.5]], { hit: 0.001, g: 0.7 });
    return finish(drive(o, 1.5), { out: 0.1 }); } },
  fullHands: { v: 3, db: -31, near: 30, make(R) {     // his arms are full: a short low buzz, twice, easy to miss
    const o = buf(0.3), n = Math.round(0.09 * SR), hz = R.range(100, 124); for (const t of [0, R.range(0.12, 0.15)]) { const b = new Float32Array(n); for (let i = 0; i < n; i++) { const u = i / SR; b[i] = (Math.sin(TAU * hz * u) > 0 ? 0.6 : -0.6) + 0.25 * Math.sin(TAU * 2 * hz * u); } filter(b, 'lp', 620); env(b, (u) => Math.min(1, u / 0.012) * Math.min(1, (0.09 - u) / 0.03)); add(o, b, t, 1); } return finish(o, { in: 0.004, out: 0.05 }); } },
  boing: { v: 4, db: -21, near: 34, make(R) {         // the trampoline: the springs, and the mat coming back up
    const o = buf(0.55), n = Math.round(0.5 * SR), b = new Float32Array(n), f0 = R.range(92, 108); let ph = 0; for (let i = 0; i < n; i++) { const u = i / SR; ph += TAU * f0 * (1 + 0.55 * u / 0.5 + 0.07 * Math.sin(TAU * 13 * u)) / SR; b[i] = Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.12 * Math.sin(5.1 * ph); } env(b, (u) => Math.min(1, u / 0.008) * Math.exp(-u * 8)); add(o, b, 0, 1);
    modal(R, o, 0, [[R.range(820, 980), 0.12, 0.3], [R.range(1700, 2100), 0.07, 0.18]], { hit: 0.002, g: 0.5 }); return finish(o, { in: 0.003, out: 0.08 }); } },
  hotTick: { v: 3, db: -33, near: 16, make(R) {       // the box on the post: tick ... tick ...
    const o = buf(0.09); modal(R, o, 0, [[R.range(2300, 2500), 0.02, 1], [R.range(4700, 5200), 0.012, 0.6], [R.range(640, 700), 0.03, 0.5]], { hit: 0.0008 }); return finish(o, { out: 0.03 }); } },
  hotOn: { v: 2, db: -20, near: 30, make(R) {         // the switch, and the first few ticks of it
    const o = buf(0.9); modal(R, o, 0, [[R.range(900, 1050), 0.03, 1], [R.range(2600, 2900), 0.02, 0.6]], { hit: 0.001, g: 1.2 }); for (const t of [0.3, 0.55, 0.8]) modal(R, o, t, [[2400, 0.02, 1], [5000, 0.012, 0.6]], { hit: 0.0008, g: 0.8 }); return finish(o, { out: 0.05 }); } },
  squeak: { v: 5, db: -24, near: 26, make(R) {        // dry rust: the old wheelbarrow's wheel, the old come-along's handle
    const L = R.range(0.2, 0.3), o = buf(L + 0.06), f = R.range(780, 960), n = Math.round(L * SR), c = slip(R, n, (t) => f * (1 + 0.42 * Math.sin(Math.PI * Math.min(1, t / L))) + 26 * Math.sin(t * 190), 0.03); env(c, (t) => Math.min(1, t / 0.03) * Math.min(1, (L - t) / 0.05) * (0.7 + 0.3 * Math.sin(t * TAU * 34))); add(o, filter(Float32Array.from(c), 'bp', f * 1.35, 5), 0, 1.6); add(o, filter(c, 'bp', f * 3.1, 6), 0, 0.8); puff(R, o, 0, L, 900, 4200, 0.12);
    return finish(drive(o, 1.4), { in: 0.01, out: 0.05 }); } },
  hackSaw: { v: 5, db: -26, near: 24, make(R) {       // two strokes of a hacksaw on pipe
    const o = buf(0.46); let t = 0; for (let i = 0; i < 2; i++) { const d = R.range(0.15, 0.18), n = noise(R, Math.round(d * SR)); filter(n, 'hp', 1200); sweep(n, 'bp', (q) => (i ? 2600 : 3300) + 500 * (q / d), 1.6); env(n, (q) => Math.sin(Math.PI * Math.min(1, q / d)) ** 0.7); add(o, n, t, i ? 0.8 : 1.4); modal(R, o, t + 0.02, [[R.range(820, 980), 0.09, 0.3], [R.range(2100, 2500), 0.06, 0.2]], { hit: 0.002, g: 0.5 }); t += d + 0.04; }
    return finish(drive(o, 1.1), { in: 0.004, out: 0.05 }); } },

  // Good news. Struck wood, strings and real coins, not a computer tone.
  money: { v: 5, db: -21, near: 400, make(R, { n = 5 } = {}) {
    const o = buf(0.95); thud(R, o, 0, 190, 110, 0.09, 0.35); let t = 0.012;
    for (let i = 0; i < n; i++) { const b = exp(R, 2400, 3500); modal(R, o, t, [[b, 0.26, 0.6], [b * R.range(1.46, 1.6), 0.22, 0.8], [b * R.range(2.1, 2.45), 0.16, 0.7], [b * R.range(3, 3.4), 0.09, 0.5], [R.range(700, 1100), 0.03, 0.5]], { hit: 0.0011, g: R.range(0.5, 1) }); t += R.range(0.03, 0.1); }
    links(R, o, 0.02, 0.4, (q) => 70 * Math.exp(-q * 4), 0.16, 2); return finish(o, { out: 0.18 }); } },
  perfect: { v: 4, db: -20, near: 400, make(R) {      // two warm knocks on wood, a string under them
    const o = buf(1.15), bar = (t, f, g) => modal(R, o, t, [[f * R.range(0.997, 1.003), 0.3, 1], [f * 1.009, 0.22, 0.5], [f * 3.93, 0.13, 0.8], [f * 9.2, 0.05, 0.6], [R.range(230, 280), 0.08, 0.9], [R.range(1050, 1250), 0.03, 0.8]], { hit: 0.004, soft: 6500, g });
    const f = 392; bar(0, f, 0.3); puff(R, o, 0, 0.03, 400, 4200, 0.4); bar(0.095, f * 1.5, 0.22); puff(R, o, 0.095, 0.03, 400, 4200, 0.4);
    [0.5, 1, 1.25, 1.5, 2].forEach((k, i) => pluck(R, o, 0.095 + i * 0.011, f * k, 0.95, 0.5, { bright: 0.7 })); links(R, o, 0.1, 0.7, (q) => 60 * Math.exp(-q * 5), 0.05, 2); return finish(o, { out: 0.25 }); } },
  // The other four steps of fence/grade.js, worst to best. Low and broken, dull, plain, bright: told apart with your eyes shut. PERFECT is the one above.
  gradeAwful: { v: 4, db: -18, near: 400, make(R) {      // a bent pipe hits the ground and rattles, going down
    const o = buf(0.75); let t = 0; [1, 0.7, 0.45].forEach((g, i) => { const b = 150 * 0.84 ** i * R.range(0.97, 1.03); thud(R, o, t, 120 - i * 20, 46, 0.16, 0.8 * g); modal(R, o, t, [[b, 0.16, 1], [b * 1.41, 0.13, 0.9], [b * 2.23, 0.09, 0.8], [b * 3.4, 0.06, 0.5]], { hit: 0.004, soft: 2600, g: 1.2 * g }); puff(R, o, t, 0.06, 200, 1500, 0.5 * g); t += R.range(0.1, 0.13); });
    links(R, o, 0.05, 0.5, (q) => 45 * Math.exp(-q * 5), 0.1, 1); return finish(drive(o, 1.7), { out: 0.12 }); } },
  gradeBad: { v: 4, db: -20, near: 400, make(R) {      // two dull knocks, the second one lower
    const o = buf(0.42), f = R.range(205, 225); [[0, 1, 1], [0.12, 0.72, 0.9]].forEach(([t, k, g]) => { modal(R, o, t, [[f * k, 0.08, 1], [f * k * 2.3, 0.05, 0.6], [f * k * 4.1, 0.025, 0.4]], { hit: 0.004, soft: 2600, g }); puff(R, o, t, 0.035, 200, 1400, 0.4 * g); }); return finish(drive(o, 1.2), { out: 0.06 }); } },
  gradeOkay: { v: 4, db: -24, near: 400, make(R) {      // one plain knock on wood
    const o = buf(0.26), f = R.range(385, 410); modal(R, o, 0, [[f, 0.045, 0.8], [f * 1.52, 0.035, 0.7], [f * 2.6, 0.03, 0.8], [f * 4.1, 0.018, 0.7]], { hit: 0.002, soft: 6500, g: 0.5 }); puff(R, o, 0, 0.034, 180, 4200, 2.4); thud(R, o, 0, 210, 150, 0.05, 0.35); return finish(drive(o, 1.2), { out: 0.05 }); } },
  gradeGood: { v: 4, db: -22, near: 400, make(R) {      // two quick knocks going up, with a little ring
    const o = buf(0.55), f = 523 * R.range(0.995, 1.005); [[0, 1, 0.8], [0.075, 1.26, 1]].forEach(([t, k, g]) => { modal(R, o, t, [[f * k, 0.13, 0.6], [f * k * 1.5, 0.1, 0.45], [f * k * 2.76, 0.09, 0.6], [f * k * 5.4, 0.05, 0.6], [250, 0.05, 0.7]], { hit: 0.0018, soft: 9000, g }); puff(R, o, t, 0.026, 400, 5200, 0.9 * g); }); links(R, o, 0.08, 0.35, (q) => 50 * Math.exp(-q * 6), 0.06, 2); return finish(o, { out: 0.12 }); } },
  passDone: { v: 2, db: -20, near: 400, make(R) { return guitar(R, 1.9, [[0, [196, 246.9, 293.7, 392], 0.018], [0.34, [220, 277.2, 329.6, 440, 554.4], 0.014]]); } },
  fenceDone: { v: 2, db: -18, near: 400, make(R) { return guitar(R, 4.4, [[0, [98, 196, 246.9, 293.7, 392], 0.02], [0.42, [98, 196, 246.9, 293.7, 392], 0.012], [0.63, [130.8, 196, 261.6, 329.6, 392], 0.018], [1.05, [130.8, 196, 261.6, 329.6, 523.3], 0.012], [1.26, [146.8, 220, 293.7, 370, 440], 0.018], [1.68, [98, 146.8, 196, 246.9, 293.7, 392, 587.3], 0.032]]); } },

  // A tool goes up a level at the shop: a ratchet of clicks, then strings and a bell going up. Gold gets more of all of it.
  levelUp: { v: 2, db: -18, near: 400, make(R) { const o = guitar(R, 1.5, [[0.16, [261.6, 392, 523.3], 0.05]]); for (let i = 0; i < 4; i++) modal(R, o, i * 0.045, [[900 + i * 220, 0.03, 0.6], [2300 + i * 300, 0.02, 0.4]], { hit: 0.001, g: 0.35 }); modal(R, o, 0.3, [[1046.5, 0.5, 0.6], [2093, 0.32, 0.5], [3150, 0.2, 0.3]], { hit: 0.0015, g: 0.3 }); return finish(o, { out: 0.35 }); } },
  levelGold: { v: 1, db: -17, near: 400, make(R) { const o = guitar(R, 3.4, [[0.2, [196, 293.7, 392], 0.04], [0.62, [261.6, 392, 523.3], 0.04], [1.04, [196, 293.7, 392, 493.9, 587.3, 784], 0.05]]); for (let i = 0; i < 5; i++) modal(R, o, i * 0.04, [[900 + i * 220, 0.03, 0.6], [2300 + i * 300, 0.02, 0.4]], { hit: 0.001, g: 0.35 }); [1174.7, 1568, 1975.5, 2349.3, 3136].forEach((f, i) => modal(R, o, 1.1 + i * 0.085, [[f, 0.9, 0.6], [f * 2.01, 0.5, 0.4], [f * 3.02, 0.25, 0.2]], { hit: 0.0015, g: 0.26 })); links(R, o, 1.1, 2.4, (q) => 40 * Math.exp(-q * 2), 0.05, 2); return finish(o, { out: 0.9 }); } },

  // Boots
  stepGrass: { v: 8, db: -33, near: 12, make(R) { const o = buf(0.3); for (const [t, g, d] of [[0, 0.8, 0.1], [R.range(0.07, 0.1), 1, 0.15]]) { const s = noise(R, Math.round(d * SR)), w = wander(R, 120); filter(s, 'hp', 900); filter(s, 'lp', R.range(4200, 6500)); env(s, (q) => Math.sin(Math.PI * Math.pow(q / d, 0.6)) * (0.5 + 0.5 * w(q))); add(o, s, t, 0.5 * g); } thud(R, o, 0.01, 95, 60, 0.09, 0.4); dirt(R, o, 0.02, 0.22, () => 120, 1800, 6500, 0.14); return finish(o); } },
  // Pavement: a rubber heel, then the sole drags a touch. Short and dry: no ring, no falling note, no loose bits (those sound like a puddle).
  stepDrive: { v: 8, db: -31, near: 14, make(R) { const o = buf(0.17); puff(R, o, 0, R.range(0.022, 0.03), 130, 850, 1.5, ad(0.0012, 0.028)); puff(R, o, 0, 0.012, 1100, 3800, 0.4, ad(0.0006, 0.011)); const t = R.range(0.055, 0.075), d = R.range(0.045, 0.065); puff(R, o, t, d, 750, R.range(2600, 3600), 0.42, (q) => Math.sin(Math.PI * clamp(q / d, 0, 1)) ** 1.5); return finish(o, { out: 0.02 }); } },
  stepRoad: { v: 8, db: -32, near: 14, make(R) { const o = buf(0.19); puff(R, o, 0, R.range(0.026, 0.034), 110, 650, 1.6, ad(0.0016, 0.032)); puff(R, o, 0, 0.014, 900, 2800, 0.35, ad(0.0008, 0.013)); const t = R.range(0.05, 0.07), d = R.range(0.06, 0.085); puff(R, o, t, d, 550, R.range(2000, 2900), 0.5, (q) => Math.sin(Math.PI * clamp(q / d, 0, 1)) ** 1.5); return finish(o, { out: 0.02 }); } },
  stepDirt: { v: 6, db: -32, near: 12, make(R) { const o = buf(0.3); thud(R, o, 0, 105, 55, 0.11, 0.7); puff(R, o, 0.01, 0.13, 200, 1700, 0.5); dirt(R, o, 0.01, 0.24, (t) => 300 * Math.exp(-t * 9) + 20, 400, 2800, 0.4); return finish(o); } },
  stepWood: { v: 6, db: -30, near: 18, make(R) { const o = buf(0.3); for (const [t, g] of [[0, 1], [R.range(0.08, 0.1), 0.5]]) { modal(R, o, t, [[R.range(105, 130), 0.1, 1], [R.range(210, 260), 0.08, 0.9], [R.range(420, 520), 0.05, 0.6], [R.range(900, 1200), 0.02, 0.4]], { hit: 0.005, soft: 3500, g }); puff(R, o, t, 0.045, 250, 3000, 0.5 * g); } return finish(o); } },

  // Around the street
  bark: { v: 6, db: -19, near: 45, make(R) { const o = buf(0.55), k = R.chance(0.45) ? 2 : 1; let t = 0; for (let i = 0; i < k; i++) { const d = R.range(0.13, 0.18), p = R.range(300, 360), b = throat(R, d, (q) => p * (0.72 + 0.75 * Math.sin(Math.PI * clamp(q / d * 0.9 + 0.08, 0, 1))), [[R.range(620, 760), 3.2, 1.2], [R.range(1250, 1500), 4, 1.1], [R.range(2500, 2900), 5, 0.5], [210, 1.5, 0.5]], 0.5, 0.16); env(b, (q) => Math.min(1, q / 0.008) * Math.pow(Math.max(0, 1 - q / d), 0.7)); add(o, b, t, 1.5); puff(R, o, t, 0.04, 400, 3000, 0.25); t += d + R.range(0.06, 0.1); } return finish(drive(o, 2), { out: 0.05 }); } },
  woof: { v: 3, db: -24, near: 25, make(R) { const d = 0.16, o = buf(0.3), b = throat(R, d, (q) => 170 + 60 * Math.sin(Math.PI * q / d), [[420, 2.5, 1.3], [880, 4, 0.7], [1900, 5, 0.2]], 0.7, 0.2); env(b, (q) => Math.sin(Math.PI * Math.pow(q / d, 0.5))); add(o, b, 0, 1.5); return finish(o); } },
  sniff: { v: 4, db: -33, near: 9, make(R) { const o = buf(0.6), k = R.int(3, 4); for (let i = 0; i < k; i++) puff(R, o, i * R.range(0.11, 0.14), 0.07, 1100, 4800, 0.5, (q) => Math.sin(Math.PI * clamp(q / 0.07, 0, 1))); return finish(o); } },
  shake: { v: 2, db: -27, near: 16, make(R) { const o = buf(0.95); for (let t = 0; t < 0.8; t += R.range(0.052, 0.062)) { puff(R, o, t, 0.05, 250, 2600, 0.6 * Math.sin(Math.PI * (t + 0.06) / 0.9)); links(R, o, t, t + 0.04, () => 110, 0.14); } return finish(o); } },      // dog shaking, tag jingling
  sparrow: { v: 8, db: -31, near: 40, make(R) { const o = buf(1.3); let t = 0; const n = R.int(3, 7), b = R.range(3600, 4600); for (let i = 0; i < n; i++) { const f = b * R.range(0.9, 1.1), d = R.range(0.05, 0.09); whistle(R, o, t, [[0, f * 0.82, 0], [d * 0.25, f * 1.28, 1], [d * 0.6, f, 0.8], [d, f * 0.74, 0]], { h2: 0.25, buzz: 0.4, rate: R.range(90, 140) }); t += d + R.range(0.06, 0.16); } return finish(o); } },
  robin: { v: 6, db: -32, near: 55, make(R) { const o = buf(2.6); let t = 0; const n = R.int(4, 6); for (let i = 0; i < n; i++) { const a = R.range(1900, 2500), b = a * R.pick([1.28, 1.42, 0.78]), d = R.range(0.16, 0.26); whistle(R, o, t, [[0, a, 0], [d * 0.2, a * 1.05, 0.9], [d * 0.55, b, 1], [d * 0.8, (a + b) / 2, 0.8], [d, a * 0.94, 0]], { h2: 0.16, buzz: 0.18, rate: 28 }); t += d + R.range(0.05, 0.14); } return finish(o); } },
  chickadee: { v: 4, db: -32, near: 50, make(R) { const o = buf(1.5), f = R.range(6200, 6900); whistle(R, o, 0, [[0, f, 0], [0.03, f * 1.12, 1], [0.08, f * 0.82, 0]]); whistle(R, o, 0.1, [[0, f * 0.9, 0], [0.02, f, 0.7], [0.07, f * 0.7, 0]]); let t = 0.2; const n = R.int(3, 5); for (let i = 0; i < n; i++) { whistle(R, o, t, [[0, 3300, 0], [0.03, 3650, 0.9], [0.12, 3450, 0.8], [0.15, 3200, 0]], { h2: 0.5, buzz: 0.85, rate: 410 }); t += 0.185; } return finish(o); } },
  cardinal: { v: 4, db: -32, near: 70, make(R) { const o = buf(2.3); let t = 0; const n = R.int(3, 4); for (let i = 0; i < n; i++) { whistle(R, o, t, [[0, 4300, 0], [0.03, 3900, 0.9], [0.2, 2150, 1], [0.25, 2000, 0]], { h2: 0.1 }); t += 0.34; } for (let i = 0; i < 6; i++) { whistle(R, o, t, [[0, 2000, 0], [0.03, 2900, 1], [0.07, 2300, 0]], { h2: 0.1 }); t += 0.105; } return finish(o); } },
  dove: { v: 3, db: -33, near: 80, make(R) { const o = buf(3.2), f = R.range(470, 520); const coo = (t, a, b, d, g) => { whistle(R, o, t, [[0, a, 0], [d * 0.3, b, g], [d * 0.7, b * 0.96, g * 0.8], [d, a * 0.93, 0]], { h2: 0.2 }); puff(R, o, t, d, 300, 1300, 0.07 * g, (q) => Math.sin(Math.PI * clamp(q / d, 0, 1))); }; coo(0, f, f * 1.3, 0.55, 0.8); coo(0.75, f * 0.98, f, 0.5, 1); coo(1.5, f * 0.98, f, 0.48, 0.9); coo(2.2, f * 0.98, f, 0.5, 0.8); return finish(o, { in: 0.01 }); } },
  crow: { v: 4, db: -27, near: 110, make(R) { const o = buf(1.6), k = R.int(2, 3); let t = 0; for (let i = 0; i < k; i++) { const d = R.range(0.28, 0.36), p = R.range(430, 490), c = throat(R, d, (q) => p * (1.1 - 0.3 * q / d), [[1150, 3, 1.2], [1650, 4, 1.2], [3100, 4, 0.5]], 1.1, 0.34); env(c, (q) => Math.min(1, q / 0.03) * Math.min(1, (d - q) / 0.07)); add(o, c, t, 1.4); t += d + R.range(0.14, 0.2); } return finish(drive(o, 1.8)); } },
  goose: { v: 5, db: -27, near: 160, make(R) { const d = R.range(0.2, 0.3), p = R.range(330, 420), o = buf(0.5), c = throat(R, d, (q) => p * (q < d * 0.35 ? 0.8 : 1.28), [[850, 4, 1.2], [1500, 4, 1], [2600, 5, 0.6]], 0.35, 0.1); env(c, (q) => Math.min(1, q / 0.02) * Math.min(1, (d - q) / 0.06)); add(o, c, 0, 1.4); return finish(drive(o, 1.6)); } },
  flutter: { v: 5, db: -28, near: 22, make(R) { const o = buf(0.75), f = R.range(17, 23); for (let t = 0; t < 0.6; t += 1 / f * R.range(0.8, 1.2)) puff(R, o, t, 0.045, 500, 4200, 0.7 * Math.exp(-t * 3.2), (q) => Math.sin(Math.PI * clamp(q / 0.045, 0, 1))); return finish(o); } },
  squirrel: { v: 3, db: -30, near: 40, make(R) { const o = buf(1.4); let t = 0; const n = R.int(5, 8); for (let i = 0; i < n; i++) { const d = 0.06, c = throat(R, d, (q) => 900 - 3500 * q, [[2300, 3, 1.2], [4300, 4, 0.8]], 0.9, 0.3); env(c, (q) => Math.sin(Math.PI * q / d)); add(o, c, t, 1.3); t += R.range(0.1, 0.19); } return finish(drive(o, 1.5)); } },
  // a cow a field away: low, through the nose, sagging at the end
  moo: { v: 3, db: -27, near: 40, make(R) { const d = R.range(1.3, 1.8), p = R.range(98, 118), o = buf(d + 0.15), b = throat(R, d, (q) => p * (0.72 + 0.5 * Math.sin(Math.PI * Math.pow(clamp(q / d, 0, 1), 0.7))), [[260, 1.2, 0.5], [560, 2, 1.6], [950, 2.5, 1.3], [1700, 3, 0.5]], 0.4, 0.09); sweep(b, 'lp', (q) => 600 + 1100 * Math.sin(Math.PI * clamp(q / d, 0, 1)), 0.7); env(b, (q) => Math.min(1, q / 0.18) * Math.min(1, Math.max(0, d - q) / 0.35)); add(o, b, 0, 1.6); return finish(o, { in: 0.02, out: 0.05 }); } },
  meow: { v: 3, db: -28, near: 25, make(R) { const d = R.range(0.5, 0.65), p = R.range(520, 600), o = buf(0.8), n = Math.round(d * SR); const c = throat(R, d, (q) => p * (0.85 + 0.35 * Math.sin(Math.PI * Math.pow(q / d, 0.6))), [[220, 1, 0.3]], 0.12, 0.02), s = throat(R, d, (q) => p * (0.85 + 0.35 * Math.sin(Math.PI * Math.pow(q / d, 0.6))), [[1500, 0.5, 1], [3200, 0.8, 1.6]], 0.35, 0.05); sweep(s, 'bp', (q) => 900 + 1500 * Math.sin(Math.PI * Math.pow(q / d, 0.8)), 2.2); add(o, s, 0, 2); add(o, c, 0, 0.6); env(o, (q) => (q < d ? Math.min(1, q / 0.07) * Math.pow(Math.max(0, 1 - q / d), 0.6) : 0)); void n; return finish(drive(o, 1.4), { in: 0.01 }); } },
  carDoor: { v: 3, db: -22, near: 40, make(R) { const o = buf(0.5); modal(R, o, 0, [[R.range(1400, 1800), 0.03, 0.6], [R.range(2600, 3300), 0.02, 0.5]], { hit: 0.001, g: 0.5 }); const t = 0.035; thud(R, o, t, 130, 62, 0.18, 1.3); modal(R, o, t, [[R.range(170, 210), 0.07, 0.4], [R.range(330, 420), 0.06, 0.5], [R.range(620, 720), 0.05, 0.5], [R.range(1050, 1300), 0.03, 0.4]], { hit: 0.006, soft: 3000 }); puff(R, o, t, 0.07, 250, 3800, 1); links(R, o, t, t + 0.1, () => 90, 0.07); return finish(drive(o, 1.3)); } },
  screenDoor: { v: 3, db: -25, near: 45, make(R) { const o = buf(1.5), L = 0.5, c = slip(R, Math.round(L * SR), (t) => 120 + 90 * Math.sin(t * 7), 0.2); env(c, (t) => Math.sin(Math.PI * t / L)); add(o, filter(Float32Array.from(c), 'bp', 1300, 8), 0, 9); add(o, filter(c, 'bp', 2500, 9), 0, 7); for (const [t, g] of [[0.78, 1], [0.91, 0.4], [1, 0.18]]) { modal(R, o, t, [[R.range(140, 180), 0.12, 1], [R.range(330, 420), 0.09, 0.8], [R.range(850, 1100), 0.06, 0.7], [R.range(2200, 2900), 0.04, 0.5]], { hit: 0.004, soft: 4500, g }); links(R, o, t, t + 0.12, () => 260 * g, 0.16 * g); } return finish(o); } },
  bikeBell: { v: 3, db: -28, near: 40, make(R) { const o = buf(1.3), f = R.range(2050, 2350); for (const t of [0, 0.07, 0.14, 0.34, 0.41, 0.48]) { modal(R, o, t, [[f, 0.7, 0.5], [f * 1.012, 0.6, 0.4], [f * 2.57, 0.4, 0.5], [f * 4.1, 0.2, 0.3]], { hit: 0.001, g: R.range(0.6, 1) }); modal(R, o, t + 0.02, [[R.range(900, 1400), 0.02, 0.6], [R.range(3300, 4200), 0.015, 0.4]], { hit: 0.001, g: 0.7 }); } return finish(o, { out: 0.25 }); } },
  backup: { v: 2, db: -27, near: 75, make(R) { const o = buf(0.34), f = 1040 * R.range(0.97, 1.03), n = noise(R, o.length); filter(n, 'hp', 2500); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * 2 * f * t)) * 0.5 + n[i] * 0.03; } env(o, (t) => Math.min(1, t / 0.008) * Math.min(1, Math.max(0, 0.3 - t) / 0.02)); return finish(o); } },
  airBrake: { v: 3, db: -25, near: 55, make(R) { const o = buf(0.95), s = noise(R, o.length); filter(s, 'hp', 900); sweep(s, 'lp', (t) => 9000 * Math.exp(-t * 2.4) + 1400, 0.8); env(s, (t) => Math.min(1, t / 0.006) * (0.65 * Math.exp(-t * 14) + 0.35 * Math.exp(-t * 4.2))); add(o, s); thud(R, o, 0, 120, 70, 0.1, 0.5); return finish(o, { out: 0.1 }); } },
  horn: { v: 2, db: -22, near: 90, make(R) { const o = buf(0.5), d = 0.26, mk = (f) => throat(R, d, () => f, [[f * 2, 1.2, 1], [1300, 2, 1.1], [2700, 3, 0.6]], 0.1, 0.01); add(o, mk(R.range(405, 420))); add(o, mk(R.range(500, 515))); env(o, (t) => Math.min(1, t / 0.015) * Math.min(1, Math.max(0, d - t) / 0.04)); return finish(drive(o, 2)); } },
  binTip: { v: 2, db: -22, near: 60, make(R) { const o = buf(1.9); for (let k = 0; k < 9; k++) { const t = 0.1 + R.next() * 0.9; thud(R, o, t, R.range(110, 190), 60, 0.12, R.range(0.2, 0.6)); modal(R, o, t, [[exp(R, 260, 700), 0.06, 0.6], [exp(R, 900, 2600), 0.05, 0.5]], { hit: 0.004, g: R.range(0.2, 0.6) }); } puff(R, o, 0.1, 1.1, 300, 4000, 0.3, (t) => Math.sin(Math.PI * clamp(t / 1.1, 0, 1))); for (const t of [1.25, 1.4]) { thud(R, o, t, 130, 70, 0.14, 0.9); modal(R, o, t, [[210, 0.12, 0.8], [430, 0.09, 0.6], [1150, 0.05, 0.4]], { hit: 0.004, soft: 2600 }); } return finish(drive(o, 1.3), { out: 0.15 }); } },
  ball: { v: 4, db: -27, near: 60, make(R) { const o = buf(0.3); modal(R, o, 0, [[R.range(82, 92), 0.13, 1.4], [R.range(190, 215), 0.07, 0.7], [R.range(880, 980), 0.09, 0.5], [R.range(1500, 1700), 0.05, 0.25]], { hit: 0.004, soft: 3000 }); puff(R, o, 0, 0.02, 500, 4000, 0.4); return finish(o); } },
  hammer: { v: 4, db: -27, near: 110, make(R) { const o = buf(0.35); modal(R, o, 0, [[R.range(260, 310), 0.06, 1], [R.range(620, 760), 0.05, 0.8], [R.range(1700, 2300), 0.05, 0.6], [R.range(3900, 4700), 0.08, 0.5]], { hit: 0.002, g: 0.6 }); puff(R, o, 0, 0.03, 400, 6000, 0.6); thud(R, o, 0, 170, 90, 0.07, 0.6); return finish(o); } },
  chime: { v: 4, db: -34, near: 35, make(R) { const o = buf(3), S = [523, 587, 659, 784, 880, 1047]; let t = 0; const n = R.int(3, 6); for (let i = 0; i < n; i++) { const f = R.pick(S) * R.range(0.995, 1.005); modal(R, o, t, [[f, 1.6, 0.8], [f * 2.76, 0.9, 0.6], [f * 5.4, 0.4, 0.35]], { hit: 0.002, soft: 5000, g: R.range(0.4, 1) }); t += R.range(0.07, 0.5); } return finish(o, { out: 0.5 }); } },
  trainHorn: { v: 1, db: -30, near: 900, make(R) { const o = buf(7.5), mk = (t, d) => { for (const f of [311, 370, 440, 554, 622]) { const x = throat(R, d, (q) => f * (0.985 + 0.015 * Math.min(1, q * 5)), [[f * 1.5, 1, 1], [900, 1.5, 0.8], [1500, 2, 0.3]], 0.12, 0.012); env(x, (q) => Math.min(1, q / 0.12) * Math.min(1, (d - q) / 0.25)); add(o, x, t, 0.3); } }; mk(0, 1.6); mk(1.9, 1.5); mk(3.7, 0.5); mk(4.5, 2.4); filter(o, 'lp', 1500, 0.7); return finish(o, { in: 0.05, out: 0.4 }); } },
  splash: { v: 5, db: -29, near: 16, make(R) { const o = buf(0.4); puff(R, o, 0, 0.16, 700, 6500, 0.6); wet(R, o, 0.01, 0.3, (t) => 90 * Math.exp(-t * 8), 0.6); thud(R, o, 0, 110, 60, 0.06, 0.3); return finish(o); } },
  // Things driving into things
  panel: { v: 4, db: -21, near: 32, make(R) { const o = buf(0.42); thud(R, o, 0, R.range(150, 180), 72, 0.14, 1.2); modal(R, o, 0, [[R.range(150, 190), 0.1, 0.8], [R.range(290, 350), 0.08, 0.7], [R.range(510, 640), 0.07, 0.5], [R.range(980, 1250), 0.04, 0.35]], { hit: 0.004, soft: 2800 }); puff(R, o, 0, 0.05, 250, 3200, 0.7); return finish(drive(o, 1.4), { out: 0.06 }); } },      // a body against sheet metal
  crunch: { v: 5, db: -13, near: 60, make(R) {          // a fender folding: one big blow, then the sheet creases and lets go
    const o = buf(1.15); thud(R, o, 0, 125, 42, 0.3, 1.9); puff(R, o, 0, 0.09, 180, 5200, 2.1, ad(0.001, 0.09));
    for (let k = 0, t = 0; k < 9; k++) { const g = Math.exp(-k * 0.33) * R.range(0.6, 1); modal(R, o, t, [[exp(R, 190, 420), 0.09, 0.8], [exp(R, 480, 1100), 0.07, 0.8], [exp(R, 1300, 2900), 0.04, 0.5]], { hit: 0.003, g }); puff(R, o, t, R.range(0.03, 0.07), 500, R.range(3500, 7500), g * 0.9); t += R.range(0.018, 0.06); }
    const L = 0.32, c = slip(R, Math.round(L * SR), (t) => 190 - 260 * t, 0.5); env(c, (t) => Math.sin(Math.PI * t / L)); add(o, filter(c, 'bp', R.range(800, 1200), 2.5), 0.05, 1.2); dirt(R, o, 0.15, 0.95, (t) => 130 * Math.exp(-t * 4), 1400, 6000, 0.35); return finish(drive(o, 1.9), { out: 0.15 }); } },
  glass: { v: 4, db: -20, near: 50, make(R) { const o = buf(1.3); puff(R, o, 0, 0.04, 1800, 12000, 1.4); for (const [t0, r, g] of [[0, 900, 0.7], [0.22, 260, 0.45]]) grains(R, o, t0, t0 + 0.8, (t) => r * Math.exp(-(t - t0) * 6) + 8, (t) => { const f = exp(R, 2300, 9500), a = g * Math.pow(R.next(), 2); tick(o, t, f, R.range(0.01, 0.05), a, 1); tick(o, t, f * R.range(1.4, 1.75), R.range(0.006, 0.025), a * 0.6, 2); }); return finish(o, { out: 0.2 }); } },
  woodHit: { v: 5, db: -17, near: 45, make(R) { const o = buf(0.8); thud(R, o, 0, 135, 55, 0.2, 1.4); for (let k = 0, t = 0; k < 4; k++) { const g = [1, 0.5, 0.35, 0.2][k]; modal(R, o, t, [[R.range(120, 160), 0.09, 1], [R.range(260, 340), 0.07, 0.9], [R.range(560, 720), 0.045, 0.7], [R.range(1200, 1700), 0.022, 0.5]], { hit: 0.003, g }); puff(R, o, t, 0.035, 400, 5200, g); t += R.range(0.035, 0.11); } dirt(R, o, 0.05, 0.5, (t) => 90 * Math.exp(-t * 6), 900, 3800, 0.35); return finish(drive(o, 1.4), { out: 0.1 }); } },
  plastic: { v: 4, db: -20, near: 40, make(R) { const o = buf(0.7); for (const [t, g] of [[0, 1], [R.range(0.16, 0.24), 0.5], [R.range(0.33, 0.42), 0.28]]) { modal(R, o, t, [[R.range(105, 135), 0.1, 1.1], [R.range(230, 290), 0.08, 0.9], [R.range(470, 600), 0.05, 0.6], [R.range(1000, 1400), 0.025, 0.4]], { hit: 0.004, soft: 3200, g }); puff(R, o, t, 0.04, 300, 3600, 0.6 * g); } return finish(drive(o, 1.3), { out: 0.08 }); } },
  carAlarm: { v: 1, db: -27, near: 85, make(R) { const o = buf(8.6), d = 0.34, f = 430; for (let k = 0; k < 13; k++) { const x = throat(R, d, () => f, [[f * 2, 1.2, 1], [1300, 2, 1.1], [2700, 3, 0.6]], 0.1, 0.01), y = throat(R, d, () => f * 1.24, [[f * 2.5, 1.2, 1], [1500, 2, 0.8]], 0.1, 0.01); for (const q of [x, y]) { env(q, (t) => Math.min(1, t / 0.015) * Math.min(1, Math.max(0, d - t) / 0.05)); add(o, q, k * 0.64, 0.8); } } return finish(drive(o, 1.6), { out: 0.1 }); } },
  starter: { v: 2, db: -24, near: 40, make(R) { const o = buf(1.2), L = R.range(0.5, 0.7); for (let t = 0; t < L; t += 0.075 * R.range(0.94, 1.06)) { puff(R, o, t, 0.07, 250, 2600, 0.6, (q) => Math.sin(Math.PI * clamp(q / 0.07, 0, 1))); modal(R, o, t, [[R.range(540, 600), 0.05, 0.4], [R.range(1180, 1300), 0.04, 0.4]], { hit: 0.004 }); } for (let k = 0, t = L; k < 9; k++) { thud(R, o, t, 115, 62, 0.09, 0.9 - k * 0.07); t += 0.045 + k * 0.003; } return finish(drive(o, 1.3), { out: 0.2 }); } },
};
/** Bubbles in wet stuff: each one chirps up as it closes. */
function wet(R, out, t0, t1, rate, a) {
  grains(R, out, t0, t1, rate, (t) => { const f = exp(R, 320, 1500), d = R.range(0.018, 0.06), n = Math.round(d * SR), o = Math.round(t * SR), g = a * Math.pow(R.next(), 1.4), up = R.range(0.2, 0.9); let ph = 0; for (let i = 0; i < n && o + i < out.length; i++) { const k = i / n; ph += TAU * f * (1 + up * k * k) / SR; out[o + i] += Math.sin(ph) * Math.exp(-4.5 * k) * Math.min(1, i / 40) * g; } });
}
/** A strum: list of [time, strings, gap between strings]. */
function guitar(R, sec, chords) {
  const o = buf(sec); chords.forEach(([t, fs, gap], ci) => { const next = chords[ci + 1] ? chords[ci + 1][0] - t : 9; fs.forEach((f, i) => { const s = buf(Math.min(sec - t, Math.max(0.2, next + 0.3))); pluck(R, s, 0, f * R.range(0.9985, 1.0015), 2.4, 0.5, { bright: 0.62 }); env(s, (q) => (q > next ? Math.exp(-(q - next) * 28) : 1)); add(o, s, t + i * gap * R.range(0.85, 1.2), R.range(0.75, 1)); }); puff(R, o, t, 0.03, 900, 5200, 0.12); });
  const body = Float32Array.from(o); add(filter(o, 'lp', 5200), filter(body, 'bp', 190, 2.2), 0, 0.8); filter(o, 'pk', 400, 1, 3); return finish(drive(o, 1.2), { out: 0.6 });
}

// ── Beds that keep going ───────────────────────────────────────────────────
/** One lap of an engine. hz = cylinder firings a second; laps repeat with no seam. */
function engine(R, { hz, cyl = 4, sec = 2, lumpy = 0.12, pipeHz = [90, 210, 430], knock = 0.3, top = 2600, dirty = 2, hiss = 0.15 }) {
  const turns = Math.round(sec * hz / cyl), n = Math.round(turns * cyl / hz * SR), o = new Float32Array(n), who = Array.from({ length: cyl }, () => 1 + R.bell() * lumpy * 1.5);
  for (let k = 0; k < turns * cyl; k++) {
    const t = (k + R.bell() * lumpy * 0.22) / hz, g = who[k % cyl] * (1 + R.bell() * lumpy), d = Math.min(0.03, 0.9 / hz), p = noise(R, Math.round(d * SR));
    for (let i = 0; i < p.length; i++) { const u = i / p.length; p[i] = (Math.sin(Math.PI * Math.min(1, u * 2.4)) * 1.1 + p[i] * 0.35) * Math.exp(-3.2 * u); } addWrap(o, p, t, g);
    if (knock) { const c = buf(0.012); modal(R, c, 0, [[R.range(1300, 1700), 0.01, 1], [R.range(2700, 3500), 0.007, 0.8]], { hit: 0.002 }); addWrap(o, c, t + 0.002, knock * R.range(0.5, 1.2)); }
  }
  const two = new Float32Array(n * 2); two.set(o); two.set(o, n); const src = Float32Array.from(two), out = new Float32Array(n * 2);
  pipeHz.forEach((f, i) => add(out, filter(Float32Array.from(src), 'bp', f, 1.3 + i * 0.35), 0, [0.55, 1.15, 1.25, 1][i])); add(out, filter(filter(Float32Array.from(src), 'hp', 500), 'lp', top), 0, hiss + 0.3 * knock); filter(out, 'hp', 48);
  drive(gain(out, 0.9 / Math.max(...out.slice(n).map(Math.abs).reduce((a, v) => (v > a[0] ? [v] : a), [1e-6]))), dirty); return filter(out, 'lp', top * 2.2).slice(n);
}
const bed = (R, sec, kind, shape) => looped(sec, (n) => kind(R, n), (x) => { shape(x); return x; });
const softSeam = (x, s = 0.25) => { const n = x.length, m = Math.round(s * SR), o = x.slice(0, n - m); for (let i = 0; i < m; i++) { const u = i / m; o[i] = x[i] * Math.sin(u * Math.PI / 2) + x[n - m + i] * Math.cos(u * Math.PI / 2); } return o; };

// Each layer: how it is made, then its loudness and pitch from the dials
// { rate 0..1 revs, load 0..1 work, speed ft/s }.
export const LOOPS = {
  auger: { near: 45, layers: [
    { db: -22, make: (R) => engine(R, { hz: 74, cyl: 3, sec: 2.2, lumpy: 0.1, pipeHz: [84, 190, 390, 760], knock: 0.45, top: 2400, dirty: 2.4 }), g: (p) => 0.55 + 0.35 * p.rate + 0.3 * p.load, r: (p) => 0.62 + 0.5 * p.rate - 0.13 * p.load },
    { db: -30, make: (R) => bed(R, 2, noise, (x) => { const s = Float32Array.from(x); filter(x, 'bp', 610, 18); add(x, filter(Float32Array.from(s), 'bp', 925, 22), 0, 0.8); add(x, filter(s, 'bp', 1830, 16), 0, 0.5); }), g: (p) => 0.2 + 0.8 * p.load, r: (p) => 0.8 + 0.35 * p.rate - 0.12 * p.load },          // oil whining under pressure
    { db: -23, make: (R) => { const o = new Float32Array(Math.round(2.4 * SR)), w = wander(R, 14), p = pink(R, o.length); filter(p, 'lp', 1300); filter(p, 'hp', 110); env(p, (t) => 0.55 + 0.45 * w(t)); add(o, p); dirt(R, o, 0, 2.39, () => 260, 350, 3400, 0.42); for (let k = 0; k < 7; k++) thud(R, o, R.range(0, 2.2), 100, 55, 0.16, R.range(0.15, 0.4)); return softSeam(o); }, g: (p) => p.load * p.load, r: (p) => 0.85 + 0.25 * p.rate } ] }, // the cut itself
  ex: { near: 55, layers: [
    { db: -21, make: (R) => engine(R, { hz: 47, cyl: 3, sec: 2.4, lumpy: 0.16, pipeHz: [64, 150, 320, 660], knock: 0.6, top: 1900, dirty: 2.4 }), g: (p) => 0.55 + 0.35 * p.rate + 0.3 * p.load, r: (p) => 0.6 + 0.55 * p.rate - 0.1 * p.load },
    { db: -30, make: (R) => bed(R, 2, noise, (x) => { const s = Float32Array.from(x); filter(x, 'bp', 610, 18); add(x, filter(s, 'bp', 1320, 22), 0, 0.6); }), g: (p) => 0.1 + 0.9 * p.load, r: (p) => 0.85 + 0.3 * p.rate } ] },      // the slew and the stick
  loader: { near: 55, layers: [
    { db: -21, make: (R) => engine(R, { hz: 58, cyl: 4, sec: 2.4, lumpy: 0.12, pipeHz: [70, 160, 340, 700], knock: 0.5, top: 2100, dirty: 2.6 }), g: (p) => 0.55 + 0.35 * p.rate + 0.3 * p.load, r: (p) => 0.6 + 0.55 * p.rate - 0.1 * p.load },
    { db: -31, make: (R) => bed(R, 2, noise, (x) => { const s = Float32Array.from(x); filter(x, 'bp', 540, 16); add(x, filter(s, 'bp', 1120, 20), 0, 0.7); }), g: (p) => 0.15 + 0.85 * p.load, r: (p) => 0.8 + 0.3 * p.rate } ] },      // the pumps
  truck: { near: 40, layers: [
    { db: -24, make: (R) => engine(R, { hz: 48, cyl: 8, sec: 2.7, lumpy: 0.15, pipeHz: [66, 148, 310, 640], knock: 0.16, top: 1900, dirty: 2.2 }), g: (p) => 0.55 + 0.45 * p.load + 0.2 * p.rate, r: (p) => 0.8 + 1.15 * p.rate },
    { db: -27, make: (R) => bed(R, 2.5, pink, (x) => { filter(x, 'bp', 780, 0.6); }), g: (p) => clamp(p.speed / 40, 0, 1), r: (p) => 0.75 + p.speed / 90 } ] },
  car: { near: 34, layers: [
    { db: -28, make: (R) => engine(R, { hz: 52, cyl: 4, sec: 2.3, lumpy: 0.07, pipeHz: [84, 180, 360, 700], knock: 0.1, top: 1500, dirty: 1.5, hiss: 0.14 }), g: (p) => 0.45 + 0.4 * p.load + 0.2 * p.rate, r: (p) => 0.75 + 1.2 * p.rate },
    { db: -24, make: (R) => bed(R, 3.1, pink, (x) => { filter(x, 'hp', 260); filter(x, 'bp', 950, 0.5); filter(x, 'lp', 4200); }), g: (p) => Math.pow(clamp(p.speed / 34, 0, 1.2), 1.4), r: (p) => 0.72 + p.speed / 85 } ] },        // tires on the road
  diesel: { near: 55, layers: [
    { db: -21, make: (R) => engine(R, { hz: 36, cyl: 6, sec: 2.7, lumpy: 0.16, pipeHz: [58, 135, 310, 640], knock: 0.85, top: 2900, dirty: 2.2, hiss: 0.2 }), g: (p) => 0.6 + 0.4 * p.load + 0.15 * p.rate, r: (p) => 0.75 + 1.05 * p.rate },
    { db: -25, make: (R) => bed(R, 2.7, pink, (x) => { filter(x, 'bp', 620, 0.5); }), g: (p) => clamp(p.speed / 30, 0, 1), r: (p) => 0.75 + p.speed / 90 } ] },
  hydraulic: { near: 45, layers: [{ db: -25, make: (R) => bed(R, 2, noise, (x) => { const s = Float32Array.from(x); filter(x, 'bp', 480, 14); add(x, filter(Float32Array.from(s), 'bp', 960, 18), 0, 0.8); add(x, filter(s, 'bp', 2300, 2), 0, 0.12); }), g: (p) => p.load, r: (p) => 0.7 + 0.5 * p.rate }] },
  // the gas post pounder: a small two-stroke, and the hammer on the post, about eleven blows a second
  pounder: { near: 60, layers: [
    { db: -23, make: (R) => engine(R, { hz: 58, cyl: 1, sec: 2.2, lumpy: 0.17, pipeHz: [150, 340, 760, 1500], knock: 0.4, top: 3800, dirty: 2.8, hiss: 0.28 }), g: (p) => 0.4 + 0.5 * p.rate, r: (p) => 0.62 + 0.52 * p.rate },
    { db: -18, make: (R) => { const n = 24, o = new Float32Array(Math.round(n / 11 * SR)); for (let k = 0; k < n; k++) { const c = buf(0.3), g = R.range(0.8, 1); modal(R, c, 0, [[R.range(1700, 1950), 0.03, 0.6], [R.range(3300, 3800), 0.02, 0.5]], { hit: 0.0008, g }); pipe(R, c, 0.001, R.range(370, 400), 0.11, 0.45 * g, 4200); thud(R, c, 0.002, 120, 55, 0.07, 0.8 * g); addWrap(o, c, (k + R.bell() * 0.03 + 1) / 11 % (n / 11), 1); } return o; }, g: (p) => p.load, r: (p) => 0.86 + 0.14 * p.rate } ] },
  // the same on a wood post
  pounderWood: { near: 60, layers: [
    { db: -23, make: (R) => LOOPS.pounder.layers[0].make(R), g: (p) => 0.4 + 0.5 * p.rate, r: (p) => 0.62 + 0.52 * p.rate },
    { db: -18, make: (R) => { const n = 24, o = new Float32Array(Math.round(n / 11 * SR)); for (let k = 0; k < n; k++) { const c = buf(0.3), g = R.range(0.8, 1); knock(R, c, 0, g); puff(R, c, 0, 0.03, 350, 3200, 0.8 * g); thud(R, c, 0.002, 110, 50, 0.08, 0.9 * g); addWrap(o, c, (k + R.bell() * 0.03 + 1) / 11 % (n / 11), 1); } return o; }, g: (p) => p.load, r: (p) => 0.86 + 0.14 * p.rate } ] },
  mower: { near: 60, layers: [
    { db: -24, make: (R) => engine(R, { hz: 26, cyl: 1, sec: 2.6, lumpy: 0.14, pipeHz: [105, 240, 560, 1150], knock: 0.55, top: 3400, dirty: 2.6, hiss: 0.25 }), g: (p) => 0.75 + 0.25 * p.load, r: (p) => 0.9 + 0.35 * p.rate - 0.06 * p.load },
    { db: -27, make: (R) => bed(R, 2.2, noise, (x) => { filter(x, 'bp', 1150, 0.7); for (let i = 0; i < x.length; i++) x[i] *= 0.65 + 0.35 * Math.sin(TAU * Math.round(52 * 2.2) * (i % Math.round(2.2 * SR)) / Math.round(2.2 * SR)); }), g: (p) => 0.35 + 0.65 * p.load, r: (p) => 0.95 + 0.2 * p.rate } ] },                // blade
  wind: { near: 1e5, wide: true, layers: [
    { db: -33, make: (R) => { const o = pink(R, Math.round(11 * SR)), w = wander(R, 0.45); sweep(o, 'bp', (t) => 260 + 150 * w(t), 0.8); env(o, (t) => 0.6 + 0.4 * w(t)); return softSeam(o, 2); }, g: (p) => 0.2 + 0.9 * p.load, r: (p) => 0.9 + 0.3 * p.load },
    { db: -34, make: (R) => { const o = noise(R, Math.round(9 * SR)), w = wander(R, 0.7), q = wander(R, 9); filter(o, 'hp', 1700); filter(o, 'lp', 6800); env(o, (t) => Math.pow(0.55 + 0.45 * w(t), 2) * (0.75 + 0.25 * q(t))); return softSeam(o, 1.5); }, g: (p) => 0.12 + 0.95 * p.load, r: (p) => 0.95 + 0.1 * p.load } ] },                 // leaves
  farRoad: { near: 1e5, wide: true, layers: [
    { db: -36, make: (R) => { const o = brown(R, Math.round(13 * SR)), w = wander(R, 0.3); filter(o, 'hp', 70); filter(o, 'lp', 480); env(o, (t) => 0.75 + 0.25 * w(t)); return softSeam(o, 2); }, g: (p) => 0.4 + 0.6 * p.load, r: () => 1 },
    { db: -38, make: (R) => { const o = new Float32Array(Math.round(17 * SR)); for (let k = 0; k < 6; k++) { const d = R.range(3, 5), x = pink(R, Math.round(d * SR)); filter(x, 'bp', R.range(420, 800), 0.7); env(x, (t) => Math.pow(Math.sin(Math.PI * t / d), 2)); addWrap(o, x, R.range(0, 16), R.range(0.4, 1)); } return softSeam(o, 2); }, g: (p) => p.load, r: () => 1 } ] },     // the odd one going by, streets over
  crickets: { near: 1e5, wide: true, layers: [{ db: -37, make: (R) => { const o = new Float32Array(Math.round(7 * SR)); for (let c = 0; c < 7; c++) { const f = R.range(3900, 4900), gap = R.range(0.55, 0.95), g = Math.pow(R.next(), 1.5) * 0.8 + 0.1, n = Math.max(1, Math.round(7 / gap)); for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) { const x = buf(0.02), w = TAU * f * (1 + R.bell() * 0.004) / SR; for (let i = 0; i < x.length; i++) x[i] = (Math.sin(w * i) + 0.25 * Math.sin(2 * w * i)) * Math.sin(Math.PI * i / x.length); addWrap(o, x, (k + c * 0.13) * 7 / n + j * 0.031, g); } } const h = noise(R, o.length); filter(h, 'bp', 4400, 3); env(h, (t) => 0.5 + 0.1 * Math.sin(TAU * 2 * t)); add(o, h, 0, 0.07); return o; }, g: (p) => p.load, r: () => 1 }] },
  rain: { near: 1e5, wide: true, layers: [
    { db: -30, make: (R) => { const o = new Float32Array(Math.round(5 * SR)), n = noise(R, o.length); filter(n, 'hp', 1300); filter(n, 'lp', 8200); add(o, n, 0, 0.12); grains(R, o, 0, 4.98, () => 700, (t) => tick(o, t, exp(R, 1100, 7600), R.range(0.002, 0.008), 0.5 * Math.pow(R.next(), 3))); return softSeam(o, 0.6); }, g: (p) => p.load, r: () => 1 },
    { db: -33, make: (R) => { const o = new Float32Array(Math.round(7 * SR)); wet(R, o, 0, 6.9, () => 16, 0.7); const n = pink(R, o.length); filter(n, 'bp', 500, 0.6); add(o, n, 0, 0.1); return softSeam(o, 0.6); }, g: (p) => 0.9 * p.load, r: () => 1 } ] },            // drips and the eavestrough
  concrete: { near: 25, layers: [{ db: -22, make: (R) => { const o = new Float32Array(Math.round(3 * SR)), w = wander(R, 7), p = pink(R, o.length); sweep(p, 'lp', (t) => 850 + 450 * w(t), 0.8); filter(p, 'hp', 120); add(o, p, 0, 1.2); wet(R, o, 0, 2.9, () => 34, 0.5); dirt(R, o, 0, 2.9, () => 260, 700, 3600, 0.28); return softSeam(o, 0.4); }, g: (p) => p.load, r: (p) => 0.9 + 0.2 * p.rate }] },
  // the concrete truck: wet concrete sliding down a steel chute, stones in it, and falling off the end
  chute: { near: 45, layers: [
    { db: -20, make: (R) => LOOPS.concrete.layers[0].make(R), g: (p) => p.load, r: () => 0.92 },
    { db: -26, make: (R) => { const o = new Float32Array(Math.round(3.2 * SR)); grains(R, o, 0, 3.1, () => 95, (t) => modal(R, o, t, [[exp(R, 420, 760), 0.05, 0.8], [exp(R, 1200, 2100), 0.035, 0.7], [exp(R, 2600, 4400), 0.02, 0.4]], { hit: 0.002, g: 0.5 * Math.pow(R.next(), 2) })); const p = pink(R, o.length); filter(p, 'bp', 900, 0.8); add(o, p, 0, 0.25); return softSeam(o, 0.4); }, g: (p) => p.load, r: () => 1 } ] },
  // the auger on a skid steer or an excavator: its drive, and the bit in the ground. The engine is its own sound
  bit: { near: 45, layers: [
    { db: -22, make: (R) => LOOPS.auger.layers[2].make(R), g: (p) => 0.35 + 0.65 * p.load, r: (p) => 0.7 + 0.3 * p.rate },
    { db: -29, make: (R) => bed(R, 2, noise, (x) => { const s = Float32Array.from(x); filter(x, 'bp', 430, 9); add(x, filter(s, 'bp', 1050, 12), 0, 0.7); }), g: (p) => 0.4 + 0.6 * p.load, r: (p) => 0.75 + 0.4 * p.rate - 0.15 * p.load } ] },
  unroll: { near: 26, layers: [{ db: -24, make: (R) => { const o = new Float32Array(Math.round(2.6 * SR)); links(R, o, 0, 2.55, (t) => 420 + 300 * Math.sin(t * 9.6), 0.4); const p = pink(R, o.length); filter(p, 'lp', 420); filter(p, 'hp', 90); add(o, p, 0, 0.6); return softSeam(o, 0.3); }, g: (p) => p.load, r: (p) => 0.8 + 0.4 * p.rate }] },
  bike: { near: 14, layers: [{ db: -34, make: (R) => { const o = new Float32Array(Math.round(2 * SR)); for (let k = 0; k < 24; k++) { const c = buf(0.02); modal(R, c, 0, [[R.range(2300, 2900), 0.012, 1], [R.range(4300, 5200), 0.008, 0.8]], { hit: 0.0012 }); addWrap(o, c, k / 12, R.range(0.7, 1)); } const n = pink(R, o.length); filter(n, 'bp', 1300, 0.7); return add(o, n, 0, 0.12); }, g: (p) => p.load, r: (p) => 0.4 + p.speed / 18 }] },
};

/** Make one take. Returns samples ready to play. */
export function makeHit(R, name, opts) { const h = HITS[name]; return level(h.make(R, opts), h.db); }
export function makeLayer(R, name, i) { const L = LOOPS[name].layers[i]; return level(Float32Array.from(L.make(R)), L.db, 0.85); }

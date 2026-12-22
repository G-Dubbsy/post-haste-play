// sound/dsp.js — the workbench the sounds are made on. Plain arrays of samples and
// maths, no browser, so every sound can be made and measured from the command line.
export const SR = 44100;
const TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;

export const buf = (sec) => new Float32Array(Math.max(1, Math.round(sec * SR)));

/** One two-pole filter, run over a whole array. types: lp hp bp pk */
export function filter(x, type, f, q = 0.707, gainDb = 0) {
  const w = TAU * clamp(f, 10, SR * 0.47) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, gainDb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
  return x;
}
/** Filter whose cutoff moves: f(t) in Hz. mode lp bp hp */
export function sweep(x, mode, f, q = 1) {
  let lo = 0, bd = 0; const k = 1 / q;
  for (let i = 0; i < x.length; i++) {
    const g = Math.tan(Math.PI * clamp(f(i / SR), 15, SR * 0.45) / SR), a = 1 / (1 + g * (g + k));
    const hi = (x[i] - (k + g) * bd - lo) * a, b2 = bd + g * hi, l2 = lo + g * b2;
    bd = b2 + g * hi; lo = l2 + g * b2;
    x[i] = mode === 'lp' ? l2 : mode === 'bp' ? b2 * k : hi;
  }
  return x;
}

export const noise = (R, n) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = R.next() * 2 - 1; return o; };
export function pink(R, n) {
  const o = new Float32Array(n); let a = 0, b = 0, c = 0;
  for (let i = 0; i < n; i++) { const w = R.next() * 2 - 1; a = 0.99765 * a + w * 0.099; b = 0.963 * b + w * 0.2965; c = 0.57 * c + w * 1.0527; o[i] = (a + b + c + w * 0.1848) * 0.22; }
  return o;
}
export function brown(R, n) { const o = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { a = a * 0.996 + (R.next() * 2 - 1) * 0.06; o[i] = a * 1.6; } return o; }

export const env = (x, f) => { for (let i = 0; i < x.length; i++) x[i] *= f(i / SR); return x; };
/** Attack then fade. t60 = time to fall away to nothing. */
export const ad = (a, t60) => (t) => (t < a ? t / a : Math.exp(-6.9 * (t - a) / t60));
export const gain = (x, g) => { for (let i = 0; i < x.length; i++) x[i] *= g; return x; };
/** Lay b into a, starting at t seconds. Anything past the end is dropped. */
export function add(a, b, t = 0, g = 1) { const o = Math.round(t * SR); for (let i = Math.max(0, -o); i < b.length && o + i < a.length; i++) a[o + i] += b[i] * g; return a; }
export const drive = (x, k) => { const n = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / n; return x; };

/** Struck object: each mode is [Hz, seconds to die, loudness], rung by a short burst of noise. */
export function modal(R, out, t0, modes, { hit = 0.002, soft = 0, g = 1 } = {}) {
  const n0 = Math.round(t0 * SR), hn = Math.max(2, Math.round(hit * SR)), ex = new Float32Array(hn);
  for (let i = 0; i < hn; i++) ex[i] = (R.next() * 2 - 1) * Math.pow(1 - i / hn, 2) + (i === 0 ? 1.5 : 0);
  if (soft) filter(ex, 'lp', soft);
  for (const [f, d, a] of modes) {
    if (f > SR * 0.45) continue;
    const r = Math.exp(-6.9 / (d * SR)), w = TAU * f / SR, a1 = 2 * r * Math.cos(w), a2 = -r * r, b = Math.sin(w) * a * g;
    let y1 = 0, y2 = 0; const end = Math.min(out.length - n0, Math.round(d * SR * 1.25));
    for (let i = 0; i < end; i++) { const y = (i < hn ? ex[i] * b : 0) + a1 * y1 + a2 * y2; y2 = y1; y1 = y; if (n0 + i >= 0) out[n0 + i] += y; }
  }
  return out;
}

/** A scatter of tiny hits: dirt, gravel, links of mesh. rate(t) hits a second. */
export function grains(R, out, t0, t1, rate, make) {
  let t = t0;
  while (t < t1) { const r = Math.max(0.5, rate(t - t0)); t += -Math.log(1 - R.next() * 0.9999) / r; if (t < t1) make(t); }
  return out;
}
/** One small hit, cheap: a decaying wobble at f with a noisy front. */
export function tick(out, t, f, d, a, ph = 0) {
  const n0 = Math.round(t * SR), n = Math.min(Math.round(d * SR), out.length - n0), w = TAU * f / SR, k = 5 / (d * SR);
  for (let i = 0; i < n; i++) if (n0 + i >= 0) out[n0 + i] += Math.sin(ph + w * i) * Math.exp(-k * i) * a * Math.min(1, i / 12);
}

/** Plucked wire. stiff > 0 makes the high notes arrive first, the way long steel wire does. */
export function pluck(R, out, t0, f, d, a, { bright = 0.5, stiff = 0 } = {}) {
  const N = Math.max(2, Math.floor(SR / f)), L = new Float32Array(N), n0 = Math.round(t0 * SR);
  for (let i = 0; i < N; i++) L[i] = R.next() * 2 - 1;
  let lp = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) { lp += (L[i] - lp) * (0.15 + bright * 0.85); L[i] = lp; }
  const keep = Math.pow(0.001, 1 / (d * f)), S = stiff ? 6 : 0, zs = new Float32Array(S), zo = new Float32Array(S);
  let p = 0, last = 0; const n = Math.min(out.length - n0, Math.round(d * 1.1 * SR));
  for (let i = 0; i < n; i++) {
    let v = L[p]; const y = v; v = keep * (v * (0.5 + bright * 0.48) + last * (0.5 - bright * 0.48)); last = y;
    for (let k = 0; k < S; k++) { const o = -stiff * v + zs[k] + stiff * zo[k]; zs[k] = v; zo[k] = o; v = o; }
    L[p] = v; p = (p + 1) % N; if (n0 + i >= 0) out[n0 + i] += y * a;
  }
  return out;
}

/** Wandering value, -1..1, changing about `rate` times a second. */
export function wander(R, rate) { let a = R.next() * 2 - 1, b = R.next() * 2 - 1, k = 0; return (t) => { const x = t * rate, i = Math.floor(x); while (k < i) { a = b; b = R.next() * 2 - 1; k++; } const f = x - i; return lerp(a, b, f * f * (3 - 2 * f)); }; }

/** Something squeaking or groaning: stick, slip, stick, slip. f(t) slips a second. */
export function slip(R, n, f, rough = 0.15) {
  const o = new Float32Array(n); let ph = 0, j = 1;
  for (let i = 0; i < n; i++) { ph += f(i / SR) * j / SR; if (ph >= 1) { ph -= 1; j = 1 + (R.next() - 0.5) * 2 * rough; o[i] = 1; } else o[i] = -0.02 - 0.06 * ph; }
  return o;
}

/** Finish: no rumble you can't hear, soft ends, set to a peak. */
export function finish(x, { peak = 0.8, hp = 30, in: fi = 0.0008, out = 0.02 } = {}) {
  filter(x, 'hp', hp);
  let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v));
  const g = peak / m, a = Math.max(1, Math.round(fi * SR)), b = Math.max(1, Math.round(out * SR)), n = x.length;
  for (let i = 0; i < n; i++) x[i] *= g * Math.min(1, i / a) * Math.min(1, (n - 1 - i) / b);
  return x;
}
/** Loudest tenth of a second, as the ear weighs it (A-weighting, roughly), in dB. */
export function loudness(x, win = 0.1) {
  const y = Float32Array.from(x); filter(y, 'hp', 350, 0.6); filter(y, 'lp', 9000, 0.6);
  const n = Math.min(y.length, Math.round(win * SR)); let s = 0, m = 0;
  for (let i = 0; i < y.length; i++) { s += y[i] * y[i]; if (i >= n) s -= y[i - n] * y[i - n]; m = Math.max(m, s); }
  return 10 * Math.log10(m / n + 1e-12);
}
/** Set to a loudness, but never past `cap` at the peak. */
export function level(x, db, cap = 0.9) {
  const g = Math.pow(10, (db - loudness(x)) / 20); let m = 0; for (const v of x) m = Math.max(m, Math.abs(v));
  return gain(x, Math.min(g, cap / (m || 1)));
}

/** Make a loop with no seam: build twice round from material that repeats, keep the second lap.
 *  make(n) returns the raw, repeating lap; shape(x) may filter the two laps as one. */
export function looped(sec, make, shape = (x) => x) {
  const n = Math.round(sec * SR), a = make(n), two = new Float32Array(n * 2);
  two.set(a, 0); two.set(a, n);
  return (shape(two) || two).slice(n);
}
/** Like add, but anything past the end comes back in at the start. For loops. */
export function addWrap(a, b, t, g = 1) { const n = a.length; let o = Math.round(t * SR) % n; if (o < 0) o += n; for (let i = 0; i < b.length; i++) a[(o + i) % n] += b[i] * g; return a; }

/** Strength of each frequency: average over the sound, up to SR/2. */
export function spectrum(x, N = 4096) {
  const out = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N); let c = 0;
  for (let o = 0; o === 0 || o + N <= x.length; o += N / 2) {
    for (let i = 0; i < N; i++) { re[i] = (x[o + i] || 0) * (0.5 - 0.5 * Math.cos(TAU * i / N)); im[i] = 0; }
    fft(re, im); for (let k = 0; k < N / 2; k++) out[k] += re[k] * re[k] + im[k] * im[k]; c++;
  }
  return out.map((v) => v / c);
}
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let L = 2; L <= n; L <<= 1) { const w = -TAU / L; for (let i = 0; i < n; i += L) for (let k = 0; k < L / 2; k++) { const c = Math.cos(w * k), s = Math.sin(w * k), a = i + k, b = a + L / 2, r = re[b] * c - im[b] * s, q = re[b] * s + im[b] * c; re[b] = re[a] - r; im[b] = im[a] - q; re[a] += r; im[a] += q; } }
}

// sound/real.js — recorded sounds (Kenney, CC0, in ./samples/) laid over the code-made ones.
// Steps on concrete and road have no recording: the one there was crunched like a puddle.
// If a file is missing or the browser can't play .ogg, the code-made sound plays alone.
import { SR } from './dsp.js';

const five = (n) => [0, 1, 2, 3, 4].map((i) => `${n}_00${i}`);
/** keep = how much of the code-made sound stays. Each layer: files, g = its peak next to the code-made one, at = seconds in. */
export const REAL = {
  stepGrass: { keep: 0.35, layers: [{ f: five('footstep_grass'), g: 1 }] }, stepDirt: { keep: 0.7, layers: [{ f: five('footstep_grass'), g: 0.6 }] }, stepWood: { keep: 0.3, layers: [{ f: five('footstep_wood'), g: 1 }] },
  rock: { keep: 0.9, layers: [{ f: five('impactMining'), g: 0.8 }] }, root: { keep: 0.6, layers: [{ f: five('impactWood_heavy'), g: 0.9 }, { f: ['creak1', 'creak2', 'creak3'], g: 0.4, at: 0.05 }] },
  postDrop: { keep: 0.55, layers: [{ f: five('impactSoft_heavy'), g: 0.9 }, { f: five('impactMetal_heavy'), g: 0.6, at: 0.012 }] }, postSet: { keep: 0.6, layers: [{ f: five('impactSoft_medium'), g: 0.9 }] },
  railStep: { keep: 0.6, layers: [{ f: five('impactMetal_light'), g: 0.8 }] }, railJoin: { keep: 0.6, layers: [{ f: five('impactPlate_heavy'), g: 0.7 }, { f: five('impactBell_heavy'), g: 0.3, at: 0.01 }] },
  meshStep: { keep: 1, layers: [{ f: five('impactTin_medium'), g: 0.2 }] }, meshSnap: { keep: 1, layers: [{ f: five('impactPlate_heavy'), g: 0.6 }, { f: five('impactBell_heavy'), g: 0.35, at: 0.015 }] },
  tie: { keep: 0.5, layers: [{ f: ['metalClick', 'metalLatch'], g: 0.8 }] }, money: { keep: 0.6, layers: [{ f: ['handleCoins', 'handleCoins2'], g: 0.8 }] },
  passDone: { keep: 0, layers: [{ f: ['jingles_HIT07', 'jingles_HIT13'], g: 1 }] }, fenceDone: { keep: 0, layers: [{ f: ['jingles_STEEL07', 'jingles_STEEL02'], g: 1 }] },
  carDoor: { keep: 0.8, layers: [{ f: ['doorClose_1', 'doorClose_2', 'doorClose_3'], g: 0.4 }] }, screenDoor: { keep: 0.8, layers: [{ f: ['doorClose_2', 'doorClose_3'], g: 0.35, at: 0.02 }] },
};
export const FILES = [...new Set(Object.values(REAL).flatMap((r) => r.layers.flatMap((l) => l.f)))];
const peak = (a) => { let p = 0; for (const v of a) p = Math.max(p, Math.abs(v)); return p; };
/** Loudest 50 ms. Keeps a layered sound as loud as the one it replaces. */
export const loud = (a) => { const w = Math.min(a.length, Math.round(0.05 * SR)); let s = 0, m = 0; for (let i = 0; i < a.length; i++) { s += a[i] * a[i]; if (i >= w) s -= a[i - w] * a[i - w]; if (i >= w - 1) m = Math.max(m, s); } return Math.sqrt(Math.max(0, m) / w); };

/** Fetch and decode what we can, a few at a time. Calls back with a Map of name -> mono samples, peak 1, silence trimmed. */
export async function loadReal(ctx) {
  const got = new Map(), list = [...FILES]; let fails = 0;
  const one = async () => { while (list.length && fails < 4) { const f = list.shift(); try { const r = await fetch(new URL(`./samples/${f}.ogg`, import.meta.url)); if (!r.ok) throw new Error(r.status); const b = await ctx.decodeAudioData(await r.arrayBuffer()), n = b.length, a = new Float32Array(n); for (let c = 0; c < b.numberOfChannels; c++) { const x = b.getChannelData(c); for (let i = 0; i < n; i++) a[i] += x[i] / b.numberOfChannels; } const p = peak(a); if (p < 0.001) continue; let s = 0; while (s < n && Math.abs(a[s]) < p * 0.02) s++; const o = a.slice(Math.max(0, s - 40)); for (let i = 0; i < o.length; i++) o[i] /= p; for (let i = 0; i < 40; i++) o[i] *= i / 40; for (let i = 0, k = Math.min(400, o.length); i < k; i++) o[o.length - 1 - i] *= i / k; got.set(f, o); } catch { fails++; } } };
  await Promise.all([one(), one(), one(), one()]); return got;
}
/** Lay the recorded parts over a code-made take. Same loudness as before. */
export function layer(R, name, a, got) {
  const D = REAL[name]; if (!D || !got) return a; const parts = D.layers.map((l) => { const f = l.f.filter((n) => got.has(n)); return f.length ? { ...l, s: got.get(R.pick(f)) } : null; }).filter(Boolean); if (!parts.length || (D.keep === 0 && parts.length < D.layers.length)) return a;
  const p = peak(a), want = loud(a), n = Math.max(a.length * (D.keep > 0 ? 1 : 0), ...parts.map((l) => l.s.length + Math.round((l.at || 0) * SR))), o = new Float32Array(n); if (D.keep > 0) for (let i = 0; i < a.length; i++) o[i] = a[i] * D.keep;
  for (const l of parts) { const at = Math.round((l.at || 0) * SR), g = l.g * p; for (let i = 0; i < l.s.length; i++) o[at + i] += l.s[i] * g; } const k = Math.min(want / (loud(o) || 1), 0.98 / (peak(o) || 1)); for (let i = 0; i < n; i++) o[i] *= k; return o;
}

// src/game/rng.js — seeded randomness. The job number is the seed, so the same
// job always builds the same site (handy for "replay this one").

export function makeRng(seed) {
  let s = (Number(seed) >>> 0) || 1;
  const next = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const R = {
    next,
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => Math.floor(a + (b - a + 1) * next()),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    // Roughly bell-shaped, -1..1 (sum of three uniforms).
    bell: () => (next() + next() + next()) / 1.5 - 1,
    shuffle: (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; },
  };
  return R;
}

/** A number for a new job — unrelated to anything, just different each time. */
export const newSeed = () => (Math.random() * 1e9) >>> 0;

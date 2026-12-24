// fence/ground.js — what is under the grass, foot by foot, and what shows on top of it.
// The soil is dealt in patches along the line, so next-door holes rarely dig the same.
// Plain data, no three.js.
import { makeRng } from '../shared/rng.js';

export const SOILS = {
  // hard: how slow it digs. grab: how fast the bit loads up. wander: how much it pushes the bit about. hand: how slow it is by hand. word: what he is told at the paint mark.
  loam: { name: 'loam', hard: 1.0, grab: 0.28, wander: 0.8, dirt: '#6b4a2c', clue: null, hand: 1, word: '' },
  clay: { name: 'clay', hard: 1.2, grab: 0.95, wander: 0.7, dirt: '#8a5f3c', clue: 'clay', hand: 2.1, word: 'clay' },
  sand: { name: 'sand', hard: 0.72, grab: 0.05, wander: 1.5, dirt: '#c9a66c', clue: 'pale', hand: 0.8, word: 'sand' },
  rock: { name: 'rock', hard: 1.1, grab: 0.45, wander: 1.0, dirt: '#7c7264', clue: 'stones', hand: 1.3, word: 'rock' },
  root: { name: 'roots', hard: 1.0, grab: 0.4, wander: 0.8, dirt: '#5d3f25', clue: 'roots', hand: 1.2, word: 'roots' },
  wet: { name: 'wet', hard: 0.8, grab: 0.2, wander: 1.2, dirt: '#4a3524', clue: 'lush', hand: 0.9, word: 'soft and wet' },
  fill: { name: 'fill', hard: 1.1, grab: 0.4, wander: 0.9, dirt: '#6f5a44', clue: 'bare', hand: 1.2, word: 'old fill' },
};
/** What the ground of a whole Project is like. deck: what its patches are dealt from. say: what the call on the board tells him. odds: how often a Career address has it (roots go by the trees that stand there, fill by a shop's lot). */
export const LOTS = {
  easy: { deck: ['loam', 'loam', 'sand', 'loam', 'loam', 'clay'], odds: 40, say: 'Easy ground' },
  clay: { deck: ['clay', 'clay', 'loam', 'clay', 'sand', 'clay'], odds: 20, say: 'Heavy clay: slow by hand, fine with a machine' },
  rock: { deck: ['rock', 'loam', 'rock', 'clay', 'rock', 'fill', 'loam'], odds: 15, say: 'Rock: bring a machine, it takes time' },
  wet: { deck: ['wet', 'loam', 'wet', 'wet', 'clay', 'loam'], odds: 15, say: 'Low and wet: a heavy machine can bog down' },
  mixed: { deck: ['clay', 'sand', 'rock', 'wet', 'fill', 'clay', 'root', 'loam'], odds: 10, say: 'A bit of everything in the ground' },
  roots: { deck: ['loam', 'root', 'sand', 'loam', 'root', 'clay'], odds: 0, say: 'Big trees: roots grab the bit' },
  fill: { deck: ['fill', 'loam', 'fill', 'rock', 'fill', 'clay'], odds: 0, say: 'Old fill: bricks and rubble in it' },
};
export const soilWords = (k) => LOTS[k]?.say || '';
/** Which of them an address has: always the same one. J: the Project there. trees: the town's. */
export function lotSoil(seed, lot, J, trees = []) {
  const P = J.points, R = makeRng((Math.imul(seed | 0, 2654435761) ^ [...`ground/${lot.key}`].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261)) >>> 0 || 1); let n = 0, in_ = 0; R.next();
  const T = trees.filter((t) => Math.hypot(t.x - J.inside[0], t.z - J.inside[1]) < 120); for (let i = 1; i < P.length; i++) { const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); for (let s = 0; s < L; s += 4) { const x = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * s / L, z = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * s / L; n++; if (T.some((t) => Math.hypot(t.x - x, t.z - z) < 14 * t.s)) in_++; } }
  const dice = R.next(); if (n && in_ / n > 0.22) return 'roots'; if ((lot.shop || lot.works) && dice < 0.5) return 'fill'; const all = Object.entries(LOTS), sum = all.reduce((a, [, l]) => a + l.odds, 0); let k = R.next() * sum; for (const [name, l] of all) if ((k -= l.odds) < 0) return name; return 'easy';
}
const hash2 = (seed, x, z) => ((Math.imul(Math.round(x * 4) | 0, 374761393) ^ Math.imul(Math.round(z * 4) | 0, 668265263) ^ Math.imul(seed | 0, 2246822519)) >>> 0) || 1;

/**
 * makeGround({ seed, along: [[x, z], ...], trees: [{ x, z }], from })
 *   kind: what the whole lot is like (LOTS). Without it a bit of everything, as before there were kinds
 *   low: [[x, z, r], ...] where the rain water runs to on a hill (gen/slopelot.js lowOf): soft and wet there, whatever else the lot is
 *   from: [x, z] a Project that was carried this far as it is (the farmer's field, gen/areas.js): the soil goes with it
 *   at(x, z)   -> { soil, ...SOILS[soil], bands }  bands = trouble at a depth: { kind, d0, d1, dir }
 *   turn(kind) deals it again as another kind of lot, before anybody has dug: true when it changed
 *   clues      -> [{ kind, x, z, r, rot }] for the view to draw on the grass
 */
export function makeGround({ seed = 1, along = [], trees = [], base = 'loam', from = [0, 0], kind = '', low = [] } = {}) {
  const patches = [], clues = [];
  function dealAll(kind) {
  const R = makeRng(seed), deck = (LOTS[kind] || LOTS.mixed).deck; let hand = []; patches.length = clues.length = 0;
  const deal = () => { if (!hand.length) hand = R.shuffle([...deck]); return hand.pop(); };
  for (let i = 1; i < along.length; i++) {
    const [ax, az] = along[i - 1], [bx, bz] = along[i], L = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L;
    for (let s = R.range(-2, 3); s < L + 4;) {
      const w = R.range(8, 17), soil = deal(), off = R.range(-1.2, 1.2), c = s + w / 2;
      patches.push({ soil, x: ax + ux * c - uz * off, z: az + uz * c + ux * off, r: w * 0.62, ux, uz });
      s += w;
    }
  }
  for (const t of trees) patches.push({ soil: 'root', x: t.x, z: t.z, r: t.r || 11, ux: 1, uz: 0, tree: true });
  // the low spots of a wet lot: bigger, in the yard beside the line, where the machine drives
  if (kind === 'wet' && along.length > 1) { const Q = makeRng((seed ^ 0x51ed2705) >>> 0 || 1), mx = along.reduce((a, p) => a + p[0], 0) / along.length, mz = along.reduce((a, p) => a + p[1], 0) / along.length; for (let n = 3; n--;) { const i = Q.int(1, along.length - 1), k = Q.range(0.2, 0.8), x = along[i - 1][0] + (along[i][0] - along[i - 1][0]) * k, z = along[i - 1][1] + (along[i][1] - along[i - 1][1]) * k, l = Math.hypot(mx - x, mz - z) || 1, d = Math.min(l, Q.range(7, 16)); patches.push({ soil: 'wet', x: x + (mx - x) / l * d, z: z + (mz - z) / l * d, r: Q.range(8, 12), ux: 1, uz: 0, low: true }); } }
  for (const [x, z, r] of low) patches.unshift({ soil: 'wet', x, z, r, ux: 1, uz: 0, low: true });
  for (const p of patches) {
    const kind = SOILS[p.soil].clue; if (!kind) continue;
    if (kind === 'stones') for (let n = 16; n--;) { const a = R.range(0, 6.28), d = Math.sqrt(R.next()) * p.r * 0.9; clues.push({ kind, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: R.range(0.1, 0.42), rot: R.range(0, 6.28) }); }
    else if (kind === 'roots') for (let n = 5; n--;) { const a = R.range(0, 6.28), d = R.range(0.2, 0.75) * p.r; clues.push({ kind, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: R.range(1.6, 3.4), rot: p.tree ? -a : R.range(0, 6.28) }); }
    else for (let n = kind === 'lush' ? 4 : 5; n--;) { const a = R.range(0, 6.28), d = R.next() * p.r * 0.5; clues.push({ kind, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: p.r * R.range(0.32, 0.6), rot: R.range(0, 6.28) }); }
  }
  for (const p of patches) if (p.soil === 'wet' && (kind || p.low)) for (let n = p.low ? 3 : 1; n--;) { const a = R.range(0, 6.28), d = R.next() * p.r * 0.55; clues.push({ kind: 'puddle', x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: p.r * R.range(0.16, 0.3), rot: R.range(0, 6.28) }); }
  }
  dealAll(kind);

  const soilAt = (x, z) => {
    let best = null, bd = 1;
    for (const p of patches) { const d = Math.hypot(x - p.x, z - p.z) / p.r * (p.tree ? 0.8 : 1); if (d < bd) { bd = d; best = p.soil; } }
    return best || base;
  };
  const at = (x, z) => {
    const soil = soilAt(x, z), r = makeRng(hash2(seed, x - from[0], z - from[1])), bands = [];
    const side = () => (r.chance(0.5) ? 1 : -1);
    if (soil === 'rock') { const d = r.range(0.7, 1.6); bands.push({ kind: 'rock', d0: d, d1: d + r.range(0.35, 0.8), dir: side() }); if (r.chance(0.4)) bands.push({ kind: 'rock', d0: d + 1.2, d1: d + 1.5, dir: side() }); }
    if (soil === 'root') { let d = r.range(0.35, 0.7); for (let n = r.int(2, 3); n--; d += r.range(0.5, 0.8)) bands.push({ kind: 'root', d0: d, d1: d + 0.28, dir: side() }); }
    if (soil === 'fill') { let d = r.range(0.3, 0.8); for (let n = r.int(2, 4); n--; d += r.range(0.4, 0.8)) bands.push({ kind: 'brick', d0: d, d1: d + 0.14, dir: side() }); }
    if (soil === 'wet') bands.push({ kind: 'water', d0: r.range(1, 1.8), d1: 9, dir: side() });
    if (soil === 'clay' && r.chance(0.4)) { const d = r.range(1.2, 2.2); bands.push({ kind: 'stiff', d0: d, d1: d + 0.7, dir: side() }); }
    return { soil, ...SOILS[soil], bands, tilt: r.range(0.6, 1.6) * side() };
  };
  return { seed, patches, clues, at, soilAt, get kind() { return kind; }, turn(k) { if (k === kind) return false; kind = k; dealAll(k); return true; } };
}

// fence/ground.js — what is under the grass, foot by foot, and what shows on top of it.
// The soil is dealt in patches along the line, so next-door holes rarely dig the same.
// Plain data, no three.js.
import { makeRng } from '../shared/rng.js';

export const SOILS = {
  // hard: how slow it digs. grab: how fast the bit loads up. wander: how much it pushes the bit about.
  loam: { name: 'loam', hard: 1.0, grab: 0.28, wander: 0.8, dirt: '#6b4a2c', clue: null },
  clay: { name: 'clay', hard: 1.2, grab: 0.95, wander: 0.7, dirt: '#8a5f3c', clue: null },
  sand: { name: 'sand', hard: 0.72, grab: 0.05, wander: 1.5, dirt: '#c9a66c', clue: 'pale' },
  rock: { name: 'rock', hard: 1.1, grab: 0.45, wander: 1.0, dirt: '#7c7264', clue: 'stones' },
  root: { name: 'roots', hard: 1.0, grab: 0.4, wander: 0.8, dirt: '#5d3f25', clue: 'roots' },
  wet: { name: 'wet', hard: 0.8, grab: 0.2, wander: 1.2, dirt: '#4a3524', clue: 'lush' },
  fill: { name: 'fill', hard: 1.1, grab: 0.4, wander: 0.9, dirt: '#6f5a44', clue: 'bare' },
};
const hash2 = (seed, x, z) => ((Math.imul(Math.round(x * 4) | 0, 374761393) ^ Math.imul(Math.round(z * 4) | 0, 668265263) ^ Math.imul(seed | 0, 2246822519)) >>> 0) || 1;

/**
 * makeGround({ seed, along: [[x, z], ...], trees: [{ x, z }], from })
 *   from: [x, z] a Project that was carried this far as it is (the farmer's field, gen/areas.js): the soil goes with it
 *   at(x, z)   -> { soil, ...SOILS[soil], bands }  bands = trouble at a depth: { kind, d0, d1, dir }
 *   clues      -> [{ kind, x, z, r, rot }] for the view to draw on the grass
 */
export function makeGround({ seed = 1, along = [], trees = [], base = 'loam', from = [0, 0] } = {}) {
  const R = makeRng(seed), patches = [], clues = [];
  let hand = [];
  const deal = () => { if (!hand.length) hand = R.shuffle(['clay', 'sand', 'rock', 'wet', 'fill', 'clay', 'root', 'loam']); return hand.pop(); };
  for (let i = 1; i < along.length; i++) {
    const [ax, az] = along[i - 1], [bx, bz] = along[i], L = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L;
    for (let s = R.range(-2, 3); s < L + 4;) {
      const w = R.range(8, 17), soil = deal(), off = R.range(-1.2, 1.2), c = s + w / 2;
      patches.push({ soil, x: ax + ux * c - uz * off, z: az + uz * c + ux * off, r: w * 0.62, ux, uz });
      s += w;
    }
  }
  for (const t of trees) patches.push({ soil: 'root', x: t.x, z: t.z, r: t.r || 11, ux: 1, uz: 0, tree: true });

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

  for (const p of patches) {
    const kind = SOILS[p.soil].clue; if (!kind) continue;
    if (kind === 'stones') for (let n = 16; n--;) { const a = R.range(0, 6.28), d = Math.sqrt(R.next()) * p.r * 0.9; clues.push({ kind, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: R.range(0.1, 0.42), rot: R.range(0, 6.28) }); }
    else if (kind === 'roots') for (let n = 5; n--;) { const a = R.range(0, 6.28), d = R.range(0.2, 0.75) * p.r; clues.push({ kind, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: R.range(1.6, 3.4), rot: p.tree ? -a : R.range(0, 6.28) }); }
    else for (let n = kind === 'lush' ? 4 : 5; n--;) { const a = R.range(0, 6.28), d = R.next() * p.r * 0.5; clues.push({ kind, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: p.r * R.range(0.32, 0.6), rot: R.range(0, 6.28) }); }
  }
  return { seed, patches, clues, at, soilAt };
}

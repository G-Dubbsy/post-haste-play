// play/place.js — what is underfoot anywhere in town: how high it is and what it's made of.
import { lotToWorld } from '../gen/lot.js';

const ROAD = 15, DROP = -0.45, { abs, min, max } = Math;
export function makePlace(S) {
  const I = S.inner, near = (a, v) => { let b = 1e9; for (const q of a) b = min(b, abs(v - q)); return b; };
  const on = (x, z) => x > I.u0 - ROAD && x < I.u1 + ROAD && z > I.v0 - ROAD && z < I.v1 + ROAD;
  /** Feet from the middle of the closest road. */
  const road = (x, z) => min(near(I.zs, z), near(I.xs, x));
  const y = (x, z) => { if (!on(x, z)) return 0; const d = road(x, z); return d < ROAD - 0.6 ? DROP : d > ROAD + 0.2 ? 0 : DROP * (1 - (d - ROAD + 0.6) / 0.8); };
  const drives = S.lots.filter((l) => l.inner).map((l) => { const d = l.house.drive, [ax, az] = lotToWorld(l, d.x0, 11), [bx, bz] = lotToWorld(l, d.x1, d.z0); return { x0: min(ax, bx), x1: max(ax, bx), z0: min(az, bz), z1: max(az, bz), mat: d.mat }; }), tiles = new Map(), K = 80;
  for (const d of drives) for (let i = Math.floor(d.x0 / K); i <= Math.floor(d.x1 / K); i++) for (let j = Math.floor(d.z0 / K); j <= Math.floor(d.z1 / K); j++) { const k = i * 4096 + j; (tiles.get(k) || tiles.set(k, []).get(k)).push(d); }
  const surface = (x, z) => {
    const d = road(x, z); if (d < ROAD) return 'road';
    for (const q of tiles.get(Math.floor(x / K) * 4096 + Math.floor(z / K)) || []) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) return q.mat === 'gravel' ? 'gravel' : 'concrete';
    return d > 21 && d < 26 ? 'concrete' : 'grass';
  };
  return { y, surface, road };
}

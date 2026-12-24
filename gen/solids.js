// gen/solids.js — finds the solid things near a spot without looking through all of them.
const CELL = 48, key = (i, j) => i * 4096 + j;

/** Sort S.solids into squares. Call once, after the last solid is added. */
export function sortSolids(S) {
  const g = new Map();
  S.solids.forEach((o, n) => {
    let ex = o.r, ez = o.r; if (o.hx !== undefined) { const c = Math.abs(Math.cos(o.rot)), s = Math.abs(Math.sin(o.rot)); ex = o.hx * c + o.hz * s; ez = o.hx * s + o.hz * c; }
    ex += 5; ez += 5;                                       // room for a person or a truck's corner
    for (let i = Math.floor((o.x - ex) / CELL); i <= Math.floor((o.x + ex) / CELL); i++) for (let j = Math.floor((o.z - ez) / CELL); j <= Math.floor((o.z + ez) / CELL); j++) { const k = key(i, j); (g.get(k) || g.set(k, []).get(k)).push(n); }
  });
  S.squares = g;
}
/** How high a yard's fence really stands (view/fences.js): what he can jump (actors/leap.js). */
export const fenceTall = (f) => ({ wood: 6, chain: f.rear ? 5 : 4, picket: 3.5, iron: 4.6, rail: 3.6, hedge: f.rear ? 6.5 : 5 })[f.kind] ?? 7;
const NONE = [];
/** Numbers into S.solids for everything within 5 ft or so of (x, z). */
export const solidsAt = (S, x, z) => S.squares.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || NONE;

/** Feet from (x, z) to the outside of one solid; 0 inside it. */
export function gapTo(o, x, z) {
  const dx = x - o.x, dz = z - o.z; if (o.hx === undefined) return Math.max(0, Math.hypot(dx, dz) - o.r);
  const c = Math.cos(o.rot), s = Math.sin(o.rot); return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - o.hx), Math.max(0, Math.abs(dx * s + dz * c) - o.hz));
}

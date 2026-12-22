// mayhem/small.js: the small things standing in the yards, as solids, so you bump into them and they can be sent flying (mayhem/crash.js).
// gen/yard.js puts them there; the street itself never counts them as solid (houses, fences and paths are worked out without them).
// Plain data: the same list, in the same order, on both players' computers.
import { lotToWorld } from '../gen/lot.js';

/** Half its height, how thick it lies, and 1 when it lies flat instead of on its side. */
export const LIGHT = { mailbox: [2.1, 0.5], sign: [4.6, 0.3], rainbarrel: [1.5, 0.9], composter: [1.4, 1], birdbath: [1.3, 0.7], bins: [1.8, 1.2], bbq: [1.8, 0.8], table: [1.3, 2.1], lounger: [0.8, 0.9, 1], chairs: [1.2, 1.1], planter: [0.9, 1.1], ball: [0.38, 0.38], wheelbarrow: [1.1, 1.1], kidpool: [0.45, 0.45, 1], bike: [1.6, 0.35] };
/** Footprints: [r] round, [hx, hz] a box, and how high. */
const FOOT = { bins: [2.3, 1.3, 3.6], bbq: [1.7, 0.9, 3.6], table: [3.6, 0, 3], lounger: [1.1, 2.9, 1.2], chairs: [3, 1.1, 2.6], planter: [1.4, 0, 2.4], ball: [0.4, 0, 0.8], wheelbarrow: [1.2, 2.6, 2.2], kidpool: [2.9, 0, 0.9], bike: [2.7, 0.5, 3.2] };
export function smallThings(S) {
  const out = []; for (const lot of S.lots) {
    if (!lot.near) continue; for (const it of lot.items || []) { const f = FOOT[it.t]; if (!f || it.solid || (it.y || 0) > 0.6) continue; const [x, z] = lotToWorld(lot, it.x, it.z); out.push({ x, z, ...(f[1] ? { hx: f[0], hz: f[1], rot: lot.rot + (it.rot || 0) } : { r: f[0] }), top: f[2], tag: 'yardthing', what: it.t, of: it, lot }); }
  } return out;
}
/** Too near the line of the new fence, or where the boxes go: those stay as they always were, out of your way. */
export function offWork(fence, spots = []) {
  return (x, z) => { for (const s of fence.sides) { const k = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)); if (Math.hypot(s.ax + s.ux * k - x, s.az + s.uz * k - z) < 5.5) return false; } return !spots.some((b) => Math.hypot(b.x - x, b.z - z) < 8); };
}

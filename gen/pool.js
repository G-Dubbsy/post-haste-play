// gen/pool.js — V5: an in-ground pool in the customer's back yard, its concrete deck, and the enclosure round it in black
// ornamental panels. Plain data, no three.js. gen/project.js asks for it as the shape 'pool'.
//
// The water is 24 x 12 ft (view/yard.js draws the pool from it.wx, it.wz). The deck is 6 1/2 ft wide on the house side and at one end,
// 3 ft on the other two. The fence runs 4 1/2 ft off the water all round: so on the wide deck its posts are bolted down
// (plated), on the narrow sides they stand on the grass and are dug. A 4 ft self-closing gate on the house side, swinging out.
import { lotToWorld } from './lot.js';
import { solidsAt, gapTo } from './solids.js';

const WX = 12, WZ = 6, OFF = 4.5, WIDE = 6.5, NARROW = 3, { min, max, abs } = Math;
export const POOL = { water: [WX, WZ], off: OFF };

/** The pool goes in where the customer's birdbath and maple stood: take them away. Call before the solids are sorted. */
export function clearForPool(S, it) {
  const C = S.customer, near = (x, z) => abs(x - it.x) < WX + 8 && abs(z - it.z) < WZ + 8; C.items = C.items.filter((i) => !(typeof i.x === 'number' && i.t !== 'path' && near(i.x, i.z)));
  const c = Math.cos(C.rot), s = Math.sin(C.rot), mine = (o) => { const dx = o.x - C.x, dz = o.z - C.z; return near(dx * c - dz * s, dx * s + dz * c); };
  S.solids = S.solids.filter((o) => !/^(birdbath|tree)$/.test(o.tag || '') || !mine(o)); S.trees = S.trees.filter((t) => !mine(t));
}
/** One try at a pool here. null when the yard can't take it. */
export function poolLayout(S, R) {
  const C = S.customer, H = C.house, L = S.line, X = WX + OFF, Z = WZ + OFF, front = min(L.front, H.deck ? H.deck.z0 - 2 : 1e9) - 1.5, back = L.back + 4;
  if (L.cw < X + 8 || front - back < 2 * Z) return null;
  const end = R.chance(0.5) ? 1 : -1, apron = { l: end < 0 ? WIDE : NARROW, r: end > 0 ? WIDE : NARROW, b: NARROW, f: WIDE };      // feet of deck past the water on each side: l -x, r +x, b back, f toward the house
  const free = (x, z) => { const [wx, wz] = lotToWorld(C, x, z); return !solidsAt(S, wx, wz).some((n) => !/fence|birdbath|tree/.test(S.solids[n].tag || '') && gapTo(S.solids[n], wx, wz) < 1.2); };
  const fits = (cx, cz) => { for (let x = cx - X - 3; x <= cx + X + 3; x += 2) for (let z = cz - Z - 2; z <= cz + Z + 2; z += 2) if (!free(x, z)) return false; return true; };
  const xs = []; for (let x = 0; x <= L.cw - X - 8; x += 2) xs.push(x, -x); const zs = []; for (let z = front - Z; z >= back + Z; z -= 2) zs.push(z);      // 8 ft to the lot line: room for the auger and to work from outside
  let at = null; for (const cz of zs) { for (const cx of xs) if (abs(cx) <= L.cw - X - 8 && fits(cx, cz)) { at = [cx, cz]; break; } if (at) break; }
  if (!at) return null; const [cx, cz] = at;
  const pts = [[cx - X, cz + Z], [cx + X, cz + Z], [cx + X, cz - Z], [cx - X, cz - Z]], gx = H.patio ? H.patio.x : cx, gate = { side: 0, at: max(5, min(2 * X - 5, gx - (cx - X))), width: 4 };
  const pad = [[cx - WX - apron.l, cz + WZ + apron.f], [cx + WX + apron.r, cz + WZ + apron.f], [cx + WX + apron.r, cz - WZ - apron.b], [cx - WX - apron.l, cz - WZ - apron.b]];
  // the machine waits outside the enclosure, behind the pool if there is room, else at the open end
  const outs = [[cx, cz - Z - 9], [cx + end * -(X + 9), cz], [cx + end * (X + 9), cz], [cx - X - 9, cz - Z - 6], [cx + X + 9, cz - Z - 6]].filter(([x, z]) => z > L.back + 3 && abs(x) < L.cw - 3 && free(x, z) && free(x + 3, z) && free(x - 3, z) && free(x, z + 3) && free(x, z - 3));
  return {
    pts, closed: true, gates: [gate], gate: 'self-closing pool gate', house: false, panel: true, mid: [cx, cz + WZ + 2.25], start: outs[0] || null, pad,
    things: [{ t: 'apron', x: cx + (apron.r - apron.l) / 2, z: cz + (apron.f - apron.b) / 2, rot: 0, hw: WX + (apron.l + apron.r) / 2, hd: WZ + (apron.f + apron.b) / 2 }, { t: 'pool', x: cx, z: cz, rot: 0, wx: WX, wz: WZ }],
  };
}

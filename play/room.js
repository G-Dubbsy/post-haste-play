// play/room.js — where there is room on a Project. Boxes, the pile, people and whatever turns up all ask here. No three.js.
//
//   const room = makeRoom({ S, fence, world, shape, inside });
//   room.tight            a front yard or a dog run: too small to work in and put everything in, so the rest of the lot is used too
//   room.open(x, z, r, off)   open grass (or drive) of yours, r feet of it, at least off feet from every line of fence
//   room.box              [x0, x1, z0, z1] on the ground, around all of it       room.mid   the middle of it
import { insideBy } from '../fence/model.js';
import { lotToWorld } from '../gen/lot.js';

const { hypot, max, min, abs, sin, cos } = Math;
export const areaOf = (P) => abs(P.reduce((a, [x, z], i) => { const [u, v] = P[(i + 1) % P.length]; return a + x * v - u * z; }, 0)) / 2;
export function offLine(f, x, z) { let d = 1e9; for (const s of f.sides) { const k = max(0, min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)); d = min(d, hypot(s.ax + s.ux * k - x, s.az + s.uz * k - z)); } return d; }
const skip = (s) => /traffic|auger|truck|trailer/.test(s.tag || '') || s.light || s.tow;
export function makeRoom({ S, fence, world, shape = '', inside }) {
  if (S.customer.field && S.field) fence.points = closeOff(S.field, fence);      // farm fence closes nothing by itself: the old fences round the field do the rest
  if (S.customer.place && S.customer.plan.ring && !fence.ring) { fence.ring = true; fence.points = S.customer.plan.ring.map(([x, z]) => lotToWorld(S.customer, x, z)); }      // the park, the school, the ball diamond: the same (gen/places.js)
  const C = S.customer, L = S.line, area = areaOf(fence.points), tight = area < 1700, front = shape === 'front', hw = L.cw - 3, H = C.house.main || C.house;
  const z0 = front ? (H.z0 ?? L.front) : L.back + 4, z1 = front ? -3 : L.front, c = cos(C.rot), s = sin(C.rot), toLot = (x, z) => { const dx = x - C.x, dz = z - C.z; return [dx * c - dz * s, dx * s + dz * c]; };
  const mine = (x, z) => { const [u, v] = toLot(x, z); return abs(u) < hw && v > z0 && v < z1; }, drive = (x, z, r) => { if (!C.field) return true; const [u, v] = toLot(x, z), d = C.house.drive; return u < d.x0 - r || u > d.x1 + r || v < d.z0 - r; }, dock = C.house.dock, lane = (x, z, r) => { if (!dock) return true; const [u, v] = toLot(x, z); return abs(u - dock.x) > dock.hw + 4.5 + r || v < dock.back - r; }, free = (x, z, r) => world.free(x, z, r, skip) && lane(x, z, r) && drive(x, z, r);      // nothing gets put where the trucks drive
  const open = (x, z, r, off = 0) => free(x, z, r) && (insideBy(fence, x, z, off) || (tight && mine(x, z) && offLine(fence, x, z) >= off));
  const P = tight ? [[-hw, z0], [hw, z0], [hw, z1], [-hw, z1]].map(([x, z]) => lotToWorld(C, x, z)) : fence.points, box = [min(...P.map((p) => p[0])), max(...P.map((p) => p[0])), min(...P.map((p) => p[1])), max(...P.map((p) => p[1]))];
  let mid = inside; if (tight) { let n = 0, mx = 0, mz = 0; for (let x = box[0]; x <= box[1]; x += 4) for (let z = box[2]; z <= box[3]; z += 4) if (hypot(x - inside[0], z - inside[1]) < 55 && open(x, z, 2, 6)) { n++; mx += x; mz += z; } if (n) mid = [mx / n, mz / n]; }
  return { tight, area, open, free, box, mid, reach: tight ? 55 : C.field ? 120 : 1e9, inside };
}
/** The ground a farm fence and the old fences close between them: down the new line, then round the back of the field to where it started. */
function closeOff(F, fence) {
  if (fence.ring) return fence.points; fence.ring = true; const P = fence.points, a = P[0], b = P.at(-1), [w0, w1, w2, w3] = F.work;      // work: the barn end at the road, the cows' end at the road, the cows' end at the back, the barn end at the back
  return [...P, [w1[0], b[1]], w2, w3, [w0[0], a[1]]];
}

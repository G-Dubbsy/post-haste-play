// play/curb.js — round H: room at the curb for the truck and the trailer. No three.js.
const { sin, cos } = Math; export const HITCH = 10.85, TONGUE = 12.6;
/** Just behind the ramps of a trailer standing straight behind the truck. */
export const rearOf = (T) => { const o = HITCH + TONGUE + 14; return { x: T.x + sin(T.heading) * o, z: T.z + cos(T.heading) * o }; };
/** Room for 20 ft of trailer behind the truck at the curb: if not, slide the truck along till there is. */
export function clearBehind(S, world) {
  const T = S.truck, ok = (x, z) => { const s = sin(T.heading), c = cos(T.heading); for (let o = -11; o <= HITCH + TONGUE + 8; o += 3) if (!world.free(x + s * o, z + c * o, 3.9, (q) => q.tag === 'truck' || q.light)) return false; return true; };
  for (const d of [0, 6, -6, 12, -12, 18, -18, 26, -26, 34, -34]) { const x = T.x - sin(T.heading) * d, z = T.z - cos(T.heading) * d; if (ok(x, z)) { T.x = x; T.z = z; return d; } } return null;
}

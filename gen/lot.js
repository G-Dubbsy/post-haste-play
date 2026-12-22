// gen/lot.js — lot feet to ground feet.
export function lotToWorld(lot, x, z) {
  const c = Math.cos(lot.rot), s = Math.sin(lot.rot);
  return [lot.x + x * c + z * s, lot.z - x * s + z * c];
}

// gen/paved.js — everything hard laid on a lot: the driveway, a shop's asphalt and gravel, the front path, the deck round a pool.
// One list. play/place.js says from it what is underfoot (ruts, boot prints, tire grip, step sounds, the lawn bill), view/ground.js draws the path from it.
// Lot feet, x0 < x1, z0 < z1; pts: its real outline inside that box, when it isn't square. mat: 'gravel' or 'concrete' (asphalt and pavers count as concrete, a playground's sand and a ball diamond's clay as gravel: hard either way).
const { abs, min, max } = Math, TOP = 11;      // the driveway runs on over the boulevard to the curb, 11 ft past the lot line

/** The front path, from the porch steps to the sidewalk or over to the driveway. null when there isn't one. */
export function pathRect(p) {
  if (p.z0 > -3) return null; const far = p.x0 > p.to.x1 + 4 ? p.to.x1 : p.x1 < p.to.x0 - 4 ? p.to.x0 : null;
  return far !== null && p.to.z0 < p.z0 && abs(far - p.x0) < 26 ? { x0: min(p.x0, far), x1: max(p.x1, far), z0: p.z0, z1: p.z0 + 4 } : { x0: p.x0, x1: p.x1, z0: p.z0, z1: 0 };
}

export function pavedOf(lot) {
  const H = lot.house, d = H?.drive, out = [], put = (r, mat, what) => { if (r) out.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, pts: r.pts, mat: /gravel|sand|clay/.test(mat) ? 'gravel' : 'concrete', what }); };
  if (d) put({ ...d, z1: d.walk ? 0 : TOP }, d.mat, 'drive');      // walk: only a path, it ends at the sidewalk (gen/places.js)
  for (const p of H?.pads || []) put(p, p.mat, 'pad');
  if (d) for (const p of H.aprons || []) put({ ...p, z0: 0, z1: TOP }, 'asphalt', 'drive');      // the ways in to an industrial yard (gen/areas.js)
  for (const it of lot.items || []) { if (it.t === 'path') put(pathRect(it), it.mat, 'path'); else if (it.t === 'apron') put({ x0: it.x - it.hw, x1: it.x + it.hw, z0: it.z - it.hd, z1: it.z + it.hd }, 'concrete', 'apron'); }
  return out;
}

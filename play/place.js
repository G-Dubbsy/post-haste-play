// play/place.js — what is underfoot anywhere in town: how high it is and what it's made of.
// The one place that knows. Tire ruts, boot prints, dust, the lawn bill, tire grip, mud on the paint and step sounds all ask surface(x, z):
//   'road'  'concrete' (sidewalks, curbs, driveways, paths, a shop's asphalt)  'gravel' (hard packed)  'grass' (soft: the only thing that ruts)
import { lotToWorld } from '../gen/lot.js';
import { pavedOf } from '../gen/paved.js';
import { inPoly } from '../fence/model.js';
import { DIM } from '../gen/street.js';
import { roadOf, SHOULDER, BANK } from '../gen/ways.js';
import { riseOf } from '../shared/rise.js';

const ROAD = 15, CURB = 15.6, W0 = 21, W1 = 26, DROP = -0.45, K = 80, { abs, min, max, floor, sin, cos } = Math;
export function makePlace(S) {
  const I = S.inner, U = S.town || I, ways = roadOf(S), near = (a, v) => { let b = 1e9; for (const q of a) b = min(b, abs(v - q)); return b; };
  const on = (x, z) => x > I.u0 - ROAD && x < I.u1 + ROAD && z > I.v0 - ROAD && z < I.v1 + ROAD;
  /** Feet from the middle of the closest road. */
  const road = ways.d;
  const hills = S.land?.hills, K0 = S.lookout, hill = (x, z) => (hills && x < hills.x1 ? hills.y(x, z) : 0);
  const level = (x, z) => { if (!on(x, z)) return 0; const d = road(x, z); return d < ROAD - 0.6 ? DROP : d > ROAD + 0.2 ? 0 : DROP * (1 - (d - ROAD + 0.6) / 0.8); }, y = (x, z) => level(x, z) + hill(x, z);
  /** Feet up for each foot along, going the way h faces. Level ground 0. */
  const RI = S.land?.rise, up = (x, z, h, d) => (RI ? (riseOf(RI, x - sin(h) * d, z - cos(h) * d) - riseOf(RI, x + sin(h) * d, z + cos(h) * d)) / (2 * d) : 0);      // the sledding hill (gen/slopelot.js)
  const grade = (x, z, h, d = 4) => up(x, z, h, d) + (hills && x < hills.x1 + 20 && x > hills.x0 - 20 ? (hill(x - sin(h) * d, z - cos(h) * d) - hill(x + sin(h) * d, z + cos(h) * d)) / (2 * d) : 0);
  // everything hard on the lots, in squares
  const tiles = new Map();
  for (const l of S.lots) if (l.inner) for (const p of pavedOf(l)) {
    const [ax, az] = lotToWorld(l, p.x0, p.z1), [bx, bz] = lotToWorld(l, p.x1, p.z0), q = { x0: min(ax, bx), x1: max(ax, bx), z0: min(az, bz), z1: max(az, bz), mat: p.mat, path: p.what === 'path', pts: p.pts?.map(([x, z]) => lotToWorld(l, x, z)) };
    for (let i = floor(q.x0 / K); i <= floor(q.x1 / K); i++) for (let j = floor(q.z0 / K); j <= floor(q.z1 / K); j++) { const k = i * 4096 + j; (tiles.get(k) || tiles.set(k, []).get(k)).push(q); }
  }
  /** Past the last street: only the through road goes on, to where it is closed off, and the sidewalk runs along. */
  function beyond(x, z) {
    let out = 'grass'; for (const e of S.edges || []) { const dx = x - e.x, dz = z - e.z, c = cos(e.rot), s = sin(e.rot), al = dx * c - dz * s, a = abs(al), d = dx * s + dz * c; if (d < ROAD - 0.01 || d > DIM.gap) continue; if (a < ROAD) return 'road'; if ((!e.country && al > e.curb[0] - (e.side === 'E' ? 11 : 6) && al < e.curb[1] + (e.side === 'E' ? 11 : 6) && ((d > W0 && d < W1) || (d < CURB && al > e.curb[0] && al < e.curb[1]))) || (a < CURB && d < 60)) out = 'concrete'; }
    return out;
  }
  const surface = (x, z) => {
    for (const q of tiles.get(floor(x / K) * 4096 + floor(z / K)) || []) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && (!q.pts || inPoly(q.pts, x, z)) && !(q.path && S.cut?.some(([a, b]) => abs(a - x) < 2 && abs(b - z) < 2))) return q.mat;      // a front path is sawn out where a fence post goes through it (S.cut, play/yard.js), or nobody could dig there
    if (!on(x, z)) return beyond(x, z); if (K0 && x > K0.x0 + 4 && x < K0.x1 - 4 && z > K0.z0 && z < K0.z1) return 'gravel';
    const c = ways.country(x), d = road(x, z), a = near(U.xs, x), b = near(c ? [U.v0, 0, U.v1] : U.zs, z); const edge = c && ((x < I.u0 - SHOULDER && abs(z) > ROAD) || abs(z) > U.v1 + SHOULDER); if (d < (c ? SHOULDER : ROAD) && !edge) return 'road';      // the outside of the last bend is shoulder too
    if (c) return (edge ? max(I.u0 - x, abs(z) - U.v1) : d) < BANK ? 'gravel' : !edge && x > U.u0 - W1 && (a < CURB || (a > W0 && b > W0) || (a < W0 && b < W0)) ? 'concrete' : 'grass';      // out of town: gravel shoulders; only the last street has a walk on its far side
    if (S.wide?.length && d < CURB) return 'concrete';
    const r = min(a, b); return d < CURB || (r > W0 && r < W1) || (a < W0 && b < W0) ? 'concrete' : 'grass';      // the curb, the sidewalk, the corner
  };
  return { y, hill, grade, surface, road };
}

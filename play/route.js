// play/route.js — round H: where the drive starts and which streets it takes. No three.js.
//   planRoute(S, world, seed)   { start: { x, z, heading }, legs, points: [[x, z]...], feet, turns } or null
import { stream } from '../gen/rand.js';
import { MOUTH, PARK, LANE } from '../gen/roads.js';
const { hypot, sin, cos, abs, atan2, max, min, round } = Math, wrap = (a) => atan2(sin(a), cos(a));
/** Room for the truck and the 20 ft trailer behind it, pointing h. */
export function roomFor(world, x, z, h) { const s = sin(h), c = cos(h); for (let o = -11; o <= 33; o += 3) if (!world.free(x + s * o, z + c * o, 3.9, (q) => q.tag === 'truck' || q.tow || q.light)) return false; return true; }

export function planRoute(S, world, seed) {
  const R = stream(seed, 'drive'), roads = S.roads, T = S.truck, dirOf = (l) => [(l.x1 - l.x0) / l.len, (l.z1 - l.z0) / l.len];
  const fin = roads.lanes.find((l) => { const [fx, fz] = dirOf(l); return abs(fz) < 0.1 && abs(wrap(l.heading - T.heading)) < 0.2 && abs(l.z0 - T.z) < 9 && (T.x - l.x0) * fx > -MOUTH && (T.x - l.x1) * fx < MOUTH; });
  if (!fin) return null;
  const along = (l, x, z) => { const [fx, fz] = dirOf(l); return (x - l.x0) * fx + (z - l.z0) * fz; };
  let best = null;
  for (let tries = 0; tries < 300 && !best; tries++) {
    const want = R.range(950, 1500), legs = [fin]; let d = max(0, along(fin, T.x, T.z)), turns = 0, cur = fin;
    for (let k = 0; k < 9; k++) {
      const pre = roads.nodes[cur.from].in.map((i) => roads.lanes[i]).filter((l) => l.from !== cur.to); if (!pre.length) break;
      const p = R.pick(pre), t = turns + (abs(wrap(p.heading - cur.heading)) > 0.3 ? 1 : 0); if (t > 3) break; d += MOUTH * 2;
      if (t >= 1 && d + p.len - 30 >= want) {
        const [fx, fz] = dirOf(p), rx = -fz, rz = fx, off = PARK - LANE;
        for (const sh of [0, 25, -25, 50, -50, 80]) { const s = min(p.len - 12, max(40, p.len - (want - d) + sh)), x = p.x0 + fx * s + rx * off, z = p.z0 + fz * s + rz * off; if (roomFor(world, x, z, p.heading)) { legs.unshift(p); best = { start: { x, z, heading: p.heading }, legs, feet: round(d + p.len - s), turns: t }; break; } }
        break;
      }
      d += p.len; legs.unshift(p); cur = p; turns = t;
    }
  }
  if (!best) return null;
  best.points = [...best.legs.slice(0, -1).map((l) => [roads.nodes[l.to].x, roads.nodes[l.to].z]), [T.x, T.z]];
  return best;
}


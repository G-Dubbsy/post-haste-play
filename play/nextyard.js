// play/nextyard.js: Quick Build, the next yard in the same town. The page opens again at another address of this town with the finished fences standing (play/town.js), the machine
// on the trailer and the truck stocked for the new Project, and the truck starts where it stood at the last one. He drives there himself. No three.js.
//   nextAt(S, seed, done, want, memory)   the key of the next address, or null: nobody left who fits what the link asks for
//   leave(S, truck)                       where the truck stands now, as text for the address line: 'a3,120.5,10.9,1.571'
//   clearOld(S, text)                     before the town is drawn: no parked cars where the truck starts
//   arrive(S, world, surface, text)       { start, points, feet ... } for play/haul.js, or null: then the drive starts somewhere in town, as on a first Project
import { projectAt } from './town.js';
import { curbOf, carsInWay, routeTo } from './career.js';
import { roomFor } from './route.js';
import { stream } from '../gen/rand.js';

export const LEAVE = /^([abfw]\d),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/;
export function nextAt(S, seed, done, want = {}, memory = null) {
  const L = S.sites.filter((l) => l !== S.customer && !done.includes(l.key)), R = stream(seed, `next/${done.length}/${S.at}`);
  for (const l of R.shuffle([...L])) { const J = projectAt(S, seed, l, want, memory); if (J && (!want.shape || J.shape === want.shape)) return l.key; } return null;
}
export const leave = (S, truck) => { const s = truck.state, r = (v, k) => Math.round(v * k) / k; return [S.at, r(s.x, 10), r(s.z, 10), r(Math.atan2(Math.sin(s.heading), Math.cos(s.heading)), 1000)].join(); };
const read = (S, text) => { const m = LEAVE.exec(text || ''), lot = m && S.sites.find((l) => l.key === m[1]); return lot && lot !== S.customer ? { lot, at: { x: +m[2], z: +m[3], heading: +m[4] } } : null; };
export function clearOld(S, text) {
  const o = read(S, text); if (!o) return; const gone = new Set(carsInWay(S, [o.lot])); if (gone.size) { S.cars = S.cars.filter((c) => !gone.has(c)); S.solids = S.solids.filter((q) => !gone.has(q.of)); }
}
export function arrive(S, world, surface, text) {
  const o = read(S, text); if (!o) return null; const curb = curbOf(o.lot), dir = curb.heading, tries = [...(surface(o.at.x, o.at.z) === 'road' ? [o.at] : []), ...[0, 15, -15, 30, -30, 50, -50].map((d) => ({ ...curb, x: curb.x - Math.sin(dir) * d }))];      // left in the yard: it starts at that curb
  const from = tries.find((p) => roomFor(world, p.x, p.z, p.heading)); return from ? routeTo(S, from, S.truck) : null;
}

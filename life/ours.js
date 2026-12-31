// life/ours.js: everything of the players that the traffic of the town could meet, as boxes. Plain data, no three.js.
//   const ours = makeOurs(T);   ours.look(dt, opt)  ->  { put: [...], go: [...], folk: [...], truck: true when his truck is among them }
//   put    what stands or lies: the truck, the trailer, every machine, a wheelbarrow, material on the road       go    the same while it moves       folk    the crew on foot
// Each thing is the same object from one look to the next: { id, mine, x, z, hx, hz, rot, h, W, L, v, vx, vz, big, jump: it has just been put down here }
// Where it comes from: opt.boxes (mayhem/street.js: machines, trailer, what is pushed or carried), opt.gear (play/gear.js: what a machine holds out in front of it with the post pounder on), opt.parked (trucks of
// the crew), opt.crew (people) and opt.lying (play/main.js with lyingOf() below: what lies about). The page of a friend gets the host's vehicles, so only the host's look counts.
import { lay, lying } from '../play/outline.js';

const { sin, cos, abs, hypot, max, min, atan2 } = Math;
/** near: feet from the middle of a road that still count (a neighbour backs out of his driveway). go: ft/s from which it is on the move. slow: seconds between looks at what only lies there. jump: further than this in one look and it was put there, not driven. */
export const OURS = { near: 48, go: 0.6, slow: 0.25, jump: 9 };
/** Loose things of mayhem/world.js that are his. Not a hat, a lid or a gnome: they roll over those. */
const HIS = new Set(['pipe', 'post', 'teepost', 'roundpost', 'roll', 'sack', 'gate', 'barrow', 'toolbox', 'bucket', 'shovel']);

/** A piece of a machine on the ground: half as wide and as long as it is, and its middle ahead of its back plate, feet. The post pounder as big as the bigger of its two shapes. */
const LIES = { forks: [2.2, 2.4, 2.3], auger: [2.2, 2.4, 2.3], exauger: [1, 2.7, 2], pounder: [2.2, 2.4, 1.5] };

/** What lies about, for opt.lying: piles set down, tools set down, the post pounder and the other pieces of the machines (gear), loose things, and the machine that stretches the page wire. */
export function lyingOf({ gear = null, load = null, kit = null, things = null, pull = null, y = null }) {
  const L = [], add = (id, o) => L.push({ id, x: o.x, z: o.z, hx: max(0.25, o.a), hz: max(0.25, o.b), rot: o.h || 0 });
  for (const q of load?.loose || []) add(`pile${q.id}`, lay({ k: q.k, n: q.n }, q.x, q.z, q.h));
  for (const q of gear?.pieces || []) if (q.where === 'grass') { const [a, b, m] = LIES[q.k]; L.push({ id: `piece${q.k}`, big: true, x: q.x - sin(q.h) * m, z: q.z - cos(q.h) * m, hx: a, hz: b, rot: q.h }); }
  for (const t of kit?.list?.values() || []) if (t.s === 'd') add(`tool${t.id}`, lay({ tool: t.id }, t.x, t.z, t.h));
  for (const t of things?.values() || []) if (HIS.has(t.kind) && !t.gone && !t.held && t.cur && t.cur[1] - (y?.(t.cur[0], t.cur[2]) || 0) < 3) add(`loose${t.id}`, lying(t, t.cur, 0));
  for (const r of pull || []) if (r.run) L.push({ id: `pull${r.kind}`, big: true, x: r.x, z: r.z, hx: r.kind === 'truck' ? 3.4 : 3.1, hz: r.kind === 'truck' ? 10.1 : 4.6, rot: r.h });      // what stretches the page wire (play/pullrig.js)
  return L;
}

export function makeOurs(T) {
  const all = new Map(), out = { put: [], go: [], folk: [], truck: false }; let n = 0, late = 0, still = [];
  const has = (x, z) => T.onRoad(x, z) < OURS.near;
  function one(id, x, z, hx, hz, rot, dt, big, vx, vz) {
    if (!(abs(x) < 1e5 && abs(z) < 5000) || !has(x, z)) return; let o = all.get(id); const was = !!o && o.n >= n - 1; if (!o) all.set(id, o = { id, mine: true });
    o.jump = !was || hypot(x - o.x, z - o.z) > OURS.jump; if (vx === undefined) { vx = was && !o.jump && dt > 0 ? (x - o.x) / dt : 0; vz = was && !o.jump && dt > 0 ? (z - o.z) / dt : 0; }
    o.n = n; o.x = x; o.z = z; o.hx = hx; o.hz = hz; o.rot = o.h = rot; o.W = hx * 2; o.L = hz * 2; o.vx = vx; o.vz = vz; o.v = hypot(vx, vz); o.big = big; (o.v < OURS.go ? out.put : out.go).push(o);
  }
  return {
    look(dt, opt) {
      n++; out.put.length = out.go.length = out.folk.length = 0; out.truck = false;
      for (const b of opt.boxes?.() || []) { if (b.car || !Number.isFinite(b.x + b.z)) continue; if (b.id === 'truck') out.truck = true; one(b.id, b.x, b.z, b.r ?? b.hx, b.r ?? b.hz, b.h || 0, dt, !!b.m && b.id !== 'arm', b.vx, b.vz); }
      // the machine with the post pounder on: its body is among opt.boxes like every machine, and this is what it holds out in front of it, up to past the post
      const m = opt.gear?.()?.wearer(), p = m?.cup; if (p) { const s = m.state, l = hypot(p.x - s.x, p.z - s.z) || 1, h = atan2(-(p.x - s.x), -(p.z - s.z)), near = min(l, m.solid?.hz ?? 4), far = l + 0.8, mid = (near + far) / 2; one('pounder', s.x + (p.x - s.x) / l * mid, s.z + (p.z - s.z) / l * mid, 1, (far - near) / 2 + 0.2, h, dt, true); }
      if ((late -= dt) <= 0) { late = OURS.slow; still = [...(opt.lying?.() || []).filter((o) => has(o.x, o.z)), ...(opt.parked?.() || []).filter((o) => o.tag === 'crewtruck').map((o, i) => ({ id: `crewtruck${i}`, big: true, x: o.x, z: o.z, hx: o.hx, hz: o.hz, rot: o.rot }))]; }
      still.forEach((o, i) => one(o.id || `lies${i}`, o.x, o.z, o.hx, o.hz, o.rot || 0, dt, !!o.big, 0, 0));
      for (const p of opt.crew?.() || []) if (p && has(p.x, p.z)) out.folk.push({ x: p.x, z: p.z, vx: -sin(p.heading || 0) * (p.speed || 0), vz: -cos(p.heading || 0) * (p.speed || 0), r: 1.2, mine: true });
      if (all.size > 80) for (const [id, o] of all) if (o.n < n - 1) all.delete(id); return out;
    },
  };
}

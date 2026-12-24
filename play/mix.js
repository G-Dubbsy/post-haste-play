// play/mix.js: the concrete in a wheelbarrow. There is nothing to fill: it has concrete in it whenever there are bags near it, and none when there are not.
//
//   const X = makeMix({ fence, me, load, truck, trailer, things, gone, plenty, box })      fence, load, things: functions, they change from Project to Project
//   id: which wheelbarrow asks. What the concrete truck put in it (play/ready.js: ready) goes before the bags
//   X.at(x, z, more, id)     how many posts the bags near there are good for (0: none near). more: that many ft further still counts
//   X.any()              are there bags anywhere at all?        X.due()   does this Project still have posts to set in concrete?
//   X.use(x, z, n)       host: a post takes n, from the bags near there        X.spill(x, z)   host: it went over, and that costs one bag. True when there was one
// Bags: loose ones and piles on the grass, what lies in an orange box, and what is on the truck, when it stands near. Not what somebody has in his arms.
// Both wheelbarrows ask here, the yard's own one (mayhem/barrow.js) and the tool (play/tools.js), for every player the same. No three.js.

/** How near is near, ft: from the wheelbarrow to the bag, the pile, the edge of an orange box or the side of the truck. An orange box serves its whole side of the fence from here. */
export const BAGS = 60;
/** Once there is concrete in it, it takes this much more to run dry: so it does not come and go on the edge. */
export const KEEP = 4;
/** The truck and the trailer, half their size. */
const TRUCK = [3.4, 10.1], TRAILER = [3.6, 11], LOTS = 99, { hypot, max, abs, min, sin, cos } = Math;

export function makeMix({ fence, me = null, load = () => null, truck = null, trailer = null, things = () => null, gone = () => {}, plenty = () => false, box = { w: 17, d: 13 }, ready = () => null }) {
  const plain = () => !fence().spec.temp && !fence().spec.farm;      // temp fence counts its sandbags as concrete, and farm posts are tamped in: there only the loose bags are concrete
  /** How far it is to the side of something square standing at o. */
  const edge = (o, h, [hx, hz], x, z) => { const s = sin(h), c = cos(h), dx = x - o.x, dz = z - o.z; return hypot(max(0, abs(dx * c - dz * s) - hx), max(0, abs(dx * s + dz * c) - hz)); };
  const byTruck = (x, z) => min(truck ? edge(truck.state, truck.state.heading, truck.spec ? [truck.spec.hx, truck.spec.hz] : TRUCK, x, z) : 1e9, trailer ? edge(trailer.state, trailer.state.heading, TRAILER, x, z) : 1e9);
  /** Everything there is, the nearest first: off the grass, then the boxes, then the truck. { n, d, take() } */
  function all(x, z) {
    const L = load(), a = [], b = []; for (const t of things()?.values?.() || []) if (t.kind === 'sack' && !t.gone && !t.held) a.push({ n: 1, d: hypot(t.cur[0] - x, t.cur[2] - z), take: () => gone(t) }); if (!L || !plain()) return a.sort((p, q) => p.d - q.d);
    for (const q of L.loose) if (q.k === 'concrete') a.push({ n: q.n, d: hypot(q.x - x, q.z - z), take: () => L.apply({ g1: q.id, k1: 'concrete' }) });
    L.spots.forEach((sp, i) => { if (sp.have.concrete > 0) b.push({ n: sp.have.concrete, d: edge(sp, sp.h, [box.w / 2, box.d / 2], x, z), take: () => L.apply({ s: i, k: 'concrete', n: -1 }) }); });
    a.sort((p, q) => p.d - q.d); b.sort((p, q) => p.d - q.d); if (L.onTruck.concrete > 0) b.push({ n: L.onTruck.concrete, d: byTruck(x, z), truck: true, take: () => L.apply({ t: 'concrete', n: -1 }) }); return [...a, ...b];
  }
  const X = {
    at(x, z, more = 0, id = null) { if (plenty()) return LOTS; let n = X.wet(id); for (const q of all(x, z)) if (q.d <= BAGS + more) n += q.n; return n; },
    /** What the concrete truck put in it: posts it is good for. */
    wet: (id) => (id === null ? 0 : ready()?.load(id) || 0),
    any() { const L = load(); return plenty() || !!ready()?.here || all(0, 0).length > 0 || (plain() && !!L && (L.arm?.k === 'concrete' || L.trip?.k === 'concrete' || L.pal?.('concrete')?.k === 'concrete')); },
    due: () => plain() && fence().posts.some((p) => !p.driven && !p.plate && p.state !== 'set'),
    /** Bags in his own arms, standing near there: they go down on the grass when he starts, and from then on they count. */
    arms(x, z) { const a = load()?.arm; return a?.k === 'concrete' && me && hypot(me.state.x - x, me.state.z - z) <= BAGS ? a.n : 0; },
    // play/load.js takes what comes out of a wheelbarrow off the truck, whatever it was. So a bag from anywhere else goes on the truck's count here first: one post, one bag
    use(x, z, n, id = null) { if (id !== null) n -= ready()?.take(id, n) || 0; const L = load(); for (let i = 0; i < n; i++) { const q = all(x, z).find((o) => o.d <= BAGS + KEEP); if (!q) return; if (q.truck) continue; q.take(); if (L) L.onTruck.concrete++; } },
    /** Would a spill there cost a bag? */
    costs(x, z, id = null) { return !plenty() && !X.wet(id) && all(x, z).some((o) => o.d <= BAGS + KEEP); },
    spill(x, z, id = null) { if (plenty()) return false; if (id !== null && ready()?.lose(id)) return false; const q = all(x, z).find((o) => o.d <= BAGS + KEEP); q?.take(); return !!q; },
  };
  return X;
}

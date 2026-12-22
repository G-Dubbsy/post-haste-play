// actors/wear.js — what a hard life does to a truck: which corner took the hit, how hard, and how much dirt is on it. Numbers only.
//
//   const w = makeWear('truck' | 'trailer');
//   w.state                    plain: { dents: { fl: 0.4, ... }, mud, wheels, dust }   every number 0 to 1, 0 = like new
//   w.set(state)               put one in (a saved one, or {} for clean and straight)
//   w.hit(lx, lz, v, tag)      something touched it here (its own feet: +x right, nose to -z) at v feet a second
//   w.roll(feet, surface, slip)   it drove this far on this
//   w.pack() / w.unpack(s)     one short string for the second player. rev goes up whenever something changed
//   w.wash()  w.repair()       for a wash bay or a body shop later
// Zones: f front, d door side, b box side, r rear; l is the driver's side (-x), r the other, c the middle. Trailer: w fender, p ramp.
const { min, max, hypot, abs, round } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v));
export const ZONES = {
  truck: { fl: [-2.6, -9.2], fc: [0, -10], fr: [2.6, -9.2], dl: [-3.3, -1.2], dr: [3.3, -1.2], bl: [-3.3, 5.6], br: [3.3, 5.6], rl: [-2.7, 9.9], rc: [0, 10.3], rr: [2.7, 9.9] },
  trailer: { wl: [-4.2, 0], wr: [4.2, 0], pl: [-1.4, 7.6], pr: [1.4, 7.6] },
};
const REACH = { truck: 3.9, trailer: 5 };                                        // feet from a zone's middle where a hit still counts
// How much of a hard wall each thing is. The light ones from mayhem/small.js are all here: a new one there needs a number here, or it dents like a house (dev/wear-check.mjs looks)
const SOFT = { bin: 0.12, bins: 0.14, mailbox: 0.3, sign: 0.4, rainbarrel: 0.2, composter: 0.3, birdbath: 0.6, bbq: 0.4, table: 0.35, lounger: 0.12, chairs: 0.1, planter: 0.3, ball: 0, wheelbarrow: 0.25, kidpool: 0.03, bike: 0.25, yardthing: 0.15, yardfence: 0.6, yardgate: 0.6, hoop: 0.7, flag: 0.7, edge: 0.35, person: 0, crew: 0, goose: 0, dog: 0, cat: 0, kid: 0 };
/** The worst that things like this can do to one corner, however many of them: a row of bins scuffs the paint and never breaks a lamp. */
const most = (tag) => { const s = SOFT[tag] ?? 1; return s >= 0.5 ? 1 : 0.2 + s * 0.4; };
// per foot driven: [mud on the body, mud on the wheels, dust]
const GROUND = { grass: [0.006, 0.013, 0.0001], dirt: [0.008, 0.018, 0.0012], mud: [0.009, 0.02, 0], gravel: [0.0006, 0.002, 0.0011], road: [0, -0.0004, 0.00012], concrete: [0, -0.0003, 0.0001] };

export function makeWear(kind = 'truck') {
  const zones = ZONES[kind], keys = Object.keys(zones), fresh = () => ({ dents: Object.fromEntries(keys.map((k) => [k, 0])), mud: 0, wheels: 0, dust: 0 });
  let s = fresh(), now = 0, own = -9, hosted = false, last = '';
  const W = {
    kind, zones, keys, rev: 0,
    get state() { return { dents: { ...s.dents }, mud: s.mud, wheels: s.wheels, dust: s.dust }; },
    get raw() { return s; },
    set(o) { const n = fresh(), num = (v) => clamp(Number(v) || 0); for (const k of keys) n.dents[k] = num(o?.dents?.[k]); for (const k of ['mud', 'wheels', 'dust']) n[k] = num(o?.[k]); s = n; W.rev++; },
    /** How much one hit adds where it lands, before the zone's distance. */
    force: (v, tag) => clamp((v - 5) / 40) ** 1.15 * 1.1 * (SOFT[tag] ?? 1),
    hit(lx, lz, v, tag) {
      const a = W.force(v, tag); if (!(a > 0.01)) return 0; const top = most(tag); let any = 0;
      for (const k of keys) { const d = hypot(zones[k][0] - lx, zones[k][1] - lz), n = clamp(1.3 - d / REACH[kind]); if (n > 0.05) { s.dents[k] = max(s.dents[k], min(top, s.dents[k] + a * n * (1 - 0.4 * s.dents[k]))); any = max(any, n); } }
      if (any) { W.rev++; own = now; } return a * any;
    },
    roll(feet, surface, slip = 0) {
      if (hosted) return; const g = GROUND[surface] || GROUND.road, f = abs(feet), k = 1 + slip; if (!f) return; const was = s.mud + s.wheels + s.dust;
      s.mud = min(1, s.mud + f * g[0] * k * (1 - 0.6 * s.mud)); s.wheels = clamp(s.wheels + f * g[1] * k, 0.12 * min(1, s.dust * 3), 1); s.dust = min(1, s.dust + f * g[2]); if (was !== s.mud + s.wheels + s.dust) W.rev++;
    },
    tick(dt) { now += dt; if (hosted && last && own > 0 && now - own > 2) { own = -9; const p = last; last = ''; W.unpack(p); } },
    pack: () => [...keys.map((k) => s.dents[k]), s.mud, s.wheels, s.dust].map((v) => round(v * 100)).join('.'),
    /** From the host. A hit of your own shows at once and stays until his word on it has had time to come back. */
    unpack(p) {
      hosted = true; if (typeof p !== 'string' || p === last) return; last = p; const a = p.split('.').map((v) => clamp(Number(v) / 100 || 0)), mine = own > 0 && now - own < 2;
      keys.forEach((k, i) => { s.dents[k] = mine ? max(s.dents[k], a[i]) : a[i]; }); [s.mud, s.wheels, s.dust] = [0, 1, 2].map((i) => a[keys.length + i] ?? 0); W.rev++;
    },
    wash() { s.mud = s.wheels = s.dust = 0; W.rev++; }, repair() { for (const k of keys) s.dents[k] = 0; W.rev++; },
  };
  return W;
}

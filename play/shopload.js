// play/shopload.js: loading the truck by hand at the shop (Career). The Project's material lies in the shop's yard, a pile of each kind, and the
// company's tools stand beside it. Anybody carries it to the truck; what is left when the truck drives off the yard crew throws on, for money.
//
//   const SL = makeShopLoad({ X, co, shop, homes, inShopBox, room, weights, pay, tell })      made by play/careerplay.js, on every page
//   SL.first(L)      host: the load of a new Project. At the shop it goes in the yard, anywhere else the crew brings it out and charges for it
//   SL.visit()       host: the truck is back at the shop: what is still missing lies ready again
//   SL.tidy          the fence is up and he is still at it: tools, wheelbarrows and what is left over go back on the truck, the same way
//   SL.leave()       host: off to somewhere else. What still lies there the yard crew comes and gets, for money
//   SL.step(dt)      everybody, every step      SL.crew()  host: the yard crew loads the rest now, and charges for it. Answers what to say
//   SL.on            is there loading going on      SL.hint(K), SL.list()   the bottom line and the list on the right
//   SL.pack(), SL.hear(N)      over the link: only whether it is on. The piles and the tools go the way they always go (play/load.js, play/tools.js)
// The piles are piles like any other, so pointing, piling high, the forks and a friend all work on them. Nobody is walked anywhere.
import { KINDS, ARM } from './load.js';
import { fits, topOff } from './spend.js';
import { COST } from './prices.js';
import { BIG } from './toolrules.js';
import { lotToWorld } from '../gen/lot.js';
import { emit } from '../shared/bus.js';

const { hypot, sin, cos, abs, ceil, max, min, atan2 } = Math, up = (s) => s[0].toUpperCase() + s.slice(1);
/** How much room a pile takes, from its middle, along and across. */
const SIZE = { posts: [5.5, 1.5], pipe: [11, 1.5], concrete: [3.5, 3.5], mesh: [3, 4], gate: [3, 3], panel: [5, 3] }, FLAT = [6.8, 3.8];      // FLAT: the panels and the gate of a temp fence, 12 ft long, lying down

export function makeShopLoad({ X, co, shop, homes, curb, inShopBox, site, room, weights, pay, cash, lefts = () => '' }) {
  const { me, truck, haul, hud, world } = X, trailer = haul.trailer, st = me.state, duo = X.duo || null, guest = !!duo?.guest, name = (k) => haul.load.word(k).replace('the ', '');
  let on = false, sayT = 0, outOf = false, place = false, cost = 0, costT = 0;
  const local = (x, z) => { const c = cos(shop.rot), s = sin(shop.rot), dx = x - shop.x, dz = z - shop.z; return [dx * c - dz * s, dx * s + dz * c]; };
  /** The shop's lot and the curb in front of it. */
  const here = (x, z) => { const [a, b] = local(x, z); return abs(a) < shop.w / 2 + 8 && b < 22 && b > -90; };
  const lying = () => haul.load?.loose.filter((q) => here(q.x, q.z)) || [], rest = () => { const n = Object.fromEntries(KINDS.map((k) => [k, 0])); for (const q of lying()) n[q.k] += q.n; return n; };
  const tools = () => [...(X.kit?.list.values() || [])].filter((t) => t.s === 'd' && here(t.x, t.z));
  /** Close enough to put something on the truck or the trailer. */
  const atTruck = () => !me.on && !!haul.load?.close(st.tool === 'mixbarrow' ? 7 : 1.5);      // the wheelbarrow is pushed ahead of him: its nose stops him 5 ft short
  /** How many more of a kind the truck takes. */
  const space = (k, n) => (on ? fits(haul.load.onTruck, k, n, room(), weights(haul.load)) : n), more = (want) => topOff(haul.load.onTruck, want, room(), weights(haul.load));

  // ── The fence is up: clearing the yard. there: where the truck stood at this Project ──
  const tidy = () => !on && !!site() && X.build.done, there = (x, z) => { const q = site(); return !!q && hypot(x - q.x, z - q.z) < 420; };
  const carts = () => [...(X.mh?.things?.values() || [])].filter((t) => t.kind === 'barrow' && !t.gone && there(t.cur[0], t.cur[2]));
  /** What still lies at the finished Project: the company's tools, the yard's wheelbarrows, piles on the grass. */
  const about = () => ({ tools: [...(X.kit?.list.values() || [])].filter((t) => t.s === 'd' && !BIG[t.id].always && there(t.x, t.z)), carts: carts(), piles: haul.load?.loose.filter((q) => there(q.x, q.z)) || [] });
  const fetchFee = (A = about()) => { const n = A.tools.length + A.carts.length + A.piles.reduce((a, q) => a + ceil(q.n / ARM[q.k][0]), 0); return n ? COST.fetch + n * COST.armful : 0; };
  /** The wheelbarrow he pushes, up onto the truck. go false: only whether that can be done from here. */
  function cart(go = false) { if (!tidy() || st.carry !== 'barrow' || !haul.load?.close(7)) return false; if (go) { const M = X.mh, t = M.pushed?.(X.you); M.park?.(X.you); if (t) M.takeOut(X.you, t); emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.5 }); emit('clang', { who: 'you', what: 'barrow', x: st.x, y: 3, z: st.z, q: 0.3 }); } return true; }

  // ── Where things lie: on open ground in front of the shop, 18 ft or more from the truck, and from the trailer, clear of the machines and of each other ──
  function places(items) {
    const T = inShopBox() ? truck.state : curb, hc = cos(T.heading), hs = sin(T.heading), bed = { x: T.x + hs * 7, z: T.z + hc * 7 }, back = { x: T.x + hs * 24, z: T.z + hc * 24 }, L = [], hw = shop.w / 2 - 6, turn = shop.rot, open = (x, z, a, b) => [[0, 0], [a, 0], [-a, 0], [0, b], [0, -b], [a, b], [-a, -b], [a, -b], [-a, b]].every(([u, v]) => { const [p, q] = lotToWorld(shop, x + u, z + v); return world.free(p, q, 0.7); });
    for (const it of items) {
      const [a, b] = it.size; let best = null, bs = 1e9; for (let z = -5; z >= -72; z -= 2) for (let x = -hw + a; x <= hw - a; x += 2) {
        const [wx, wz] = lotToWorld(shop, x, z), d = min(hypot(wx - bed.x, wz - bed.z), hypot(wx - back.x, wz - back.z)), s = abs(d - 26) + (d < 18 ? 60 : 0); if (s >= bs) continue;
        if (homes().some(([p, q]) => abs(p - x) < a + 6 && abs(q - z) < b + 6.5) || L.some((o) => abs(o.x - x) < o.a + a + 2.5 && abs(o.z - z) < o.b + b + 2.5) || !open(x, z, a, b)) continue; best = { x, z, a, b, wx, wz }; bs = s;
      }
      if (best) { L.push(best); it.at = [best.wx, best.wz, turn]; } else { const p = trailer.at(12, L.length * 4 - 8); it.at = [p.x, p.z, turn]; }
    } return items;
  }
  /** What the Project still wants and nobody has: not on the truck, in a box, in anybody's arms or lying anywhere. */
  function missing(L) { const n = {}; for (const k of KINDS) { const want = L.spots.reduce((a, sp) => a + max(0, (sp.want[k] || 0) - (sp.used[k] || 0) - (sp.have[k] || 0)), 0); n[k] = max(0, want - (L.onTruck[k] || 0) - L.loose.reduce((a, q) => a + (q.k === k ? q.n : 0), 0) - (L.arm?.k === k ? L.arm.n : 0) - (L.held?.(k) || 0)); } return n; }
  function putOut(n, T = []) {
    const L = haul.load, was = new Map(lying().map((q) => [q.k, q])), items = [...KINDS.filter((k) => n[k] > 0 && !was.has(k)).map((k) => ({ k, n: n[k], size: X.fence.spec.temp && (k === 'panel' || k === 'gate') ? FLAT : SIZE[k] })), ...(T.length ? [{ T, size: [T.length * 2, 2.5] }] : [])];
    for (const k of KINDS) if (n[k] > 0 && was.has(k)) L.more(was.get(k), n[k]);
    for (const it of places(items)) if (it.k) L.stock(it.k, it.n, ...it.at); else X.kit.yardOut(T, it.at);
  }

  const SL = {
    get on() { return on; }, here, rest, atTruck, get left() { return lying().reduce((a, q) => a + q.n, 0) + tools().length; },
    /** What the yard crew asks for what is still lying here and fits: by the armful, one for each tool. */
    get fee() { const L = haul.load; if (!L || !on) return 0; const f = more(rest()); return COST.armful * (KINDS.reduce((a, k) => a + ceil((f[k] || 0) / ARM[k][0]), 0) + tools().length); },
    get tidy() { return tidy(); }, about, fetchFee, /** How many things still lie at the finished Project. */ get lying() { if (!tidy()) return 0; const A = about(); return A.tools.length + A.carts.length + A.piles.length; },
    /** Off to somewhere else: what still lies at the finished Project is fetched. Answers what to say, '' when nothing was left. */
    leave() { if (!tidy()) return ''; const A = about(), fee = fetchFee(A); for (const t of A.tools) X.kit.aboard(t); for (const t of A.carts) X.mh.takeOut(X.you, t); for (const q of A.piles) haul.load.fewer(q, q.n); if (!fee) return ''; pay(fee, 'The yard crew, picking up'); return `The yard crew picks up what you left there: ${cash(fee)}${lefts(A.tools.length + A.carts.length + A.piles.length)}`; },
    first(L) {
      const all = { ...L.onTruck, ...(L.frame ? { gate: 0 } : null) }; for (const k of KINDS) L.onTruck[k] = 0; if (inShopBox()) { L.refresh(); on = true; putOut(all, [...(X.kit?.list.values() || [])].filter((t) => t.s === 'a' && !BIG[t.id].always)); sayT = 0.4; return; }
      // straight on from another Project: the crew brings a load out, and the rest waits at the shop
      const f = more(all), left = {}; let n = 0; for (const k of KINDS) { L.onTruck[k] = f[k] || 0; left[k] = max(0, all[k] - L.onTruck[k]); n += ceil(L.onTruck[k] / ARM[k][0]); } L.refresh(); putOut(left); if (!n) return; pay(n * COST.armful); hud.say(`The yard crew brought the load out: ${cash(n * COST.armful)}. At the shop you can load it yourself`, 6);
    },
    visit() { const L = haul.load; if (!L || on || !inShopBox()) return; const n = missing(L); putOut(n); if (lying().length) { on = true; sayT = 0.4; } },
    crew() {
      const L = haul.load; if (!L || !on) return ''; const fee = SL.fee, f = more(rest()); let n = 0; for (const k of KINDS) { let c = f[k] || 0; n += c; for (const q of lying()) if (q.k === k && c > 0) { const u = min(c, q.n); L.fewer(q, u); L.onTruck[k] += u; c -= u; } } L.refresh();
      const t = tools(); for (const q of t) X.kit.aboard(q); if (!n && !t.length) return SL.left ? 'The truck is full' : 'Everything is on the truck'; pay(fee); emit('stack', { x: trailer.state.x, y: 3, z: trailer.state.z, kind: 'posts', n: 6 });
      return `The yard crew loaded the rest: ${cash(fee)}${lying().length ? '. One more load after this one' : ''}`;
    },
    step(dt) {
      const L = haul.load; if (!L) return; L.shopAt = here; L.shopMid ||= lotToWorld(shop, 0, -14); L.space = space; if (X.kit) X.kit.stowAt = () => (on || tidy()) && atTruck(); L.tidy = tidy(); L.cart = cart; if (guest) { L.shop = on; if (!on) outOf = false; else if (!outOf) { outOf = place = true; haul.getOut(); } else if (place && !haul.ride && !me.on && !me.hopping && st.mode === 'walk') { place = false; const p = SL.stand(); if (p) { me.jump(...p); haul.look(p[2]); } } if (on && sayT > 0 && (sayT -= dt) <= 0) greet(); return; }
      if (sayT > 0 && (sayT -= dt) <= 0) greet(); if (on && !inShopBox()) { const w = SL.left ? SL.crew() : ''; on = false; if (w && w !== 'The truck is full') hud.say(w, 5); }
      L.shop = on; if (L.byFoot) L.rest = rest();
      if (L.tidy && hypot(truck.state.x - site().x, truck.state.z - site().z) > 170) { const w = SL.leave(); if (w) hud.say(w, 5); }
    },
    pack: () => (on ? 1 : 0), hear(v) { const w = v === 1; if (w && !on) sayT = 0.4; on = w; },
    /** On the right: every kind, how many of it are on the truck, then the tools and what the crew would ask. */
    list() {
      const L = haul.load; if (L && tidy()) { const A = about(); if ((costT -= 1) < 0) { costT = 20; cost = fetchFee(A); } const T = [...A.tools.map((t) => up(BIG[t.id].the.replace('the ', ''))), ...(A.carts.length ? [A.carts.length > 1 ? `${A.carts.length} wheelbarrows of concrete` : 'Wheelbarrow of concrete'] : []), ...KINDS.filter((k) => A.piles.some((q) => q.k === k)).map((k) => up(name(k)))]; return T.length ? ['Clean up: load the truck', ...T, `Leave it and the yard crew picks it up: ${cash(cost)}`] : ['All cleaned up']; }
      if (!on || !L) return null; const n = rest(), out = [], done = []; if ((costT -= 1) < 0) { costT = 20; cost = SL.fee; }
      for (const k of KINDS) { const t = L.onTruck[k] || 0, a = (L.arm?.k === k ? L.arm.n : 0) + (L.held?.(k) || 0), all = t + a + n[k]; if (!all) continue; if (n[k] || a) out.push(`${up(name(k))}: ${t} of ${all}`); else done.push(name(k)); }
      for (const t of tools()) out.push(up(BIG[t.id].the.replace('the ', ''))); const full = n && KINDS.every((k) => !n[k] || !space(k, 1)) && KINDS.some((k) => n[k]);
      return [full ? 'The truck is full. Drive off' : out.length ? 'Load the truck' : 'All loaded. Drive off', ...out, ...(done.length ? [`On the truck: ${done.join(', ')}`] : []), ...(out.length && cost ? [`Drive off and the crew loads the rest: ${cash(cost)}`] : [])];
    },
    hint(K) {
      const L = haul.load; if (L && tidy()) {
        if (st.busy || me.on || haul.ride) return null; const to = L.spotFor(L.arm?.k), close = atTruck(), it = L.arm ? `the ${name(L.arm.k)}` : st.tool ? BIG[st.tool].the : st.carry === 'barrow' ? 'the wheelbarrow' : ''; if (it) return { h: close ? K('E', `Put ${it} on the truck`) : `Take ${it} to the truck`, mark: close ? null : to, loud: false };
        const A = about(), d = (x, z) => hypot(x - st.x, z - st.z), Q = [...A.tools.map((t) => [t.x, t.z, up(BIG[t.id].the.replace('the ', ''))]), ...A.carts.map((t) => [t.cur[0], t.cur[2], 'Wheelbarrow']), ...A.piles.map((q) => [q.x, q.z, up(name(q.k))])].sort((a, b) => d(a[0], a[1]) - d(b[0], b[1]))[0]; return Q ? { h: '', mark: [Q[0], 3, Q[1], Q[2]] } : null;
      }
      if (!on || !L || st.busy) return null; if (haul.ride) return { h: K('E', 'Get out and load'), mark: null }; if (me.on === truck) return SL.left ? { h: `${K('E', 'get out')}`, mark: undefined } : null; if (me.on) return L.forkHint(K) || { h: K('E', 'Get off'), mark: null };
      const to = L.spotFor(L.arm?.k), close = atTruck(); if (L.arm) { const it = L.arm.n === 1 ? 'it' : 'them'; return space(L.arm.k, 1) ? { h: close ? K('E', `Put ${it} on the truck`) : `${up(name(L.arm.k))}: to the ${to[3].toLowerCase()}`, mark: close ? null : to, loud: close } : { h: `The truck is full. ${K('E', `put ${it} down`)}`, mark: null, loud: true }; }
      if (st.tool) return { h: K('E', close ? `Put ${BIG[st.tool].the} on the truck` : `Put down ${BIG[st.tool].the}`), mark: close ? null : to, loud: close };
      // the nearest pile the truck has room for, not the kind a friend is carrying when there is another
      const pal = L.pal?.()?.k, d = (q) => hypot(q.x - st.x, q.z - st.z), Q = [...lying().filter((q) => space(q.k, 1)).map((q) => ({ x: q.x, z: q.z, w: d(q) + (q.k === pal ? 40 : 0), t: up(name(q.k)) })), ...tools().map((t) => ({ x: t.x, z: t.z, w: d(t) + 6, t: up(BIG[t.id].the.replace('the ', '')) }))].sort((a, b) => a.w - b.w)[0];
      return Q ? { h: K('B', 'The shop and the yard crew'), mark: [Q.x, 3, Q.z, Q.t] } : { h: '', mark: to };
    },
    /** Where the day begins: on foot between the truck and the piles. Everybody gets there in the same moment and has not seen the others yet, so each takes the free place of his own number, 3 ft or more from the ones before it. */
    stand() { const [cx, cz] = lotToWorld(shop, 0, -14), T = truck.at(0, 7), a = atan2(cx - T.x, cz - T.z), L = [], n = duo?.no || 0; for (const r of [13, 15, 17, 11]) for (const k of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) { const x = T.x + sin(a + k) * r, z = T.z + cos(a + k) * r; if (!world.free(x, z, 1.2) || L.some((q) => hypot(q[0] - x, q[1] - z) < 3)) continue; L.push([x, z, atan2(-(cx - x), -(cz - z))]); if (L.length > n) return L[n]; } return L.at(-1) || null; },
  };
  function greet() { hud.say('Load the truck. What you leave behind, the yard crew charges for', 6); }
  return SL;
}

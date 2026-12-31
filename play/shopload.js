// play/shopload.js: loading the truck by hand at the shop (Career). The Project's material lies in the shop's yard, a pile of each kind, and the
// company's tools stand beside it. Anybody carries it to the truck; what is left when the truck drives off the yard crew throws on, for money.
//
//   const SL = makeShopLoad({ X, co, shop, homes, inShopBox, room, weights, pay, tell })      made by play/careerplay.js, on every page
//   SL.first(L)      host: the load of a new Project. It is laid out at the shop, wherever the truck is. What is left over from the last one and fits this one stays on the truck
//   SL.visit()       host: the truck is at the shop: what is still missing lies ready again, and he can load
//   SL.tidy          the Project is over and he is still at it: tools, wheelbarrows and what is left over (the orange boxes too) go back on the truck, the same way.
//                    Also in a yard that waits overnight for its concrete: there only the tools, the rest stays for tomorrow
//   SL.stillOut()    everybody: what still lies in the yard, in words for the screen ('Band saw', 'Pipe in the orange box: 4'). [] means the yard is clear. Nothing at the shop counts
//   SL.waits()       everybody: what waits at the shop for the Project in hand, in words. [] when there is nothing to go there for
//   SL.stays()       everybody: what stays at the shop when the truck goes, in words. '' when nothing does
//   SL.loadOn()      everybody: is the next load on? true when nothing waits at the shop any more, or the truck takes no more of it
//   SL.leave()       host: the yard crew comes and gets what still lies in the yard, for money, also what nobody can reach. After it stillOut() is []. fetchFee(): what that costs now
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
  let on = false, stayT = 0, sayT = 0, outOf = false, place = false, met = false, cost = 0, costT = 0, now = null, last = null, paid = null, offT = 0;      // now, last: the load of this Project and of the one before it today, { L, spec }. paid: the load whose yard the crew has cleared
  const local = (x, z) => { const c = cos(shop.rot), s = sin(shop.rot), dx = x - shop.x, dz = z - shop.z; return [dx * c - dz * s, dx * s + dz * c]; };
  /** The shop's lot and the curb in front of it. */
  const here = (x, z) => { const [a, b] = local(x, z); return abs(a) < shop.w / 2 + 8 && b < 22 && b > -90; };
  /** What lies on the skid steer's forks: { k, n, there, up, his }, or null. there: at the shop. up: the machine stands on the trailer, so it rides along. his: somebody sits on it. The machine is the same one on every page. */
  const forks = () => { const m = X.loader, F = haul.load?.onF?.(); if (!F || !m.obj.visible) return null; const n = haul.load.onForks(F.k), up = haul.onDeck(m); return n > 0 ? { k: F.k, n, there: here(m.state.x, m.state.z), up, his: me.on === m || !!duo?.mates.some((q) => q.machine === m) } : null; };
  /** At the shop, on the forks, and it stays there when the truck drives off. idle: and nobody sits on it, so the yard crew gets at it. */
  const forksHere = (idle = false) => { const F = forks(); return F && F.there && !F.up && !(idle && F.his) ? F : null; }, withF = (n, F) => (F ? { ...n, [F.k]: (n[F.k] || 0) + F.n } : n), others = (k) => haul.load.others(k);
  const lying = () => haul.load?.loose.filter((q) => here(q.x, q.z)) || [], rest = () => { const n = Object.fromEntries(KINDS.map((k) => [k, 0])); for (const q of lying()) n[q.k] += q.n; return n; };
  const tools = () => [...(X.kit?.list.values() || [])].filter((t) => t.s === 'd' && here(t.x, t.z));
  /** Close enough to put something on the truck or the trailer. */
  const atTruck = () => !me.on && !!haul.load?.close(st.tool === 'mixbarrow' || st.carry === 'barrow' ? 7 : 1.5);      // the wheelbarrow is pushed ahead of him: its nose stops him 5 ft short
  /** How many more of a kind the truck takes, at the shop and in the yard. For a page that plays by itself the whole load is on it from the start, whatever its size: there what came off always goes back on. */
  const space = (k, n) => (!on && X.build?.auto ? n : fits(haul.load.onTruck, k, n, room(), weights(haul.load))), more = (want) => topOff(haul.load.onTruck, want, room(), weights(haul.load));

  // ── The Project is over: clearing the yard. there: around where the truck stood at this Project, and never at the shop, which can be nearer than that ──
  const there = (x, z) => { const q = site(); return !!q && !here(x, z) && hypot(x - q.x, z - q.z) < 420; };
  /** tidy: he has told them he is done. packs: things may go on the truck, from the last piece on. night: every post is in and the concrete cures: only the tools come along, the material stays for tomorrow. */
  const tidy = () => !on && !!site() && X.build.done, packs = () => tidy() || (!on && !!site() && !!X.yard?.up), night = () => !on && !!site() && !X.build.done && !X.build.pass && !!X.build.overnight, open = () => tidy() || night();
  const mine = duo ? duo.id : 'h', mate = (id) => duo?.mates.find((m) => m.id === id) || null, theirCart = (t) => !!t.data?.pusher && X.mh.pushed?.(X.you) !== t;
  const where = (t) => (t.s === 'd' || t.s === 'c' ? t : t.s === mine ? st : mate(t.s)?.state) || null;
  /** What still lies at the Project, or is in somebody's hands there: the company's tools, the yard's wheelbarrows, piles on the grass, what is in the orange boxes, armfuls. */
  function about() {
    const A = { tools: [], carts: [], piles: [], boxes: [], hands: [] }, L = haul.load, was = paid === L; if (!site() || !L) return A;      // was: the crew was here already. What a friend still holds never keeps anybody
    for (const t of X.kit?.list.values() || []) { const p = t.s !== 'a' && where(t); if (p && there(p.x, p.z) && !(was && mate(t.s))) A.tools.push(t); } if (night()) return A;
    for (const t of X.mh?.things?.values() || []) if (t.kind === 'barrow' && !t.gone && there(t.cur[0], t.cur[2]) && !(was && theirCart(t))) A.carts.push(t);
    for (const q of L.loose) if (there(q.x, q.z)) A.piles.push(q); for (const sp of L.spots) for (const k of KINDS) if (sp.have[k] > 0 && !(k === 'gate' && L.frame)) A.boxes.push({ sp, k, n: sp.have[k], x: sp.x, z: sp.z });
    for (const k of KINDS) { if (L.arm?.k === k) A.hands.push({ k, n: L.arm.n, who: '' }); const n = was ? 0 : others(k); if (n) A.hands.push({ k, n, who: L.pal?.(k)?.name || 'a friend' }); }
    { const F = forks(); if (F && !F.there && !F.up && !(was && F.his)) A.hands.push({ k: F.k, n: F.n, who: '', forks: true }); } return A;
  }
  const many = (A) => A.tools.length + A.carts.length + A.piles.length + A.boxes.length + A.hands.length, toolOf = (t) => up(BIG[t.id].the.replace('the ', ''));
  /** The same in words. A: what about() found. */
  function words(A) {
    const n = {}, add = (w, c) => { n[w] = (n[w] || 0) + c; }; for (const q of A.piles) add(up(name(q.k)), q.n); for (const q of A.boxes) add(`${up(name(q.k))} in the orange box`, q.n); for (const q of A.hands) add(`${up(name(q.k))} ${q.forks ? 'on the forks' : q.who ? `${q.who} has` : 'in your hands'}`, q.n);
    const my = X.mh?.pushed?.(X.you), T = [...A.tools.map((t) => (t.s === mine ? `${toolOf(t)} in your hands` : mate(t.s) ? `${toolOf(t)}: ${mate(t.s).name} has it` : toolOf(t))), ...A.carts.map((t) => (t === my ? 'Wheelbarrow in your hands' : 'Wheelbarrow'))], W = 'Wheelbarrow', w = T.filter((q) => q === W).length;      // the company's and the yard's own: both are just wheelbarrows to him
    return [...T.filter((q, i) => q !== W || T.indexOf(W) === i).map((q) => (q === W && w > 1 ? `${w} wheelbarrows` : q)), ...Object.entries(n).map(([w, c]) => `${w}: ${c}`)];
  }
  const fetchFee = (A = about()) => { const n = A.tools.length + A.carts.length + [...A.piles, ...A.boxes, ...A.hands].reduce((a, q) => a + ceil(q.n / ARM[q.k][0]), 0); return n ? COST.fetch + n * COST.armful : 0; };
  /** The wheelbarrow he pushes, up onto the truck. go false: only whether that can be done from here. */
  function cart(go = false) { if (!packs() || st.carry !== 'barrow' || !haul.load?.close(7)) return false; if (go) { const M = X.mh, t = M.pushed?.(X.you); M.park?.(X.you); if (t) M.takeOut(X.you, t); emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.5 }); emit('clang', { who: 'you', what: 'barrow', x: st.x, y: 3, z: st.z, q: 0.3 }); } return true; }

  // ── Where things lie: on open ground in front of the shop, 18 ft or more from the truck, and from the trailer, clear of the machines and of each other ──
  function places(items) {
    const T = inShopBox() ? truck.state : curb, hc = cos(T.heading), hs = sin(T.heading), bed = { x: T.x + hs * 7, z: T.z + hc * 7 }, back = { x: T.x + hs * 24, z: T.z + hc * 24 }, L = [], hw = shop.w / 2 - 6, turn = shop.rot, open = (x, z, a, b) => [[0, 0], [a, 0], [-a, 0], [0, b], [0, -b], [a, b], [-a, -b], [a, -b], [-a, b]].every(([u, v]) => { const [p, q] = lotToWorld(shop, x + u, z + v); return world.free(p, q, 0.7); });
    for (const it of items) {
      const [a, b] = it.size; let best = null, bs = 1e9; for (let z = -5; z >= -72; z -= 2) for (let x = -hw + a; x <= hw - a; x += 2) {
        const [wx, wz] = lotToWorld(shop, x, z), d = min(hypot(wx - bed.x, wz - bed.z), hypot(wx - back.x, wz - back.z)), s = abs(d - 26) + (d < 18 ? 60 : 0); if (s >= bs) continue;
        if (homes().some(([p, q]) => abs(p - x) < a + 6 && abs(q - z) < b + 6.5) || L.some((o) => abs(o.x - x) < o.a + a + 2.5 && abs(o.z - z) < o.b + b + 2.5) || !open(x, z, a, b)) continue; best = { x, z, a, b, wx, wz }; bs = s;
      }
      if (best) { L.push(best); it.at = [best.wx, best.wz, turn]; } else { const u = 12, v = 24 + L.length * 4 - 8; it.at = [T.x + hc * u + hs * v, T.z - hs * u + hc * v, turn]; L.push({ x: 1e6, z: 1e6, a: 0, b: 0 }); }      // no room at all: beside where the trailer stands when the truck is here
    } return items;
  }
  /** What the Project still wants and nobody has: not on the truck, in a box, in anybody's arms, on the forks, rolling off the truck or lying anywhere. */
  function missing(L) { const n = {}; for (const k of KINDS) { const want = L.spots.reduce((a, sp) => a + max(0, (sp.want[k] || 0) - (sp.used[k] || 0) - (sp.have[k] || 0)), 0); n[k] = max(0, want - (L.onTruck[k] || 0) - L.loose.reduce((a, q) => a + (q.k === k ? q.n : 0), 0) - (L.arm?.k === k ? L.arm.n : 0) - others(k) - L.onForks(k) - L.withCrew(k) - (haul.shed?.down || []).reduce((a, q) => a + (q.k === k && !q.gone ? q.n : 0), 0)); } return n; }
  /** Is it the same stuff? Bags of concrete and 2x4s are the same everywhere. The rest goes by the kind of fence, how high it is and its colour and weight. */
  const sort = (S, k) => { const f = S.temp ? 'temp' : S.farm ? 'farm' : S.wood ? 'wood' : S.panel ? 'panel' : 'chain'; if (k === 'concrete') return S.temp ? 'sandbags' : 'concrete'; if (f === 'wood' && k === 'pipe') return '2x4'; return [f, k, k === 'pipe' && f === 'chain' ? '' : S.height, S.colour, S.weight, S.style, S.barb].join(); };
  /** What is on the truck from the Project before this one and goes into this one too: no more of it than it takes. */
  const leftOver = (want) => Object.fromEntries(KINDS.map((k) => [k, last && !(k === 'gate' && last.L.frame) && sort(last.spec, k) === sort(X.fence.spec, k) ? min(last.L.onTruck[k] || 0, want[k] || 0) : 0]));
  /** The truck has something on it and takes no more of what waits, on the ground or on the forks. */
  const full = () => { const n = withF(rest(), forksHere()), L = haul.load, w = weights(L); return KINDS.some((k) => n[k] > 0) && KINDS.every((k) => !n[k] || fits(L.onTruck, k, 1, room(), w) < 1); };
  /** What stays at the shop when the truck goes, in words: '' when nothing does. */
  const stays = () => { const F = forksHere(); return F || lying().length ? `One more load after this one${F ? `. On the forks: ${name(F.k)}, ${F.n}` : ''}` : ''; };
  function putOut(n, T = []) {
    const L = haul.load, was = new Map(lying().map((q) => [q.k, q])), items = [...KINDS.filter((k) => n[k] > 0 && !was.has(k)).map((k) => ({ k, n: n[k], size: X.fence.spec.temp && (k === 'panel' || k === 'gate') ? FLAT : SIZE[k] })), ...(T.length ? [{ T, size: [T.length * 2, 2.5] }] : [])];
    for (const k of KINDS) if (n[k] > 0 && was.has(k)) L.more(was.get(k), n[k]);
    for (const it of places(items)) if (it.k) L.stock(it.k, it.n, ...it.at); else X.kit.yardOut(T, it.at);
  }

  const SL = {
    get on() { return on; }, here, rest, atTruck, get left() { return lying().reduce((a, q) => a + q.n, 0) + (forksHere(true)?.n || 0) + tools().length; },
    /** What the yard crew asks for what is still lying here and fits: by the armful, one for each tool. */
    get fee() { const L = haul.load; if (!L || !on) return 0; const f = more(withF(rest(), forksHere(true))); return COST.armful * (KINDS.reduce((a, k) => a + ceil((f[k] || 0) / ARM[k][0]), 0) + tools().length); },
    get tidy() { return open(); }, about, fetchFee, /** How many things still lie at the Project. */ get lying() { return open() ? many(about()) : 0; }, stillOut: () => (open() ? words(about()) : []),
    stays, waits() { const L = haul.load; if (!L || X.build.done) return []; const n = rest(); return [...KINDS.filter((k) => n[k] > 0).map((k) => `${up(name(k))}: ${n[k]}`), ...(L.frame && L.rest?.gate > 0 && !n.gate ? ['The frame of the slide gate'] : []), ...[forksHere()].filter(Boolean).map((F) => `${up(name(F.k))} on the forks: ${F.n}`), ...tools().map(toolOf)]; },
    loadOn: () => !!haul.load && (!SL.waits().length || full()),
    /** The yard crew clears what still lies in the yard, whoever has it in his hands. Answers what to say, '' when there was nothing. The tools go on the truck, the rest back to the shop. */
    leave() {
      if (guest || !open()) return ''; const A = about(), fee = fetchFee(A), n = many(A), L = haul.load; for (const t of A.tools) { if (t.s === mine) st.tool = st.prop = null; X.kit.aboard(t); }
      for (const t of A.carts) { if (theirCart(t)) continue; if (X.mh.pushed?.(X.you) === t) X.mh.park?.(X.you); X.mh.takeOut(X.you, t); } for (const q of A.piles) L.fewer(q, q.n); if (!night()) { L.emptied(); L.letGo(); if (A.hands.some((q) => q.forks) && (me.on === X.loader || !forks()?.his)) X.loader.forks.load = null; if (fee) L.crewTakes(); } if (!fee) return ''; paid = L;
      pay(fee, 'The yard crew, picking up'); return `The yard crew picks up what you left there: ${cash(fee)}${lefts(n)}`;
    },
    /** up: everything is up there already and he only goes to tell them: the tools stay on the truck. */
    first(L, up = false) {
      if (L !== now?.L) { last = now; now = { L, spec: X.fence.spec }; }      // only a load he was given counts as the last one: the page starts with one of its own, before he has picked a call
      const all = { ...L.onTruck, ...(L.frame ? { gate: 0 } : null) }, at = inShopBox(), n = {};
      if (!at && (X.bot || X.build.auto)) { const f = more(all), left = {}; let c = 0; for (const k of KINDS) { L.onTruck[k] = f[k] || 0; left[k] = max(0, all[k] - L.onTruck[k]); c += ceil(L.onTruck[k] / ARM[k][0]); } L.refresh(); putOut(left); if (c) pay(c * COST.armful); return; }      // a page that plays by itself drives straight on
      const keep = leftOver(all); for (const k of KINDS) { L.onTruck[k] = keep[k]; n[k] = max(0, all[k] - keep[k]); } L.noFrame = L.frame && !at; L.refresh(); if (at) on = true;
      putOut(n, at && !last && !up ? [...(X.kit?.list.values() || [])].filter((t) => t.s === 'a' && !BIG[t.id].always) : []); if (at) sayT = 0.4;      // the tools stand there in the morning. After that they are on the truck: he put them there
    },
    visit() { const L = haul.load; if (!L || on || !inShopBox()) return; const f = L.noFrame; L.noFrame = false; putOut(missing(L)); if (lying().length || forksHere() || tools().length) { on = true; sayT = 0.4; } else if (f) hud.say('The yard crew put the gate frame on the trailer', 5); },
    crew() {
      const L = haul.load; if (!L || !on) return ''; const fee = SL.fee, F = forksHere(true), f = more(withF(rest(), F)); let n = 0; for (const k of KINDS) { let c = f[k] || 0; n += c; for (const q of lying()) if (q.k === k && c > 0) { const u = min(c, q.n); L.fewer(q, u); L.onTruck[k] += u; c -= u; } if (F?.k === k && c > 0) { const u = min(c, F.n); L.onTruck[k] += u; X.loader.forks.load = F.n > u ? { k, n: F.n - u } : null; } } L.refresh();
      const t = tools(); for (const q of t) X.kit.aboard(q); if (!n && !t.length) { const H = forksHere(); return SL.left ? 'The truck is full' : H ? `The rest is on the forks: ${name(H.k)}, ${H.n}` : 'Everything is on the truck'; } pay(fee); emit('stack', { x: trailer.state.x, y: 3, z: trailer.state.z, kind: 'posts', n: 6 });
      return `The yard crew loaded the rest: ${cash(fee)}${stays() && `. ${stays()}`}`;
    },
    /** Host: a machine comes along after all, so the truck takes less: what no longer fits lies at the shop again. How many pieces that is. */
    trim() { const L = haul.load; if (!L || guest || !inShopBox()) return 0; const w = weights(L), keep = topOff(Object.fromEntries(KINDS.map((k) => [k, 0])), L.onTruck, room(), w), n = {}; let c = 0; for (const k of KINDS) { n[k] = max(0, (L.onTruck[k] || 0) - (keep[k] || 0)); c += n[k]; L.onTruck[k] -= n[k]; } if (c) { L.refresh(); putOut(n); on = true; } return c; },
    step(dt) {
      const L = haul.load; if (!L) return; L.shopAt = here; L.shopMid ||= lotToWorld(shop, 0, -14); L.space = space; if (X.kit) X.kit.stowAt = () => (on || packs() || night()) && atTruck(); L.tidy = packs(); L.cart = cart; if (guest) { L.shop = on; if (stayT > 0 && (stayT -= dt) <= 0 && !on && !inShopBox() && !X.build.done && stays()) hud.say(stays(), 5); if (!on) outOf = false; else if (!outOf) { outOf = true; if (haul.ride) { place = !met; met = true; haul.getOut(); } } else if (place && !haul.ride && !me.on && !me.hopping && st.mode === 'walk') { place = false; const p = SL.stand(); if (p) { me.jump(...p); haul.look(p[2]); } } if (haul.offForks && !on && (offT += dt) > 5.5) { hud.say(haul.offForks, 5); haul.offForks = ''; } if (!haul.offForks) offT = 0; if (on && sayT > 0 && (sayT -= dt) <= 0) greet(); return; }
      if (haul.offForks && !on && sayT <= 0 && (offT += dt) > 5.5) { hud.say(haul.offForks, 5); haul.offForks = ''; } if (!haul.offForks) offT = 0; if (sayT > 0 && (sayT -= dt) <= 0) greet(); if (on && !inShopBox()) { const c = SL.fee, w = c || tools().length ? SL.crew() : stays(); on = false; if (w) hud.say(w, 5); }
      L.shop = on; L.tidy = packs(); /* again: he may just have left the shop, for a yard where everything is up already */ if (L.byFoot) { L.rest = withF(rest(), forksHere()); if (L.noFrame) L.rest.gate = 1; }
    },
    pack: () => (on ? 1 : 0), hear(v) { const w = v === 1; if (w && !on) sayT = 0.4; if (on && !w) stayT = 1.5; /* what the crew took along is here by then */ on = w; },
    /** On the right: every kind, how many of it are on the truck, then the tools and what the crew would ask. */
    list() {
      const L = haul.load; if (L && open()) { const A = about(), T = words(A), late = night(); if ((costT -= 1) < 0) { costT = 20; cost = fetchFee(A); } return T.length ? [late ? 'Before the next call: tools on the truck' : 'Clean up: load the truck', ...T, `Or the yard crew picks it up: ${cash(cost)}`] : late ? null : ['All cleaned up']; }
      if (!on || !L) return null; const n = rest(), F = forks(), out = [], done = []; if ((costT -= 1) < 0) { costT = 20; cost = SL.fee; }
      for (const k of KINDS) { const t = (L.onTruck[k] || 0) + (F?.k === k && F.up ? F.n : 0), a = (L.arm?.k === k ? L.arm.n : 0) + others(k) + (F?.k === k && !F.up ? F.n : 0), all = t + a + n[k]; if (!all) continue; if (n[k] || a) out.push(`${up(name(k))}: ${t} of ${all}${F?.k === k && !F.up ? `, ${F.n} on the forks` : ''}`); else done.push(name(k)); }
      for (const t of tools()) out.push(up(BIG[t.id].the.replace('the ', ''))); 
      return [upThere() ? 'Nothing to load. Drive there and tell them' : full() ? 'The truck is full. Drive off' : out.length ? 'Load the truck' : 'All loaded. Drive off', ...out, ...(done.length ? [`On the truck: ${done.join(', ')}`] : []), ...(out.length && cost ? [`Drive off and the crew loads the rest: ${cash(cost)}`] : [])];
    },
    hint(K) {
      const L = haul.load; if (L && open()) {
        if (st.busy || me.on || haul.ride) return null; const to = L.spotFor(L.arm?.k), close = atTruck(), it = L.arm && !night() ? `the ${name(L.arm.k)}` : st.tool ? BIG[st.tool].the : st.carry === 'barrow' ? 'the wheelbarrow' : ''; if (it) return { h: close ? K('E', `Put ${it} on the truck`) : st.carry === 'barrow' ? K('E', 'Put the wheelbarrow down') /* the arrow says where to */ : `Take ${it} to the truck`, mark: close ? null : to, loud: false };
        const A = about(), d = (x, z) => hypot(x - st.x, z - st.z), Q = [...A.tools.filter((t) => t.s === 'd').map((t) => [t.x, t.z, toolOf(t)]), ...A.carts.filter((t) => !t.data?.pusher).map((t) => [t.cur[0], t.cur[2], 'Wheelbarrow']), ...A.piles.map((q) => [q.x, q.z, up(name(q.k))]), ...A.boxes.map((q) => [q.x, q.z, 'Orange box']), ...(A.hands.some((q) => q.forks) ? [[X.loader.state.x, X.loader.state.z, 'On the forks']] : [])].sort((a, b) => d(a[0], a[1]) - d(b[0], b[1]))[0]; return Q ? { h: '', mark: [Q[0], 3, Q[1], Q[2]] } : null;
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
  /** The yard he goes to is all up: nothing to load, he only tells them. */
  function upThere() { return !!X.yard?.up && !SL.left; }
  function greet() { const c = SL.word || ''; SL.word = ''; const w = haul.offForks; haul.offForks = ''; hud.say(c + (w ? `${w}${upThere() ? '' : '. Load the truck'}` : upThere() ? 'Nothing to load today. Drive there and tell them you\'re done' : 'Load the truck. What you leave behind, the yard crew charges for'), c ? 9 : 6); }
  return SL;
}

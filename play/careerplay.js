// play/careerplay.js — Career K1 on the page: the morning at the shop, the board, the machine on the trailer, the next call
// without a reload, the shop to go back to, sundown and the end-of-day card. The book and the clock are play/career.js.
//   boot()                   before the town is drawn: the company, today's board, every call's yard dressed, the curbs cleared
//   parkAt(B, world)         where the truck stands in the morning: at the shop's curb
//   aim(S, lot, world)       the street's customer is now this lot (its curb is where the truck parks)
//   makeCareer(X)            the rest, once the page is built. X: what main.js has (getters for the Project in hand)
// With a friend (friend.html?career=1, plans/NEXT-career2.md): one company, the host's. The same code runs on the friend's page with
// guest = true: it is told everything (pack, 20 times a second only what changed), draws it, asks (remote), and never saves anything.
import * as THREE from 'three';
import { makeStreet, siteOf, lineOf } from '../gen/street.js';
import { dressProject } from '../gen/project.js';
import { sortSolids } from '../gen/solids.js';
import { lotToWorld } from '../gen/lot.js';
import { newSeed } from '../gen/rand.js';
import { clearBehind, LONG } from './curb.js';
import { pack, unpack, jobSeed } from './town.js';
import { drivenWords } from '../gen/project.js';
import { KINDS } from './spots.js';
import { CALM_LOADS_THE_TRUCK } from './load.js';
import { loadCompany, newCompany, saveCompany, morning, finish, bank, endDay, tick, sundown, leftToday, routeTo, curbOf, carsInWay, clearDrive, clockWords, DAY, MACHINES, digs, kindWord, fame, bid, askFor, priceAll, needsPounder } from './career.js';
import { BIG, STEPPED, LEVELS, TOP, ROOM, roomOf, toolsFor, kindsOfCall, buyTool, upTool, levelOf, nextOf, titleOf, loadTool, packFor, timesOf } from './toolrules.js';
import { makePics } from './toolpics.js';
import { SKINS } from '../shared/skins.js';
import { makeShop, cardKeys, daySheet } from './shopcard.js';
import { makeShopLoad } from './shopload.js';
import { book, owns, has, rent, short, goodOf, due, payLawn, rutsLeft, perkOf, loadOf, loadsFor, bulkOf, weights, dropOff, pairOf, pairWords, baseOf, based, swapWords } from './spend.js';
import { emit, on } from '../shared/bus.js';
import { thePad } from '../shared/pads.js';
import { billOf, sharesOf, billRows } from './paid.js';
import { READY, COST, LONG as DAYS } from './prices.js';
import { costWords } from '../fence/grade.js';
import { rate, review, reviewOf, starsOf, starRow, nameLine } from './stars.js';
import { RANKS, WORD, ASK } from './prices.js';
import { MOODS, weighOf } from './moods.js';
import { isTall } from '../fence/model.js';
import { CAST } from './castwords.js';
import { noteOf, storyLine } from './story.js';
import { isLong, staysOpen, packSite, openSite, siteFence, siteWords, waitWords, idleOn, tidySites } from './site.js';
export { isLong };
import { WX, saysOf } from './weather.js';
import { mapHtml, wireMap } from './townmap.js';
import { bidsOn } from './rival.js';
import { inspects, makeRay } from './ray.js';
import { RIVAL, PAY } from './prices.js';
import { makeOuts } from './outplay.js';
import { closeOuts } from './outsim.js';
import { outAt } from './out.js';
import { crewTook } from '../duo/drivework.js';
import { tallyDay } from '../duo/seats.js';
import { byMachine } from '../fence/driven.js';
import { TOOLS, TOOL_OF, CUT } from '../fence/now/dials.js';
import { vary } from './groove.js';
import { beatOn } from '../fence/now/grammar.js';

/** What the yard crew asks for a machine (a pile or a tool: COST in play/prices.js). deck: onto the trailer or off it, at the shop. fetch: out of a yard, when he can't or won't: they drive out with a winch. More than doing it himself, less than a third of what the cheapest pair of machines costs to rent for a day, so it is never the end of him. */
export const MEN = { deck: 20, fetch: 60 };
/** Big posts to dig and no machine here with an auger. */ const BIG_DIG = 'The big posts take a machine with an auger. There is one at the shop';
/** And for the post pounder alone, out of a yard or out to one: they drive out for it, and it is one thing, like a big tool. */
export const COME = COST.fetch + COST.armful;

const LS = (() => { try { return localStorage; } catch { return null; } })(), seed6 = () => newSeed() % 1000000, $ = (id) => document.getElementById(id);
const cash = (v) => `${Math.round(v) < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-CA')}`, { hypot, atan2, abs } = Math;

/** What came over the link goes on cards: nothing in it may be read as a tag. */
const plain = (o) => JSON.parse(JSON.stringify(o ?? null).replace(/[<>]/g, ''));
export function boot(duo = null) {
  const G = duo?.guest ? parent.PHLINK.yard : null, co = (G ? loadCompany({ getItem: () => G.co }) : loadCompany(LS)) || newCompany(seed6()); if (G?.sites) Object.assign(co.sites, tidySites(G.sites)); /* what was begun since this morning and stands there half done */ let day = morning(co, seed6);
  if (!G && !leftToday(co, day.calls).length) { closeOuts(co, day.calls, day.S0, { hour: co.today.hour }); endDay(co, true); day = morning(co, seed6); }      // the whole board was done but the day never ended: a new morning
  if (!G) { saveCompany(co, LS); if (duo) parent.PHLINK.day(JSON.stringify(co)); }      // the friend starts from the very same morning: same town, same board
  for (const c of day.calls) if (co.sites[c.at]?.dr) { c.J0 = c.J; c.J = c.Jd = driveAll(c.J); }      // begun with every post driven: it stays that way
  const old = new Set(Object.keys(co.done)), left = leftToday(co, day.calls), first = left.find((c) => c.at === co.today.at) || left[0], S = makeStreet(day.seed, first.at), shop = S.sites.find((l) => l.shop);
  for (const c of [...left, ...day.calls.filter((q) => outAt(co, q.at))]) { const lot = S.sites.find((l) => l.key === c.at); dressProject(lot === S.customer ? S : siteOf(S, lot), c.J); clearDrive(S, lot, c.J); }      // every call's sheds, pools and trees, before the town is drawn
  const lots = [shop, ...left.map((c) => S.sites.find((l) => l.key === c.at))], gone = new Set(carsInWay(S, lots));
  if (gone.size) { S.cars = S.cars.filter((c) => !gone.has(c)); S.solids = S.solids.filter((o) => !gone.has(o.of)); } sortSolids(S);
  const since = G ? Object.fromEntries(Object.entries(G.done || {}).filter(([k, v]) => /^[a-z]\d+$/.test(k) && typeof v === 'string')) : null; if (since) Object.assign(co.done, since);      // came in later in the day: what went up since this morning
  return { old, since, co, day, calls: day.calls, seed: day.seed, S, shop, first, project: first.J, book: { done: co.done, money: co.money } };
}
/** The same call with every post driven by the machine (gen/project.js gives some calls that by themselves). */
function driveAll(J) { const spec = { ...J.spec, driven: 'machine' }, was = drivenWords(J.spec), now = drivenWords(spec); return { ...J, spec, words: was ? J.words.replace(was, now) : J.words.replace(', ', `${now}, `) }; }
/** The yards of several days he is not at this morning: [address, fence]. */
export function halfBuilt(B, S) { const out = []; for (const c of B.calls) { const r = B.co.sites[c.at], lot = S.sites.find((l) => l.key === c.at); if (!r || !lot || c.at === S.at || B.co.done[c.at] !== undefined) continue; try { out.push([c.at, siteFence(S, lot, c.J, r, jobSeed(S, B.seed, lot))]); } catch (e) { console.warn('A half built fence could not be shown:', e); } } return out; }
export function parkAt(B, world) { const T = curbOf(B.shop); clearBehind({ truck: T }, world, LONG); return T; }
export function aim(S, lot, world) { S.customer = lot; S.at = lot.key; S.line = lineOf(lot); S.num = lot.num; S.truck = curbOf(lot); clearBehind(S, world, LONG); }

export function makeCareer(X) {
  const { boot: B, S, world, scene, truck, auger, loader, ex, me, haul, hud } = X, duo = X.duo || null, guest = !!duo?.guest, up = duo ? parent.PHLINK : null, co = B.co, calls = B.calls, shop = B.shop, rigs = [auger, loader, ex], hs = shop.house;
  const trailer = haul.trailer; if (co.wear) { truck.wear = co.wear.truck; trailer.wear = co.wear.trailer; }      // yesterday's dents and mud are still on it
  const driven = co.use.truck;      // the truck he is in today: a new one is his from the next morning on (play/main.js)
  const calm = () => !X.how.level, save = () => { if (guest) return false; co.wear = { truck: truck.wear, trailer: trailer.wear }; return saveCompany(co, LS); }, lotOf = (at) => S.sites.find((l) => l.key === at), left = () => leftToday(co, calls);
  let handSaid = false, phase = 'morning', going = null, note = [0, ''], heard = '', noted = 0, packed = '', packT = 0, current = null, banked = null, seen = false, inBox = false, saveT = 5, dusk = null, pickAt = B.first.at, machine = co.machine;
  // want: the machine that has to go up on the trailer at the shop. next: the call he took, while he is still on his way to the shop for its load. packing: he is loading up to leave a yard that stays as it stands
  let want = null, next = null, packing = false, wasOut = false, wasIn = false, wantUp = false, rode = null, noStar = false, duskSaid = null, outT = 0, outL = [];
  // ── where each machine lives on the shop's apron ──
  const homeOf = new Map(); for (const [m, lx, lz, fx, fz] of [[auger, hs.x0 + 9, -11, hs.x0 + 9, -6], [loader, hs.x0 + 29, -11, hs.x0 + 34, -11], [ex, hs.x0 + 19.5, -13, hs.x0 + 19.5, -8]]) { const [x, z] = lotToWorld(shop, lx, lz), [a, b] = lotToWorld(shop, fx, fz); homeOf.set(m, [x, z, atan2(-(a - x), -(b - z))]); }
  const park = (m) => { if (m.bit) m.bit.depth = -0.6; m.place(...homeOf.get(m)); }, atShop = (m) => { const h = homeOf.get(m); return hypot(m.state.x - h[0], m.state.z - h[1]) < 45; };
  park(auger); const rigOf = (id) => rigs.find((m) => m.kind === id) || auger, digsM = (m) => !!m?.digs, nameOf = (m) => m.name || 'auger';
  // ── a machine that is neither his nor rented today is not here at all: it stands at the rental place, out of town ──
  const away = (m) => { m.obj.visible = false; m.place(0, -9999, 0); world.remove(m.solid); }, bring = (id) => { const m = rigs.find((q) => q.kind === id); if (m && !m.obj.visible) { m.obj.visible = true; park(m); haul.gear?.settle(); } };
  for (const m of [loader, ex]) if (!has(co, m.kind)) away(m);
  // ── the post pounder (play/gear.js): a piece that goes on the mini excavator or the skid steer. He hooks it up and takes it there himself, on the machine or not at all. Where it is, is asked of gear; from here it is put
  // somewhere only for its first place at the shop, by a crew that is paid for it, and by the crew's drop-off ──
  /** Does this call still take it? Not in a yard he goes back to with every post of the machine in. The host's page works it out and tells a friend's: gone1 = the address of the yard they are at, allIn = what the friend's page has heard. */
  let gone1 = '', allIn = new Set(); const needsPound = (c) => { const r = co.sites[c.at]; if (c.pdJ !== c.J || c.pdR !== r) { c.pdJ = c.J; c.pdR = r; c.pd = needsPounder(co, S, c); } return c.pd && !allIn.has(c.at); }, rigOff = () => { if (X.fence.rig && phase === 'work' && current && S.at === current.at && allIn.has(current.at)) X.fence.rig = null; };
  // poundOn: the kind of machine he takes for it on this Project. pickP: the one he picked on the morning card, when there is nothing to dig. drop: the machine the crew dropped off in the yard with the pounder by it, because the walk-behind auger has the trailer: it is theirs to fetch again
  let poundOn = '', pickP = '', drop = null, dropped = false; const POUND = 'pounder', gear = haul.gear || null, piece = (k = POUND) => gear?.pieces.find((q) => q.k === k) || null, poundM = () => rigOf(poundOn || baseOf(co, POUND)), kindFor = (c) => (!holes(c) ? baseOf(co, POUND, pickP) : machine === 'auger' ? baseOf(co, POUND) : machine);
  /** The game as it was before he did all this by hand (?vary=0, ?beat=0): the pounder is on from the start and never empty. */ const oldWay = () => !(vary.on && beatOn);
  /** What the day's rent for it comes to on this call, before he takes it. '' : it takes none. */
  const poundWords = (c, br = '<br>') => { if (!needsPound(c)) return ''; const P = pairOf(co, POUND); return `${br}<b>Takes the post pounder</b>, on a mini excavator or a skid steer: ${P.sum ? `${pairWords(P, cash)} rent today` : 'you have both today'}`; };
  // ── The road (round 32). What the rest of the game knows about the end of a Project and the next load: each question in one place ──
  /** Everything is up (yard.up, play/handover.js), and he has told them: that is when the Project is over and paid. */
  const told2 = () => !!X.build.done, isUp = () => !!X.yard.up || !!X.build.done;
  /** Does the truck load itself? Only on Calm, and only with that switch on (CALM_LOADS_THE_TRUCK in play/load.js: it is off). And for a page that plays by itself. */
  const selfLoads = () => (calm() && CALM_LOADS_THE_TRUCK) || !!X.build?.auto;
  /** Is the next load on the truck? */
  const nextLoaded = () => SL.loadOn();
  /** What lies in a yard he is done with, in words: the tools, the wheelbarrows, the piles, the boxes. Never what lies at the shop. */
  const lyingHere = () => SL.stillOut();
  /** A yard from another day where everything is up and only the telling is left: no load, no machine. */
  const upOf = (c) => !!siteRec(c)?.up, holes = (c) => c.digs && !upOf(c);
  /** The big tools that are not on the truck and not at the shop: on the grass, or in somebody's hands. A yard he comes back to keeps its material, but the tools come along. */
  const toolsHere = () => [...(X.kit?.list.values() || [])].filter((t) => { if (t.s === 'a' || BIG[t.id].always) return false; const p = t.s === 'd' || t.s === 'c' ? t : duo && t.s !== duo.id ? duo.mates.find((m) => m.id === t.s)?.state : me.state; return !!p && !SL.here(p.x, p.z); });
  const cap = (w) => w[0].toUpperCase() + w.slice(1), some = (L) => (L.length > 3 ? `${L.slice(0, 3).join(', ')} and ${L.length - 3} more` : L.join(', ')).toLowerCase();
  // ── the machines on the road: he drives them up onto the trailer and down again himself ──
  /** All the way up on the deck, not on the ramps. */
  const up1 = (m) => !!m && haul.onDeck(m) && trailer.local(m.state.x, m.state.z).lz < trailer.spec.back - 1, sat = (m) => me.on === m || !!duo?.mates.some((q) => q.machine === m);
  /** At the shop: in its place, on the lot, or by the trailer while that stands there. */
  const homeSide = (m) => atShop(m) || SL.here(m.state.x, m.state.z) || (inShopBox() && hypot(m.state.x - trailer.state.x, m.state.z - trailer.state.z) < 60);
  /** The shop's yard, or by the trailer while that stands at the shop. */
  const homeAt = (x, z) => SL.here(x, z) || (inShopBox() && hypot(x - trailer.state.x, z - trailer.state.z) < 60);
  /** The machines that are with him and stand in the yard: { m, name, x, z }. Not the one the crew dropped off: they fetch it. */
  const rigsOut = () => rigs.filter((m) => m !== drop && m.obj.visible && has(co, m.kind) && !up1(m) && !homeSide(m)).map((m) => ({ m, name: nameOf(m), x: m.state.x, z: m.state.z }));
  /** The post pounder by itself on the grass, and not at the shop: gear's piece, or null. On a machine it is where the machine is. */
  const poundOut = () => { const q = !drop && piece(); return q && q.where === 'grass' && !homeAt(q.x, q.z) ? q : null; };
  /** What is still out in the yard they are at, in words. [] : he can go. */
  function stillOut() { if (!current || phase !== 'work' || going) return []; return [...rigsOut().map((q) => cap(q.name)), ...(poundOut() ? ['Post pounder'] : []), ...(told2() ? lyingHere() : toolsHere().map((t) => cap(BIG[t.id].the.replace('the ', ''))))]; }
  /** The same for the screen: looked up four times a second. */
  const outNow = () => outL;
  /** What has to go up on the trailer now, a machine as rigsOut has it, or null. pound: the post pounder lies there by itself and goes along. loose: it is only that: m is on the trailer already. */
  function goesUp() {
    if (selfLoads() || phase !== 'work' || going) return null; const shop1 = inShopBox(); if (!shop1 && !told2() && !packing) return null; const pound = shop1 ? poundHome() : poundOut(), q = shop1 ? (want && !up1(want) ? { m: want, name: nameOf(want), x: want.state.x, z: want.state.z } : null) : rigsOut()[0] || null;
    return q ? { ...q, pound } : pound ? { m: null, name: 'post pounder', x: pound.x, z: pound.z, pound, loose: true } : null;
  }
  /** Panels next, and a machine or the post pounder still on the trailer: it comes off here. */
  const goesOff = () => !selfLoads() && phase === 'work' && !going && busy() && inShopBox() && !!X.fence.spec.temp && ((!!haul.cargo && haul.onDeck(haul.cargo)) || piece()?.where === 'deck');
  haul.goesUp = (m) => (inShopBox() ? m === want || (!!m?.pounds && poundGoes()) : isUp() || packing || (!!m?.pounds && !postsLeft()));      // or every post is in: it has nothing left to do here
  const postsLeft = () => X.fence.posts.some((p) => p.state !== 'set' && byMachine(X.fence, p)), marksLeft = () => X.fence.posts.some((p) => p.state === 'mark' && !p.driven && !p.plate);
  /** Does the pounder have to come along to the Project in hand? Not where the crew dropped it off. */
  const poundGoes = () => busy() && !drop && !!gear && needsPound(current) && postsLeft();
  /** It has to come along and still lies at the shop, or a machine there that stays behind has it on: gear's piece, or null. */
  const poundHome = () => { if (!poundGoes()) return null; const q = piece(), w = gear.wearer(); return q && (w ? w !== want && !up1(w) && !sat(w) && homeSide(w) : q.where === 'grass' && homeAt(q.x, q.z)) ? q : null; };
  /** A clear place for it by a machine that stands at x, z facing h: the first of the places of L (to the right, back) with room for it. shop: also clear of where the others belong there. */
  const clearBy = ([x, z, h], L, shop = null) => { const s = Math.sin(h), c = Math.cos(h), at = ([a, b]) => ({ x: x + a * c + b * s, z: z - a * s + b * c, h }), mid = (q) => [q.x - s * 2.3, q.z - c * 2.3], ok = (q) => { const [a, b] = mid(q); return world.free(a, b, 2.7) && (!shop || [...homeOf].every(([m, p]) => m === shop || hypot(p[0] - a, p[1] - b) > 6.5)); }; return L.map(at).find(ok) || at(L[0]); }, SIDES = [[7.4, -2], [-7.4, -2], [7.4, 3], [-7.4, 3], [9.5, -4], [-9.5, -4], [0, 12], [0, -15], [12, 6], [-12, 6]];
  /** Its place at the shop: in the grass beside the machine it goes on. */
  const homeOfIt = (m = poundM()) => ({ ...clearBy(homeOf.get(m), SIDES, m), kind: m.kind }), lay = (to) => { packed = ''; return gear.place(POUND, to); };
  /** Everything about it that has to be right all the time (host). His or rented: it lies at the shop. Which machine he takes for it follows from what he does: the one he hooked it up on, or drove up. */
  function pound1() {
    if (guest || !gear) return; const q = piece(), P = has(co, POUND); if (P && q.where === 'gone') lay(homeOfIt()); else if (!P && q.where !== 'gone') lay('gone'); if (going || phase !== 'work') return; if (drop && !busy()) takeBack();
    { const e = piece('exauger'); if (e?.where === 'grass' && ex.obj.visible && homeSide(ex) && !homeAt(e.x, e.z)) gear.place('exauger', clearBy([ex.state.x, ex.state.z, ex.state.heading], SIDES)); } if (!poundGoes()) return;
    if (!marksLeft()) { const o = [gear.wearer(), haul.cargo].find((m) => m && m !== auger && (m.pounds || up1(m))); if (o && o.kind !== poundOn && !(want && up1(want))) { poundOn = o.kind; packed = ''; } if (o && o !== want && want && !up1(want) && inShopBox() && homeSide(o)) { want = o; packed = ''; } } if (X.fence.rig) X.fence.rigKind = poundM().kind;
    if (!want && inShopBox() && homeSide(poundM()) && !(haul.cargo && haul.cargo !== auger && up1(haul.cargo))) { want = poundM(); packed = ''; }      // back at the shop for the machine that was left there
    if ((oldWay() || selfLoads()) && !marksLeft() && !gear.wearer() && !X.build.pass) { const m = poundM(); if (m.obj.visible && !sat(m)) { gear.start(m); packed = ''; } }      // the holes are dug: these pages change the piece themselves
  }
  /** The paid crew lays it on the deck ahead of the machine. Not hooked up: that is his. */
  const withPound = () => !!poundHome() && lay('deck');
  /** He brings the walk-behind auger: the crew drops the machine for the pounder off in the yard, the pounder in front of it. For a page that plays by itself it is on. */
  function dropIn() {
    const p = X.yard.rigPlace; if (guest || drop || !gear || !p || !needsPound(current)) return; const m = poundM(); if (haul.cargo === m) haul.carry(null, park); duo?.kick?.(m); if (me.on === m) me.eject(); bring(m.kind); m.place(p.x, p.z, p.h); drop = m; dropped = true; if (want === m) want = null; packed = '';
    if (selfLoads() || oldWay()) gear.start(m); else lay({ ...clearBy([p.x, p.z, p.h], [[0, -15], [0, -13], ...SIDES]), kind: m.kind });
  }
  /** And fetches both again, free: once the fence is told, when nobody sits on it, or when he leaves for the next call (now). Gives back its name when it went from under somebody. */
  function takeBack(now = false) {
    const m = drop; if (!m || guest || (!now && sat(m))) return ''; const his = now && !!duo?.kick?.(m), n = his || me.on === m ? nameOf(m) : ''; if (me.on === m) me.eject(); const q = piece(), its = q.where === m.kind || (q.where === 'grass' && !homeAt(q.x, q.z)); drop = null; if (haul.cargo === m && haul.onDeck(m)) haul.carry(null, park); else { haul.forget(m); park(m); } gear.settle(); if (its) lay(homeOfIt(m)); packed = ''; return n;
  }
  /** The machine for the Project in hand is laid out: on his trailer, or dropped off. */
  function poundIn(c) {
    drop = null; dropped = false; if (!needsPound(c)) { poundOn = ''; return; } poundOn ||= baseOf(co, POUND); const m = poundM(); if (X.fence.rig) X.fence.rigKind = m.kind; bring(m.kind); pound1();
    if (selfLoads() || (marksLeft() && (want ? want === auger : haul.cargo === auger && haul.onDeck(auger)))) dropIn(); else { want = m; if (oldWay() && !marksLeft()) gear?.start(m); }
  }
  /** Another machine is picked at the shop for the Project in hand. */
  const chose = (m) => { if (!busy() || !needsPound(current)) return; if (m === auger) { if (marksLeft()) dropIn(); } else if (!drop) { poundOn = m.kind; if (X.fence.rig) X.fence.rigKind = m.kind; } };
  /** It is wanted here and it is somewhere else: gear's piece, or null. m: the machine here that could take it, or null. */
  const near1 = (m) => m?.obj.visible && (up1(m) || !farOff(m)), poundAway = () => { if (!poundGoes() || inShopBox() || haul.drive.on) return null; const q = piece(), w = gear.wearer(), far = X.fence.posts.every((p) => hypot(q.x - p.mx, q.z - p.mz) > 160), m = [poundM(), ex, loader].find((o) => o !== w && near1(o)) || null; if (q.where === 'gone' || q.where === 'deck' || !far || (w && (up1(w) || sat(w)))) return null; return { ...q, w, m }; };
  /** The yard crew brings it, for the price of fetching a big tool: into the grass by the machine that takes it, or behind the ramps. */
  function bringPound() {
    const q = poundAway(); if (guest || !q || (q.w && !q.m)) return ''; const m = q.m && !up1(q.m) ? q.m.state : null, r = trailer.at(9, trailer.spec.end + 6); lay({ ...clearBy(m ? [m.x, m.z, m.heading] : [r.x, r.z, trailer.state.heading], m ? SIDES : [[0, 0], [6, 4], [0, 10], [-20, 4], [-20, 10]]), kind: (q.m || poundM()).kind }); charge(COME, 'The yard crew, the post pounder'); return `The yard crew brought the post pounder: ${cash(COME)}. It lies by the ${m ? nameOf(q.m) : 'trailer'}`;
  }
  const charge = (m, words) => { if (!m) return; co.money -= m; book(co, 'load', words, -m); save(); packed = ''; };
  /** The friend who sits on that machine out there, by name. The crew takes it all the same: he is put on his feet and told, and nobody waits for him. '' : nobody, or he himself, and he gets off too. */
  const onIt = (q) => duo?.mates.find((m) => m.machine === q.m)?.name || '';
  const getOff = () => rigsOut().filter(onIt).map((q) => `${onIt(q)} gets off the ${q.name}`).join('. ');
  /** The yard crew took that one: said with the first words at the shop (SL.word), where it stays to be read. Where there are none, by itself (step). */
  let wordT = 0; const tookIt = (n) => { SL.word = n ? `${crewTook(n)}. ` : ''; wordT = 1.5; };
  /** What the yard crew asks for all that is still out. */
  function pickFee() { const M = rigsOut().length * MEN.fetch + (poundOut() ? COME : 0); if (told2()) return M + SL.fetchFee(); const n = toolsHere().length; return M + (n ? COST.fetch + n * COST.armful : 0); }
  /** E7: never locked in a yard. The yard crew comes and gets everything, also what nobody can reach: what lies there on the truck, the machine on the trailer, a second one to the shop. */
  function pickUp() {
    if (guest || !stillOut().length) return ''; const was = co.money, M = rigsOut(), P = poundOut(); if (!pickFee()) return '';
    if (told2()) { noStar = true; try { SL.leave(); } finally { noStar = false; } } if (me.state.tool && X.kit && toolsHere().some((t) => t.id === me.state.tool)) X.kit.stow(); const T = toolsHere().filter((t) => t.s === 'd' || t.s === 'c'); for (const t of T) X.kit.aboard(t); if (T.length && !told2()) charge(COST.fetch + T.length * COST.armful, 'The yard crew, picking up');
    const off = []; for (const q of M) { if (duo?.kick?.(q.m) || me.on === q.m) off.push(q.name); if (me.on === q.m) me.eject(); if (!(haul.cargo && haul.onDeck(haul.cargo))) haul.carry(q.m, park); else park(q.m); charge(MEN.fetch, 'The yard crew, fetching a machine'); } if (P) { lay('deck'); charge(COME, 'The yard crew, the post pounder'); }
    if (duo && off.length) note = [note[0] + 1, crewTook(off.join(' and the '))]; /* from under somebody: everybody hears it */ outT = 0; packed = ''; return `The yard crew picked it up: ${cash(was - co.money)}`;
  }
  /** The truck has just left the shop. The machine he picked still stands there: the crew puts it on, for money. Panels take the whole trailer: a machine on it comes off. */
  function offShop() {
    const m = want; want = null; packed = ''; if (selfLoads() || !busy()) return; const c = haul.cargo;
    if (X.fence.spec.temp) { const on = c && (c === rode || haul.onDeck(c)) && !sat(c), pd = piece()?.where === 'deck'; if (on) haul.carry(null, park); if (pd) lay(homeOfIt()); if (on || pd) { charge(MEN.deck, 'The yard crew, a machine off the trailer'); hud.say(`Panels fill the trailer. The yard crew took the ${on ? nameOf(c) : 'post pounder'}${on && pd ? ' and the post pounder' : ''} off: ${cash(MEN.deck)}${SL.stays() && `. ${SL.stays()}`}`, 5); } return; }
    if (!m || wantUp || up1(m) || sat(m) || !(atShop(m) || SL.here(m.state.x, m.state.z) || hypot(m.state.x - curb.x, m.state.z - curb.z) < 120)) { if (poundHome()) hud.say('The post pounder is still at the shop', 5); return; }
    haul.carry(m, park); const pd = withPound(); charge(MEN.deck, 'The yard crew, a machine on the trailer'); hud.say(`The yard crew put the ${nameOf(m)}${pd ? ' and the post pounder' : ''} on the trailer: ${cash(MEN.deck)}${SL.stays() && `. ${SL.stays()}`}`, 5);
  }
  // ── the skid steer's auger (play/gear.js): his or rented, it lies beside the machine at the shop, and goes where the machine goes ──
  const drill = () => !!loader && has(co, 'drill'), fit = () => { if (guest || !haul.gear) return; haul.gear.own(drill()); if (drill() && haul.cargo === loader && haul.onDeck(loader)) haul.gear.ride(true); }; fit();
  /** Every step. A digging piece hooked up: the work waits for that machine now. Pulling away with a machine on the trailer: what of its own it isn't wearing goes along. Never the post pounder. */
  const bored = new Map([loader, ex].filter(Boolean).map((m) => [m, m.digs])); let alongN = 0, alongAt = null;
  function along() {
    for (const [m, was] of bored) if (m.digs !== was) { bored.set(m, m.digs); if (m.digs) X.yard.digWith?.(m); } if (guest || !gear || ++alongN % 10) return; const c = haul.cargo; if (!c || !haul.onDeck(c)) { alongAt = null; return; } const hop = !!alongAt && hypot(alongAt[0] - c.state.x, alongAt[1] - c.state.z) > 60; alongAt = [c.state.x, c.state.z]; /* he skipped the drive */
    const P = gear.pieces, own = (m) => (m === loader ? ['forks', 'auger'] : m === ex ? ['exauger'] : []), at = (L, w) => P.filter((q) => L.includes(q.k) && q.where === w); if (c !== loader && at(own(loader), 'deck').length) gear.ride(false);
    const L = at(own(c), 'grass'); if (me.on === c || !L.length || (!hop && abs(truck.state.speed) <= 4 && !L.some((q) => hypot(q.x - c.state.x, q.z - c.state.z) > 60))) return; gear.ride(true, c); for (const q of L) if (piece(q.k).where === 'grass') gear.place(q.k, 'deck'); hud.say(`The ${L.map((q) => q.name).join(' and the ')} ${L.length > 1 || L[0].k === 'forks' ? 'are' : 'is'} on the trailer too`, 3);
  }
  const curb = curbOf(shop); clearBehind({ truck: curb }, world, LONG); const mark = [curb.x, 4, curb.z, 'Shop'];
  // ── the shop's parking box: orange on the road, like the one at a Project (play/drive.js) ──
  const box = { x: curb.x, z: curb.z, h: curb.heading, hl: 34, hw: 9 }, g = new THREE.Group(), fill = new THREE.MeshBasicMaterial({ color: '#ff8a1e', transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false }), line = new THREE.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });
  { const f = new THREE.Mesh(new THREE.PlaneGeometry(box.hw * 2, box.hl * 2).rotateX(-Math.PI / 2), fill); f.position.y = 0.06; g.add(f); for (const [w, d, x, z] of [[box.hw * 2, 0.5, 0, box.hl], [box.hw * 2, 0.5, 0, -box.hl], [0.5, box.hl * 2, box.hw, 0], [0.5, box.hl * 2, -box.hw, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), line); m.position.set(x, 0.07, z); g.add(m); } }
  g.position.set(box.x, 0, box.z); g.rotation.y = box.h; g.renderOrder = 2; g.visible = false; scene.add(g);
  const inShopBox = () => { const t = truck.state, dx = t.x - box.x, dz = t.z - box.z, c = Math.cos(box.h), s = Math.sin(box.h); return abs(dx * c - dz * s) < box.hw + 3 && abs(dx * s + dz * c) < box.hl + 6; };
  const route = (T) => routeTo(S, { x: truck.state.x, z: truck.state.z, heading: truck.state.heading }, T);
  let bare = 0;      // what the board counts as built before anybody has touched it (a side of a temp fence too short for clamps)
  const busy = () => !!current && !told2(), begun = () => busy() && (X.build.progress > bare || !!X.build.pass || !!duo?.mates.some((m) => m.pal.w));      // some work is in the ground: standing in the yard is not begun
  // ── the money: a finished fence is paid into the company at once; what comes or goes after that is too ──
  // Fines come off the pay where they happen, all over the game. The day sheet wants them apart: what goes down and is not a grade for bad work is a fine.
  let begunP = {};      // the friend's page: how far the yards are that wait half built, in %, as the host told it
  let heardBags = 0;      // the friend's page: posts set in the concrete truck's concrete, as the host told it
  let watched = null; const watch = (Bd) => { watched = Bd; let v = Bd.money; Object.defineProperty(Bd, 'money', { configurable: true, enumerable: true, get: () => v, set(n) { if (n < v) Bd.drops = (Bd.drops || 0) + v - n; v = n; } }); };
  /** Everybody's money of this Project. With two the customer's tip is shared on the finished card (duo/game.js), so it is not in anybody's own money. */
  const earned = () => X.build.money + (duo && !guest ? duo.earned + (X.build.done && duo.ended ? duo.ended.two.reduce((a, p) => a + (p.tip || 0), 0) : 0) : 0);
  /** What each of them did to the money of this Project: his own first. On the finished card of two: as it stood when the fence was up, the host first. */
  const parts = () => { if (duo?.ended && X.build.done) return duo.ended.two; const Bd = X.build, L = [{ money: Bd.money, work: Bd.work || 0, best: Bd.best, fined: finesOf(Bd) }]; for (const o of duo?.works || []) L.push({ money: o.d || 0, work: o.x?.[3] || 0, best: o.b || 0, fined: o.x?.[4] || 0 }); return L; };
  const finesOf = (Bd) => Math.max(0, (Bd.drops || 0) - (Bd.graded || 0)), poured = () => (guest ? heardBags : X.ready?.poured || 0), matNow = (c) => Math.max(0, c.mat - (c === current ? READY.bag * poured() : 0)), billNow = (c = current) => billOf({ price: c.pays, material: matNow(c), parts: parts() });
  // ── what the customer thinks of it: 1 to 5 stars (play/stars.js). What still lies in the yard counts once he has driven off ──
  const moodWords = (c) => { const m = MOODS[c.mood]; return `${c.sent ? `<br><b style="color:#2f7d4f">${c.sent.k === 'back' ? `Calls you back</b>: you built ${c.sent.t} for them` : `Sent by ${c.sent.t}</b>`}, pays ${Math.round(WORD[c.sent.k] * 100)}% more` : ''}${c.hard ? `<br><b>Hard ground</b>: pays ${Math.round(c.hard * 100)}% more` : ''}${c.hill ? `<br><b>On a slope</b>: pays ${Math.round(c.hill * 100)}% more` : ''}${c.slide ? `<br><b>${c.slide} ft slide gate</b>: in the price` : ''}${c.bends ? `<br><b>${c.bends} ${c.bends === 1 ? 'bend' : 'bends'} in the line</b>, a terminal post at ${c.bends === 1 ? 'it' : 'each'}: in the price` : ''}${CAST[c.who] ? `<br><b>${CAST[c.who].name}</b>: ${noteOf(co, c.who)}` : ''}${m ? `<br><b>${m.name}</b>: ${m.note}` : ''}${rivalOn(c) ? `<br><b style="color:#7a4a8c">${RIVAL.name} bids too</b>` : ''}`; }, judge = (t) => rate(t, ...weighOf(current.mood, t.walked));
  // ── his price (play/career.js bid): one step, before he takes a call ──
  const starsFor = (c) => { const s = ASK[co.bids[c.at]]?.star || 0; return s < 0 ? s * (MOODS[c.mood]?.asks ?? 1) : s; };
  /** The other company is after it as well (play/rival.js). Not once he has a price with them, and not on the last call left: that one is always his. */
  function rivalOn(c) { return !co.bids[c.at] && co.done[c.at] === undefined && left().length > 1 && bidsOn(co, c.at); }
  const askWords = (c, k) => { const m = MOODS[c.mood] || {}, last = left().length < 2; if (rivalOn(c)) return k === 'low' ? `${RIVAL.name} can't beat that, and easier stars` : k === 'fair' ? `What they offer. ${RIVAL.name} could be cheaper` : `${RIVAL.name} may well get it, and they expect ${m.asks > 1.5 ? 'perfect work' : 'more'}`; return k === 'low' ? 'They like that: easier stars' : k === 'fair' ? 'What they offer' : `${last || m.no < 0.12 ? 'They will take it' : m.no >= 0.35 ? 'They may well say no' : 'They could say no'}, and they expect ${m.asks > 1.5 ? 'perfect work' : 'more'}`; };
  const askRow = (c, on1) => `<div class="row" id="ask">${Object.keys(ASK).map((k) => `<button class="pick${k === on1 ? ' on' : ''}" data-ask="${k}">${ASK[k].name}: ${cash(askFor(c, k))}<small>${askWords(c, k)}</small></button>`).join('')}</div>`;
  /** He asks it. '' they agreed, or what to say when they didn't. */
  const deal = (c, k) => { if (bid(co, calls, c.at, k)) return ''; save(); const his = !!co.theirs[c.at]; if (duo) { note = [note[0] + 1, his ? `${RIVAL.name} got ${c.num} ${c.street}` : `${c.num} ${c.street} said no to the price`]; packed = ''; } if (his) return `${RIVAL.name} was cheaper: they got ${c.num} ${c.street}`; return `${c.num} ${c.street} said no: too much for them. They call somebody else today`; };
  /** Any time after the morning: the price on a card of its own, then off he goes. */
  function offer(at) {
    const c = calls.find((q) => q.at === at); if (!c || why(c)) { board(); return; } const go = () => take(at).then((ok) => { if (!ok) board(); }); if (co.bids[at]) { go(); return; }
    const el = card(`<h2>${c.num} ${c.street}</h2><p>${c.kind}, ${c.feet} ft, material ${cash(c.mat)}${moodWords(c)}${rayWords(c)}${poundWords(c)}</p><p><b>Your price:</b></p>${askRow(c, 'fair')}<div class="row"><button class="stay">Back to the board</button></div>`); el.querySelector('.stay').onclick = () => board();
    for (const b of el.querySelectorAll('[data-ask]')) b.onclick = () => { const no = deal(c, b.dataset.ask); if (no) board(no); else go(); }; el.querySelector('[data-ask="fair"]').focus();
  }
  let told = null, rose = 0; const lefts = (n) => { if (!told || !current || noStar) return ''; const d = review(co, current.at, judge({ ...told, left: n }), nameOfCall(current), current.mood, current.who); packed = ''; return d < 0 ? `, and ${-d === 1 ? 'a star' : `${-d} stars`} less from the customer` : ''; };
  /** For the finished card: the stars and what they said. On the friend's page it comes a moment later (step). */
  const starLine = () => { const r = current && reviewOf(co, current.at); return r ? `${starRow(r.s, 38)}${MOODS[current.mood] ? `<br><small>The customer: ${MOODS[current.mood].name.toLowerCase()}</small>` : ''}<br><b>"${r.w}"</b>${X.yard.ray?.st === 'pass' ? `<br><small>${X.yard.ray.words}</small>` : ''}${r.s >= 4 ? '<br><small>Happy customers send a neighbour, or call you again</small>' : ''}${rose ? `<br><b style="font-size:20px;color:#e8641c">New level: ${RANKS[rose].name}</b><br><small>From tomorrow's board on: ${RANKS[rose].opens}. And room to hire one more, at the shop</small>` : ''}` : ''; };
  // ── a Project of several days: the yard stays as it stands (play/site.js) ──
  /** His men who were at it here before he came (play/out.js): they carry on without being told (play/gang.js). */ let keen = null;
  let woke = null, nightSaid = null, dropT = null, keepT = 0; const longOn = () => !!current && !told2() && (isUp() || staysOpen(co, current.at, current.J)), siteRec = (c) => (co.done[c.at] === undefined && co.sites[c.at]) || null;
  /** It goes in the company's book as it is now. */
  function keepSite() {
    if (guest || going || banked !== null || !longOn() || !X.fence.book || (!begun() && !co.sites[current.at])) return; const F = X.marks.feet;
    co.sites[current.at] = packSite({ fence: X.fence, build: X.build, yard: X.yard, load: haul.load?.byFoot ? haul.load : null, pals: duo?.had ? duo.works : [], was: co.sites[current.at], day: co.day, lvl: co.sites[current.at]?.lvl ?? co.lvl, offer: current.offer, bid: ASK[co.bids[current.at]] ? co.bids[current.at] : 'fair', dr: current.J !== current.J0, ruts: (woke?.ruts || 0) + (calm() ? 0 : F.customer + F.neighbour), poured: poured(), walked: !!woke?.walked || !!X.folks?.walked });
  }
  /** Back at one: called when its yard has just been laid out, bare (play/main.js). */
  function wake(at, yard) {
    woke = null; nightSaid = null; keen = null; gone1 = ''; if (guest || !yard.fence.book) return; const r = co.sites[at]; if (!r || co.done[at] !== undefined) return;
    openSite(r, { fence: yard.fence, build: yard.build, yard, sync: duo?.sync || yard.fence.book, day: co.day }); woke = r; bare = r.p; if (r.men && r.day === co.day) keen = new Set(r.men); if (X.ready) X.ready.poured = r.poured || 0;
    const c = calls.find((q) => q.at === at); if (c && yard.fence.rig && !needsPound(c)) { yard.fence.rig = null; gone1 = at; }
  }
  /** How it stands with one he has begun, on the board; and that a long one is long. */
  const longWords = (c) => { const r = siteRec(c); return (c.J.slide ? '<br>The big gate posts take the skid steer with its auger, and the gate frame comes off the trailer on its forks' : c.J.tall > 8 ? '<br>The big holes take the skid steer with its auger, or the mini excavator. The upper heights are hung from the scissor lift' : '') + longer(c, r); }, longer = (c, r) => { if (c === current && X.yard.told && !told2()) return `<br><b>Started</b>: All of it is up and they know. ${X.yard.ray?.st === 'fail' ? 'Put right what Inspector Ray named' : 'Inspector Ray has to pass it first'}`; return r ? `<br><b>Started</b>: ${siteWords(r, c.J, co.day)}${waitWords(r, co.day) ? `<br><b style="color:#b0492c">${waitWords(r, co.day)}</b>` : ''}` : isLong(c.J) ? `<br><b>Several days</b>: ${c.J.spec.farm ? 'the yard stays as it is overnight' : 'posts first, rail and mesh the day after'}` : ''; };
  const rayWords = (c) => (inspects(c.J) ? '<br><b>Inspector Ray</b> checks it before you get paid' : '');
  /** The inspector, on the yard he comes to: made when the yard is new, on everybody's page (play/ray.js). */
  let rayAt = null; const rayHere = (dt) => { if (rayAt !== X.yard) { rayAt = X.yard; X.yard.ray = inspects(X.yard.project) ? makeRay({ fence: X.fence, build: X.build, say: (t, s) => hud.say(t, s), boss: !guest }) : null; } if (X.yard.hand) X.yard.hand.crew ||= () => (selfLoads() ? '' : `. The yard crew does it for ${cash(MEN.fetch)}, on the board`); X.yard.ray?.tick(dt); };
  /** The last piece is in: into the book with it at once. */
  let upAt = null; const saveUp = () => { const u = !!X.yard.up && !X.build.done && !X.yard.hand?.old; if (!u) upAt = null; else if (upAt !== X.fence) { upAt = X.fence; keepSite(); save(); } };
  /** He has told them, and it is not over yet: the inspector still looks at it, or somebody finishes a piece. Half a minute at most, and the day cannot end in it. Not when the inspector found something: that can wait for tomorrow. */
  const closing = () => !!X.yard.told && !!X.yard.up && !X.build.done && X.yard.ray?.st !== 'fail', closeWords = () => (X.yard.ray ? 'Inspector Ray looks at the fence first' : 'Somebody is still finishing a piece');
  /** The machine with the post pounder has to get from the curb to the line and back, whoever drives it: that much of the ruts is nobody's fault, feet. Once, also where the same machine dug first. Not where the crew dropped it off. */
  const wayIn = () => { if (!current || dropped) return 0; const M = X.fence.posts.filter((p) => byMachine(X.fence, p)); return M.length ? 2 * Math.min(...M.map((p) => hypot((p.mx ?? p.x) - S.truck.x, (p.mz ?? p.z) - S.truck.z))) : 0; };
  let lawn = null; const nameOfCall = (c) => `${c.num} ${c.street || S.name}`;
  function settle() { if (!current || going) return; /* on the way to the next one: that yard's money is in already */ const Bd = X.build; if (Bd.done && banked === null) { banked = earned(); finish(co, current.at, pack(X.fence, current.J, co.day), billNow(), nameOfCall(current)); didIt(); const F = X.marks.feet, ft = calm() ? 0 : Math.max(0, F.customer + F.neighbour + (woke?.ruts || 0) - wayIn()); lawn = { ft, cost: payLawn(co, ft) }; const fines = parts().reduce((a, p) => a + (p.fined || 0), 0); told = { q: duo?.ended?.q ?? Bd.quality ?? 0, per: calm() ? 0 : (duo?.ended?.secs || X.yard.clock) / (X.yard.par || 1), late: !!co.today.late, lawn: lawn.cost, fines, walked: !!X.folks?.walked || !!woke?.walked, alone: !!X.folks?.ignored, wait: woke?.cold || 0, price: starsFor(current) }; const top = co.top; rose = 0; review(co, current.at, judge(told), nameOfCall(current), current.mood, current.who); if (co.top > top) { rose = co.top; emit('levelUp', {}); if (duo) { note = [note[0] + 1, `The company is a ${RANKS[rose].name.toLowerCase()} now`]; packed = ''; } } if (haul.cargo) co.machine = haul.cargo.kind; save(); } else if (banked !== null && Math.round(earned()) !== Math.round(banked)) { const v = earned(); bank(co, v - banked); banked = v; } }
  /** Who did what today, for the day sheet: the host first. */
  function didIt() { if (duo?.ended) tallyDay(co.today.did ||= [], duo.ended.two, sharesOf(billNow(), duo.ended.two)); }
  /** Nothing that digs came along, and nothing is on its way: the holes are dug by hand (fence/passes/handdig.js). */
  // no post of this Project within 160 ft of the machine. Every post counts: a farm's first side runs a long way past its first post
  const farOff = (d) => X.fence.posts.every((p) => hypot(d.state.x - p.mx, d.state.z - p.mz) > 160);
  const noDigger = () => { if (phase !== 'work' || haul.drive.on || duo?.now.dv === 1 || !X.fence.sides.length || (digsM(haul.cargo) && haul.onDeck(haul.cargo)) || digsM(me.on) || duo?.mates.some((m) => digsM(m.machine))) return false; return [auger, ex, loader].every((m) => !m?.digs || farOff(m)); };
  /** A machine here that digs once its auger is hooked up in place of what it has on, or null. */
  const drillHere = () => { const P = gear?.pieces || []; return [ex, loader].find((m) => m && m.obj.visible && !m.digs && P.some((q) => q.k === (m === ex ? 'exauger' : 'auger') && (q.where === 'deck' || (q.where === 'grass' && !farOff({ state: q })))) && !farOff(m)) || null; };
  /** The holes that are left are big ones only: nobody digs those by hand. */ const bigLeft = () => { const L = X.fence.posts.filter((p) => p.state === 'mark' && !p.driven && !p.plate); return L.length > 0 && L.every(isTall); };
  /** What the yard says in place of "dig by hand" (duo/work.js): the auger that is here goes on first, and for big posts (big) one has to come from the shop. null: by hand it is. */
  const augerFor = (big) => { if (phase !== 'work') return null; const D = drillHere(), q = D && piece(D === ex ? 'exauger' : 'auger'); if (D && (D.pounds || big)) return { text: `Hook up the auger ${q.where === 'deck' ? 'on the trailer ' : ''}in place of the ${D.pounds ? 'post pounder' : 'forks'}`, mark: [q.x, 5, q.z, 'Auger'], here: true }; return big ? { text: BIG_DIG, mark } : null; };
  /** Can this one dig on the next Project? Also with the post pounder on: its auger goes along. */ const canDig = (m) => digsM(m) || (!!m?.pounds && (m === ex || drill()));
  /** Can this call be taken now? '' yes, or why not. theirs: he goes to help his own crew there: only that they are on it does not count. */
  function why(c, theirs = false) {
    if (co.theirs[c.at]) return `${RIVAL.name} got it`; if (co.done[c.at] !== undefined) return 'Done'; if (!theirs && outAt(co, c.at)) return 'Your crew is on it'; if (co.bids[c.at] === 'no') return 'Said no to your price'; if (sundown(co, calm())) return 'The sun is down'; if (busy()) { if (c === current) return 'You are on this one'; if (isUp()) return X.yard.told ? (X.yard.ray ? 'Inspector Ray has to pass it first' : closeWords()) : `Tell them at ${current.num} ${S.name} first: you're done`; if (!longOn()) return `Finish ${current.num} ${S.name} first`; }
    if (c === next) return 'Next. Its load waits at the shop'; if (!selfLoads() && stillOut().length) return 'Load up first';      // the machine goes along, holes or not: it comes off at the shop when panels need the trailer
    return '';
  }
  // ── the big tools: what the company owns, and which of them are on the truck (play/toolrules.js) ──
  const kindsAt = (c) => kindsOfCall(c.J), missing = (c) => { const L = toolsFor(kindsAt(c)).filter((id) => !BIG[id].always && !co.tools.loaded.includes(id)); return L.length ? `<br>Slow without ${L.map((id) => BIG[id].the).join(', ')}` : ''; };
  const atSite = (id) => { const s = X.kit?.list.get(id)?.s; return busy() && !!s && s !== 'a'; };
  /** The colour of a level in the shop: the same as the tool itself. */
  const tint = (lv) => (lv < 0 ? '#8a4b3a' : lv ? SKINS[lv].paint : '#9c5a2e'), pct = (v) => `${Math.round(v * 100)}%`;
  /** How fast a tool goes at a level, as the job itself has it (TOOLS in fence/now/dials.js), 1 = a good one. -1: without it. The come-along pulls by one row and stands for the hand tools by another (slow). A circular saw has no row: its level. */
  const rowOf = (id) => TOOLS[Object.values(TOOL_OF).find((o) => o.big === id && o.row && !(id === 'winch' && o.row === 'walk'))?.row] || null, paceAt = (id, lv) => (lv < 0 ? BIG[id].bare : id === 'bandsaw' ? CUT.secs[4] / CUT.secs[lv] : rowOf(id)?.pace[lv] ?? LEVELS[lv].speed), MAX = TOOLS.walk.pace[TOP], bar1 = (v) => pct(Math.min(1, v / MAX));
  /** How fast it goes, as a bar in the colour of its level, and behind it in pale how fast the next one would. */
  const speed = (now, lv, n) => `<span class="speed" style="display:block;position:relative;height:9px;border-radius:5px;overflow:hidden;background:rgba(60,60,60,.16)">${n ? `<i style="position:absolute;inset:0 auto 0 0;width:${bar1(n.pace)};background:${tint(n.lv)};opacity:.38"></i>` : ''}<i style="position:absolute;inset:0 auto 0 0;width:${bar1(now)};background:${tint(lv)}"></i></span>`;
  const pics = makePics(X.gl), low = (s) => s[0].toLowerCase() + s.slice(1);
  /** What the bad ones cost on this Project, in minutes. */
  const lateWords = () => { const L = Object.entries(X.kit?.late || {}).filter(([, s]) => s > 3), t = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; if (!L.length) return ''; return `<p class="late">Slow tools cost you <b>${t(L.reduce((a, [, s]) => a + s, 0))}</b> on this one: ${L.map(([id, s]) => `${co.tools.own.includes(id) && (BIG[id].always || co.tools.loaded.includes(id)) ? low(titleOf(id, levelOf(co.tools, id))) : `no ${low(BIG[id].name)}`} ${t(s)}`).join(', ')}.</p>`; };
  /** A tile for each: its picture and level, how fast it is, the next step with its price and one button for it, and one to put it on the truck. */
  function toolRow() {
    const T = co.tools, full = roomOf(T.loaded), WORK = { drive: 'driving posts', set: 'setting posts', mesh: 'pulling mesh', fwire: 'page wire', rail: 'cutting the last rail', stringer: 'stringers', board: 'boards', tops: 'post tops' }, off = 'disabled style="opacity:.5;padding:9px 5px;font-size:13px;white-space:nowrap;flex:1"', pad = 'style="padding:9px 5px;font-size:13px;white-space:nowrap;flex:1"';
    const tile = (id) => {
      const b = BIG[id], lv = levelOf(T, id), own = lv >= 0, n0 = nextOf(T, id), n = n0 && { ...n0, pace: paceAt(id, n0.lv) }, on = own && T.loaded.includes(id), site = busy() && own && (on || b.always) && atSite(id), fits = full + b.room <= ROOM, now = paceAt(id, own ? lv : -1), hand = (q) => (id === 'winch' ? `, ties and rings ${pct(TOOLS.walk.pace[q])}` : '');
      const up = !n ? '<span style="flex:1;font-weight:800;color:#a87400;align-self:center">The best there is</span>' : site ? `<button ${off}>It is at the Project</button>` : `<button class="up" ${co.money < n.price ? off : `data-up="${id}" style="padding:9px 5px;font-size:13px;white-space:nowrap;flex:1;background:#e8641c;color:#fff"`}>${own ? 'Move up' : 'Buy'}, ${cash(n.price)}</button>`;
      const load = !own || b.always ? '' : `<button class="${on ? 'on' : ''}" ${site || (!on && !fits) ? off : `data-tool="${id}" ${pad}`}>${on ? 'On the truck' : fits ? 'Load it' : 'No room'}</button>`;
      return `<div class="tile" data-tile="${id}" style="flex:1 1 190px;max-width:226px;background:${lv === TOP ? '#fbe7ac' : '#efe7d3'};border-radius:12px;padding:8px 10px;text-align:left;font-size:13px;line-height:1.3;display:flex;flex-direction:column;gap:4px"><div style="display:flex;gap:8px;align-items:center;min-height:50px"><img data-pic="${id}:${own ? lv : 1}" alt="" style="width:75px;height:50px;${own ? '' : 'opacity:.45'}"><span><b>${own ? titleOf(id, lv) : b.name}</b></span></div><span>${own ? `Level ${lv} of ${TOP}. Speed ${pct(now)}${hand(lv)}` : `Not yours yet. By hand ${id === 'nailer' ? `boards ${pct(TOOL_OF.board.hand)}, stringers ` : ''}${pct(now)}`}</span>${speed(now, own ? lv : -1, n)}<span style="color:#55626c">${n ? `Next: <b>${n.name}</b>, speed ${pct(n.pace)}${hand(n.lv)}` : 'As fast as it gets'}<br>For ${b.for.map((k) => WORK[k]).join(', ')}${id === 'winch' ? ', ties, hog rings and staples' : ''}${b.room > 1 ? `. Room ${b.room}` : ''}</span><div style="display:flex;gap:6px;margin-top:auto">${up}${load}</div></div>`;
    };
    return `<p><b>Big tools.</b> On the truck: room ${full} of ${ROOM}. The come-along and the hand tools always ride along.</p><div class="row" id="tools">${STEPPED.map(tile).join('')}</div>`;
  }
  /** A tool went up: its picture big in the middle for a moment, with a sound. Gold stays longer. Any key or click ends it. */
  let shown = null; function moment(id, lv, was) {
    shown?.(); const gold = lv === TOP, d = document.createElement('div'), c = tint(lv), secs = gold ? 3.4 : 1.7, sec = document.createElement('style'); d.id = 'levelup'; d.dataset.level = lv; d.style.cssText = `position:fixed;inset:0;z-index:40;display:grid;place-items:center;overflow:hidden;background:rgba(14,20,26,.86);animation:luFade ${secs}s both;cursor:pointer`;
    sec.textContent = '@keyframes luFade{0%{opacity:0}8%{opacity:1}82%{opacity:1}100%{opacity:0}}@keyframes luPop{0%{transform:scale(.3) rotate(-14deg)}60%{transform:scale(1.12) rotate(3deg)}100%{transform:none}}@keyframes luTurn{to{transform:rotate(50deg)}}@keyframes luBar{from{width:var(--a)}to{width:var(--b)}}';
    d.innerHTML = `<div style="position:absolute;width:150vmax;height:150vmax;left:calc(50% - 75vmax);top:calc(50% - 75vmax);background:repeating-conic-gradient(${c}${gold ? 'aa' : '55'} 0 9deg,transparent 9deg 18deg);-webkit-mask:radial-gradient(circle,#000 ${gold ? 12 : 8}%,transparent ${gold ? 46 : 30}%);mask:radial-gradient(circle,#000 ${gold ? 12 : 8}%,transparent ${gold ? 46 : 30}%);animation:luTurn ${secs}s linear both"></div><div style="position:relative;text-align:center;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.7)"><img src="${pics.of(id, lv)}" alt="" style="width:min(${gold ? 520 : 390}px,70vw);display:block;margin:0 auto;filter:drop-shadow(0 12px 22px rgba(0,0,0,.5));animation:luPop .5s both"><div style="font:italic 900 ${gold ? 54 : 40}px/1.05 'Arial Black',Impact,sans-serif;${gold ? 'color:#ffd23c' : ''}">${gold ? 'GOLD!' : `Level ${lv}: ${LEVELS[lv].name}`}</div><div style="font-weight:700;font-size:21px;margin:6px 0 10px">${BIG[id].name}. ${gold ? 'The best there is' : cap(timesOf(was, paceAt(id, lv)))}</div><div style="width:300px;height:14px;border-radius:7px;background:rgba(255,255,255,.25);margin:0 auto;overflow:hidden"><div style="--a:${bar1(was)};--b:${bar1(paceAt(id, lv))};height:100%;background:${lv === 4 ? '#f2f6fa' : c};animation:luBar .8s .3s both"></div></div></div>`;
    d.append(sec); document.body.append(d); emit(gold ? 'levelGold' : 'levelUp', {}); const end = () => { clearTimeout(t); d.remove(); removeEventListener('keydown', end); if (shown === end) shown = null; }, t = setTimeout(end, secs * 1000); shown = end; d.onclick = end; addEventListener('keydown', end);
  }
  /** The buttons on the tiles, and the pictures, which come once the card is up. */
  const wireTools = (el, again) => {
    pics.fill(el);
    for (const b of el.querySelectorAll('[data-up]')) b.onclick = () => { const id = b.dataset.up, had = co.tools.own.includes(id), was = paceAt(id, had ? levelOf(co.tools, id) : -1), paid = nextOf(co.tools, id)?.price, lv = had ? upTool(co, id) : buyTool(co, id) && levelOf(co.tools, id); if (lv) { book(co, 'buy', titleOf(id, lv), -paid); X.kit?.refresh(); save(); tell(`bought the ${low(titleOf(id, lv))}`); } again(!lv ? '' : `${titleOf(id, lv)}: ${had ? 'yours' : co.tools.loaded.includes(id) || BIG[id].always ? 'bought and on the truck' : 'bought. No room on the truck for it yet'}`); if (lv) moment(id, lv, was); };
    for (const b of el.querySelectorAll('[data-tool]')) b.onclick = () => { if (loadTool(co, b.dataset.tool)) { X.kit?.refresh(); save(); } again(''); };
  };
  // ── the load: what the truck and the trailer hold, in feet of fence. The rest waits at the shop ──
  const piecesOf = (L) => weights(L.total, bulkOf({ ...X.fence, feet: X.yard.feet })), roomNow = () => loadOf(co, !!want || (!!haul.cargo && haul.onDeck(haul.cargo)));      // the machine that still has to go up counts as on it: the order he loads in changes nothing
  /** Loading by hand, and what the crew asks for the rest (play/shopload.js). At every level (selfLoads). */
  const SL = makeShopLoad({ X, co, shop, cash, curb, inShopBox, site: () => (current && !going && phase === 'work' ? S.truck : null), room: () => roomNow(), weights: (L) => piecesOf(L), homes: () => [[hs.x0 + 9, -11], [hs.x0 + 29, -11], [hs.x0 + 19.5, -13]], lefts, pay(m, words = 'The yard crew, loading') { co.money -= m; book(co, 'load', words, -m); save(); packed = ''; } }), byHand = () => !selfLoads(); if (gear) gear.atShop = homeAt;
  const restOf = (L) => (L?.rest ? KINDS.reduce((a, k) => a + L.rest[k], 0) : 0);
  function firstLoad(L) { L.byFoot = true; if (woke) { L.did = woke.did || []; for (const k of KINDS) L.onTruck[k] = L.spots.reduce((a, sp) => a + Math.max(0, (sp.want[k] || 0) - (sp.used[k] || 0) - (sp.have[k] || 0)), 0); L.refresh(); } if (byHand()) { SL.step(0); SL.first(L, !!woke?.up); } }
  const loadWords = (c) => { const n = selfLoads() || upOf(c) ? 1 : loadsFor(co, c.J, c.digs || needsPound(c)); return n > 1 ? `<br>${n} loads with your truck` : ''; };
  // ── the post pounder attachment along today, and a machine for it: every post of every call that can be driven is ──
  const canDrive = (J) => !J.spec?.temp && !J.spec?.farm && !J.old && J.shape !== 'dogrun' && J.spec?.driven !== 'machine'; let built = B.project; for (const c of calls) c.J0 ||= c.J;
  const setJ = (c, on) => { c.J = on ? (c.Jd ||= driveAll(c.J0)) : c.J0; c.digs = digs(c.J); c.kind = kindWord(c.J); c.words = c.J.words; }; for (const c of calls) if (c.J !== c.J0) setJ(c, true);
  function drivePosts() { if (guest) return; for (const c of calls) { if (c === current || co.done[c.at] !== undefined) continue; const on = co.sites[c.at] ? !!co.sites[c.at].dr : co.today.driven && has(co, 'pounder') && based(co, 'pounder') && canDrive(c.J0); if (on !== (c.J !== c.J0)) setJ(c, on); } }
  drivePosts();
  // ── the shop: what the company owns, what is for sale and for rent (play/shopcard.js, play/spend.js) ──
  const store = makeShop({ co, card: (h, m) => card(h, m), cash, head: () => head(), tools: { row: toolRow, wire: (el, again) => wireTools(el, again) }, change(id, how) { if (how === 'buy' || how === 'rent') { bring(id); if (id === 'drill' || id === 'loader') fit(); } if (how === 'rent' && rigs.some((m) => m.kind === id)) machine = id; if (id === 'pounder' && how !== 'use') { co.today.driven = how !== 'leave'; drivePosts(); } perk = perkOf(co); if (how === 'hire' || how === 'letgo') { tell(`${how === 'hire' ? 'hired' : 'let go'} ${id}`); if (how === 'hire') emit('levelUp', {}); save(); return; } if (how === 'buy') emit('levelUp', {}); if (how === 'buy' || how === 'rent') tell(`${how === 'buy' ? 'bought' : 'rented'} the ${low(goodOf(id).name)}`); save(); } }); let perk = perkOf(co);
  cardKeys(); const onTruck = () => { const L = co.tools.loaded.map((id) => low(BIG[id].name)); return `<p><b>Big tools on the truck:</b> ${L.length ? L.join(', ') : 'none'}. The come-along and the hand tools always ride along.</p>`; };
  /** What the day costs him: paid already, and what comes at the end of it. */
  const costs = () => { const R = co.today.lines.filter((l) => l.k === 'rent').map((l) => ({ name: l.t, m: -l.m })), r = R.reduce((a, l) => a + l.m, 0), d = due(co); return `<p>Today's costs: ${r ? `rent ${R.length > 1 ? `for the ${pairWords({ parts: R, sum: r }, cash)}` : cash(r)} (paid), ` : ''}${d.wages ? `wages ${cash(d.wages)}, ` : 'wages once a Project is begun, '}the shop ${cash(d.shop)}${d.loans ? `, payments ${cash(d.loans)}` : ''}.</p>${d.loans && co.loans.some((l) => l.miss) ? `<p><b style="color:#b0492c">Payments missed: ${co.loans.filter((l) => l.miss).map((l) => `${low(goodOf(l.id).name)}, ${l.miss} of ${PAY.miss}`).join('; ')}.</b> At ${PAY.miss} in a row they take it back.</p>` : ''}`; };
  /** What a machine costs him today, in a few words. */
  const outs = makeOuts({ X, co, calls, S, his: driven, guest, calm, sundown: () => sundown(co, calm()), card: (h, m) => card(h, m), cash, head: () => head(), askRow, deal, board: (w) => board(w), tell, save, say: (t, s) => hud.say(t, s), canGo: (c) => why(c, true), go: (at) => { const c = calls.find((q) => q.at === at); if (c.J !== c.J0) setJ(c, false); take(at).then((ok) => { if (!ok) board(); }); } });      // the crew on a call of its own (play/out.js)
  const rentWords = (id) => { const g = goodOf(id); return owns(co, id) ? 'Yours' : has(co, id) ? 'Rented today' : short(co, g.rent) ? `${cash(g.rent)} a day: ${cash(short(co, g.rent))} short` : `Rent, ${cash(g.rent)} today`; }, canTake = (id) => has(co, id) || !short(co, goodOf(id).rent);
  const callBtn = (c, attr) => { const w = why(c); return `<button class="pick${c.at === pickAt && attr === 'data-pick' ? ' on' : ''}" ${w ? 'disabled style="opacity:.5"' : `${attr}="${c.at}"`}>${c.num} ${c.street}<small>${c.kind}, ${c.feet} ft, ${cash(c.pays)}, material ${cash(c.mat)}${w === 'Done' ? '' : (c.ground ? `<br>${c.ground}` : '') + moodWords(c) + longWords(c) + rayWords(c)}${w ? '' : poundWords(c) + (siteRec(c) ? '' : loadWords(c)) + missing(c)}${w && w !== 'Done' ? `<br>${w}` : ''}</small></button>`; };
  const head = () => { const s = starsOf(co); return `<p class="big">Day ${co.day}${calm() ? '' : `, ${clockWords(co.today.hour)}`}. ${cash(co.money)} in the company${s.n ? `. <span style="color:#d28d0c">★</span> ${s.avg.toFixed(1)}` : ''}</p>`; };
  /** The forecast: today and tomorrow. Nothing on Calm: it is always clear there. */
  const sky = () => (calm() || !X.weather ? '' : `<b>Weather:</b> ${saysOf(X.weather.today())}. Tomorrow: ${saysOf(X.weather.at(co.day + 1)).toLowerCase()}.`);
  const card = (html, more = '') => { const el = $('card'); el.innerHTML = `<div class="sheet${more}">${html}</div>`; el.classList.remove('gone'); document.exitPointerLock?.(); return el; };
  const cardUp = () => !$('card').classList.contains('gone');
  const close = () => { hud.hideCard(); X.input?.lock?.(); };
  // ── the map of his work (play/townmap.js): from the morning card, the board and the friend's board, and back to where he was ──
  function map(back) { const M = { S, co, calls: left(), cash, truck: phase === 'morning' ? null : truck.state }, el = card(`<h2>Your work in town</h2>${mapHtml(M)}<div class="row"><button class="stay">Back</button></div>`, ' day shop'); wireMap(el, M); const b = el.querySelector('.stay'); b.onclick = () => back(); b.focus({ preventScroll: true }); }
  const mapBtn = '<button class="pick" id="map">The map of your work<small>Every fence you built, and its stars</small></button>';
  // ── the morning: the board, the machine, the level, Start ──
  function intro(start) {
    let price = 'fair', said = '';
    const pack1 = () => { const c = calls.find((q) => q.at === pickAt); co.tools.loaded = packFor(co.tools.own, kindsAt(c)); }; pack1();      // the yard crew loads what this call uses. Change it as you like
    const known = () => nameLine(co, fame(co.known));
    const pounderRent = () => (owns(co, POUND) ? 'yours' : has(co, POUND) ? 'rented today' : `${cash(goodOf(POUND).rent)} today on top of the machine. To buy: ${cash(goodOf(POUND).price)}`);
    /** Holes first, then posts for the machine: how it goes with the machine he picked. */
    const withWords = (on1) => (machine === 'auger' ? `<b>Takes the post pounder too</b>. The trailer is for the auger, so the crew drops a ${low1(on1)} off there with the post pounder beside it: ${(({ sum, parts }) => (sum ? `${pairWords({ parts, sum }, cash)} rent today` : 'you have both today'))(pairOf(co, POUND, 'rent', on1))}.` : `<b>Takes the post pounder too</b>: ${pounderRent()}. ${machine === 'loader' && !has(co, 'drill') ? `The skid steer digs only with its own auger: ${cash(goodOf('drill').rent)} today under Buy, rent and hire. Without it you dig the holes by hand.` : 'Dig the holes first, then hook it up in place of the auger.'}`), low1 = (id) => MACHINES.find((q) => q.id === id).name.toLowerCase();
    const whoLoads = () => (selfLoads() ? 'The truck is loaded when you start. Come back to the shop any time to swap the machine.' : 'You load the truck yourself, and you drive the machine up onto the trailer. What you leave behind when you drive off, the yard crew loads, for money. Come back to the shop any time to swap the machine or for another load.');
    const draw = () => {
      const c = calls.find((q) => q.at === pickAt), pound = needsPound(c); if (!canTake(machine)) machine = 'auger'; const on1 = pound ? kindFor(c) : '', fee = (holes(c) && !has(co, machine) && machine !== on1 ? goodOf(machine).rent : 0) + (pound ? pairOf(co, POUND, 'rent', on1).sum : 0), down = $('card').querySelector('.day')?.scrollTop || 0, el = card(`<h1>POST HASTE</h1><p class="big">Career: a day at the shop</p>${head()}<p id="sky">${sky()}</p>${co.today.swap === undefined ? '' : `<p class="gone1">${swapWords(co, cash)}</p>`}${B.day.moved ? '<p>The company moved to a new part of town: every address on the last street has its fence.</p>' : ''}${(Array.isArray(co.today.gone) ? co.today.gone : []).map((g) => `<p class="gone1"><b>${g.t} got somebody else.</b> Nothing was done there for ${DAYS.wait} days. One star, and ${g.m < 0 ? `it cost you ${cash(-g.m)}` : `${cash(g.m)} for what stands`}.</p>`).join('')}${(Array.isArray(co.today.took) ? co.today.took : []).map((t) => `<p class="gone1"><b>They took the ${low(String(t))} back last night.</b> ${PAY.miss} payments in a row were missed. What you paid on it is gone too.</p>`).join('')}${Object.entries(co.theirs).filter(([, q]) => q.k === 'late' && q.d === co.day - 1).map(([at]) => `<p class="gone1"><b>${RIVAL.name} got ${S.sites.find((l) => l.key === at)?.num} ${S.name}.</b> They bid on it yesterday, and you never gave a price.</p>`).join('')}${outs.backLines()}${storyLine(co)}<p><b>Today's calls.</b> Pick one:</p><div class="row calls">${left().map((q) => callBtn(q, 'data-pick')).join('')}</div>${said ? `<p><b>${said}</b></p>` : ''}${co.bids[c.at] ? '' : `<p><b>Your price for ${c.num} ${c.street}:</b></p>${askRow(c, price)}`}
        ${upOf(c) ? '<p>All of it is up: nothing to load, and no machine.</p>' : c.digs ? `<p><b>Your machine for it:</b></p><div class="row" id="mach">${MACHINES.map((m) => (`<button class="pick${m.id === machine ? ' on' : ''}" ${canTake(m.id) ? `data-m="${m.id}"` : 'disabled'}>${m.name}<small>${m.note}<br><b>${rentWords(m.id)}</b></small></button>`)).join('')}</div>${pound ? `<p>${withWords(on1)}</p>` : ''}` : c.J.spec?.temp ? '<p>Temp fence: panels, bases, clamps and sandbags fill the trailer. No machine.</p>' : `<p>${c.J.slide ? 'The posts of the fence are driven. The three big gate posts are dug.' : 'Every post on this one is driven: no holes to dig.'}${pound ? ` It takes the post pounder and a machine to put it on. The post pounder: ${pounderRent()}.` : ''}</p>${pound ? `<p><b>Your machine for it:</b></p><div class="row" id="mach">${['ex', 'loader'].map((id) => { const m = MACHINES.find((q) => q.id === id), P = pairOf(co, POUND, 'rent', id), g = goodOf(id); return `<button class="pick${id === on1 ? ' on' : ''}" data-p="${id}">${m.name}<small>${id === 'ex' ? 'Drives posts of any height with its boom' : 'Drives them close up, and is quick on its wheels'}<br><b>${owns(co, id) ? 'Yours' : has(co, id) ? 'Rented today' : `Rent, ${cash(g.rent)} today`}</b>${P.parts.length > 1 ? `<br>With the post pounder: ${cash(P.sum)}` : ''}</small></button>`; }).join('')}</div>${c.J.slide && on1 === 'loader' && !has(co, 'drill') ? `<p>The skid steer digs only with its own auger: ${cash(goodOf('drill').rent)} today under Buy, rent and hire. The gate posts are too big to dig by hand.</p>` : ''}` : ''}`}
        ${onTruck()}<div class="row"><button class="pick" id="shop">Buy, rent and hire<small>Trucks, trailers, machines, tools, and your crew</small></button>${mapBtn}</div><p id="who">${whoLoads()}</p>${known()}<div class="row" id="dial"></div><div class="row"><button class="go">Start the day${fee ? `<small style="display:block;font-size:13px;margin-top:4px">${cash(fee)} rent</small>` : ''}</button><button class="pal" id="friend">Play with friends</button>${duo ? '' : '<button class="pal" onclick="location.href=\'friend.html\'">Main menu</button>'}</div>${duo ? '<p class="mate"></p>' : ''}
        <p class="keys"><b>B</b> today's board &nbsp; <b>WASD</b> move &nbsp; <b>mouse</b> look &nbsp; <b>Space</b> work &nbsp; <b>E</b> get in and out &nbsp; <b>V</b> jump, climb &nbsp; <b>Esc</b> free the mouse</p>`, ' day');
      hud.onIntro?.($('dial')); $('dial').addEventListener('click', () => { const p = $('who'); if (p) p.textContent = whoLoads(); const w = $('sky'); if (w) w.innerHTML = sky(); }); for (const b of el.querySelectorAll('[data-pick]')) b.onclick = () => { pickAt = b.dataset.pick; price = 'fair'; said = ''; pack1(); draw(); }; for (const b of el.querySelectorAll('[data-ask]')) b.onclick = () => { price = b.dataset.ask; draw(); }; el.querySelector('#shop').onclick = () => store.open('trucks', '', draw); el.querySelector('#map').onclick = () => map(draw); for (const b of el.querySelectorAll('[data-m]')) b.onclick = () => { machine = b.dataset.m; draw(); }; for (const b of el.querySelectorAll('[data-p]')) b.onclick = () => { pickP = b.dataset.p; draw(); }; el.querySelector('#friend').onclick = friend; duo?.onMate?.();
      const go = el.querySelector('.go'); go.onclick = async () => { said = deal(c, price); if (said) { pickAt = left()[0].at; price = 'fair'; pack1(); draw(); return; } go.onclick = null; go.textContent = 'On the way…'; await begin(start); }; go.focus({ preventScroll: true }); el.querySelector('.sheet').scrollTop = down;      // he stays where he was on the card
    };
    draw(); api.draw = draw;
  }
  /** The post pounder and the machine for it (poundOn): a day's rent for each of the two, unless he has it. Gives back the words for it: they go on the line that says where he is off to. */
  function machineIn(c) { if (!needsPound(c)) return ''; const P = pairOf(co, POUND, 'rent', poundOn), d = dug; dug = null; return dropOff(co, POUND, poundOn) ? `. Rent today: ${pairWords(d ? { parts: [d, ...P.parts], sum: d.m + P.sum } : P, cash)}` : ''; }
  let dug = null;      // the machine he rented for the holes on this same morning
  async function begin(start) {
    const c = calls.find((q) => q.at === pickAt); if (selfLoads() && holes(c) && needsPound(c)) machine = 'auger'; /* a page that plays by itself: two machines, as ever */ dug = null; if (holes(c)) { const had = has(co, machine); if (rent(co, machine)) { bring(machine); if (!had) dug = { name: goodOf(machine).name, m: goodOf(machine).rent }; } } if (!has(co, machine)) machine = 'auger'; poundOn = needsPound(c) ? kindFor(c) : ''; const m = holes(c) ? rigOf(machine) : null; co.machine = machine; want = selfLoads() ? null : m; haul.carry(selfLoads() ? m : null, park); X.kit?.refresh();
    going = c; if (c.at !== S.customer.key || c.J !== built) { duo?.turn(callNow()); await X.switchTo(lotOf(c.at), c.J, route); } else { haul.retarget(X.yard, route(S.truck)); if (digsM(m)) X.yard.digWith?.(m); }
    const rent1 = here(c); inBox = wasIn = true; hud.hideCard();
    const t = truck.state; const foot = selfLoads() || upOf(c) ? null : SL.stand(); if (foot) { me.jump(...foot); me.state.mode = 'walk'; } else { me.jump(t.x, t.z, t.heading); me.state.mode = 'truck'; } const look = foot ? foot[2] : t.heading; haul.look(look); await start(); haul.look(look); hud.say(`Day ${co.day}. ${foot ? 'Load the truck for' : 'Drive to'} ${c.num} ${S.name}${hud.sky?.() ? `. ${hud.sky()}` : ''}${rent1}`, rent1 ? 8 : 5);
  }
  /** This call is the one in hand now, its yard is laid out and the truck stands at the shop. Gives back what was rented for it, in words. */
  function here(c) {
    current = c; going = null; built = c.J; banked = null; lawn = null; seen = false; packing = false; phase = 'work'; const rent1 = machineIn(c); poundIn(c); if (!poundOn && want && woke && !c.J.slide && !X.fence.posts.some((p) => p.state === 'mark')) want = null; /* a yard he goes back to with no hole left to dig: no machine */ co.today.at = c.at; packed = ''; save(); return rent1;
  }
  // ── the next call, in the same page: first to the shop, where its material is laid out. Nothing changes round him before the truck stands there ──
  async function take(at) {
    const c = calls.find((q) => q.at === at); if (!c || why(c)) return false; if (selfLoads() && told2()) SL.leave(); if (calm() && CALM_LOADS_THE_TRUCK) for (const q of rigsOut()) if (!sat(q.m)) park(q.m); /* nothing of his stays in the yard */ settle(); keepSite(); next = c; packing = false; packed = ''; hud.hideCard();
    if (selfLoads() || arrived()) { await setOut(); return true; } hud.say(`Next: ${c.num} ${c.street}. Load up for it at the shop first: follow the arrow`, 6); return true;
  }
  /** What of his is still in the yard he came from, once the next one is picked: he took it off again, or somebody did. */
  const leftBehind = () => (next && !going && !selfLoads() ? stillOut() : []), behindWords = (O) => `Still at ${current.num} ${S.name}: ${some(O)}. Go back for it, or let the yard crew fetch it`;
  /** The truck stands at the shop and he is with it. */
  const arrived = () => inShopBox() && abs(truck.state.speed) < 1.5 && (me.on === truck || !!haul.ride || hypot(me.state.x - truck.state.x, me.state.z - truck.state.z) < 90);
  // ── the way back to the shop for that load: he can skip it, with the same hold as the way to a Project (play/drive.js), and only from the driver's seat with everything on the truck ──
  let heldT = 0, padHeld = false, skipBtn = null; const canHop = () => !!next && !going && !guest && phase === 'work' && me.on === truck && !truck.taken && !haul.drive.on && !inShopBox() && !cardUp() && !selfLoads() && !leftBehind().length;
  addEventListener('keydown', (e) => { if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat && canHop()) heldT = 1e-6; }); addEventListener('keyup', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') heldT = 0; });      // the Enter that pressed a button on a card is not one: the card was up
  function skipHome(dt) {
    const can = canHop(), pad = !!thePad()?.buttons[9]?.pressed; if (pad && !padHeld && can) heldT = 1e-6; else if (!pad && padHeld) heldT = 0; padHeld = pad;
    if (can !== !!skipBtn && matchMedia('(pointer: coarse)').matches) { if (can) { skipBtn = document.createElement('button'); skipBtn.textContent = 'Hold to skip the drive'; skipBtn.style.cssText = 'position:fixed;right:14px;top:14px;z-index:6;padding:10px 14px;border-radius:12px;border:0;font:700 15px Arial;color:#fff;background:rgba(20,24,28,.6);touch-action:none'; skipBtn.onpointerdown = (e) => { e.preventDefault(); heldT = 1e-6; }; skipBtn.onpointerup = skipBtn.onpointercancel = skipBtn.onpointerleave = () => { heldT = 0; }; document.body.append(skipBtn); } else { skipBtn.remove(); skipBtn = null; } }
    if (!can) heldT = 0; if (heldT > 0 && (heldT += dt) > 0.9) { heldT = 0; truck.place(curb.x, curb.z, curb.heading); trailer.hookUp(); haul.look(curb.heading); }      // he stands at the shop now: the next yard follows by itself, as when he had driven
  }
  /** At the shop: the yard of the next call takes the place of the last one, its material lies ready, and the way there starts from here. */
  async function setOut() {
    const c = next; if (!c || going) return; next = null; settle(); keepSite(); const took = takeBack(true); haul.loosen(); const m = haul.cargo && haul.onDeck(haul.cargo) ? haul.cargo : null, own = rigOf(co.machine);
    want = !holes(c) || canDig(m) ? null : selfLoads() && needsPound(c) ? auger : has(co, co.machine) && canDig(own) ? own : auger; poundOn = !needsPound(c) ? '' : baseOf(co, POUND, [holes(c) ? want : null, m].find((o) => o && o !== auger)?.kind || ''); if (selfLoads() && want) { haul.carry(want, park); want = null; }
    if (!guest) haul.gear?.follow(m === loader && haul.onDeck(m)); going = c; duo?.turn({ ...callNow(), tk: took }); try { await X.switchTo(lotOf(c.at), c.J, route); } finally { going = null; } const d = m || want; if (digsM(d)) X.yard.digWith?.(d); haul.loosen();
    const rent1 = here(c); inBox = wasIn = true; tookIt(took); const t = `Next: ${c.num} ${c.street}${rent1}${took ? `. ${crewTook(took)}` : ''}`; if (selfLoads()) hud.say(`${t}. Follow the arrow`, 5); else shopCard(`${t}. ${upOf(c) ? 'Nothing to load: drive there and tell them' : 'Load the truck'}`);
  }
  /** The concrete truck, for a Project with many holes (play/ready.js): order it, or send it off. */
  const mixerBtn = () => { const R = X.ready, w = R && busy() && !inShopBox() ? (R.on ? '' : R.can()) : null; if (w === null) return ''; if (R.on) return R.state.mode === 'go' ? '' : `<button class="pick" id="mixer">Send the concrete truck off<small>${R.words()}</small></button>`; const open = X.fence.posts.filter((p) => !p.driven && !p.plate && p.state === 'mark').length; return `<button class="pick" ${w ? 'disabled style="opacity:.5"' : 'id="mixer"'}>Order the concrete truck<small>${w || `${cash(R.price())}, for ${R.todo()} posts. The bags you don't use come off your material: up to ${cash(READY.bag * R.todo())}.<br>Fills the wheelbarrow in one go, no water.<br>Waits ${READY.free / 60} minutes, then ${cash(READY.late)} every ${READY.every} seconds.${open ? ` Dig first: ${open} holes to go` : ''}`}</small></button>`; };
  /** A fence higher than he reaches from the grass (fence.tall over 1) wants the scissor lift: his own, or one for the day. It is brought to the yard, never on the trailer (play/liftplay.js). */
  const wantsLift = () => busy() && X.fence.tall > 1, liftBtn = () => { if (!wantsLift() || inShopBox() || has(co, 'lift')) return ''; const g = goodOf('lift'), s = short(co, g.rent); return `<button class="pick" ${s ? 'disabled style="opacity:.5"' : 'id="lift"'}>Rent the scissor lift<small>${cash(g.rent)} for today${s ? `: ${cash(s)} short` : ''}.<br>This fence is higher than you can reach from the grass.</small></button>`; };
  let was1 = null, liftSaid = null; const offerLift = () => { X.lifts.sync(!!current && !going && X.fence.tall > 1 && has(co, 'lift')); if (liftSaid === X.fence || !wantsLift() || !begun()) return; liftSaid = X.fence; if (!has(co, 'lift')) hud.say(`The upper part of this fence needs the scissor lift. Rent one for ${cash(goodOf('lift').rent)} on the board, B`, 6); };
  let offered = null; const offerMixer = () => { if (!X.ready || X.ready.on || offered === X.fence || !begun() || X.build.done) return; const P = X.fence.posts.filter((p) => !p.driven && !p.plate); if (P.filter((p) => p.state !== 'mark' && p.state !== 'stake').length < P.length * 0.6 || P.filter((p) => p.state === 'set').length > P.length * 0.4) return; offered = X.fence; if (X.ready.can() === '') hud.say(`${P.length} holes on this one. The concrete truck comes for ${cash(X.ready.price())}, less the bags it saves: order it on the board, B`, 6); };
  /** The yard crew brings the post pounder that was left somewhere else. */
  const poundBtn = () => (poundAway() && !(poundAway().w && !poundAway().m) ? `<button class="pick" id="bp">The yard crew brings the post pounder<small>${cash(COME)}. Fetch it yourself: free</small></button>` : '');
  const crewBtn = () => { const fee = pickFee(), off = getOff(); return `<button class="pick" ${fee ? 'id="crew"' : 'disabled style="opacity:.5"'}>The yard crew picks it up<small>${fee ? `${cash(fee)}, also what you can't reach. Yourself: free${off ? `. ${off}` : ''}` : off}</small></button>`; };
  /** An hour of light or less: a call he takes now has to be loaded by hand first. */
  const lateWords1 = () => (!calm() && co.today.hour >= DAY.low && !sundown(co, calm()) ? '<p>Little daylight left. What you have not begun by sundown waits for tomorrow.</p>' : '');
  function board(say = '') {
    if (phase !== 'work') return; const L = left(), O = stillOut(), dark = sundown(co, calm()), end1 = current && !SL.on && ((told2() && (dark || !L.length)) || (isUp() && dark)), el = card(`<h2>Today's board</h2>${head()}<p>${sky()}</p>${say ? `<p><b>${say}</b></p>` : ''}${O.length ? `<p><b>Still in the yard:</b> ${some(O)}. It goes on the truck and the trailer before the next call.</p>` : next ? `<p><b>Next: ${next.num} ${next.street}.</b> Its load waits at the shop.</p>` : ''}${outs.lines(true)}${L.length ? `${lateWords1()}<div class="row ${O.length ? 'calls' : 'next'}">${L.map((q) => callBtn(q, 'data-at')).join('')}</div>` : '<p>No more calls today. Back to the shop and call it a day.</p>'}<div class="row">${O.length ? `<button class="go" id="pack">Load up</button>${crewBtn()}` : ''}${end1 && closing() ? `<button class="pick" disabled style="opacity:.5">End the day here<small>${closeWords()}</small></button>` : end1 ? `<button class="pick" id="end">End the day here<small>${told2() ? (O.length ? `The yard crew picks it all up: ${cash(pickFee())}` : 'The crew takes the truck back') : `The fence stays as it is. ${X.yard.told ? 'Go on with it' : 'Tell them'} tomorrow`}</small></button>` : ''}${SL.on ? `<button class="pick" id="top">${crewWords()}</button>` : ''}${poundBtn()}${mixerBtn()}${liftBtn()}${outs.button()}${mapBtn}${(duo ? !up.room : begun()) ? '' : `<button id="friend">${duo ? 'Invite a friend' : 'Play with friends'}</button>`}<button class="stay">Close</button></div>`); const fr = el.querySelector('#friend'); if (fr) fr.onclick = friend; el.querySelector('#map').onclick = () => map(board); const tp = el.querySelector('#top'); if (tp) tp.onclick = () => { hud.say(loadUp(), 5); close(); };
    const pk = el.querySelector('#pack'), cr = el.querySelector('#crew'), en = el.querySelector('#end'); if (pk) pk.onclick = packUp; if (cr) cr.onclick = () => { const w = pickUp(); if (w) board(w); }; if (en) en.onclick = over;
    { const bp = el.querySelector('#bp'); if (bp) bp.onclick = () => { const w = bringPound(); close(); if (w) { hud.say(w, 6); if (duo) { note = [note[0] + 1, w]; packed = ''; } } }; }
    outs.wire(el); const mx = el.querySelector('#mixer'); if (mx) mx.onclick = () => { if (X.ready.on) X.ready.send(); else if (X.ready.order()) { hud.say('The concrete truck is on its way', 4); tell('ordered the concrete truck'); } close(); }; const lf = el.querySelector('#lift'); if (lf) lf.onclick = () => { if (rent(co, 'lift')) { hud.say('The scissor lift is in the yard', 4); tell('rented the scissor lift'); save(); } close(); };
    for (const b of el.querySelectorAll('[data-at]')) b.onclick = () => offer(b.dataset.at); el.querySelector('.stay').onclick = close;
  }
  /** Load up: the card goes, and the list on the right and the arrow say what is still out. */
  function packUp() { packing = true; outT = 0; close(); hud.say(stillOut().length ? 'Load up: the list says what is still out' : 'Everything is on the truck', 4); }
  // ── at the shop: swap the machine, top up, the board, call it a day ──
  function topUp() { const L = haul.load; if (!L) return 0; const want = {}; for (const k of KINDS) want[k] = Math.max(0, L.spots.reduce((a, sp) => a + Math.max(0, (sp.want[k] || 0) - (sp.used[k] || 0) - (sp.have[k] || 0)), 0) - (L.onTruck[k] || 0)); let n = 0; for (const k of KINDS) { L.onTruck[k] = (L.onTruck[k] || 0) + want[k]; n += want[k]; } L.refresh(); return n; }
  function swapTo(id) { if (id !== 'none' && !has(co, id)) return ''; const q = id === 'none' ? null : rigOf(id), c = haul.cargo; if (!q && !(c && haul.onDeck(c))) { const had = !!want; want = null; packed = ''; return had ? 'No machine on this load' : 'There is no machine on the trailer'; } if (q && c === q && up1(q)) { if (!withPound()) return `The ${nameOf(q)} is on the trailer already`; charge(MEN.deck, 'The yard crew, the post pounder on the trailer'); return `The crew laid the post pounder on the trailer: ${cash(MEN.deck)}. Hooking it up is yours`; } if (q) chose(q); haul.carry(q, park); const pd = !!q && withPound(); if (digsM(q)) X.yard.digWith?.(q); if (q) co.machine = q.kind; want = null; const fee = selfLoads() ? 0 : MEN.deck; charge(fee, 'The yard crew, a machine on the trailer'); save(); packed = ''; return `${q ? `The crew put the ${nameOf(q)} on the trailer${pd ? ', and laid the post pounder on it' : ''}` : 'The crew took the machine off'}${fee ? `: ${cash(fee)}` : ''}${q ? tooMuch() : ''}`; }
  /** The truck was loaded for a trailer with no machine on it. */ const tooMuch = () => (selfLoads() || !busy() ? '' : SL.trim() ? '. With a machine along the truck takes less: the rest is off again, for the next load' : '');
  /** This one goes along: he drives it up onto the trailer himself. */
  function wants(id) { if (!has(co, id)) return ''; want = rigOf(id); co.machine = id; const had = drop; chose(want); if (digsM(want)) X.yard.digWith?.(want); save(); packed = ''; return `The ${nameOf(want)}: ${poundHome() && want !== auger ? 'hook up the post pounder, ' : ''}ramps down, and drive it up onto the trailer${!had && drop ? `. The crew drops the ${nameOf(drop)} and the post pounder off there` : ''}${tooMuch()}`; }
  /** Every hole on this one can be dug by hand, and he may want just that. */
  const canHand = () => busy() && !poundGoes() && !!want && !up1(want) && !X.fence.posts.some((p) => p.state === 'mark' && isTall(p));
  function loadUp() { if (byHand()) { SL.visit(); return SL.crew() || 'The truck already has everything this one needs'; } const n = topUp(); return n ? `${n} more pieces on the truck, and that is all of it` : 'The truck already has everything this one needs'; }
  const crewWords = () => (SL.on ? `The yard crew loads it<small>${SL.fee ? cash(SL.fee) : 'Nothing more fits'}. Yourself: free</small>` : 'Top up the load');
  /** The machine is up there and the pounder is not: the crew lays it on, or he drives down for it. */
  const layBtn = (m) => (!selfLoads() && poundHome() ? `<button class="pick" data-m="${m.kind}">The yard crew lays the post pounder on<small>${cash(MEN.deck)}. Drive down and hook it up yourself: free</small></button>` : '');
  function shopCard(note = '') {
    if (busy() && byHand()) SL.visit(); const free = selfLoads(), m = haul.cargo, on = m && haul.onDeck(m), temp = !!X.fence.spec.temp && busy(), here = rigs.filter((q) => q !== (on ? m : null) && (homeSide(q) || !has(co, q.kind)) && !sat(q)), offBtn = on ? `<button class="pick" data-m="none">Leave the ${nameOf(m)} here<small>${free ? '' : `The yard crew takes it off: ${cash(MEN.deck)}. Or drive it off yourself`}${m === loader && SL.on ? '. Its forks pick up a whole pile' : ''}</small></button>` : '', priced = (q) => (has(co, q.kind) ? '' : `<small>${rentWords(q.kind)}</small>`);
    const btn = (q) => (free ? `<button class="pick" ${canTake(q.kind) ? `data-m="${q.kind}"` : 'disabled'}>${on ? 'Swap for the' : 'Load the'} ${nameOf(q)}${priced(q)}</button>` : q === want ? `<button class="pick" data-m="${q.kind}">The yard crew puts the ${nameOf(q)}${poundHome() && q !== auger ? ' and the post pounder' : ''} on<small>${cash(MEN.deck)}. Drive it up yourself: free</small></button>` : `<button class="pick" ${canTake(q.kind) ? `data-w="${q.kind}"` : 'disabled'}>Take the ${nameOf(q)}${on ? ' instead' : ''}<small>${has(co, q.kind) ? '' : `${rentWords(q.kind)}. `}You drive it onto the trailer</small></button>`);
    const swap = temp ? `<p>Panels fill the trailer for this one${on ? `: the ${nameOf(m)} comes off.</p><div class="row">${offBtn}</div>` : ': no machine.</p>'}` : `<p><b>On the trailer:</b> ${on ? `the ${nameOf(m)}${m === loader && drill() ? ' with its forks and its auger' : ''}` : 'no machine'}${piece()?.where === 'deck' ? `${on ? ', and' : ', but'} the post pounder` : ''}${want && !up1(want) ? `. <b>The ${nameOf(want)} goes along: ${poundHome() && want !== auger ? 'hook up the post pounder and drive it up' : 'drive it up'}</b>` : poundHome() ? '. <b>The post pounder is still in the grass</b>' : ''}</p><div class="row">${here.map(btn).join('')}${!free && canHand() ? '<button class="pick" data-m="none">No machine<small>You dig the holes by hand</small></button>' : ''}${on && m !== auger ? layBtn(m) : ''}${offBtn}</div>`, out1 = leftBehind();
    const el = card(`<h2>At the shop</h2>${head()}${note ? `<p><b>${note}</b></p>` : ''}${swap}${costs()}${onTruck()}<div class="row">${out1.length ? crewBtn() : ''}<button class="pick" id="shop">Buy, rent and hire<small>Trucks, trailers, machines, tools, crew</small></button>${busy() && haul.load && !(SL.on && nextLoaded()) ? `<button class="pick" id="top">${crewWords()}</button>` : ''}<button class="pick" id="wash">Wash and repair<small>Truck and trailer. Free for now</small></button>${!busy() && left().length && !sundown(co, calm()) ? '<button class="pick" id="brd">Today\'s board</button>' : ''}<button class="pick" ${closing() ? 'disabled style="opacity:.5"' : 'id="end"'}>Call it a day${closing() ? `<small>${closeWords()}</small>` : begun() || (current && siteRec(current)) ? `<small>${longOn() ? `The yard stays as it is until tomorrow${isUp() ? '. Tell them then' : ''}` : 'The fence you started is dropped, unpaid'}</small>` : told2() && stillOut().length ? `<small>The yard crew picks up what is still out: ${cash(pickFee())}</small>` : ''}</button></div><div class="row"><button class="stay">${SL.on ? 'Load it yourself, or drive on' : 'Back on the road'}</button></div>`, ' day');      // ' day': it scrolls on a low screen
    for (const b of el.querySelectorAll('[data-m]')) b.onclick = () => { const id = b.dataset.m; if (id !== 'none' && rent(co, id)) bring(id); const w = swapTo(id); if (w) shopCard(w); };
    for (const b of el.querySelectorAll('[data-w]')) b.onclick = () => { const id = b.dataset.w; if (rent(co, id)) bring(id); const w = wants(id); if (w) shopCard(w); };
    el.querySelector('#shop').onclick = () => store.open('trucks', '', () => shopCard()); const t = el.querySelector('#top'); if (t) t.onclick = () => shopCard(loadUp());
    el.querySelector('#wash').onclick = () => { const worn = [truck, trailer].some((q) => { const w = q.wear; return w.mud + w.wheels + w.dust + Object.values(w.dents).reduce((s, v) => s + v, 0) > 0.02; }); if (worn) { for (const q of [truck, trailer]) { q.wash(); q.repair(); } save(); } shopCard(worn ? 'Washed, straightened and painted' : 'It is already clean and straight'); };
    const cr = el.querySelector('#crew'); if (cr) cr.onclick = () => { const w = pickUp(); if (w) shopCard(w); };
    const b = el.querySelector('#brd'); if (b) b.onclick = () => board(); const e = el.querySelector('#end'); if (e) e.onclick = over; el.querySelector('.stay').onclick = close;
  }
  // ── sundown, or called it a day at the shop: the small card, then the next morning ──
  function over() {
    if (phase === 'over') return; if (closing()) { close(); hud.say(`${closeWords()}. Then the day can end`, 5); return; } next = null; settle(); const M = told2() ? rigsOut().length : 0, P = told2() && !!poundOut(); if (told2()) SL.leave(); charge(M * MEN.fetch, 'The yard crew, fetching a machine'); if (P) { charge(COME, 'The yard crew, the post pounder'); lay(homeOfIt()); } keepSite(); outs.close(); const open = calls.filter(siteRec).map((c) => ({ t: `${c.num} ${c.street}`, w: [siteWords(co.sites[c.at], c.J, co.day), waitWords(co.sites[c.at], co.day + 1).replace('today is', 'tomorrow is')].filter(Boolean).join('. '), gone: idleOn(co.sites[c.at], co.day + 1) >= DAYS.wait })); phase = 'over'; if (X.yard.hand) X.yard.hand.closed = true; dusk = [api.hour(), hud.clockNote()]; const d = endDay(co); d.open = open; save(); packed = ''; duo?.dayDone({ d, co: books() });
    const b = sheet(d).querySelector('.go'); b.onclick = () => { if (duo) { b.disabled = true; up.morning(); } else location.href = 'index.html?career=1'; }; b.focus();
  }
  const sheet = (d) => card(daySheet({ d, co, cash, tools: STEPPED.map((id) => ({ id, n: nextOf(co.tools, id) })).filter((t) => t.n).map(({ id, n }) => ({ name: titleOf(id, n.lv), price: n.price })) }), ' day sheet2');
  // ── With a friend ──
  const esc = (s) => String(s).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`), boss = () => esc(duo.nameOf('h')), friend = () => { if (duo) up.invite(); else location.href = 'friend.html?career=1'; };
  /** Which call it is, for the friend's page. dr: with every post driven. */
  const callNow = () => { const c = going || current; return c ? { at: c.at, dr: c.J !== c.J0 ? 1 : 0 } : null; };
  /** Something the other one should hear about. */
  function tell(t) { if (duo && !guest) { note = [note[0] + 1, `${duo.name} ${t}`]; packed = ''; } }
  /** The company as the friend's page needs it: everything but the fences and the clock. */
  const books = () => { const { done, wear, sites, today: { hour, ...today }, ...c } = co; void wear; void sites; void hour; return JSON.stringify({ ...c, out: outs.pack(), today, dn: calls.filter((q) => done[q.at] !== undefined).map((q) => q.at), sp: Object.fromEntries(calls.filter((q) => q !== current && siteRec(q)).map((q) => [q.at, Math.round(co.sites[q.at].p * 100)])), np: calls.filter((q) => (q === current ? gone1 === q.at : !needsPound(q))).map((q) => q.at), nt: note, bg: poured(), ir: X.yard.ray?.pack() || null, nx: next?.at || '', wm: want?.kind || '', pm: poundOn, dk: drop?.kind || '' }); };
  function hear(text) {
    let q = null; try { q = plain(JSON.parse(text)); } catch { return; } const c = loadCompany({ getItem: () => JSON.stringify(q) }); if (!c) return; const hour = co.today.hour, was = co.out; for (const k of ['day', 'money', 'built', 'machine', 'tools', 'own', 'use', 'spent', 'today', 'stars', 'name', 'top', 'bids', 'crew', 'theirs', 'loans', 'out', 'back', 'story']) co[k] = c[k]; outs.hear(was); for (const at in co.theirs) co.done[at] ??= ''; priceAll(co, calls); co.today.hour = hour; heardBags = +q.bg || 0; begunP = q.sp || {}; allIn = new Set(Array.isArray(q.np) ? q.np : []); X.yard.ray?.hear(q.ir); next = calls.find((k) => k.at === q.nx) || null; want = rigs.find((m) => m.kind === q.wm) || null; poundOn = ['ex', 'loader'].includes(q.pm) ? q.pm : ''; drop = rigs.find((m) => m.kind === q.dk) || null; for (const at of q.dn || []) if (calls.some((k) => k.at === at)) co.done[at] ??= '';
    for (const m of [loader, ex]) if (has(co, m.kind)) bring(m.kind); else if (m.obj.visible && me.on !== m) away(m); perk = perkOf(co); if (Array.isArray(q.nt) && q.nt[0] !== noted) { if (noted || q.nt[0] === 1) { hud.say(String(q.nt[1]), 4); emit('levelUp', {}); } noted = q.nt[0]; }
  }
  /** The truck leaves the shop with the shop's card still up (a friend at the wheel): the card goes. */
  let parked = false; const gone = () => { if (haul.drive.on || duo?.now.dv === 1) bare = X.build.progress; const p = phase === 'work' && inShopBox(); if (parked && !p && phase === 'work') hud.hideCard(); parked = p; };
  /** Too far from the truck to walk to it. */
  const behind = () => !!duo && phase === 'work' && !me.on && !haul.ride && hypot(me.state.x - truck.state.x, me.state.z - truck.state.z) > 250;      // the shop can be 400 ft from the Project: far enough to be left behind there
  const catchUp = () => { if (haul.hopIn()) hud.hideCard(); else hud.say('Put that down first', 2.5); };
  /** What the company has on payments, for a friend: the shop is the host's to open. */
  const loanLines = () => (co.loans?.length ? `<p><b>On payments:</b> ${co.loans.map((l) => `${low(goodOf(l.id).name)}, ${l.left} ${l.left === 1 ? 'day' : 'days'} left at ${cash(l.day)} a day`).join('; ')}.</p>` : '');
  /** The friend's card on B: the board to look at, what today costs and how the crew stands, a way back to the truck, and the loading when the truck is at the shop. */
  function mateCard(say = '') {
    const m = haul.cargo, on = m && haul.onDeck(m), here = inShopBox() && abs(truck.state.speed) < 2, state = (c) => (co.theirs[c.at] ? `${RIVAL.name} got it` : co.done[c.at] !== undefined ? 'Done' : outAt(co, c.at) ? `The crew is on it<br><small>${outs.how(c.at)}</small>` : c === current ? 'You are on this one' : co.bids[c.at] === 'no' ? 'Said no to the price' : `${cash(c.pays)}<br><small>material ${cash(c.mat)}${begunBy(c)}</small>`), begunBy = (c) => { const p = Math.round(+begunP[c.at] || 0); return p ? `<br>${p}% done already` : ''; }, swaps = here && !(X.fence.spec.temp && busy()) ? rigs.filter((q) => q !== (on ? m : null) && has(co, q.kind) && homeSide(q) && !sat(q)) : [];
    const el = card(`<h2>Today's board</h2>${head()}<p>${sky()}</p>${storyLine(co)}${say ? `<p><b>${say}</b></p>` : ''}${costs()}${loanLines()}${outs.lines()}<table>${calls.map((c) => `<tr><td>${c.num} ${c.street}<br><small>${c.kind}, ${c.feet} ft${co.done[c.at] !== undefined ? '' : moodWords(c) + (c === current ? '' : poundWords(c))}</small></td><td>${state(c)}</td></tr>`).join('')}</table><p>It is ${boss()}'s company: ${boss()} picks the calls and does the buying.</p>${here ? `<div class="row">${busy() && haul.load ? `<button class="pick" id="top">${crewWords()}</button>` : ''}${swaps.map((q) => (q === want || selfLoads() ? `<button class="pick" data-m="${q.kind}">The yard crew puts the ${nameOf(q)}${poundHome() && q !== auger ? ' and the post pounder' : ''} on${selfLoads() ? '' : `<small>${cash(MEN.deck)}. Drive it up yourself: free</small>`}</button>` : `<button class="pick" data-w="${q.kind}">Take the ${nameOf(q)}<small>You drive it onto the trailer</small></button>`)).join('')}${on && m !== auger ? layBtn(m) : ''}${on ? `<button class="pick" data-m="none">Leave the ${nameOf(m)} here${selfLoads() ? '' : `<small>The yard crew takes it off: ${cash(MEN.deck)}</small>`}</button>` : ''}</div>` : ''}<div class="row">${poundBtn()}${me.on || haul.ride ? '' : '<button id="seat">Sit in the truck</button>'}${mapBtn}<button class="stay">Close</button></div>`, ' day');
    const ask = (v) => { duo.ask('shop', v); close(); }, t = el.querySelector('#top'), s = el.querySelector('#seat'); if (t) t.onclick = () => ask({ top: 1 }); for (const b of el.querySelectorAll('[data-m]')) b.onclick = () => ask({ m: b.dataset.m }); for (const b of el.querySelectorAll('[data-w]')) b.onclick = () => ask({ w: b.dataset.w }); if (s) s.onclick = catchUp; const bp = el.querySelector('#bp'); if (bp) bp.onclick = () => ask({ bp: 1 }); el.querySelector('#map').onclick = () => map(mateCard); el.querySelector('.stay').onclick = close;
  }
  const mates = {
    /** The friend's page, before the host has started the day. */
    wait() { card(`<h1>POST HASTE</h1><p class="big">Career with ${boss()}</p><p>You work for ${boss()}'s company today. You start at the shop. Load the truck together, then ride along or take the wheel.</p><p class="big wait">Waiting for ${boss()} to pick a call and start the day…</p><p class="keys"><b>B</b> today's board &nbsp; <b>WASD</b> move &nbsp; <b>mouse</b> look &nbsp; <b>Space</b> work &nbsp; <b>E</b> get in and out &nbsp; <b>V</b> jump, climb &nbsp; <b>Esc</b> free the mouse</p>`); },
    /** The friend's page: the host took this call. */
    async follow(q) {
      const c = calls.find((k) => k.at === q?.at); if (!c) return; if (!!q.dr !== (c.J !== c.J0)) setJ(c, !!q.dr); hud.hideCard(); if (c.at !== S.customer.key || c.J !== built || current) { await X.switchTo(lotOf(c.at), c.J, null); tookIt(typeof q.tk === 'string' && q.tk || ''); }
      current = c; built = c.J; seen = false; phase = 'work'; next = null; hud.say(`${c.num} ${S.name}`, 4);
    },
    /** The friend's page has just come in. What went up, or was left half built, while it was still loading (boot only knows what stood there when the link came up). */
    news(d) {
      const D = plain(d), seen = (at, f) => { try { X.standing?.drop(at); if (f) X.standing?.half(f, at); } catch (e) { console.warn('A fence of today could not be shown:', e); } }; if (!D) return; const old = JSON.stringify(plain(parent.PHLINK.yard.sites || {})) === JSON.stringify(D.sites || {}) ? null : tidySites(D.sites || {});
      for (const c of calls) { if (c.at === S.at) continue; const v = D.done?.[c.at]; if (typeof v === 'string' && co.done[c.at] === undefined) { co.done[c.at] = v; seen(c.at, unpack(v, co.day)); } else if (old?.[c.at] && co.done[c.at] === undefined && old[c.at].p !== co.sites[c.at]?.p) { co.sites[c.at] = old[c.at]; for (const [at, f] of halfBuilt({ ...B, calls: [c] }, S)) seen(at, f); } }
    },
    /** The day sheet, on the friend's page. */
    dayOver(m) { if (!m) return; phase = 'over'; dusk = [api.hour(), hud.clockNote()]; hear(String(m.co)); const el = sheet(plain(m.d)), b = el.querySelector('.go'); b.disabled = true; b.textContent = `Waiting for ${duo.pal.name} to start the next morning`; },
    get call() { return callNow(); }, get fined() { return Math.round(finesOf(X.build)); },
    pack() { if (!packed || performance.now() - packT > 300) { packed = books(); packT = performance.now(); } return { cr: packed, sl: SL.pack(), hr: Math.round(co.today.hour * 100) / 100 }; },
    /** What went up since this morning, for a friend who comes in now. */
    day: () => ({ done: Object.fromEntries(Object.entries(co.done).filter(([k]) => !B.old.has(k))), sites: co.sites }),
    /** Host: the friend loads up. */
    remote(v, S = null) {
      if (v?.bp && phase === 'work') { const w = bringPound(); if (w) { note = [note[0] + 1, w]; packed = ''; hud.say(w, 6); } return; }
      if (!v || phase !== 'work' || !inShopBox() || abs(truck.state.speed) > 3) return; let w = ''; if (v.top) w = busy() && haul.load ? loadUp() : ''; else if (v.m === 'none' || rigs.some((q) => q.kind === v.m && has(co, v.m) && homeSide(q) && !sat(q))) w = swapTo(v.m); else if (v.w && rigs.some((q) => q.kind === v.w)) w = wants(v.w); if (!w) return;
      note = [note[0] + 1, w]; packed = ''; hud.say(`${S?.pal.name || duo.pal.name}: ${w}`, 4); if (cardUp() && $('card').querySelector('#wash')) shopCard(w);
    },
  };
  if (guest) duo.onCall = mates.follow; if (guest) duo.onDay = mates.dayOver;
  const api = Object.defineProperties({
    intro, board, draw: null, outs, wake, keepSite, /** Does the yard at this address stay as it stands? */ stays: (at, J) => staysOpen(co, at, J), get keen() { return keen; }, get phase() { return phase; }, get current() { return current; }, /** Who the customer here is (play/moods.js): for play/folks.js. */ get mood() { return MOODS[calls.find((c) => c.at === S.customer.key)?.mood] || null; }, co, calls, homeOf, shopCard, /** The list of what is his and what is for sale. */ store, /** Loading by hand. */ load: SL, /** Paid at once, for the day sheet too. */ paid(m, words) { co.money -= m; book(co, 'mat', words, -m); save(); packed = ''; }, bring, take, over, topUp, box,
    hour: () => (dusk ? dusk[0] : calm() ? 13 : Math.min(co.today.hour, DAY.end)),
    /** The machine the work at this Project waits for. */
    digger: () => (digsM(want) ? want : digsM(haul.cargo) ? haul.cargo : auger), /** Round 32, the road: what is still out, the way out that costs money, the call he is on his way to the shop for, the machine that goes up on the trailer. */ stillOut, pickUp, pickFee, packUp, why, rigsOut, wants, get next() { return next; }, get want() { return want; }, /** The post pounder: the machine he takes for it, the one the crew dropped off, where it is when it is not here, and the crew that brings it. */ get poundOn() { return poundOn; }, get drop() { return drop; }, get away() { return poundAway(); }, bringPound,
    key() { if (behind()) catchUp(); else if (guest) { if (phase === 'work') { if (cardUp()) close(); else mateCard(); } } else if (phase === 'work' && SL.on && abs(truck.state.speed) < 3) { if (cardUp()) close(); else shopCard(); } else if (phase === 'work' && !haul.drive.on) board(); },
    step(dt) {
      rayHere(dt); if (SL.word && (wordT -= dt) <= 0) { hud.say(SL.word.slice(0, -2), 5); SL.word = ''; } if ((outT -= dt) <= 0) { outT = 0.25; outL = stillOut(); if (packing && !outL.length) packing = told2(); } if (inShopBox() && abs(truck.state.speed) < 1.5) haul.loosen(); { const c = haul.cargo; if (c !== was1) { was1 = c; if (digsM(c) && busy()) X.yard.digWith?.(c); } }
      if (guest) {      // told, not worked out
        const N = duo.now; if (N.hr !== undefined) co.today.hour = N.hr; SL.hear(N.sl); SL.step(dt); gone(); along(); if (N.cr && N.cr !== heard) { hear(heard = N.cr); const s = $('stars'); if (s && !s.innerHTML) s.innerHTML = starLine(); } rigOff(); if (X.fence.rig && poundOn) X.fence.rigKind = poundOn; X.yard.byHand ||= noDigger; X.build.augerFor ||= augerFor; X.yard.theirs ||= () => drop; if (watched !== X.build) watch(X.build); X.marks.ruts.soft = rutsLeft(co); if (haul.load) haul.load.byFoot = true; X.fence.perk = perk; outs.step(dt); return;
      }
      if (phase === 'work' && !going) saveUp(); X.yard.byHand ||= noDigger; X.build.augerFor ||= augerFor; X.yard.theirs ||= () => drop; if (watched !== X.build) watch(X.build); X.marks.ruts.soft = rutsLeft(co); if (haul.load && !haul.load.byFoot && phase === 'work') firstLoad(haul.load); SL.step(dt); gone(); along(); pound1(); rigOff(); X.fence.perk = perk; if (phase !== 'work') return; offerMixer(); offerLift(); if (begun()) co.today.crew = Math.max(co.today.crew, X.help.crew.filter((c) => !c.hired).length);      // wages: whoever works beside him once a Project is begun
      if (store.up && abs(truck.state.speed) > 4) close();      // driving off closes the shop
      skipHome(dt); { const inb = inShopBox(); if (wasIn && !inb) offShop(); wasIn = inb; if (inb) wantUp = !!want && up1(want), rode = haul.cargo && haul.onDeck(haul.cargo) ? haul.cargo : null; } if (next && !going && arrived() && !sundown(co, calm()) && !leftBehind().length) { setOut(); return; } if (!going) allOn();
      outs.step(dt); const h0 = co.today.hour; tick(co, dt, calm()); if (co.today.late) co.today.hour = Math.min(co.today.hour, DAY.end);
      if (!calm() && h0 < DAY.low && co.today.hour >= DAY.low) hud.say('An hour of daylight left', 4); settle();
      if (X.build.overnight && nightSaid !== X.fence && !X.build.pass) { nightSaid = X.fence; hud.say(`Every post is in. The concrete cures overnight: take another call (B), or call it a day at the shop`, 8); }
      if (sundown(co, calm()) && current && isUp()) {      // everything is up: nothing ends by itself. He tells them, loads up, and ends the day when he likes
        if (duskSaid !== X.fence) { duskSaid = X.fence; hud.say(told2() ? 'The sun is down. Load up and drive back to the shop, or end the day on the board, B' : X.yard.told ? 'The sun is down. You can finish this one, or end the day on the board, B' : 'The sun is down. Tell them you\'re done, now or tomorrow', 7); } if (next) { next = null; packed = ''; } if (X.build.auto && told2() && seen && !cardUp()) { over(); return; }
      } else if (sundown(co, calm()) && longOn() && !haul.drive.on) {      // several days: put it down, it stays as it stands
        if (dropT === null) { dropT = 7; hud.say('Sundown. The yard stays as it is, you go on with it tomorrow', 6); } dropT -= dt; if (dropT < 0 && ((!X.build.pass && !cardUp()) || dropT < -20)) { over(); return; }
      } else if (sundown(co, calm())) { if (begun()) { if (!co.today.late) { co.today.late = true; hud.say('Sundown. Finish this one and the day is done', 5); } } else if (!cardUp()) { over(); return; } }
      g.visible = !haul.drive.on; const inb = inShopBox() && (me.on === truck || haul.ride) && abs(truck.state.speed) < 1.5 && !haul.drive.on; if (inb && !inBox) { inBox = true; const O = leftBehind(); shopCard(O.length ? behindWords(O) : ''); } else if (!inShopBox()) inBox = false;
      if ((saveT -= dt) <= 0) { saveT = 5; if (++keepT % 4 === 0) keepSite(); save(); }
    },
  }, Object.getOwnPropertyDescriptors(mates));
  /** The last thing is on the truck: said once. */
  function allOn() { if (!told2() || !current) { wasOut = false; return; } if (outL.length) wasOut = true; else if (wasOut && !stillOut().length) { wasOut = false; if (!next && !cardUp()) hud.say(left().length && !sundown(co, calm()) ? 'Everything is on the truck. Pick the next call on the board' : 'Everything is on the truck. Back to the shop', 5); } }
  X.view.tall = () => { const m = haul.cargo; return !!m && m !== auger && haul.onDeck(m); };
  // ── what the HUD shows for Career: the clock, the shop, the board ──
  hud.clockNote = () => (dusk ? dusk[1] : calm() ? `Day ${co.day}` : `${clockWords(co.today.hour)}${co.today.late ? ', working late' : { rain: ', rain', snow: ', snow' }[WX.kind] || ''}`);
  hud.loadList = () => {
    if (phase !== 'work') return null; const q = goesUp(), L0 = SL.list(), L = L0 && (rigsOut().length || poundOut()) && !SL.on ? L0.map((t) => t.replace(/(picks it up: ).*/, (_, w) => w + cash(pickFee()))) : L0; if (next && told2() && !outL.length) return [`Next: ${next.num} ${next.street}`, 'To the shop: load up for it']; if (goesOff()) return [!L || /^All/.test(L[0]) ? 'Take the machine off' : L[0], `${haul.cargo && haul.onDeck(haul.cargo) ? cap(nameOf(haul.cargo)) : 'Post pounder'}: off the trailer`, ...(L ? L.slice(1) : []), `Drive off and the crew takes it off: ${cash(MEN.deck)}`]; if (!q) return L; const shop1 = inShopBox(), line = [...(q.pound && q.m !== auger ? ['Post pounder: hook it up'] : []), `${cap(q.loose ? nameOf([haul.cargo, poundM()].find((m) => m && m !== auger)) : q.name)}: ${q.loose ? 'back up onto the trailer' : 'up onto the trailer'}`];
    return [!L || /^All|^The truck/.test(L[0]) ? (shop1 ? 'Load the machine' : 'Clean up: load the trailer') : L[0], ...line, ...(L ? L.slice(1) : []), ...(shop1 ? [q.loose ? `Or the yard crew lays the post pounder on: ${cash(MEN.deck)}` : `Drive off and the crew puts ${q.pound && q.m !== auger ? 'both' : 'it'} on: ${cash(MEN.deck)}`] : [])];
  };
  /** The post pounder lies here and has to go along: onto a machine first, by his own hand. */
  function hookHint(K, q, R) {
    const p = q.pound, P = [p.x, 5, p.z, 'Post pounder'], w = gear.wearer(), T = [me.on, q.m, haul.cargo, poundM(), ex, loader].find((m) => m && m !== truck && m !== auger && m !== w && m.obj.visible && hypot(m.state.x - p.x, m.state.z - p.z) < 90); if (!T) return { h: inShopBox() ? '' : `No machine here for the post pounder. The yard crew fetches it for ${cash(COME)}: on the board, ${K('B', "Today's board")}`, mark: P };
    if (me.on === T) { const g = gear.hint(K); return g ? { ...g, mark: null, now: true } : haul.onDeck(T) ? (trailer.rampsDown ? { h: 'Down the ramps. The post pounder is still in the grass', mark: P, now: true } : { h: 'The ramps are up. Get off and put them down', mark: R, now: true, loud: true }) : { h: w ? `The ${nameOf(w)} has the post pounder on. Lay it down first` : 'Drive up to the post pounder and hook it up', mark: P, now: true }; }
    if (me.on) return null; if (haul.onDeck(T) && haul.nearRamps && !trailer.rampsDown) return { h: K('E', 'Ramps down'), mark: null, now: true, loud: true }; if (me.state.near === T.kind) return { h: K('E', `Get on the ${nameOf(T)}`), mark: null, now: true, loud: true }; return { h: '', mark: haul.onDeck(T) && !trailer.rampsDown ? R : [T.state.x, 6, T.state.z, cap(nameOf(T))] };
  }
  /** The post pounder, or every machine it goes on, is not where the posts are: what to do about it. */
  function poundHint(K, onT) {
    if (!poundGoes() || inShopBox() || X.build.pass || X.yard.working || (marksLeft() && !onT && X.build.plan?.kind !== 'drivem')) return null; const P = !!me.on && me.on !== truck;
    if (![ex, loader].some(near1)) return P ? null : { h: `No machine here for the post pounder. Back to the shop for the ${nameOf(poundM())}`, mark, loud: onT }; const A = poundAway();
    if (!A) { const L = [ex, loader].filter(near1), on = (m) => duo?.mates?.find((q) => q.machine === m), w = L.length && !me.on && L.every(on) && !gear.wearer() ? on(L[0]) : null; return w ? { h: `${w.name} is on the ${nameOf(L[0])}. It has to hook up the post pounder`, mark: null } : null; }
    return { h: `The post pounder is ${homeAt(A.x, A.z) ? 'still at the shop' : 'not in this yard'}. ${A.w && !A.m ? 'Go back for it' : `Go back for it, or ${K('B', 'have it brought')}`}`, mark: [A.x, 5, A.z, 'Post pounder'], loud: onT };
  }
  /** The machine that has to go up on the trailer: what to do next about it. now: before anything else. */
  function machHint(K) {
    const q = goesUp(), st = me.state; if (!q || haul.ride || st.busy || st.carry || st.tool || haul.load?.arm) return null; const r = trailer.at(0, trailer.spec.end + 3.3), R = [r.x, 3, r.z, 'Ramps'], on = !!q.m && me.on === q.m, c = haul.cargo, full = c && c !== q.m && haul.onDeck(c);
    if (hypot(trailer.state.x - q.x, trailer.state.z - q.z) > 260) return me.on === truck ? { h: `The ${q.name} is still at ${current.num} ${S.name}`, mark: [S.truck.x, 4, S.truck.z, S.name], now: true, loud: true } : null;
    { const H = q.pound && q.m !== auger && hookHint(K, q, R); if (H) return H; } if (!q.m) return null;
    if (full) return me.on === c ? { h: 'Down the ramps with it', mark: null, now: true } : { h: `The ${nameOf(c)} is in the way: take it off the trailer`, mark: [c.state.x, 6, c.state.z, cap(nameOf(c))] };
    if (on) return !trailer.rampsDown ? { h: 'The ramps are up. Get off and put them down', mark: R, now: true, loud: true } : { h: haul.onDeck(q.m) ? 'All the way up' : 'Up the ramps, onto the trailer', mark: haul.onDeck(q.m) ? null : R, now: true };
    if (me.on) return null; if (haul.nearRamps && !trailer.rampsDown) return { h: K('E', 'Ramps down'), mark: null, now: true, loud: true };
    if (st.near === q.m.kind) return { h: K('E', `Get on the ${q.name}`), mark: null, now: true, loud: true }; return { h: '', mark: trailer.rampsDown ? [q.x, 6, q.z, cap(q.name)] : R };
  }
  /** Loading: the piles first, then the machine; what he is in the middle of before either. */
  const loadHint1 = (K) => { const M = machHint(K), q = SL.on || SL.tidy ? SL.hint(K) : null; return M && (M.now || !q || (SL.on && nextLoaded()) || !(q.h || q.mark)) ? M : q; };
  hud.digger = () => X.yard.rig?.() || auger;
  hud.career = (K) => {
    if (behind()) return { h: K('B', 'Catch up: into the truck'), mark: [truck.state.x, 8, truck.state.z, 'Truck'], loud: true };
    if (phase !== 'work' || haul.drive.on || duo?.now.dv === 1) return SL.on && phase === 'work' ? loadHint1(K) : null; { const q = loadHint1(K); if (q) return q; } const onT = me.on === truck, out = outNow();
    if (me.on && me.on !== truck && up1(me.on) && !busy()) return { h: K('E', 'Get off. It rides here'), mark: null, loud: true };
    if (onT && out.length && (told2() || packing || next)) return { h: `Still in the yard: ${some(out)}`, mark: null, loud: true };
    if (next) return onT ? { h: `To the shop: load up for ${next.num} ${next.street}${heldT > 0 ? ' &nbsp; Skipping the drive…' : canHop() ? ` &nbsp; ${K('hold Enter', 'skip the drive')}` : ''}`, mark, loud: true } : haul.ride ? { h: `To the shop: load up for ${next.num} ${next.street}`, mark } : { h: `Back to the truck. Next: ${next.num} ${next.street}, by the shop`, mark: [truck.state.x, 8, truck.state.z, 'Truck'] }; if (guest && !busy()) return onT ? { h: 'Drive back to the shop', mark } : haul.ride ? { h: `${duo.nameOf('h')} picks the next call`, mark: null } : null;
    if (X.build.overnight && !cardUp()) return { h: `${guest ? '' : `${K('B', 'Another call')} &nbsp; `}The concrete cures overnight`, mark: onT ? mark : null };
    if (!busy()) return onT ? { h: left().length && !sundown(co, calm()) ? `${K('B', "Today's board")} &nbsp; Drive back to the shop` : 'Drive back to the shop to call it a day', mark } : !me.on && !out.length && !cardUp() && left().length && !sundown(co, calm()) ? { h: K('B', "Today's board") } : null;
    if (isUp()) return null; { const q = poundHint(K, onT); if (q) return q; }
    if (X.build.hands && !X.build.pass && !inShopBox() && !handSaid && bigLeft()) { handSaid = true; const D = drillHere(); hud.say(D ? `The big posts take the auger: hook it up on the ${nameOf(D)}` : `${BIG_DIG}${postsLeft() ? '. The other posts can go in first' : ''}`, 7); }
    if (X.build.hands && !X.build.pass && !X.build.plan && !inShopBox() && onT && bigLeft() && !drillHere()) return { h: BIG_DIG, mark, loud: true };
    if (X.build.hands && !X.build.pass && X.build.plan?.kind === 'dig' && !inShopBox()) { if (onT && !drillHere()) return { h: `No machine here to dig with. Back to the shop for one, or dig by hand`, mark, loud: true }; if (!handSaid) { handSaid = true; const D = drillHere(); hud.say(D ? (D.pounds ? `The post pounder is on the ${nameOf(D)}: hook up the auger${piece(D === ex ? 'exauger' : 'auger')?.where === 'deck' ? ' on the trailer' : ''} in its place, or dig by hand` : `Hook up the auger on the ${nameOf(D)}, or dig by hand`) : 'No machine here: dig by hand, or drive back to the shop for one', 6); } return null; }
    if (X.yard.waiting && !inShopBox()) { const d = X.yard.rig?.() || auger; if (!(d === haul.cargo && haul.onDeck(d)) && me.on !== d && (onT || (!me.on && !me.state.near && !me.state.carry && !haul.nearRamps && !haul.nearRear)) && farOff(d)) return { h: 'No machine here to dig with. Back to the shop for one', mark, loud: true }; }
    return loadHint();
  };
  /** Another load: what he is short of is at the shop, or he is on his way there or back. */
  const loadHint = () => {
    const L = haul.load; if (!L?.rest || inShopBox()) return null; const lk = X.yard.lacking, onT = me.on === truck, any = KINDS.some((k) => L.onTruck[k] > 0), far = hypot(truck.state.x - S.truck.x, truck.state.z - S.truck.z) > 140;
    if (restOf(L) && ((lk && L.atShop(lk)) || (onT && !any))) return { h: onT ? 'Drive back to the shop for the rest of the load' : 'The rest of that is at the shop. Drive back for it', mark, loud: true };
    return onT && any && far ? { h: `Take the load to ${current.num} ${S.name}`, mark: [S.truck.x, 4, S.truck.z, S.name] } : null; };
  /** The finished card: the price, what it cost, the tip, what is left. With two: under who did what, and what each of them earned of it. */
  hud.bill = () => (current ? billRows(billNow(), cash, costWords({ bad: X.build.bads, awful: X.build.awfuls }).how) : '');
  hud.shares = () => { if (!current || !duo?.ended) return null; const b = billNow(); return { shares: sharesOf(b, duo.ended.two), rows: billRows(b, cash) }; };
  /** The money on the screen: what of the price is earned by now, and what came and went. */
  hud.purse = () => { if (!current) return 0; const b = billNow(); return b.price * (told2() ? 1 : Math.min(1, X.build.bd?.v || 0)) + b.work - b.fines + b.tip; };
  hud.resultsTail = () => {
    if (guest) return `<p id="stars">${starLine()}</p><p>The money goes into the company. ${boss()} picks the next call.</p><div class="row"><button class="go">Close</button><button class="stay" hidden>Close</button></div>`; seen = true; settle(); const L = left(), slow = `<p id="stars">${starLine()}</p>${lawn?.cost ? `<p>The lawn: ${Math.round(lawn.ft)} ft of ruts, ${cash(lawn.cost)} to fix.${owns(co, 'mats') ? '' : ' Ground mats would cut that.'}</p>` : ''}${lateWords()}`, O = calm() && CALM_LOADS_THE_TRUCK ? [] : stillOut(), paid = `${slow}<p>Paid into the company: ${cash(co.money)} in it now. ${sundown(co, calm()) ? 'The sun is down.' : L.length ? `${L.length} more ${L.length === 1 ? 'call' : 'calls'} today.` : 'That was the last call today.'}</p>`;
    if (O.length) return `${paid}<p><b>Still in the yard:</b> ${some(O)}.</p><div class="row" style="position:sticky;bottom:-18px;background:#faf6ec;padding:8px 0 10px;margin:8px 0 0">${/* in sight however long the card is */ ''}<button class="go" id="loadup">Load up</button><button class="stay">Walk around</button></div>`;
    if (sundown(co, calm())) return `${paid}<div class="row"><button class="go">Back to the shop</button><button class="stay">Close</button></div>`;
    return `${paid}${L.length ? `<div class="row next">${L.map((q) => callBtn(q, 'data-at')).join('')}</div>` : ''}<div class="row"><button class="go">Back to the shop</button><button class="stay">Walk around</button></div>`; };
  hud.pick = (at) => { if (!guest) offer(at); };
  hud.another = () => { hud.hideCard(); if (guest) return; if (!(calm() && CALM_LOADS_THE_TRUCK) && stillOut().length) packUp(); else hud.say('Back to the shop: follow the arrow', 4); };
  return api;
}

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
import { loadCompany, newCompany, saveCompany, morning, finish, bank, endDay, tick, sundown, leftToday, routeTo, curbOf, carsInWay, clearDrive, clockWords, DAY, MACHINES, digs, kindWord, fame, bid, askFor, priceAll } from './career.js';
import { BIG, STEPPED, LEVELS, TOP, ROOM, roomOf, toolsFor, kindsOfCall, buyTool, upTool, levelOf, nextOf, titleOf, loadTool, packFor, timesOf } from './toolrules.js';
import { makePics } from './toolpics.js';
import { SKINS } from '../shared/skins.js';
import { makeShop, cardKeys, daySheet } from './shopcard.js';
import { makeShopLoad } from './shopload.js';
import { book, owns, has, rent, short, goodOf, due, payLawn, rutsLeft, perkOf, loadOf, loadsFor, bulkOf, weights, dropOff } from './spend.js';
import { emit, on } from '../shared/bus.js';
import { byMachine } from '../fence/driven.js';
import { billOf, sharesOf, billRows } from './paid.js';
import { READY, LONG as DAYS } from './prices.js';
import { costWords } from '../fence/grade.js';
import { rate, review, reviewOf, starsOf, starRow, nameLine } from './stars.js';
import { RANKS, WORD, ASK } from './prices.js';
import { MOODS, weighOf } from './moods.js';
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
import { tallyDay } from '../duo/seats.js';

const LS = (() => { try { return localStorage; } catch { return null; } })(), seed6 = () => newSeed() % 1000000, $ = (id) => document.getElementById(id);
const cash = (v) => `${Math.round(v) < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-CA')}`, { hypot, atan2, abs } = Math;

/** What came over the link goes on cards: nothing in it may be read as a tag. */
const plain = (o) => JSON.parse(JSON.stringify(o ?? null).replace(/[<>]/g, ''));
export function boot(duo = null) {
  const G = duo?.guest ? parent.PHLINK.yard : null, co = (G ? loadCompany({ getItem: () => G.co }) : loadCompany(LS)) || newCompany(seed6()); if (G?.sites) Object.assign(co.sites, tidySites(G.sites)); /* what was begun since this morning and stands there half done */ let day = morning(co, seed6);
  if (!G && !leftToday(co, day.calls).length) { closeOuts(co, day.calls, day.S0, { hour: co.today.hour }); endDay(co); day = morning(co, seed6); }      // the whole board was done but the day never ended: a new morning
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
  // ── where each machine lives on the shop's apron ──
  const homeOf = new Map(); for (const [m, lx, lz, fx, fz] of [[auger, hs.x0 + 9, -11, hs.x0 + 9, -6], [loader, hs.x0 + 29, -11, hs.x0 + 34, -11], [ex, hs.x0 + 19.5, -13, hs.x0 + 19.5, -8]]) { const [x, z] = lotToWorld(shop, lx, lz), [a, b] = lotToWorld(shop, fx, fz); homeOf.set(m, [x, z, atan2(-(a - x), -(b - z))]); }
  const park = (m) => { if (m.bit) m.bit.depth = -0.6; m.place(...homeOf.get(m)); }, atShop = (m) => { const h = homeOf.get(m); return hypot(m.state.x - h[0], m.state.z - h[1]) < 45; };
  park(auger); const rigOf = (id) => rigs.find((m) => m.kind === id) || auger, digsM = (m) => !!m?.digs, nameOf = (m) => m.name || 'auger';
  // ── a machine that is neither his nor rented today is not here at all: it stands at the rental place, out of town ──
  const away = (m) => { m.obj.visible = false; m.place(0, -9999, 0); world.remove(m.solid); }, bring = (id) => { const m = rigs.find((q) => q.kind === id); if (m && !m.obj.visible) { m.obj.visible = true; park(m); if (m === loader) haul.gear?.settle(); } };
  for (const m of [loader, ex]) if (!has(co, m.kind)) away(m);
  // ── the skid steer's auger (play/gear.js): his or rented, it lies beside the machine at the shop, and goes where the machine goes ──
  let bored = !!loader?.digs; const drill = () => !!loader && has(co, 'drill'), fit = () => { if (guest || !haul.gear) return; haul.gear.own(drill()); if (drill() && haul.cargo === loader && haul.onDeck(loader)) haul.gear.ride(true); }; fit();
  /** Every step. Hooked up: the work waits for the skid steer now. Pulling away with the machine on the trailer: what it isn't wearing goes along. */
  function along() {
    if (!loader) return; if (loader.digs !== bored) { bored = loader.digs; if (bored) X.yard.digWith?.(loader); } const o = !guest && haul.gear.off; if (!o) return; const c = haul.cargo;
    if (o.deck) { if (c && c !== loader && haul.onDeck(c)) haul.gear.ride(false); } else if (c === loader && haul.onDeck(loader) && me.on !== loader && abs(truck.state.speed) > 4) { haul.gear.ride(true); hud.say(`The ${o.k} ${o.k === 'forks' ? 'are' : 'is'} on the trailer too`, 3); }
  }
  const curb = curbOf(shop); clearBehind({ truck: curb }, world, LONG); const mark = [curb.x, 4, curb.z, 'Shop'];
  // ── the shop's parking box: orange on the road, like the one at a Project (play/drive.js) ──
  const box = { x: curb.x, z: curb.z, h: curb.heading, hl: 34, hw: 9 }, g = new THREE.Group(), fill = new THREE.MeshBasicMaterial({ color: '#ff8a1e', transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false }), line = new THREE.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });
  { const f = new THREE.Mesh(new THREE.PlaneGeometry(box.hw * 2, box.hl * 2).rotateX(-Math.PI / 2), fill); f.position.y = 0.06; g.add(f); for (const [w, d, x, z] of [[box.hw * 2, 0.5, 0, box.hl], [box.hw * 2, 0.5, 0, -box.hl], [0.5, box.hl * 2, box.hw, 0], [0.5, box.hl * 2, -box.hw, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), line); m.position.set(x, 0.07, z); g.add(m); } }
  g.position.set(box.x, 0, box.z); g.rotation.y = box.h; g.renderOrder = 2; g.visible = false; scene.add(g);
  const inShopBox = () => { const t = truck.state, dx = t.x - box.x, dz = t.z - box.z, c = Math.cos(box.h), s = Math.sin(box.h); return abs(dx * c - dz * s) < box.hw + 3 && abs(dx * s + dz * c) < box.hl + 6; };
  const route = (T) => routeTo(S, { x: truck.state.x, z: truck.state.z, heading: truck.state.heading }, T);
  let bare = 0;      // what the board counts as built before anybody has touched it (a side of a temp fence too short for clamps)
  const busy = () => !!current && !X.build.done, begun = () => busy() && (X.build.progress > bare || !!X.build.pass || !!duo?.mates.some((m) => m.pal.w));      // some work is in the ground: standing in the yard is not begun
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
    const el = card(`<h2>${c.num} ${c.street}</h2><p>${c.kind}, ${c.feet} ft, material ${cash(c.mat)}${moodWords(c)}${rayWords(c)}</p><p><b>Your price:</b></p>${askRow(c, 'fair')}<div class="row"><button class="stay">Back to the board</button></div>`); el.querySelector('.stay').onclick = () => board();
    for (const b of el.querySelectorAll('[data-ask]')) b.onclick = () => { const no = deal(c, b.dataset.ask); if (no) board(no); else go(); }; el.querySelector('[data-ask="fair"]').focus();
  }
  let told = null, rose = 0; const lefts = (n) => { if (!told || !current) return ''; const d = review(co, current.at, judge({ ...told, left: n }), nameOfCall(current), current.mood, current.who); packed = ''; return d < 0 ? `, and ${-d === 1 ? 'a star' : `${-d} stars`} less from the customer` : ''; };
  /** For the finished card: the stars and what they said. On the friend's page it comes a moment later (step). */
  const starLine = () => { const r = current && reviewOf(co, current.at); return r ? `${starRow(r.s, 38)}${MOODS[current.mood] ? `<br><small>The customer: ${MOODS[current.mood].name.toLowerCase()}</small>` : ''}<br><b>"${r.w}"</b>${X.yard.ray?.st === 'pass' ? `<br><small>${X.yard.ray.words}</small>` : ''}${r.s >= 4 ? '<br><small>Happy customers send a neighbour, or call you again</small>' : ''}${SL.lying ? '<br><small>Your things are still in the yard. Load them up before you go: they can cost you a star</small>' : ''}${rose ? `<br><b style="font-size:20px;color:#e8641c">New level: ${RANKS[rose].name}</b><br><small>From tomorrow's board on: ${RANKS[rose].opens}. And room to hire one more, at the shop</small>` : ''}` : ''; };
  // ── a Project of several days: the yard stays as it stands (play/site.js) ──
  /** His men who were at it here before he came (play/out.js): they carry on without being told (play/gang.js). */ let keen = null;
  let woke = null, nightSaid = null, dropT = null, keepT = 0; const longOn = () => !!current && !X.build.done && staysOpen(co, current.at, current.J), siteRec = (c) => (co.done[c.at] === undefined && co.sites[c.at]) || null;
  /** It goes in the company's book as it is now. */
  function keepSite() {
    if (guest || going || banked !== null || !longOn() || !X.fence.book || (!begun() && !co.sites[current.at])) return; const F = X.marks.feet;
    co.sites[current.at] = packSite({ fence: X.fence, build: X.build, yard: X.yard, load: haul.load?.byFoot ? haul.load : null, pals: duo?.had ? duo.works : [], was: co.sites[current.at], day: co.day, lvl: co.sites[current.at]?.lvl ?? co.lvl, offer: current.offer, bid: ASK[co.bids[current.at]] ? co.bids[current.at] : 'fair', dr: current.J !== current.J0, ruts: (woke?.ruts || 0) + (calm() ? 0 : F.customer + F.neighbour), poured: poured(), walked: !!woke?.walked || !!X.folks?.walked });
  }
  /** Back at one: called when its yard has just been laid out, bare (play/main.js). */
  function wake(at, yard) {
    woke = null; nightSaid = null; keen = null; if (guest || !yard.fence.book) return; const r = co.sites[at]; if (!r || co.done[at] !== undefined) return;
    openSite(r, { fence: yard.fence, build: yard.build, yard, sync: duo?.sync || yard.fence.book, day: co.day }); woke = r; bare = r.p; if (r.men && r.day === co.day) keen = new Set(r.men); if (X.ready) X.ready.poured = r.poured || 0;
  }
  /** How it stands with one he has begun, on the board; and that a long one is long. */
  const longWords = (c) => { const r = siteRec(c); return (c.J.slide ? '<br>The big gate posts take the skid steer with its auger, and the gate frame comes off the trailer on its forks' : c.J.tall > 8 ? '<br>The big holes take the skid steer with its auger, or the mini excavator. The upper heights are hung from the scissor lift' : '') + longer(c, r); }, longer = (c, r) => { return r ? `<br><b>Started</b>: ${siteWords(r, c.J, co.day)}${waitWords(r, co.day) ? `<br><b style="color:#b0492c">${waitWords(r, co.day)}</b>` : ''}` : isLong(c.J) ? `<br><b>Several days</b>: ${c.J.spec.farm ? 'the yard stays as it is overnight' : 'posts first, rail and mesh the day after'}` : ''; };
  const rayWords = (c) => (inspects(c.J) ? '<br><b>Inspector Ray</b> checks it before you get paid' : '');
  /** The inspector, on the yard he comes to: made when the yard is new, on everybody's page (play/ray.js). */
  let rayAt = null; const rayHere = (dt) => { if (rayAt !== X.yard) { rayAt = X.yard; X.yard.ray = inspects(X.yard.project) ? makeRay({ fence: X.fence, build: X.build, say: (t, s) => hud.say(t, s), boss: !guest }) : null; } X.yard.ray?.tick(dt); };
  let lawn = null; const nameOfCall = (c) => `${c.num} ${c.street || S.name}`;
  function settle() { if (!current || going) return; /* on the way to the next one: that yard's money is in already */ const Bd = X.build; if (Bd.done && banked === null) { banked = earned(); finish(co, current.at, pack(X.fence, current.J, co.day), billNow(), nameOfCall(current)); didIt(); const F = X.marks.feet, ft = calm() ? 0 : F.customer + F.neighbour + (woke?.ruts || 0); lawn = { ft, cost: payLawn(co, ft) }; const fines = parts().reduce((a, p) => a + (p.fined || 0), 0); told = { q: duo?.ended?.q ?? Bd.quality ?? 0, per: calm() ? 0 : (duo?.ended?.secs || X.yard.clock) / (X.yard.par || 1), late: !!co.today.late, lawn: lawn.cost, fines, walked: !!X.folks?.walked || !!woke?.walked, alone: !!X.folks?.ignored, wait: woke?.cold || 0, price: starsFor(current) }; const top = co.top; rose = 0; review(co, current.at, judge(told), nameOfCall(current), current.mood, current.who); if (co.top > top) { rose = co.top; emit('levelUp', {}); if (duo) { note = [note[0] + 1, `The company is a ${RANKS[rose].name.toLowerCase()} now`]; packed = ''; } } if (haul.cargo) co.machine = haul.cargo.kind; save(); } else if (banked !== null && Math.round(earned()) !== Math.round(banked)) { const v = earned(); bank(co, v - banked); banked = v; } }
  /** Who did what today, for the day sheet: the host first. */
  function didIt() { if (duo?.ended) tallyDay(co.today.did ||= [], duo.ended.two, sharesOf(billNow(), duo.ended.two)); }
  /** Nothing that digs came along, and nothing is on its way: the holes are dug by hand (fence/passes/handdig.js). */
  // no post of this Project within 160 ft of the machine. Every post counts: a farm's first side runs a long way past its first post
  const farOff = (d) => X.fence.posts.every((p) => hypot(d.state.x - p.mx, d.state.z - p.mz) > 160);
  const noDigger = () => { if (phase !== 'work' || haul.drive.on || duo?.now.dv === 1 || !X.fence.sides.length || (digsM(haul.cargo) && haul.onDeck(haul.cargo)) || digsM(me.on) || duo?.mates.some((m) => digsM(m.machine))) return false; return [auger, ex, loader].every((m) => !m?.digs || farOff(m)); }, drillHere = () => haul.gear?.off?.k === 'auger' && !farOff(loader);
  /** Can this call be taken now? '' yes, or why not. */
  function why(c, theirs = false) {
    if (co.theirs[c.at]) return `${RIVAL.name} got it`; if (co.done[c.at] !== undefined) return 'Done'; if (!theirs && outAt(co, c.at)) return 'Your crew is on it'; if (co.bids[c.at] === 'no') return 'Said no to your price'; if (sundown(co, calm())) return 'The sun is down'; if (busy()) { if (c === current) return 'You are on this one'; if (!longOn()) return `Finish ${current.num} ${S.name} first`; }
    const m = haul.cargo, on = m && haul.onDeck(m);
    if (!c.digs && on) return `${c.J.spec?.temp ? 'Panels fill the trailer' : 'No holes on that one'}: leave the ${nameOf(m)} at the shop first`;
    if (m && !on && !atShop(m) && (me.on !== m || !c.digs)) return c.digs ? `Get the ${nameOf(m)} back on the trailer first` : `Take the ${nameOf(m)} back to the shop first`;
    return '';
  }
  // ── the big tools: what the company owns, and which of them are on the truck (play/toolrules.js) ──
  const kindsAt = (c) => kindsOfCall(c.J), missing = (c) => { const L = toolsFor(kindsAt(c)).filter((id) => !BIG[id].always && !co.tools.loaded.includes(id)); return L.length ? `<br>Slow without ${L.map((id) => BIG[id].the).join(', ')}` : ''; };
  const atSite = (id) => { const s = X.kit?.list.get(id)?.s; return busy() && !!s && s !== 'a'; };
  /** The colour of a level in the shop: the same as the tool itself. */
  const tint = (lv) => (lv < 0 ? '#8a4b3a' : lv ? SKINS[lv].paint : '#9c5a2e'), pct = (v) => `${Math.round(v * 100)}%`;
  /** How fast it goes, as a bar in the colour of its level, and behind it in pale how fast the next one would. */
  const speed = (now, lv, n) => `<span class="speed" style="display:block;position:relative;height:9px;border-radius:5px;overflow:hidden;background:rgba(60,60,60,.16)">${n ? `<i style="position:absolute;inset:0 auto 0 0;width:${pct(n.speed)};background:${tint(n.lv)};opacity:.38"></i>` : ''}<i style="position:absolute;inset:0 auto 0 0;width:${pct(now)};background:${tint(lv)}"></i></span>`;
  const pics = makePics(X.gl), low = (s) => s[0].toLowerCase() + s.slice(1);
  /** What the bad ones cost on this Project, in minutes. */
  const lateWords = () => { const L = Object.entries(X.kit?.late || {}).filter(([, s]) => s > 3), t = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; if (!L.length) return ''; return `<p class="late">Slow tools cost you <b>${t(L.reduce((a, [, s]) => a + s, 0))}</b> on this one: ${L.map(([id, s]) => `${co.tools.own.includes(id) && (BIG[id].always || co.tools.loaded.includes(id)) ? low(titleOf(id, levelOf(co.tools, id))) : `no ${low(BIG[id].name)}`} ${t(s)}`).join(', ')}.</p>`; };
  /** A tile for each: its picture and level, how fast it is, the next step with its price and one button for it, and one to put it on the truck. */
  function toolRow() {
    const T = co.tools, full = roomOf(T.loaded), WORK = { drive: 'driving posts', set: 'setting posts', mesh: 'pulling mesh', fwire: 'page wire', rail: 'cutting the last rail', stringer: 'stringers', board: 'boards', tops: 'post tops' }, off = 'disabled style="opacity:.5;padding:9px 5px;font-size:13px;white-space:nowrap;flex:1"', pad = 'style="padding:9px 5px;font-size:13px;white-space:nowrap;flex:1"';
    const tile = (id) => {
      const b = BIG[id], lv = levelOf(T, id), own = lv >= 0, n = nextOf(T, id), on = own && T.loaded.includes(id), site = busy() && own && (on || b.always) && atSite(id), fits = full + b.room <= ROOM, now = own ? LEVELS[lv].speed : b.bare;
      const up = !n ? '<span style="flex:1;font-weight:800;color:#a87400;align-self:center">The best there is</span>' : site ? `<button ${off}>It is at the Project</button>` : `<button class="up" ${co.money < n.price ? off : `data-up="${id}" style="padding:9px 5px;font-size:13px;white-space:nowrap;flex:1;background:#e8641c;color:#fff"`}>${own ? 'Move up' : 'Buy'}, ${cash(n.price)}</button>`;
      const load = !own || b.always ? '' : `<button class="${on ? 'on' : ''}" ${site || (!on && !fits) ? off : `data-tool="${id}" ${pad}`}>${on ? 'On the truck' : fits ? 'Load it' : 'No room'}</button>`;
      return `<div class="tile" data-tile="${id}" style="flex:1 1 190px;max-width:226px;background:${lv === TOP ? '#fbe7ac' : '#efe7d3'};border-radius:12px;padding:8px 10px;text-align:left;font-size:13px;line-height:1.3;display:flex;flex-direction:column;gap:4px"><div style="display:flex;gap:8px;align-items:center;min-height:50px"><img data-pic="${id}:${own ? lv : 1}" alt="" style="width:75px;height:50px;${own ? '' : 'opacity:.45'}"><span><b>${own ? titleOf(id, lv) : b.name}</b></span></div><span>${own ? `Level ${lv} of ${TOP}. Speed ${pct(now)}` : `Not yours yet. By hand ${pct(now)}`}</span>${speed(now, own ? lv : -1, n)}<span style="color:#55626c">${n ? `Next: <b>${n.name}</b>, speed ${pct(n.speed)}` : 'Full speed'}<br>For ${b.for.map((k) => WORK[k]).join(', ')}${b.room > 1 ? `. Room ${b.room}` : ''}</span><div style="display:flex;gap:6px;margin-top:auto">${up}${load}</div></div>`;
    };
    return `<p><b>Big tools.</b> On the truck: room ${full} of ${ROOM}. The come-along always rides along.</p><div class="row" id="tools">${STEPPED.map(tile).join('')}</div>`;
  }
  /** A tool went up: its picture big in the middle for a moment, with a sound. Gold stays longer. Any key or click ends it. */
  let shown = null; function moment(id, lv, was) {
    shown?.(); const gold = lv === TOP, d = document.createElement('div'), c = tint(lv), secs = gold ? 3.4 : 1.7, sec = document.createElement('style'); d.id = 'levelup'; d.dataset.level = lv; d.style.cssText = `position:fixed;inset:0;z-index:40;display:grid;place-items:center;overflow:hidden;background:rgba(14,20,26,.86);animation:luFade ${secs}s both;cursor:pointer`;
    sec.textContent = '@keyframes luFade{0%{opacity:0}8%{opacity:1}82%{opacity:1}100%{opacity:0}}@keyframes luPop{0%{transform:scale(.3) rotate(-14deg)}60%{transform:scale(1.12) rotate(3deg)}100%{transform:none}}@keyframes luTurn{to{transform:rotate(50deg)}}@keyframes luBar{from{width:var(--a)}to{width:var(--b)}}';
    d.innerHTML = `<div style="position:absolute;width:150vmax;height:150vmax;left:calc(50% - 75vmax);top:calc(50% - 75vmax);background:repeating-conic-gradient(${c}${gold ? 'aa' : '55'} 0 9deg,transparent 9deg 18deg);-webkit-mask:radial-gradient(circle,#000 ${gold ? 12 : 8}%,transparent ${gold ? 46 : 30}%);mask:radial-gradient(circle,#000 ${gold ? 12 : 8}%,transparent ${gold ? 46 : 30}%);animation:luTurn ${secs}s linear both"></div><div style="position:relative;text-align:center;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.7)"><img src="${pics.of(id, lv)}" alt="" style="width:min(${gold ? 520 : 390}px,70vw);display:block;margin:0 auto;filter:drop-shadow(0 12px 22px rgba(0,0,0,.5));animation:luPop .5s both"><div style="font:italic 900 ${gold ? 54 : 40}px/1.05 'Arial Black',Impact,sans-serif;${gold ? 'color:#ffd23c' : ''}">${gold ? 'GOLD!' : `Level ${lv}: ${LEVELS[lv].name}`}</div><div style="font-weight:700;font-size:21px;margin:6px 0 10px">${BIG[id].name}. ${gold ? 'Full speed, the best there is' : timesOf(was, LEVELS[lv].speed)}</div><div style="width:300px;height:14px;border-radius:7px;background:rgba(255,255,255,.25);margin:0 auto;overflow:hidden"><div style="--a:${pct(was)};--b:${pct(LEVELS[lv].speed)};height:100%;background:${lv === 4 ? '#f2f6fa' : c};animation:luBar .8s .3s both"></div></div></div>`;
    d.append(sec); document.body.append(d); emit(gold ? 'levelGold' : 'levelUp', {}); const end = () => { clearTimeout(t); d.remove(); removeEventListener('keydown', end); if (shown === end) shown = null; }, t = setTimeout(end, secs * 1000); shown = end; d.onclick = end; addEventListener('keydown', end);
  }
  /** The buttons on the tiles, and the pictures, which come once the card is up. */
  const wireTools = (el, again) => {
    pics.fill(el);
    for (const b of el.querySelectorAll('[data-up]')) b.onclick = () => { const id = b.dataset.up, had = co.tools.own.includes(id), was = had ? LEVELS[levelOf(co.tools, id)].speed : BIG[id].bare, paid = nextOf(co.tools, id)?.price, lv = had ? upTool(co, id) : buyTool(co, id) && levelOf(co.tools, id); if (lv) { book(co, 'buy', titleOf(id, lv), -paid); X.kit?.refresh(); save(); tell(`bought the ${low(titleOf(id, lv))}`); } again(!lv ? '' : `${titleOf(id, lv)}: ${had ? 'yours' : co.tools.loaded.includes(id) || BIG[id].always ? 'bought and on the truck' : 'bought. No room on the truck for it yet'}`); if (lv) moment(id, lv, was); };
    for (const b of el.querySelectorAll('[data-tool]')) b.onclick = () => { if (loadTool(co, b.dataset.tool)) { X.kit?.refresh(); save(); } again(''); };
  };
  // ── the load: what the truck and the trailer hold, in feet of fence. The rest waits at the shop ──
  const piecesOf = (L) => weights(L.total, bulkOf({ ...X.fence, feet: X.yard.feet })), roomNow = () => loadOf(co, !!haul.cargo && haul.onDeck(haul.cargo));
  /** Loading by hand, and what the crew asks for the rest (play/shopload.js). Calm: the truck stands ready, as it always did. */
  const SL = makeShopLoad({ X, co, shop, cash, curb, inShopBox, site: () => (current && !going && phase === 'work' ? S.truck : null), room: () => roomNow(), weights: (L) => piecesOf(L), homes: () => [[hs.x0 + 9, -11], [hs.x0 + 29, -11], [hs.x0 + 19.5, -13]], lefts, pay(m, words = 'The yard crew, loading') { co.money -= m; book(co, 'load', words, -m); save(); packed = ''; } }), byHand = () => !calm();
  const restOf = (L) => (L?.rest ? KINDS.reduce((a, k) => a + L.rest[k], 0) : 0);
  function firstLoad(L) { L.byFoot = true; if (woke) { L.did = woke.did || []; for (const k of KINDS) L.onTruck[k] = L.spots.reduce((a, sp) => a + Math.max(0, (sp.want[k] || 0) - (sp.used[k] || 0) - (sp.have[k] || 0)), 0); L.refresh(); } if (byHand()) { SL.step(0); SL.first(L); } }
  const loadWords = (c) => { const n = calm() ? 1 : loadsFor(co, c.J, c.digs); return n > 1 ? `<br>${n} loads with your truck` : ''; };
  // ── the post pounder machine along today: every post of every call that can be driven is ──
  const canDrive = (J) => !J.spec?.temp && !J.spec?.farm && !J.old && J.shape !== 'dogrun' && J.spec?.driven !== 'machine'; let built = B.project; for (const c of calls) c.J0 ||= c.J;
  const setJ = (c, on) => { c.J = on ? (c.Jd ||= driveAll(c.J0)) : c.J0; c.digs = digs(c.J); c.kind = kindWord(c.J); c.words = c.J.words; }; for (const c of calls) if (c.J !== c.J0) setJ(c, true);
  function drivePosts() { if (guest) return; for (const c of calls) { if (c === current || co.done[c.at] !== undefined) continue; const on = co.sites[c.at] ? !!co.sites[c.at].dr : co.today.driven && has(co, 'pounder') && canDrive(c.J0); if (on !== (c.J !== c.J0)) setJ(c, on); } }
  drivePosts();
  // ── the shop: what the company owns, what is for sale and for rent (play/shopcard.js, play/spend.js) ──
  const store = makeShop({ co, card: (h, m) => card(h, m), cash, head: () => head(), tools: { row: toolRow, wire: (el, again) => wireTools(el, again) }, change(id, how) { if (how === 'buy' || how === 'rent') { bring(id); if (id === 'drill' || id === 'loader') fit(); } if (how === 'rent' && rigs.some((m) => m.kind === id)) machine = id; if (id === 'pounder') { co.today.driven = how !== 'leave'; drivePosts(); } perk = perkOf(co); if (how === 'hire' || how === 'letgo') { tell(`${how === 'hire' ? 'hired' : 'let go'} ${id}`); if (how === 'hire') emit('levelUp', {}); save(); return; } if (how === 'buy') emit('levelUp', {}); if (how === 'buy' || how === 'rent') tell(`${how === 'buy' ? 'bought' : 'rented'} the ${low(goodOf(id).name)}`); save(); } }); let perk = perkOf(co);
  cardKeys(); const onTruck = () => { const L = co.tools.loaded.map((id) => low(BIG[id].name)); return `<p><b>Big tools on the truck:</b> ${L.length ? L.join(', ') : 'none'}. The come-along always rides along.</p>`; };
  /** What the day costs him: paid already, and what comes at the end of it. */
  const costs = () => { const r = co.today.lines.filter((l) => l.k === 'rent').reduce((a, l) => a - l.m, 0), d = due(co); return `<p>Today's costs: ${r ? `rent ${cash(r)} (paid), ` : ''}${d.wages ? `wages ${cash(d.wages)}, ` : 'wages once a Project is begun, '}the shop ${cash(d.shop)}${d.loans ? `, payments ${cash(d.loans)}` : ''}.</p>${d.loans && co.loans.some((l) => l.miss) ? `<p><b style="color:#b0492c">Payments missed: ${co.loans.filter((l) => l.miss).map((l) => `${low(goodOf(l.id).name)}, ${l.miss} of ${PAY.miss}`).join('; ')}.</b> At ${PAY.miss} in a row they take it back.</p>` : ''}`; };
  /** What a machine costs him today, in a few words. */
  const outs = makeOuts({ X, co, calls, S, his: driven, guest, calm, sundown: () => sundown(co, calm()), card: (h, m) => card(h, m), cash, head: () => head(), askRow, deal, board: (w) => board(w), tell, save, say: (t, s) => hud.say(t, s), canGo: (c) => why(c, true), go: (at) => { const c = calls.find((q) => q.at === at); if (c.J !== c.J0) setJ(c, false); take(at).then((ok) => { if (!ok) board(); }); } });      // the crew on a call of its own (play/out.js)
  const rentWords = (id) => { const g = goodOf(id); return owns(co, id) ? 'Yours' : has(co, id) ? 'Rented today' : short(co, g.rent) ? `${cash(g.rent)} a day: ${cash(short(co, g.rent))} short` : `Rent, ${cash(g.rent)} today`; }, canTake = (id) => has(co, id) || !short(co, goodOf(id).rent);
  const callBtn = (c, attr) => { const w = why(c); return `<button class="pick${c.at === pickAt && attr === 'data-pick' ? ' on' : ''}" ${w ? 'disabled style="opacity:.5"' : `${attr}="${c.at}"`}>${c.num} ${c.street}<small>${c.kind}, ${c.feet} ft, ${cash(c.pays)}, material ${cash(c.mat)}${w === 'Done' ? '' : (c.ground ? `<br>${c.ground}` : '') + moodWords(c) + longWords(c) + rayWords(c)}${w ? '' : (siteRec(c) ? '' : loadWords(c)) + missing(c)}${w && w !== 'Done' ? `<br>${w}` : ''}</small></button>`; };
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
    const whoLoads = () => (calm() ? 'Calm: the truck is loaded when you start. Come back to the shop any time to swap the machine.' : 'You load the truck yourself. What you leave behind when you drive off, the yard crew loads, for money. Come back to the shop any time to swap the machine or for another load.');
    const draw = () => {
      if (!canTake(machine)) machine = 'auger'; const c = calls.find((q) => q.at === pickAt), fee = c.digs && !has(co, machine) ? goodOf(machine).rent : 0, down = $('card').querySelector('.day')?.scrollTop || 0, el = card(`<h1>POST HASTE</h1><p class="big">Career: a day at the shop</p>${head()}<p id="sky">${sky()}</p>${B.day.moved ? '<p>The company moved to a new part of town: every address on the last street has its fence.</p>' : ''}${(Array.isArray(co.today.gone) ? co.today.gone : []).map((g) => `<p class="gone1"><b>${g.t} got somebody else.</b> Nothing was done there for ${DAYS.wait} days. One star, and ${g.m < 0 ? `it cost you ${cash(-g.m)}` : `${cash(g.m)} for what stands`}.</p>`).join('')}${(Array.isArray(co.today.took) ? co.today.took : []).map((t) => `<p class="gone1"><b>They took the ${low(String(t))} back last night.</b> ${PAY.miss} payments in a row were missed. What you paid on it is gone too.</p>`).join('')}${Object.entries(co.theirs).filter(([, q]) => q.k === 'late' && q.d === co.day - 1).map(([at]) => `<p class="gone1"><b>${RIVAL.name} got ${S.sites.find((l) => l.key === at)?.num} ${S.name}.</b> They bid on it yesterday, and you never gave a price.</p>`).join('')}${outs.backLines()}${storyLine(co)}<p><b>Today's calls.</b> Pick one:</p><div class="row calls">${left().map((q) => callBtn(q, 'data-pick')).join('')}</div>${said ? `<p><b>${said}</b></p>` : ''}${co.bids[c.at] ? '' : `<p><b>Your price for ${c.num} ${c.street}:</b></p>${askRow(c, price)}`}
        ${c.digs ? `<p><b>On the trailer:</b></p><div class="row" id="mach">${MACHINES.map((m) => `<button class="pick${m.id === machine ? ' on' : ''}" ${canTake(m.id) ? `data-m="${m.id}"` : 'disabled'}>${m.name}<small>${m.note}<br><b>${rentWords(m.id)}</b></small></button>`).join('')}</div>` : c.J.spec?.temp ? '<p>Temp fence: panels, bases, clamps and sandbags fill the trailer. No machine.</p>' : `<p>Every post on this one is driven: no holes, so no machine on the trailer.${c.J.spec?.driven === 'machine' ? ' The one with the post pounder is dropped off there.' : ''}</p>`}
        ${onTruck()}<div class="row"><button class="pick" id="shop">Buy, rent and hire<small>Trucks, trailers, machines, tools, and your crew</small></button>${mapBtn}</div><p id="who">${whoLoads()}</p>${known()}<div class="row" id="dial"></div><div class="row"><button class="go">Start the day${fee ? `<small style="display:block;font-size:13px;margin-top:4px">${cash(fee)} rent</small>` : ''}</button><button class="pal" id="friend">Play with a friend</button>${duo ? '' : '<button class="pal" onclick="location.href=\'index.html\'">Quick Build instead</button>'}</div>${duo ? '<p class="mate"></p>' : ''}
        <p class="keys"><b>B</b> today's board &nbsp; <b>WASD</b> move &nbsp; <b>mouse</b> look &nbsp; <b>Space</b> work &nbsp; <b>E</b> get in and out &nbsp; <b>V</b> jump, climb &nbsp; <b>Esc</b> free the mouse</p>`, ' day');
      hud.onIntro?.($('dial')); $('dial').addEventListener('click', () => { const p = $('who'); if (p) p.textContent = whoLoads(); const w = $('sky'); if (w) w.innerHTML = sky(); }); for (const b of el.querySelectorAll('[data-pick]')) b.onclick = () => { pickAt = b.dataset.pick; price = 'fair'; said = ''; pack1(); draw(); }; for (const b of el.querySelectorAll('[data-ask]')) b.onclick = () => { price = b.dataset.ask; draw(); }; el.querySelector('#shop').onclick = () => store.open('trucks', '', draw); el.querySelector('#map').onclick = () => map(draw); for (const b of el.querySelectorAll('[data-m]')) b.onclick = () => { machine = b.dataset.m; draw(); }; el.querySelector('#friend').onclick = friend; duo?.onMate?.();
      const go = el.querySelector('.go'); go.onclick = async () => { said = deal(c, price); if (said) { pickAt = left()[0].at; price = 'fair'; pack1(); draw(); return; } go.onclick = null; go.textContent = 'Loading the trailer…'; await begin(start); }; go.focus({ preventScroll: true }); el.querySelector('.sheet').scrollTop = down;      // he stays where he was on the card
    };
    draw(); api.draw = draw;
  }
  /** The post pounder machine this one needs is dropped off there, for a day's rent, unless it is his. */
  function machineIn(c) { const s = c.J.spec || {}; if ((s.driven === 'machine' || (s.farm && X.fence.posts.some((p) => byMachine(X.fence, p)))) && dropOff(co, 'pounder')) hud.say(`The post pounder machine is dropped off: ${cash(goodOf('pounder').rent)} rent today`, 5); }
  async function begin(start) {
    const c = calls.find((q) => q.at === pickAt); if (c.digs && rent(co, machine)) bring(machine); if (!has(co, machine)) machine = 'auger'; const m = c.digs ? rigOf(machine) : null; co.machine = machine; haul.carry(m, park); X.kit?.refresh();
    going = c; if (c.at !== S.customer.key || c.J !== built) { duo?.turn(callNow()); await X.switchTo(lotOf(c.at), c.J, route); } else { haul.retarget(X.yard, route(S.truck)); if (digsM(m)) X.yard.digWith?.(m); }
    current = c; going = null; built = c.J; banked = null; lawn = null; phase = 'work'; machineIn(c); co.today.at = c.at; save(); hud.hideCard();
    const t = truck.state; const foot = calm() ? null : SL.stand(); if (foot) { me.jump(...foot); me.state.mode = 'walk'; } else { me.jump(t.x, t.z, t.heading); me.state.mode = 'truck'; } const look = foot ? foot[2] : t.heading; haul.look(look); await start(); haul.look(look); hud.say(`Day ${co.day}. ${foot ? 'Load the truck for' : 'Drive to'} ${c.num} ${S.name}${hud.sky?.() ? `. ${hud.sky()}` : ''}`, 5);
  }
  // ── the next call, in the same page ──
  async function take(at) {
    const c = calls.find((q) => q.at === at); if (!c || why(c)) return false; settle(); keepSite(); const left1 = SL.leave(); hud.hideCard();
    const m = haul.cargo; if (!guest) haul.gear?.follow(m === loader && haul.onDeck(m)); going = c; duo?.turn(callNow()); await X.switchTo(lotOf(at), c.J, route); going = null; if (digsM(m) && haul.onDeck(m)) X.yard.digWith?.(m);
    current = c; built = c.J; banked = null; lawn = null; seen = false; machineIn(c); co.today.at = at; save(); hud.say(`Next: ${c.num} ${S.name}. Follow the arrow${left1 ? `. ${left1}` : ''}`, 5); return true;
  }
  /** The concrete truck, for a Project with many holes (play/ready.js): order it, or send it off. */
  const mixerBtn = () => { const R = X.ready, w = R && busy() && !inShopBox() ? (R.on ? '' : R.can()) : null; if (w === null) return ''; if (R.on) return R.state.mode === 'go' ? '' : `<button class="pick" id="mixer">Send the concrete truck off<small>${R.words()}</small></button>`; const open = X.fence.posts.filter((p) => !p.driven && !p.plate && p.state === 'mark').length; return `<button class="pick" ${w ? 'disabled style="opacity:.5"' : 'id="mixer"'}>Order the concrete truck<small>${w || `${cash(R.price())}, for ${R.todo()} posts. The bags you don't use come off your material: up to ${cash(READY.bag * R.todo())}.<br>Fills the wheelbarrow in one go, no water.<br>Waits ${READY.free / 60} minutes, then ${cash(READY.late)} every ${READY.every} seconds.${open ? ` Dig first: ${open} holes to go` : ''}`}</small></button>`; };
  /** A fence higher than he reaches from the grass (fence.tall over 1) wants the scissor lift: his own, or one for the day. It is brought to the yard, never on the trailer (play/liftplay.js). */
  const wantsLift = () => busy() && X.fence.tall > 1, liftBtn = () => { if (!wantsLift() || inShopBox() || has(co, 'lift')) return ''; const g = goodOf('lift'), s = short(co, g.rent); return `<button class="pick" ${s ? 'disabled style="opacity:.5"' : 'id="lift"'}>Rent the scissor lift<small>${cash(g.rent)} for today${s ? `: ${cash(s)} short` : ''}.<br>This fence is higher than you can reach from the grass.</small></button>`; };
  let liftSaid = null; const offerLift = () => { X.lifts.sync(!!current && !going && X.fence.tall > 1 && has(co, 'lift')); if (liftSaid === X.fence || !wantsLift() || !begun()) return; liftSaid = X.fence; if (!has(co, 'lift')) hud.say(`The upper part of this fence needs the scissor lift. Rent one for ${cash(goodOf('lift').rent)} on the board, B`, 6); };
  let offered = null; const offerMixer = () => { if (!X.ready || X.ready.on || offered === X.fence || !begun() || X.build.done) return; const P = X.fence.posts.filter((p) => !p.driven && !p.plate); if (P.filter((p) => p.state !== 'mark' && p.state !== 'stake').length < P.length * 0.6 || P.filter((p) => p.state === 'set').length > P.length * 0.4) return; offered = X.fence; if (X.ready.can() === '') hud.say(`${P.length} holes on this one. The concrete truck comes for ${cash(X.ready.price())}, less the bags it saves: order it on the board, B`, 6); };
  function board(say = '') {
    if (phase !== 'work') return; const L = left(), el = card(`<h2>Today's board</h2>${head()}<p>${sky()}</p>${say ? `<p><b>${say}</b></p>` : ''}${outs.lines(true)}${L.length ? `<div class="row next">${L.map((q) => callBtn(q, 'data-at')).join('')}</div>` : '<p>No more calls today. Back to the shop and call it a day.</p>'}<div class="row">${SL.on ? `<button class="pick" id="top">${crewWords()}</button>` : ''}${mixerBtn()}${liftBtn()}${outs.button()}${mapBtn}${(duo ? !up.room : begun()) ? '' : `<button id="friend">${duo ? 'Invite a friend' : 'Play with a friend'}</button>`}<button class="stay">Close</button></div>`); const fr = el.querySelector('#friend'); if (fr) fr.onclick = friend; el.querySelector('#map').onclick = () => map(board); const tp = el.querySelector('#top'); if (tp) tp.onclick = () => { hud.say(loadUp(), 5); close(); };
    outs.wire(el); const mx = el.querySelector('#mixer'); if (mx) mx.onclick = () => { if (X.ready.on) X.ready.send(); else if (X.ready.order()) { hud.say('The concrete truck is on its way', 4); tell('ordered the concrete truck'); } close(); }; const lf = el.querySelector('#lift'); if (lf) lf.onclick = () => { if (rent(co, 'lift')) { hud.say('The scissor lift is in the yard', 4); tell('rented the scissor lift'); save(); } close(); };
    for (const b of el.querySelectorAll('[data-at]')) b.onclick = () => offer(b.dataset.at); el.querySelector('.stay').onclick = close;
  }
  // ── at the shop: swap the machine, top up, the board, call it a day ──
  function topUp() { const L = haul.load; if (!L) return 0; const want = {}; for (const k of KINDS) want[k] = Math.max(0, L.spots.reduce((a, sp) => a + Math.max(0, (sp.want[k] || 0) - (sp.used[k] || 0) - (sp.have[k] || 0)), 0) - (L.onTruck[k] || 0)); let n = 0; for (const k of KINDS) { L.onTruck[k] = (L.onTruck[k] || 0) + want[k]; n += want[k]; } L.refresh(); return n; }
  function swapTo(id) { if (id !== 'none' && !has(co, id)) return ''; const q = id === 'none' ? null : rigOf(id); haul.carry(q, park); if (digsM(q)) X.yard.digWith?.(q); if (q) co.machine = q.kind; save(); return q ? `The crew put the ${nameOf(q)} on the trailer` : 'Machine parked'; }
  function loadUp() { if (byHand()) { SL.visit(); return SL.crew() || 'The truck already has everything this one needs'; } const n = topUp(); return n ? `${n} more pieces on the truck, and that is all of it` : 'The truck already has everything this one needs'; }
  const crewWords = () => (SL.on ? `The yard crew loads it<small>${SL.fee ? cash(SL.fee) : 'Nothing more fits'}. Yourself: free</small>` : 'Top up the load');
  function shopCard(note = '') {
    if (busy() && byHand()) SL.visit(); const m = haul.cargo, on = m && haul.onDeck(m), temp = !!X.fence.spec.temp && busy(), here = rigs.filter((q) => q !== (on ? m : null) && (atShop(q) || !has(co, q.kind)) && me.on !== q && !duo?.mates.some((m) => m.machine === q)), priced = (q) => (has(co, q.kind) ? '' : `<small>${rentWords(q.kind)}</small>`);
    const swap = temp ? '<p>Panels fill the trailer for this one: no machine.</p>' : `<p><b>On the trailer:</b> ${on ? `the ${nameOf(m)}${m === loader && drill() ? ' with its forks and its auger' : ''}` : 'no machine'}</p><div class="row">${here.map((q) => `<button class="pick" ${canTake(q.kind) ? `data-m="${q.kind}"` : 'disabled'}>${on ? 'Swap for the' : 'Load the'} ${nameOf(q)}${priced(q)}</button>`).join('')}${on ? `<button class="pick" data-m="none">Leave the ${nameOf(m)} here${m === loader && SL.on ? '<small>To load with: its forks pick up a whole pile</small>' : ''}</button>` : ''}</div>`;
    const el = card(`<h2>At the shop</h2>${head()}${note ? `<p><b>${note}</b></p>` : ''}${swap}${costs()}${onTruck()}<div class="row"><button class="pick" id="shop">Buy, rent and hire<small>Trucks, trailers, machines, tools, crew</small></button>${busy() && haul.load ? `<button class="pick" id="top">${crewWords()}</button>` : ''}<button class="pick" id="wash">Wash and repair<small>Truck and trailer. Free for now</small></button>${!busy() && left().length && !sundown(co, calm()) ? '<button class="pick" id="brd">Today\'s board</button>' : ''}<button class="pick" id="end">Call it a day${begun() || (current && siteRec(current)) ? `<small>${longOn() ? 'The yard stays as it is until tomorrow' : 'The fence you started is dropped, unpaid'}</small>` : ''}</button></div><div class="row"><button class="stay">${SL.on ? 'Load it yourself, or drive on' : 'Back on the road'}</button></div>`, ' day');      // ' day': it scrolls on a low screen
    for (const b of el.querySelectorAll('[data-m]')) b.onclick = () => { const id = b.dataset.m; if (id !== 'none' && rent(co, id)) bring(id); const w = swapTo(id); if (w) shopCard(w); };
    el.querySelector('#shop').onclick = () => store.open('trucks', '', () => shopCard()); const t = el.querySelector('#top'); if (t) t.onclick = () => shopCard(loadUp());
    el.querySelector('#wash').onclick = () => { const worn = [truck, trailer].some((q) => { const w = q.wear; return w.mud + w.wheels + w.dust + Object.values(w.dents).reduce((s, v) => s + v, 0) > 0.02; }); if (worn) { for (const q of [truck, trailer]) { q.wash(); q.repair(); } save(); } shopCard(worn ? 'Washed, straightened and painted' : 'It is already clean and straight'); };
    const b = el.querySelector('#brd'); if (b) b.onclick = () => board(); const e = el.querySelector('#end'); if (e) e.onclick = over; el.querySelector('.stay').onclick = close;
  }
  // ── sundown, or called it a day at the shop: the small card, then the next morning ──
  function over() {
    if (phase === 'over') return; settle(); SL.leave(); keepSite(); outs.close(); const open = calls.filter(siteRec).map((c) => ({ t: `${c.num} ${c.street}`, w: [siteWords(co.sites[c.at], c.J, co.day), waitWords(co.sites[c.at], co.day + 1).replace('today is', 'tomorrow is')].filter(Boolean).join('. '), gone: idleOn(co.sites[c.at], co.day + 1) >= DAYS.wait })); phase = 'over'; dusk = [api.hour(), hud.clockNote()]; const d = endDay(co); d.open = open; save(); packed = ''; duo?.dayDone({ d, co: books() });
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
  const books = () => { const { done, wear, sites, today: { hour, ...today }, ...c } = co; void wear; void sites; void hour; return JSON.stringify({ ...c, out: outs.pack(), today, dn: calls.filter((q) => done[q.at] !== undefined).map((q) => q.at), sp: Object.fromEntries(calls.filter((q) => q !== current && siteRec(q)).map((q) => [q.at, Math.round(co.sites[q.at].p * 100)])), nt: note, bg: poured(), ir: X.yard.ray?.pack() || null }); };
  function hear(text) {
    let q = null; try { q = plain(JSON.parse(text)); } catch { return; } const c = loadCompany({ getItem: () => JSON.stringify(q) }); if (!c) return; const hour = co.today.hour, was = co.out; for (const k of ['day', 'money', 'built', 'machine', 'tools', 'own', 'use', 'spent', 'today', 'stars', 'name', 'top', 'bids', 'crew', 'theirs', 'loans', 'out', 'back', 'story']) co[k] = c[k]; outs.hear(was); for (const at in co.theirs) co.done[at] ??= ''; priceAll(co, calls); co.today.hour = hour; heardBags = +q.bg || 0; begunP = q.sp || {}; X.yard.ray?.hear(q.ir); for (const at of q.dn || []) if (calls.some((k) => k.at === at)) co.done[at] ??= '';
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
    const m = haul.cargo, on = m && haul.onDeck(m), here = inShopBox() && abs(truck.state.speed) < 2, state = (c) => (co.theirs[c.at] ? `${RIVAL.name} got it` : co.done[c.at] !== undefined ? 'Done' : outAt(co, c.at) ? `The crew is on it<br><small>${outs.how(c.at)}</small>` : c === current ? 'You are on this one' : co.bids[c.at] === 'no' ? 'Said no to the price' : `${cash(c.pays)}<br><small>material ${cash(c.mat)}${begunBy(c)}</small>`), begunBy = (c) => { const p = Math.round(+begunP[c.at] || 0); return p ? `<br>${p}% done already` : ''; }, swaps = here && !(X.fence.spec.temp && busy()) ? rigs.filter((q) => q !== (on ? m : null) && has(co, q.kind) && atShop(q) && me.on !== q && !duo.mates.some((m) => m.machine === q)) : [];
    const el = card(`<h2>Today's board</h2>${head()}<p>${sky()}</p>${storyLine(co)}${say ? `<p><b>${say}</b></p>` : ''}${costs()}${loanLines()}${outs.lines()}<table>${calls.map((c) => `<tr><td>${c.num} ${c.street}<br><small>${c.kind}, ${c.feet} ft${co.done[c.at] !== undefined ? '' : moodWords(c)}</small></td><td>${state(c)}</td></tr>`).join('')}</table><p>It is ${boss()}'s company: ${boss()} picks the calls and does the buying.</p>${here ? `<div class="row">${busy() && haul.load ? `<button class="pick" id="top">${crewWords()}</button>` : ''}${swaps.map((q) => `<button class="pick" data-m="${q.kind}">${on ? 'Swap for the' : 'Load the'} ${nameOf(q)}</button>`).join('')}${on ? `<button class="pick" data-m="none">Leave the ${nameOf(m)} here</button>` : ''}</div>` : ''}<div class="row">${me.on || haul.ride ? '' : '<button id="seat">Sit in the truck</button>'}${mapBtn}<button class="stay">Close</button></div>`, ' day');
    const ask = (v) => { duo.ask('shop', v); close(); }, t = el.querySelector('#top'), s = el.querySelector('#seat'); if (t) t.onclick = () => ask({ top: 1 }); for (const b of el.querySelectorAll('[data-m]')) b.onclick = () => ask({ m: b.dataset.m }); if (s) s.onclick = catchUp; el.querySelector('#map').onclick = () => map(mateCard); el.querySelector('.stay').onclick = close;
  }
  const mates = {
    /** The friend's page, before the host has started the day. */
    wait() { card(`<h1>POST HASTE</h1><p class="big">Career with ${boss()}</p><p>You work for ${boss()}'s company today. You start at the shop. Load the truck together, then ride along or take the wheel.</p><p class="big wait">Waiting for ${boss()} to pick a call and start the day…</p><p class="keys"><b>B</b> today's board &nbsp; <b>WASD</b> move &nbsp; <b>mouse</b> look &nbsp; <b>Space</b> work &nbsp; <b>E</b> get in and out &nbsp; <b>V</b> jump, climb &nbsp; <b>Esc</b> free the mouse</p>`); },
    /** The friend's page: the host took this call. */
    async follow(q) {
      const c = calls.find((k) => k.at === q?.at); if (!c) return; if (!!q.dr !== (c.J !== c.J0)) setJ(c, !!q.dr); hud.hideCard(); if (c.at !== S.customer.key || c.J !== built || current) await X.switchTo(lotOf(c.at), c.J, null);
      current = c; built = c.J; seen = false; phase = 'work'; hud.say(`${c.num} ${S.name}`, 4);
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
      if (!v || phase !== 'work' || !inShopBox() || abs(truck.state.speed) > 3) return; let w = ''; if (v.top) w = busy() && haul.load ? loadUp() : ''; else if (v.m === 'none' || rigs.some((q) => q.kind === v.m && has(co, v.m) && atShop(q) && me.on !== q)) w = swapTo(v.m); if (!w) return;
      note = [note[0] + 1, w]; packed = ''; hud.say(`${S?.pal.name || duo.pal.name}: ${w}`, 4); if (cardUp() && $('card').querySelector('#wash')) shopCard(w);
    },
  };
  if (guest) duo.onCall = mates.follow; if (guest) duo.onDay = mates.dayOver;
  const api = Object.defineProperties({
    intro, board, draw: null, outs, wake, keepSite, /** Does the yard at this address stay as it stands? */ stays: (at, J) => staysOpen(co, at, J), get keen() { return keen; }, get phase() { return phase; }, get current() { return current; }, /** Who the customer here is (play/moods.js): for play/folks.js. */ get mood() { return MOODS[calls.find((c) => c.at === S.customer.key)?.mood] || null; }, co, calls, homeOf, shopCard, /** The list of what is his and what is for sale. */ store, /** Loading by hand. */ load: SL, /** Paid at once, for the day sheet too. */ paid(m, words) { co.money -= m; book(co, 'mat', words, -m); save(); packed = ''; }, bring, take, over, topUp, box,
    hour: () => (dusk ? dusk[0] : calm() ? 13 : Math.min(co.today.hour, DAY.end)),
    /** The machine the work at this Project waits for. */
    digger: () => (digsM(haul.cargo) ? haul.cargo : auger),
    key() { if (behind()) catchUp(); else if (guest) { if (phase === 'work') { if (cardUp()) close(); else mateCard(); } } else if (phase === 'work' && SL.on && abs(truck.state.speed) < 3) { if (cardUp()) close(); else shopCard(); } else if (phase === 'work' && !haul.drive.on) board(); },
    step(dt) {
      rayHere(dt);
      if (guest) {      // told, not worked out
        const N = duo.now; if (N.hr !== undefined) co.today.hour = N.hr; SL.hear(N.sl); SL.step(dt); gone(); along(); if (N.cr && N.cr !== heard) { hear(heard = N.cr); const s = $('stars'); if (s && !s.innerHTML) s.innerHTML = starLine(); } X.yard.byHand ||= noDigger; if (watched !== X.build) watch(X.build); X.marks.ruts.soft = rutsLeft(co); if (haul.load) haul.load.byFoot = true; X.fence.perk = perk; outs.step(dt); return;
      }
      X.yard.byHand ||= noDigger; if (watched !== X.build) watch(X.build); X.marks.ruts.soft = rutsLeft(co); if (haul.load && !haul.load.byFoot && phase === 'work') firstLoad(haul.load); SL.step(dt); gone(); along(); X.fence.perk = perk; if (phase !== 'work') return; offerMixer(); offerLift(); if (begun()) co.today.crew = Math.max(co.today.crew, X.help.crew.filter((c) => !c.hired).length);      // wages: whoever works beside him once a Project is begun
      if (store.up && abs(truck.state.speed) > 4) close();      // driving off closes the shop
      outs.step(dt); const h0 = co.today.hour; tick(co, dt, calm()); if (co.today.late) co.today.hour = Math.min(co.today.hour, DAY.end);
      if (!calm() && h0 < DAY.low && co.today.hour >= DAY.low) hud.say('An hour of daylight left', 4); settle();
      if (X.build.overnight && nightSaid !== X.fence && !X.build.pass) { nightSaid = X.fence; hud.say(`Every post is in. The concrete cures overnight: take another call (B), or call it a day at the shop`, 8); }
      if (sundown(co, calm()) && longOn() && !haul.drive.on) {      // several days: put it down, it stays as it stands
        if (dropT === null) { dropT = 7; hud.say('Sundown. The yard stays as it is, you go on with it tomorrow', 6); } dropT -= dt; if (dropT < 0 && ((!X.build.pass && !cardUp()) || dropT < -20)) { over(); return; }
      } else if (sundown(co, calm())) { if (begun()) { if (!co.today.late) { co.today.late = true; hud.say('Sundown. Finish this one and the day is done', 5); } } else if ((!X.build.done || seen || !current) && !cardUp()) { over(); return; } }
      g.visible = !haul.drive.on; const inb = inShopBox() && (me.on === truck || haul.ride) && abs(truck.state.speed) < 1.5 && !haul.drive.on; if (inb && !inBox) { inBox = true; shopCard(); } else if (!inShopBox()) inBox = false;
      if ((saveT -= dt) <= 0) { saveT = 5; if (++keepT % 4 === 0) keepSite(); save(); }
    },
  }, Object.getOwnPropertyDescriptors(mates));
  X.view.tall = () => { const m = haul.cargo; return !!m && m !== auger && haul.onDeck(m); };
  // ── what the HUD shows for Career: the clock, the shop, the board ──
  hud.clockNote = () => (dusk ? dusk[1] : calm() ? `Day ${co.day}` : `${clockWords(co.today.hour)}${co.today.late ? ', working late' : { rain: ', rain', snow: ', snow' }[WX.kind] || ''}`);
  hud.loadList = () => (phase === 'work' ? SL.list() : null);
  hud.digger = () => X.yard.rig?.() || auger;
  hud.career = (K) => {
    if (behind()) return { h: K('B', 'Catch up: into the truck'), mark: [truck.state.x, 8, truck.state.z, 'Truck'], loud: true };
    if (phase !== 'work' || haul.drive.on || duo?.now.dv === 1) return SL.on && phase === 'work' ? SL.hint(K) : null; if (SL.on || SL.tidy) { const q = SL.hint(K); if (q) return q; } const onT = me.on === truck; if (guest && !busy()) return onT ? { h: 'Drive back to the shop', mark } : haul.ride ? { h: `${duo.nameOf('h')} picks the next call`, mark: null } : null;
    if (X.build.overnight && !cardUp()) return { h: `${guest ? '' : `${K('B', 'Another call')} &nbsp; `}The concrete cures overnight`, mark: onT ? mark : null };
    if (!busy()) return onT ? { h: left().length && !sundown(co, calm()) ? `${K('B', "Today's board")} &nbsp; Drive back to the shop` : 'Drive back to the shop to call it a day', mark } : null;
    if (X.build.hands && !X.build.pass && X.build.plan?.kind === 'dig' && !inShopBox()) { if (onT && !drillHere()) return { h: `No machine here to dig with. Back to the shop for the auger or the mini excavator, or dig by hand`, mark, loud: true }; if (!handSaid) { handSaid = true; hud.say(drillHere() ? 'Hook up the auger on the skid steer, or dig by hand' : 'No machine here: dig by hand, or drive back to the shop for one', 6); } return null; }
    if (X.yard.waiting && !inShopBox()) { const d = X.yard.rig?.() || auger; if (!(d === haul.cargo && haul.onDeck(d)) && me.on !== d && (onT || (!me.on && !me.state.near && !me.state.carry && !haul.nearRamps && !haul.nearRear)) && farOff(d)) return { h: 'No machine here to dig with. Back to the shop for the auger or the mini excavator', mark, loud: true }; }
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
  hud.purse = () => { if (!current) return 0; const b = billNow(); return b.price * (X.build.done ? 1 : Math.min(1, X.build.bd?.v || 0)) + b.work - b.fines + b.tip; };
  hud.resultsTail = () => {
    if (guest) return `<p id="stars">${starLine()}</p><p>The money goes into the company. ${boss()} picks the next call.</p><div class="row"><button class="go">Close</button><button class="stay" hidden>Close</button></div>`; seen = true; settle(); const L = left(), slow = `<p id="stars">${starLine()}</p>${lawn?.cost ? `<p>The lawn: ${Math.round(lawn.ft)} ft of ruts, ${cash(lawn.cost)} to fix.${owns(co, 'mats') ? '' : ' Ground mats would cut that.'}</p>` : ''}${lateWords()}`; if (sundown(co, calm())) return `${slow}<p>Paid into the company: ${cash(co.money)} in it now. The sun is down.</p><div class="row"><button class="go">End the day</button><button class="stay">Close</button></div>`;
    return `${slow}<p>Paid into the company: ${cash(co.money)} in it now. ${L.length ? `${L.length} more ${L.length === 1 ? 'call' : 'calls'} today.` : 'That was the last call today.'}</p>${L.length ? `<div class="row next">${L.map((q) => callBtn(q, 'data-at')).join('')}</div>` : ''}<div class="row"><button class="go">Back to the shop</button><button class="stay">Walk around</button></div>`; };
  hud.pick = (at) => { if (!guest) offer(at); };
  hud.another = () => { hud.hideCard(); if (!guest && !sundown(co, calm())) hud.say('Back to the shop: follow the arrow', 4); };
  return api;
}

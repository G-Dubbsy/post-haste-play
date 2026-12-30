// play/career.js — Career K1, "a day at the shop": the company's book, the day's board of calls and the clock. No three.js.
//   const co = loadCompany(store) || newCompany(seed)   store: localStorage, or anything with getItem/setItem
//   const day = morning(co, newSeed)   { S0, seed, calls, moved }   the town (as drawn before anything is put in it) and today's board
//   finish(co, at, text, pay)   a Project done: its fence into the book, its price into the company, less what it cost (play/paid.js)
//   endDay(co)   the end-of-day card's numbers; the next morning gets a new board      tick(co, dt, calm)   the clock
// The company never goes broke and never ends. Saved under 'ph3d.career'; Quick Build's 'ph3d.town' is never touched.
import { makeStreet, lineOf } from '../gen/street.js';
import { projectAt, jobSeed } from './town.js';
import { stream } from '../gen/rand.js';
import { tidyTools } from './toolrules.js';
import { billOf, MATERIAL } from './paid.js';
import { FAME, WORD, ASK, RANKS, LONG, HARD, HILL, TALL, GATE, BENT } from './prices.js';
import { wins, take, overnight } from './rival.js';
import { tidySites, idleOn, siteFence } from './site.js';
import { tidyCrew } from './hire.js';
import { tidyOut, tidyBack } from './out.js';
import { nextBeat, tidyStory } from './story.js';
import { tidyStars, rankAt, review } from './stars.js';
import { moodOf, MOODS } from './moods.js';
import { lvlOf } from '../gen/places.js';
import { lotSoil, soilWords } from '../fence/ground.js';
import { BEND } from '../fence/bend.js';
import { tidyOwn, tidyDay, newDay, book, closeDay, has, payLawn, wasMachine } from './spend.js';
import { makeFence } from '../fence/model.js';
import { byMachine } from '../fence/driven.js';

export const KEY = 'ph3d.career', V = 1;
// The day: 7 am to 8 pm in about 36 minutes of play. An hour before the end the sun is low. Guesses, to be played in.
export const DAY = { start: 7, end: 20, mins: 36, low: 19 };
// What a call pays, about: dollars a foot for a good fence, as fence/check.mjs pays them (chain 70 ft $1,008, U yard 160 ft $2,394,
// pool 136 ft $1,952, temp $996, tear-out about $9 a foot more). It is the price: agreed on the board, and paid when the fence is up.
export const RATE = { chain: 14.5, barb: 14.8, panel: 14.3, wood: 14.6, temp: 6.5, tear: 9, farm: 9.4 };      // farm: about 65 % of chain link, it is so long. A guess
export const MACHINES = [{ id: 'auger', name: 'Auger', note: 'Digs the post holes' }, { id: 'loader', name: 'Skid steer', note: 'Forks for bundles. Digs with its own auger on' }, { id: 'ex', name: 'Mini excavator', note: 'Digs with its boom. The post pounder attachment goes on it' }];
export const BOARD = [3, 5];

export const kindOf = (J) => (J.spec?.farm ? 'farm' : J.spec?.temp ? 'temp' : J.spec?.wood || J.spec?.kind === 'wood' ? 'wood' : J.spec?.panel || J.spec?.kind === 'panel' ? 'panel' : J.spec?.barb ? 'barb' : 'chain');
const KIND_WORD = { farm: 'Farm fence', temp: 'Temp fence', wood: 'Wood', panel: 'Ornamental', barb: 'Industrial', chain: 'Chain link' };
export const kindWord = (J) => `${J.old ? 'Tear-out + ' : ''}${KIND_WORD[kindOf(J)]}${!J.spec?.driven || J.spec.farm ? '' : J.spec.driven === true ? ', driven line posts' : ', driven posts'}`;
/** What hard ground adds, as a part of the price (J.soil: what the ground there is like). Only where there are holes to dig. */
export const hardOf = (J) => (digs(J) && HARD[J.soil]) || 0;
/** And what a slope adds, holes or none. */
export const hillOf = (J) => (J.shape === 'hill' ? HILL : 0);
/** What hangs over the first height of a tall one, in dollars. */
const over = (J) => (J.more || 0) * TALL.foot;
/** What a slide gate adds, in dollars. */
const gateOf = (J) => (J.slide ? GATE.base + J.slide * GATE.foot : 0);
/** How many bends of a chain link line take a terminal post of their own: the same rule as the posts themselves (fence/bend.js bendsOf). The ball diamond's are in its own price. */
export function bendsIn(J) {
  const s = J.spec || {}, P = J.points || [], n = P.length; if (s.wood || s.temp || s.panel || s.farm || s.tall || n < 3) return 0; let k = 0;
  for (let i = J.closed ? 0 : 1; i < (J.closed ? n : n - 1); i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1], d = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)) * 180 / Math.PI; if (d >= BEND.slight && Math.abs(d - 90) > BEND.square) k++; }
  return k;
}
/** What the slide gate and the bends add to the price, and to the material. */
const extra = (J) => gateOf(J) + bendsIn(J) * BENT.pays, extraMat = (J) => gateOf(J) * GATE.material + bendsIn(J) * BENT.material;
/** The price of it, to the nearest $50. */
export const pays = (J) => Math.round((J.feet * RATE[kindOf(J)] + over(J) + extra(J) + (J.old ? J.feet * RATE.tear : 0)) * (1 + hardOf(J) + hillOf(J)) / 50) * 50;
/** How much of the going price they pay a company with this much of a name, 0 to 100: nobody knows a new one yet. */
export const fame = (name) => FAME.start + (1 - FAME.start) * Math.min(1, Math.max(0, name) / FAME.full);
/** Which level a Project takes before they ring for it (play/prices.js RANKS). */
export const needs = (J) => (J.big ? 4 : (J.shape === 'hill' && J.spec.farm ? 2 : lvlOf(J.shape)) || ({ chain: 0, wood: 1, temp: 1, panel: 2, farm: 2, barb: 3 })[kindOf(J)] || (J.old ? 1 : 0));
/** Every kind: for a check, and for a day that was begun before there were levels. */
export const ALL = 9;
/** What the material for it costs him, to the nearest $10. Taking the old fence down takes none. */
export const material = (J) => Math.round((J.feet * RATE[kindOf(J)] * MATERIAL[kindOf(J)] + over(J) * TALL.material + extraMat(J)) / 10) * 10;
/** Does it need post holes dug? Temp panels stand on feet. */
export const digs = (J) => !J.spec?.temp && !(allIn(J) && !J.old);
/** Does it take the mini excavator with the post pounder on it? Every post driven by machine, or a farm with wood line posts. */
export function pounds(J) { const s = J.spec || {}; return s.driven === 'machine' || (!!s.farm && makeFence({ points: J.points, gates: J.gates, closed: J.closed, pads: J.pads || [], spec: s, gaps: J.gaps, house: J.house, inside: J.inside }).posts.some((p) => byMachine({ spec: s }, p))); }
/** Does he still need it on this call today? Not at a yard he has begun where every post the machine drives is in already. S0: the town. */
export function needsPounder(co, S0, c) {
  if (!pounds(c.J)) return false; const r = co.sites?.[c.at], lot = r && S0.sites.find((l) => l.key === c.at); if (!lot) return true;
  try { const f = siteFence(S0, lot, c.J, r, jobSeed(S0, co.seed, lot)); return f.posts.some((p) => p.state !== 'set' && byMachine(f, p)); } catch { return true; }
}
/** Every post driven: the ones on a deck are bolted down, so nothing here is dug. */
const allIn = (J) => J.spec?.driven === 'all' || J.spec?.driven === 'machine';

export function newCompany(seed) { return { v: V, seed, day: 1, money: 0, built: 0, name: 0, top: 0, known: 0, lvl: 0, done: {}, board: null, today: fresh(), moves: 0, machine: 'auger', wear: null, tools: tidyTools(null, null), stars: tidyStars(), sent: {}, bids: {}, sites: {}, theirs: {}, crew: [], out: [], back: [], story: {}, att: 1, ...tidyOwn() }; }      // att: from after the post pounder became an attachment (play/spend.js wasMachine)
const fresh = () => ({ earned: 0, n: 0, hour: DAY.start, late: false, at: null, ...newDay() });
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
/** Its name and its level. From before there were stars: five points for every Project, and the day that was begun keeps its board. known, lvl: as they were this morning, so the board stays the same all day. */
const nameIn = (c) => { const n = (v) => Math.max(0, Math.min(FAME.full, v)), name = n(num(c.name, 5 * num(c.built))), old = c.name === undefined; return { name, top: Math.max(num(c.top) | 0, rankAt(name)), known: n(old ? name : num(c.known)), lvl: old && c.board ? ALL : Math.max(0, num(c.lvl) | 0) }; };
/** The addresses somebody else has: { address: { d: the day, k: 'left' he never went back, 'bid' they were cheaper, 'late' he gave no price } } (play/rival.js). In co.done they are '': no fence of his stands there. */
const tidyTheirs = (v) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([at, q]) => /^[a-z]\d+$/.test(at) && q && typeof q === 'object').map(([at, q]) => [at, { d: num(q.d, 1), k: q.k === 'left' || q.k === 'late' ? q.k : 'bid' }]));
const tidyBids = (v) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([, q]) => ASK[q] || q === 'no'));
const tidySent = (v) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([, q]) => q && (q.k === 'next' || q.k === 'back')).map(([at, q]) => [at, { k: q.k, t: String(q.t || ''), m: MOODS[q.m] ? q.m : '' }]));
/** The saved company, or null. Anything odd in it is put right rather than thrown away. */
export function loadCompany(store) {
  let c = null; try { c = JSON.parse(store?.getItem(KEY) || 'null'); } catch { return null; }
  if (!c || typeof c !== 'object' || !Number.isInteger(c.seed)) return null;
  const own = tidyOwn(c), today = { ...fresh(), ...(c.today && typeof c.today === 'object' ? c.today : {}) }; Object.assign(today, tidyDay(today)); if (Math.round(today.earned) && !today.lines.length) today.lines.push({ k: 'in', t: 'Earlier today', m: Math.round(today.earned) });      // own, use, spent: what it bought (play/spend.js). A machine it only had because they were free then stays at the rental place
  const back = c.att ? 0 : wasMachine(own, today);
  return { v: V, seed: c.seed >>> 0, day: Math.max(1, num(c.day, 1) | 0), money: Math.round(num(c.money)) + back, built: Math.max(num(c.built) | 0, c.done && typeof c.done === 'object' ? Object.values(c.done).filter(Boolean).length : 0), ...nameIn(c), done: c.done && typeof c.done === 'object' ? c.done : {}, board: Array.isArray(c.board) ? c.board.filter((k) => typeof k === 'string') : null, today, moves: num(c.moves) | 0, machine: MACHINES.some((m) => m.id === c.machine) && has({ ...own, today }, c.machine) ? c.machine : 'auger', wear: c.wear && typeof c.wear === 'object' ? { truck: c.wear.truck || null, trailer: c.wear.trailer || null } : null, tools: tidyTools(c.tools?.own, c.tools?.loaded, c.tools?.lv, c.tools?.fresh), stars: tidyStars(c.stars), sent: tidySent(c.sent), bids: tidyBids(c.bids), sites: tidySites(c.sites), theirs: tidyTheirs(c.theirs), crew: tidyCrew(c.crew), out: tidyOut(c.out), back: tidyBack(c.back), story: tidyStory(c.story), att: 1, ...own };      // tools: the big ones it owns, their levels and what is on the truck (play/toolrules.js; fresh: a save from before there were levels). wear: the truck's and the trailer's dents and dirt; actors/wear.js puts odd numbers right
}
export function saveCompany(co, store) { try { store?.setItem(KEY, JSON.stringify(co)); return true; } catch { return false; } }

/** old: a yard he began before there were slide gates and lines at an angle stays as it was (play/site.js sg). Of the works yards, the ones that want a slide gate. */
const slidesAt = (seed, lot) => stream(seed, `slidegate/${lot.key}`).next() < 0.6;
/** One call on the board: the address and what it is. A company that isn't known for that kind yet: the houses ask it for plain chain link, the farm, the storage yard, the park, the school and the ball diamond don't ring at all. From the top level on the farmer wants the whole field done. */
export function callOf(S0, seed, lot, lvl = ALL, old = false) { let J = projectAt(S0, seed, lot, lot.field && lvl === RANKS.length - 1 ? { big: true } : lot.plan?.tall ? { shape: lvl >= lvlOf('tallstop') && lvl < ALL ? 'tallstop' : 'backstop' } : lot.works || lot.shop ? { shape: lvl >= lvlOf('slidegate') && lvl < ALL && !old && slidesAt(seed, lot) ? 'slidegate' : 'compound' } : old ? { square: true } : {}); if (J && needs(J) > lvl) J = lot.field || lot.works || lot.shop || lot.place ? null : projectAt(S0, seed, lot, { kind: 'chain', old: 'none' }); if (J) J.soil = lotSoil(seed, lot, J, S0.trees); if (J?.spec) J.spec = { ...J.spec, rig: 'ex' }; /* the post pounder is on the mini excavator, never on a skid steer (fence/model.js) */ return J && { at: lot.key, num: lot.num, street: S0.name, words: J.words, kind: kindWord(J), feet: Math.round(J.feet), pays: pays(J), mat: material(J), digs: digs(J), hard: hardOf(J), hill: hillOf(J), slide: J.slide || 0, bends: bendsIn(J), ground: digs(J) || J.spec?.driven ? soilWords(J.soil) : '', mood: moodOf(seed, lot), who: lot.who || '', J }; }
/** The addresses still waiting for a fence, as calls. The shop is home, never a call. */
export const openCalls = (S0, seed, done, lvl = ALL) => S0.sites.filter((l) => !l.shop && done[l.key] === undefined).map((l) => callOf(S0, seed, l, lvl)).filter(Boolean);
/** Today's board: 3 to 5 of them, the same all day (a reload keeps it). */
export function makeBoard(S0, seed, day, done, lvl = ALL) { const all = openCalls(S0, seed, done, lvl);
  const farm = all.find((c) => c.J.spec.farm), R = stream(seed, `board/${day}`), open = R.shuffle(all.filter((c) => c !== farm)), n = Math.min(open.length, R.int(BOARD[0], BOARD[1])), out = open.slice(0, n).map((c) => c.at);
  // the farmer rings on about 3 mornings in 10, its own dice so the other calls of a day stay as they were; and always when there is little else left
  if (farm && (n < BOARD[0] || stream(seed, `farm board/${day}`).next() < (farm.J.big ? 0.6 : 0.3))) { if (n >= BOARD[1]) out.pop(); out.push(farm.at); } return out; }
/** Word of mouth: who rings today because of somebody he built for. A happy customer sends the nearest neighbour who still wants a fence; one from the last parts of town has another place here. Everybody does each of these once at most. Changes co.board, fills co.sent: address -> { k: 'next' | 'back', t: who from, m: the mood of one he knows }. */
export function spread(co, S0, moved = false) {
  const sent = co.sent = {}, L = co.stars?.last || [], open = openCalls(S0, co.seed, co.done, co.lvl).map((c) => S0.sites.find((l) => l.key === c.at)).filter((l) => !l.field && !l.works), dice = (n) => stream(co.seed, n).next(), n = () => Object.keys(sent).length, seat = (at) => { if (co.board.includes(at)) return; if (co.board.length >= BOARD[1]) { const i = co.board.findLastIndex((k) => !sent[k] && !co.sites?.[k]); if (i < 0) return; co.board.splice(i, 1); } co.board.push(at); };
  for (const r of L) {
    const [m, at] = r.at.split('/'); if (+m !== co.moves || r.x || n() >= WORD.most) continue; r.x = 1; if (dice(`word/${at}`) >= (WORD.odds[r.s] || 0)) continue; const from = S0.sites.find((l) => l.key === at); if (!from) continue;
    const far = (l) => Math.hypot(l.x - from.x, l.z - from.z), to = open.filter((l) => !sent[l.key] && far(l) < WORD.near).sort((a, b) => far(a) - far(b))[0]; if (to) { seat(to.key); sent[to.key] = { k: 'next', t: r.t, m: '' }; }
  }
  const old = L.filter((r) => +r.at.split('/')[0] < co.moves && r.s >= 4 && !r.y).sort((a, b) => b.s - a.s || b.d - a.d)[0], to = old && open.find((l) => !sent[l.key] && !l.who && co.board.includes(l.key)); if (to && (moved || dice(`again/${co.day}`) < WORD.again)) { old.y = 1; sent[to.key] = { k: 'back', t: old.t, m: MOODS[old.m] ? old.m : '' }; }
}
/** A Project of several days he never went back to: the customer gets somebody else. He is paid for what stands there, less the material in it, and it is one star. */
function giveUp(co, S0, at) {
  const r = co.sites[at], c = callOf(S0, co.seed, S0.sites.find((l) => l.key === at), r.lvl, !r.sg), b = r.b || {}, p = Math.min(1, Math.max(0, r.p)); delete co.sites[at]; co.done[at] = ''; co.theirs[at] = { d: co.day, k: 'left' }; if (!c) return;
  const B = billOf({ price: Math.round(askFor({ offer: r.offer || c.pays }, r.bid) * p), material: Math.round(c.mat * p), parts: [{ money: num(b.work), work: num(b.work), best: num(b.best), fined: 0 }] }), t = `${c.num} ${c.street}`, got = B.price + B.work - B.material; co.money += got; co.today.earned += got;
  book(co, 'in', `${t}, for what stands`, B.price); book(co, B.work < 0 ? 'work' : 'in', B.work < 0 ? 'Held back for bad work' : 'Extra for perfect work', B.work); book(co, 'mat', 'Material', -B.material); const lawn = payLawn(co, num(r.ruts)); review(co, at, { stars: 1, why: 'You started it and never came back' }, t, c.mood, c.who); (co.today.gone ||= []).push({ t, m: got - lawn });
}
/** The morning: the town, and today's board. Fewer than three left to fence here and the company moves on to a new part of town. While some of them are for a better known company, he does the ones he can get first. */
export function morning(co, newSeed) {
  let S0 = makeStreet(co.seed), moved = false; if (!co.board) co.lvl = co.top = Math.max(num(co.top), rankAt(num(co.name)));
  const at = (l) => co.sites[l.key]; co.sites ||= {}; co.theirs ||= {}; for (const k of Object.keys(co.sites)) if (co.done[k] !== undefined || !S0.sites.some((l) => l.key === k)) delete co.sites[k]; if (!co.board) { const was = co.today; co.today = fresh(); if (was?.swap !== undefined) Object.assign(co.today, { swap: was.swap, rented: was.rented, lines: was.lines }); /* put right a moment ago, in loadCompany */ for (const k of Object.keys(co.sites)) { const n = idleOn(co.sites[k], co.day); if (n) co.sites[k].cold = num(co.sites[k].cold) + 1; if (n >= LONG.wait) giveUp(co, S0, k); } } const held = Object.keys(co.sites);
  if (!co.board && !held.length && (openCalls(S0, co.seed, co.done).length < BOARD[0] || openCalls(S0, co.seed, co.done, co.lvl).length < 2)) { co.seed = newSeed() >>> 0; co.done = {}; co.theirs = {}; co.back = []; co.moves++; moved = true; S0 = makeStreet(co.seed); }
  if (!co.board) { co.board = [...held, ...makeBoard(S0, co.seed, co.day, co.done, co.lvl).filter((k) => !co.sites[k])].slice(0, BOARD[1]); co.known = num(co.name); co.bids = Object.fromEntries(held.map((k) => [k, co.sites[k].bid])); spread(co, S0, moved); nextBeat(co); }
  const calls = co.board.map((k) => S0.sites.find((l) => l.key === k)).filter(Boolean).map((l) => callOf(S0, co.seed, l, at(l) ? at(l).lvl : co.lvl, !!at(l) && !at(l).sg)).filter(Boolean); for (const c of calls) { const w = co.sent?.[c.at]; if (w) { c.sent = w; c.mood = w.m || c.mood; } c.full = c.pays; c.pays = Math.round(c.full * (fame(co.known) + (w ? WORD[w.k] : 0)) / 10) * 10; c.offer = co.sites[c.at]?.offer || c.pays; } priceAll(co, calls);      // known: its name this morning, so the board stays the same all day. co.sites: the Projects of several days he has begun (play/site.js), first on the board till they are done, the same Project at the price he agreed on
  return { S0, seed: co.seed, calls, moved };
}
/** What it is at the price he asks for it. */
export const askFor = (c, k) => Math.round(c.offer * ASK[k].x / 10) * 10;
/** The prices agreed on today, on the calls: co.bids, address -> 'low' | 'fair' | 'high', or 'no' when they turned him down. */
export function priceAll(co, calls) { for (const c of calls) c.pays = askFor(c, ASK[co.bids?.[c.at]] ? co.bids[c.at] : 'fair'); }
/** He asks this for it. False: they said no, and that call is gone for today, or the other company got it (it is in co.theirs then). The dice go by the town, the day and the address, so asking again after a reload is no use. The last call left never says no, so there is always work. */
export function bid(co, calls, at, k) {
  const c = calls.find((q) => q.at === at); if (!c || !ASK[k]) return false; if (co.bids[at]) return co.bids[at] !== 'no';
  const more = leftToday(co, calls).length > 1, lost = more && wins(co, at, k), no = lost || (k === 'high' && more && stream(co.seed, `price/${co.day}/${at}`).next() < (MOODS[c.mood]?.no ?? 0.2)); co.bids[at] = no ? 'no' : k; if (lost) take(co, at, 'bid'); priceAll(co, calls); return !no;
}
/** Calls on today's board still to do. */
export const leftToday = (co, calls) => calls.filter((c) => co.done[c.at] === undefined && co.bids?.[c.at] !== 'no' && !(co.out || []).some((o) => o.at === c.at));
/** A Project done: its fence goes in the book (it stays standing in town) and its money in the company. pay: the bill (play/paid.js), or just a price. */
export function finish(co, at, text, pay, words = at) { if (co.done[at] !== undefined) return false; co.done[at] = text; if (co.sites) delete co.sites[at]; co.built = (co.built || 0) + 1; const B = typeof pay === 'number' ? billOf({ price: pay }) : pay; co.money += B.total; co.today.earned += B.total; co.today.n++; co.today.at = null;
  book(co, 'in', words, B.price); if (B.work > 0) book(co, 'in', 'Extra for perfect work', B.work); else book(co, 'work', 'Held back for bad work', B.work); book(co, 'mat', 'Material', -B.material); book(co, 'fines', 'Fines and mishaps', -B.fines); book(co, 'tip', 'Tips', B.tip); return true; }
/** Money that came or went after a Project was banked: a fine on the drive home, a tip. */
export function bank(co, amount) { const m = Math.round(amount); co.money += m; co.today.earned += m; book(co, m < 0 ? 'fines' : 'tip', m < 0 ? 'Fines and mishaps' : 'Tips', m); }
/** The clock. Calm has none: the day ends when you end it at the shop. */
export function tick(co, dt, calm) { if (calm) return co.today.hour; co.today.hour = Math.min(DAY.end + 3, co.today.hour + dt * (DAY.end - DAY.start) / (DAY.mins * 60)); return co.today.hour; }
export const sundown = (co, calm) => !calm && co.today.hour >= DAY.end;
/** "2:35 pm" */
export function clockWords(h) { const H = Math.floor(h), m = Math.floor((h - H) * 60), p = H >= 12 ? 'pm' : 'am', h12 = ((H + 11) % 12) + 1; return `${h12}:${String(m).padStart(2, '0')} ${p}`; }
/** The day is over: wages and the shop are paid, and what the card says. The next morning starts with a new board. */
/** unseen: the day ended with the game closed, so what an old save was told and given for the day (play/spend.js wasMachine) goes on to the next morning. */
export function endDay(co, unseen = false) { const was = co.today, took = closeDay(co); overnight(co); const card = { day: co.day, n: co.today.n, earned: co.today.earned, money: co.money, late: co.today.late, today: co.today }; co.out = []; co.back = (co.back || []).filter((b) => b.d === co.day); co.day++; co.board = null; co.today = fresh(); if (unseen && was.swap !== undefined && has(co, 'pounder')) Object.assign(co.today, { swap: was.swap, rented: has(co, 'ex') ? [] : ['ex'] }); if (took.length) card.took = co.today.took = took; return card; }

/** Where the truck parks at the curb in front of a lot: the same rule the street uses for the customer's (gen/street.js). */
export function curbOf(lot) { const H = lot.house, { cw } = lineOf(lot), s = lot.side > 0 ? -1 : 1, dm = (H.drive.x0 + H.drive.x1) / 2, tx = lot.curb !== undefined ? lot.curb : dm > 0 ? -cw + 13 : cw - 13; return { x: lot.u + s * tx, z: lot.side * 10.9, heading: lot.side > 0 ? -Math.PI / 2 : Math.PI / 2 }; }
/** The parked cars in the way of the truck at these curbs: the street only clears the first customer's. */
export function carsInWay(S, lots) { return S.cars.filter((c) => lots.some((C) => Math.sign(c.v) === C.side && Math.abs(c.v) <= 15 && Math.abs(c.u - C.u) <= C.w / 2 + 26)); }

/** The customer moves the car out of the driveway where a concrete truck may come (a long fence with holes to dig: play/ready.js). S: the town, before it is drawn. */
export function clearDrive(S, lot, J) {
  if (!digs(J) || J.spec?.farm || !(J.feet >= 150)) return 0; const d = lot.house?.drive, cars = (lot.items || []).filter((q) => q.t === 'car' && d && q.x > d.x0 - 2 && q.x < d.x1 + 2);
  if (cars.length) { lot.items = lot.items.filter((q) => !cars.includes(q)); S.solids = S.solids.filter((o) => !cars.includes(o.of)); } return cars.length;
}

/** A way by road from here to a curb: the street corners to pass, then the curb. { points, feet, start } for play/drive.js. */
export function routeTo(S, from, to) {
  const R = S.roads, N = R.nodes, near = (x, z) => N.reduce((b, n) => (Math.hypot(n.x - x, n.z - z) < Math.hypot(b.x - x, b.z - z) ? n : b), N[0]);
  const a = near(from.x, from.z), b = near(to.x, to.z), dist = new Map([[a.id, 0]]), prev = new Map(), todo = new Set([a.id]);
  while (todo.size) {
    let k = null; for (const q of todo) if (k === null || dist.get(q) < dist.get(k)) k = q; todo.delete(k); if (k === b.id) break;
    for (const e of R.edges) { if (e.a !== k && e.b !== k) continue; const o = e.a === k ? e.b : e.a, d = dist.get(k) + e.len; if (d < (dist.get(o) ?? Infinity)) { dist.set(o, d); prev.set(o, k); todo.add(o); } }
  }
  const path = []; for (let k = b.id; k !== undefined; k = prev.get(k)) { path.unshift(N[k]); if (k === a.id) break; }
  const pts = path.map((n) => [n.x, n.z]); if (pts.length > 1 && Math.hypot(pts[0][0] - from.x, pts[0][1] - from.z) < 60) pts.shift(); pts.push([to.x, to.z]);
  let feet = 0, p = [from.x, from.z]; for (const q of pts) { feet += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; }
  return { start: { ...from }, points: pts, feet: Math.round(feet), legs: [], turns: Math.max(0, path.length - 1), here: true };
}

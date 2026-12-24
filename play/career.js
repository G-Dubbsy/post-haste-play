// play/career.js — Career K1, "a day at the shop": the company's book, the day's board of calls and the clock. No three.js.
//   const co = loadCompany(store) || newCompany(seed)   store: localStorage, or anything with getItem/setItem
//   const day = morning(co, newSeed)   { S0, seed, calls, moved }   the town (as drawn before anything is put in it) and today's board
//   finish(co, at, text, pay)   a Project done: its fence into the book, its price into the company, less what it cost (play/paid.js)
//   endDay(co)   the end-of-day card's numbers; the next morning gets a new board      tick(co, dt, calm)   the clock
// The company never goes broke and never ends. Saved under 'ph3d.career'; Quick Build's 'ph3d.town' is never touched.
import { makeStreet, lineOf } from '../gen/street.js';
import { projectAt } from './town.js';
import { stream } from '../gen/rand.js';
import { tidyTools } from './toolrules.js';
import { billOf, MATERIAL } from './paid.js';
import { FAME } from './prices.js';
import { tidyOwn, tidyDay, newDay, book, closeDay, has } from './spend.js';

export const KEY = 'ph3d.career', V = 1;
// The day: 7 am to 8 pm in about 36 minutes of play. An hour before the end the sun is low. Guesses, to be played in.
export const DAY = { start: 7, end: 20, mins: 36, low: 19 };
// What a call pays, about: dollars a foot for a good fence, as fence/check.mjs pays them (chain 70 ft $1,008, U yard 160 ft $2,394,
// pool 136 ft $1,952, temp $996, tear-out about $9 a foot more). It is the price: agreed on the board, and paid when the fence is up.
export const RATE = { chain: 14.5, barb: 14.8, panel: 14.3, wood: 14.6, temp: 6.5, tear: 9, farm: 9.4 };      // farm: about 65 % of chain link, it is so long. A guess
export const MACHINES = [{ id: 'auger', name: 'Auger', note: 'Digs the post holes' }, { id: 'loader', name: 'Skid steer', note: 'Forks for bundles. Digs with its own auger on' }, { id: 'ex', name: 'Mini excavator', note: 'Digs with its boom' }];
export const BOARD = [3, 5];

export const kindOf = (J) => (J.spec?.farm ? 'farm' : J.spec?.temp ? 'temp' : J.spec?.wood || J.spec?.kind === 'wood' ? 'wood' : J.spec?.panel || J.spec?.kind === 'panel' ? 'panel' : J.spec?.barb ? 'barb' : 'chain');
const KIND_WORD = { farm: 'Farm fence', temp: 'Temp fence', wood: 'Wood', panel: 'Ornamental', barb: 'Industrial', chain: 'Chain link' };
export const kindWord = (J) => `${J.old ? 'Tear-out + ' : ''}${KIND_WORD[kindOf(J)]}${!J.spec?.driven || J.spec.farm ? '' : J.spec.driven === true ? ', driven line posts' : ', driven posts'}`;
/** The price of it, to the nearest $50. */
export const pays = (J) => Math.round((J.feet * RATE[kindOf(J)] + (J.old ? J.feet * RATE.tear : 0)) / 50) * 50;
/** How much of the going price they pay a company that has finished this many Projects: nobody knows a new one yet. */
export const fame = (built) => FAME.start + (1 - FAME.start) * Math.min(1, Math.max(0, built) / FAME.built);
/** What the material for it costs him, to the nearest $10. Taking the old fence down takes none. */
export const material = (J) => Math.round(J.feet * RATE[kindOf(J)] * MATERIAL[kindOf(J)] / 10) * 10;
/** Does it need post holes dug? Temp panels stand on feet. */
export const digs = (J) => !J.spec?.temp && !(allIn(J) && !J.old);
/** Every post driven: the ones on a deck are bolted down, so nothing here is dug. */
const allIn = (J) => J.spec?.driven === 'all' || J.spec?.driven === 'machine';

export function newCompany(seed) { return { v: V, seed, day: 1, money: 0, built: 0, known: 0, done: {}, board: null, today: fresh(), moves: 0, machine: 'auger', wear: null, tools: tidyTools(null, null), ...tidyOwn() }; }
const fresh = () => ({ earned: 0, n: 0, hour: DAY.start, late: false, at: null, ...newDay() });
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
/** The saved company, or null. Anything odd in it is put right rather than thrown away. */
export function loadCompany(store) {
  let c = null; try { c = JSON.parse(store?.getItem(KEY) || 'null'); } catch { return null; }
  if (!c || typeof c !== 'object' || !Number.isInteger(c.seed)) return null;
  const own = tidyOwn(c), today = { ...fresh(), ...(c.today && typeof c.today === 'object' ? c.today : {}) }; Object.assign(today, tidyDay(today)); if (Math.round(today.earned) && !today.lines.length) today.lines.push({ k: 'in', t: 'Earlier today', m: Math.round(today.earned) });      // own, use, spent: what it bought (play/spend.js). A machine it only had because they were free then stays at the rental place
  return { v: V, seed: c.seed >>> 0, day: Math.max(1, num(c.day, 1) | 0), money: Math.round(num(c.money)), built: Math.max(num(c.built) | 0, c.done && typeof c.done === 'object' ? Object.keys(c.done).length : 0), known: Math.max(0, num(c.known, num(c.built, c.done && typeof c.done === 'object' ? Object.keys(c.done).length : 0)) | 0), done: c.done && typeof c.done === 'object' ? c.done : {}, board: Array.isArray(c.board) ? c.board.filter((k) => typeof k === 'string') : null, today, moves: num(c.moves) | 0, machine: MACHINES.some((m) => m.id === c.machine) && has({ ...own, today }, c.machine) ? c.machine : 'auger', wear: c.wear && typeof c.wear === 'object' ? { truck: c.wear.truck || null, trailer: c.wear.trailer || null } : null, tools: tidyTools(c.tools?.own, c.tools?.loaded, c.tools?.lv, c.tools?.fresh), ...own };      // tools: the big ones it owns, their levels and what is on the truck (play/toolrules.js; fresh: a save from before there were levels). wear: the truck's and the trailer's dents and dirt; actors/wear.js puts odd numbers right
}
export function saveCompany(co, store) { try { store?.setItem(KEY, JSON.stringify(co)); return true; } catch { return false; } }

/** One call on the board: the address and what it is. */
export function callOf(S0, seed, lot) { const J = projectAt(S0, seed, lot); return J && { at: lot.key, num: lot.num, street: S0.name, words: J.words, kind: kindWord(J), feet: Math.round(J.feet), pays: pays(J), mat: material(J), digs: digs(J), J }; }
/** The addresses still waiting for a fence, as calls. The shop is home, never a call. */
export const openCalls = (S0, seed, done) => S0.sites.filter((l) => !l.shop && done[l.key] === undefined).map((l) => callOf(S0, seed, l)).filter(Boolean);
/** Today's board: 3 to 5 of them, the same all day (a reload keeps it). */
export function makeBoard(S0, seed, day, done) { const all = openCalls(S0, seed, done), farm = all.find((c) => c.J.spec.farm), R = stream(seed, `board/${day}`), open = R.shuffle(all.filter((c) => c !== farm)), n = Math.min(open.length, R.int(BOARD[0], BOARD[1])), out = open.slice(0, n).map((c) => c.at);
  // the farmer rings on about 3 mornings in 10, its own dice so the other calls of a day stay as they were; and always when there is little else left
  if (farm && (n < BOARD[0] || stream(seed, `farm board/${day}`).next() < 0.3)) { if (n >= BOARD[1]) out.pop(); out.push(farm.at); } return out; }
/** The morning: the town, and today's board. Fewer than three left to fence here and the company moves on to a new part of town. */
export function morning(co, newSeed) {
  let S0 = makeStreet(co.seed), moved = false;
  if (!co.board && openCalls(S0, co.seed, co.done).length < BOARD[0]) { co.seed = newSeed() >>> 0; co.done = {}; co.moves++; moved = true; S0 = makeStreet(co.seed); }
  if (!co.board) { co.board = makeBoard(S0, co.seed, co.day, co.done); co.today = fresh(); co.known = co.built || 0; }
  const calls = co.board.map((k) => S0.sites.find((l) => l.key === k)).filter(Boolean).map((l) => callOf(S0, co.seed, l)).filter(Boolean); for (const c of calls) { c.full = c.pays; c.pays = Math.round(c.full * fame(co.known) / 10) * 10; }      // known: the Projects it had finished this morning, so the board stays the same all day
  return { S0, seed: co.seed, calls, moved };
}
/** Calls on today's board still to do. */
export const leftToday = (co, calls) => calls.filter((c) => co.done[c.at] === undefined);
/** A Project done: its fence goes in the book (it stays standing in town) and its money in the company. pay: the bill (play/paid.js), or just a price. */
export function finish(co, at, text, pay, words = at) { if (co.done[at] !== undefined) return false; co.done[at] = text; co.built = (co.built || 0) + 1; const B = typeof pay === 'number' ? billOf({ price: pay }) : pay; co.money += B.total; co.today.earned += B.total; co.today.n++; co.today.at = null;
  book(co, 'in', words, B.price); if (B.work > 0) book(co, 'in', 'Extra for perfect work', B.work); else book(co, 'work', 'Held back for bad work', B.work); book(co, 'mat', 'Material', -B.material); book(co, 'fines', 'Fines and mishaps', -B.fines); book(co, 'tip', 'Tips', B.tip); return true; }
/** Money that came or went after a Project was banked: a fine on the drive home, a tip. */
export function bank(co, amount) { const m = Math.round(amount); co.money += m; co.today.earned += m; book(co, m < 0 ? 'fines' : 'tip', m < 0 ? 'Fines and mishaps' : 'Tips', m); }
/** The clock. Calm has none: the day ends when you end it at the shop. */
export function tick(co, dt, calm) { if (calm) return co.today.hour; co.today.hour = Math.min(DAY.end + 3, co.today.hour + dt * (DAY.end - DAY.start) / (DAY.mins * 60)); return co.today.hour; }
export const sundown = (co, calm) => !calm && co.today.hour >= DAY.end;
/** "2:35 pm" */
export function clockWords(h) { const H = Math.floor(h), m = Math.floor((h - H) * 60), p = H >= 12 ? 'pm' : 'am', h12 = ((H + 11) % 12) + 1; return `${h12}:${String(m).padStart(2, '0')} ${p}`; }
/** The day is over: wages and the shop are paid, and what the card says. The next morning starts with a new board. */
export function endDay(co) { closeDay(co); const card = { day: co.day, n: co.today.n, earned: co.today.earned, money: co.money, late: co.today.late, today: co.today }; co.day++; co.board = null; co.today = fresh(); return card; }

/** Where the truck parks at the curb in front of a lot: the same rule the street uses for the customer's (gen/street.js). */
export function curbOf(lot) { const H = lot.house, { cw } = lineOf(lot), s = lot.side > 0 ? -1 : 1, dm = (H.drive.x0 + H.drive.x1) / 2, tx = lot.field ? lot.curb : dm > 0 ? -cw + 13 : cw - 13; return { x: lot.u + s * tx, z: lot.side * 10.9, heading: lot.side > 0 ? -Math.PI / 2 : Math.PI / 2 }; }
/** The parked cars in the way of the truck at these curbs: the street only clears the first customer's. */
export function carsInWay(S, lots) { return S.cars.filter((c) => lots.some((C) => Math.sign(c.v) === C.side && Math.abs(c.v) <= 15 && Math.abs(c.u - C.u) <= C.w / 2 + 26)); }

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

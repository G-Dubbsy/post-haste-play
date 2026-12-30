// play/toolrules.js: the big tools you manage. Every speed and size is up here, all of them guesses to tune; the prices are in play/prices.js. No three.js, so
// dev/tools-check.mjs can run it. The game side is play/tools.js; the shop's side is play/careerplay.js.
//
// Small hand tools (pliers, tie twister, hog ring pliers, ratchet, impact driver, hammer, tape, levels, paint, line reel) are on your belt: never
// fetched, never bought, not in here. The twister, the pliers and the hammer are as good as the company's come-along: one level for both (fence/now/dials.js TOOL_OF). A big tool rides in the truck, comes off at the orange box and is in one pair of hands at a time.
//
//   BIG[id]          id is also the name of the thing in the hand (actors/props.js)
//     name, the      what the shop and the hint call it        for: the pieces of work that want it (pass.kind)
//     slow           how fast the work goes without it, 1 = as fast. null: there is no doing it without, so it is always on the truck
//     bare           the same in a company of your own (Career): under every level that tool can have, so having it always beats not having it. A player who nails boards on his own feet with a hammer goes by TOOL_OF.board.hand (fence/now/dials.js) instead, in both
//     shared         how fast when somebody else on the crew has it in his hands, 1 = as fast as he goes with it: he passes you things
//     without        what you do instead, said once            room: how much of the truck it takes
//     price          what the first one costs at the shop. The steps up from there are this times LEVELS.cost. No price: it has no levels
//     worn           what a new company has is an old rusty one (level 0). The other ones are bought at level 1, never rusty
//     start          a new company owns it                     always: rides along whatever you load, costs no room
//
// Levels are for a company of your own. Quick Build has good tools at full speed in their ordinary look: no level there is null, everywhere.
import { TOOL, STEPS } from './prices.js';
export const ROOM = 4;                 // how much room the truck has for big tools (all of them together take 6)
export const NEAR = 3.4;               // feet: this close and E picks it up
/** Digging a hole by hand, Career, when no machine came along: feet a second in easy ground, and in the hard bits with the bar. */
export const HAND = { feet: 0.24, hard: 0.14, q: 0.86 };
/** THE TABLE of tool levels: the word in the shop, how fast it works (1 = a good tool, as in Quick Build), and what getting there costs, times the
 *  tool's own price. spot: how wide PERFECT is with it (1 = a good tool). jump: how much the marker jumps about, 0 to 1. One step at a time. What they look and sound like: shared/skins.js. Keep every tool's bare under the lowest speed it can have. */
export const LEVELS = [
  { name: 'Rusty', speed: 0.25, spot: 0.4, jump: 1, cost: STEPS[0] },
  { name: 'Basic', speed: 0.4, spot: 0.55, jump: 0.72, cost: STEPS[1] },
  { name: 'Blue', speed: 0.55, spot: 0.7, jump: 0.5, cost: STEPS[2] },
  { name: 'Red', speed: 0.7, spot: 0.82, jump: 0.3, cost: STEPS[3] },
  { name: 'Black', speed: 0.85, spot: 0.92, jump: 0.14, cost: STEPS[4] },
  { name: 'Gold', speed: 1, spot: 1, jump: 0, cost: STEPS[5] },
];
export const TOP = LEVELS.length - 1, WORN = LEVELS[0].speed;
export const BIG = {
  mixbarrow: { name: 'Wheelbarrow and shovel', the: 'the wheelbarrow', for: ['set'], slow: 0.065, bare: 0.065, shared: 0.6, without: 'No wheelbarrow: you mix it by hand and carry it over. That takes a long time', price: TOOL.mixbarrow, room: 2, start: true, worn: true },      // without it is by far the slowest, slower than the rusty one too (his note, 2026-12-24). Seconds a hole: dev/barrow-time.mjs
  winch: { name: 'Come-along and hand tools', the: 'the come-along', for: ['mesh', 'fwire'], slow: null, price: TOOL.winch, room: 0, start: true, always: true, worn: true },
  bandsaw: { name: 'Portable band saw', the: 'the band saw', for: ['rail'], slow: 0.35, bare: 0.3, shared: 0.6, without: 'No band saw: you cut the last rail with a hacksaw', by: 'a hacksaw', price: TOOL.bandsaw, room: 1 },      // it was a cut-off saw until 2026-12-22 (OLD, below)
  nailer: { name: 'Framing nailer', the: 'the nailer', for: ['stringer', 'board'], slow: 0.45, bare: 0.3, shared: 0.6, without: 'No nailer: hammer and nails', by: 'a hammer and nails', price: TOOL.nailer, room: 1 },
  saw: { name: 'Circular saw', the: 'the circular saw', for: ['tops'], slow: 0.4, bare: 0.3, shared: 0.6, without: 'No circular saw: you cut the tops with a hand saw', by: 'a hand saw', price: TOOL.saw, room: 1 },
  drill: { name: 'Rotary hammer', the: 'the rotary hammer', for: ['plate'], slow: null, price: 0, room: 0, start: true, always: true },
  clamshell: { name: 'Clamshell and digging bar', the: 'the clamshell', for: ['handdig'], slow: null, price: 0, room: 0, start: true, always: true },
  pounder: { name: 'Gas post pounder', the: 'the gas post pounder', for: ['drive'], slow: 0.35, bare: 0.3, without: 'No gas post pounder: the hand driver, one blow at a time', by: 'the hand driver', price: TOOL.pounder, room: 1 },      // driven line posts (fence/passes/drive.js). Last: the link sends tools by their place in this list
};
export const IDS = Object.keys(BIG);
const BY = new Map(IDS.flatMap((id) => BIG[id].for.map((k) => [k, id]))), uniq = (a) => [...new Set(a)];

/** The big tool a piece of work wants, or null: it is on your belt, or it takes none. */
export const bigFor = (kind) => BY.get(kind) || null;
/** The ones that have levels. */
export const STEPPED = IDS.filter((id) => BIG[id].price > 0);
/** How fast it goes: with the tool, or the slow way. lv: its level in this company, -1 the company has none, null in Quick Build. theirs: somebody else has it. */
export function paceOf(kind, has, lv = null, theirs = false) {
  const b = BIG[BY.get(kind)]; if (!b) return 1; const plain = lv === null || !b.price, full = plain ? 1 : LEVELS[Math.max(0, lv)].speed; if (has || !b.slow) return full;
  const bare = plain ? b.slow : b.bare; return theirs && b.shared ? Math.max(bare, full * b.shared) : bare;
}
/** How it lies in his hands: { spot, jump } of its level. A good tool in Quick Build and for work that takes none. A company that goes without it, or whose
 *  one is in nobody's hands here, works as unsteady as with a rusty one, so having it is never worse. */
export function handOf(kind, has, lv = null, theirs = false) { const b = BIG[BY.get(kind)]; return !b || lv === null || !b.price ? LEVELS[TOP] : LEVELS[(has || !b.slow || theirs) && lv > 0 ? lv : 0]; }
/** "1.6 times as fast": what a step is worth. */
export const timesOf = (from, to) => `${Math.round(to / from * 10) / 10} times as fast`;
/** Tools that were called something else in an old save. */
const OLD = { cutoff: 'bandsaw' };
/** Every kind of work this Project has in it. */
export function kindsOf(f) {
  const s = f.spec, k = []; if (f.old) k.push('snip', 'roll', 'unrail', 'pull', 'scrap'); const mach = s.driven === 'machine', all = mach || s.driven === 'all'; if (s.temp) return uniq([...k, 'base', 'tpanel', 'clamp', 'bag', 'tgate']);
  if (s.farm) return uniq([...k, 'dig', 'fset', 'drive', 'drivem', 'fbrace', 'fwire', 'fclip', ...(s.hot ? ['fhot', 'fplug'] : []), 'gate']);      // farm fence: fence/farm.js
  if (!all && f.posts.some((p) => !p.plate && !p.driven)) k.push('dig', 'set'); if (mach) k.push('drivem'); else if (s.driven || f.posts.some((p) => p.driven)) k.push('drive'); if (f.posts.some((p) => p.plate)) k.push('plate');
  if (s.wood) k.push('stringer', 'board', 'tops'); else if (s.panel) k.push('panel'); else { k.push('rail', 'mesh', 'ties', 'rings'); if (s.barb) k.push('barb'); }
  if (f.runs.some((r) => r.gate)) k.push('gate'); return k;
}
/** The same from a call on the board, before its fence is laid out. */
export const kindsOfCall = (J) => kindsOf({ spec: J.spec, old: J.old, posts: [{}, ...(J.pads?.length ? [{ plate: true }] : [])], runs: [{ gate: !!J.gates?.length }] });
/** The big tools this Project uses. byHand: nothing came along to dig with. */
export const toolsFor = (kinds, byHand = false) => IDS.filter((id) => BIG[id].for.some((k) => kinds.includes(k) || (byHand && k === 'handdig' && kinds.includes('dig'))));
/** What is on the truck when it pulls up. loaded: null in Quick Build (everything this one needs), or what the company put on it. */
export const aboard = (kinds, loaded = null, byHand = false) => toolsFor(kinds, byHand).filter((id) => !loaded || BIG[id].always || loaded.includes(id));
/** Is there a way to do this piece of work with these tools at the Project? 'belt', 'tool', 'slow', or null: stuck. */
export function wayTo(kind, here) { const id = BY.get(kind); return !id ? 'belt' : here.includes(id) ? 'tool' : BIG[id].slow ? 'slow' : null; }

// ── The company's own (Career) ──
export const starter = () => IDS.filter((id) => BIG[id].start);
export const roomOf = (list) => list.reduce((a, id) => a + (BIG[id]?.always ? 0 : BIG[id]?.room || 0), 0);
/** Put right whatever a save says: only real tools, once each, only owned ones on the truck, never more than fits, a level for each that has them.
 *  A save from before there were levels: a good tool is gold now, so nobody is slower than he was; one that was still rusty (not in its list of new
 *  ones, fresh) stays rusty. From before there were rusty ones it has no such list, and what it owned was good. */
export function tidyTools(own, loaded, lv = null, fresh = null) {
  const now = (a) => (Array.isArray(a) ? a.map((id) => OLD[id] || id) : a); own = now(own); loaded = now(loaded); const O = uniq([...(Array.isArray(own) ? own : []), ...starter()]).filter((id) => BIG[id]), L = []; for (const id of Array.isArray(loaded) ? loaded : starter()) if (O.includes(id) && !BIG[id].always && !L.includes(id) && roomOf([...L, id]) <= ROOM) L.push(id);
  const V = {}, was = lv && typeof lv === 'object' && !Array.isArray(lv) ? lv : null; for (const id of O) if (BIG[id].price) { const low = BIG[id].worn ? 0 : 1, had = Array.isArray(own) && own.includes(id), v = was ? was[id] : had && (!low ? !Array.isArray(fresh) || fresh.includes(id) : true) ? TOP : low; V[id] = Number.isFinite(v) ? Math.min(TOP, Math.max(low, Math.round(v))) : low; }
  return { own: O, loaded: L, lv: V };
}
/** Its level in this company: 0 rusty to 5 gold, -1 not bought yet, null when it has no levels. */
export const levelOf = (T, id) => (!BIG[id]?.price ? null : T.own.includes(id) ? T.lv[id] : -1);
/** Every one of them, for the work and the pictures (play/tools.js). */
export const levelsOf = (T) => Object.fromEntries(STEPPED.map((id) => [id, levelOf(T, id)]));
export const priceOf = (id, lv) => Math.round(BIG[id].price * LEVELS[lv].cost / 10) * 10;
/** The next step up: { lv, name, speed, price }, or null when it is gold or has no levels. The first one of a tool you don't own is level 1. */
export function nextOf(T, id) { const v = levelOf(T, id); if (v === null || v >= TOP) return null; const lv = v < 0 ? 1 : v + 1; return { lv, name: LEVELS[lv].name, speed: LEVELS[lv].speed, price: priceOf(id, lv) }; }
/** "Rusty wheelbarrow and shovel" */
export const titleOf = (id, lv) => (lv === null || lv < 0 ? BIG[id].name : `${LEVELS[lv].name} ${BIG[id].name[0].toLowerCase()}${BIG[id].name.slice(1)}`);
/** The levels as they go to everybody else in the Project: one letter each by its place in IDS, '-' for a tool the company hasn't got. And back again. */
export const packLevels = (LV) => IDS.map((id) => (LV[id] >= 0 && LV[id] !== null ? LV[id] : '-')).join('');
export const readLevels = (s) => (typeof s !== 'string' ? null : Object.fromEntries(STEPPED.map((id) => { const c = s[IDS.indexOf(id)]; return [id, /^[0-9]$/.test(c || '') ? Math.min(TOP, +c) : -1]; })));
/** Which of the company's are still the old rusty ones. */
export const rustyOf = (T) => STEPPED.filter((id) => levelOf(T, id) === 0);
/** One step up: the new level when there was the money for it, or false. co: { money, tools: { own, loaded, lv } }. */
export function upTool(co, id) { const T = co.tools, n = nextOf(T, id); if (!n || !T.own.includes(id) || co.money < n.price) return false; co.money -= n.price; T.lv[id] = n.lv; return n.lv; }
/** Buy the first one: true when there was the money and it wasn't yours yet. */
export function buyTool(co, id) { const T = co.tools, b = BIG[id], n = b && nextOf(T, id); if (!n || T.own.includes(id) || co.money < n.price) return false; co.money -= n.price; T.own.push(id); T.lv[id] = n.lv; if (roomOf([...T.loaded, id]) <= ROOM) T.loaded.push(id); return true; }
/** On the truck, or back on the shelf. False when it doesn't fit or isn't yours. */
export function loadTool(co, id) { const T = co.tools; if (!BIG[id] || BIG[id].always || !T.own.includes(id)) return false; if (T.loaded.includes(id)) { T.loaded.splice(T.loaded.indexOf(id), 1); return true; } if (roomOf([...T.loaded, id]) > ROOM) return false; T.loaded.push(id); return true; }
/** What the yard crew would load for this call: what it uses first, then what else fits. */
export function packFor(own, kinds) { const L = [], put = (id) => { if (own.includes(id) && !BIG[id].always && !L.includes(id) && roomOf([...L, id]) <= ROOM) L.push(id); }; toolsFor(kinds).forEach(put); IDS.forEach(put); return L; }

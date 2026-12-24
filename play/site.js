// play/site.js: a Project of several days (Career). The yard stays as it stands when he leaves it, at sundown or for another call, and he goes on
// with it later. The company keeps it: co.sites = { address: record }, saved with the rest. No three.js.
//
//   isLong(J)                is this one of several days?      cures(J)  does its concrete have to cure overnight (fence/cure.js)?
//   packSite({ ... })        the record of a yard as it stands: plain data      openSite(r, { ... })   put it back on a bare yard of the same Project
//   siteFence(S, J, r, seed) only its fence, for whoever passes by (play/standing.js)      wallsOf(f)   what of it you can't walk through
//   tidySites(v)             what was saved, put right
// The fence itself goes the way it goes to a friend who comes in late (duo/fencesync.js): what is different from a bare one.
import { LONG, ASK } from './prices.js';
import { makeFence } from '../fence/model.js';
import { makeGround } from '../fence/ground.js';
import { makeFenceSync } from '../duo/fencesync.js';
import { isUp } from '../fence/passes/down.js';
import { lowOf } from '../gen/slopelot.js';

const num = (v, d = 0) => (Number.isFinite(v) ? v : d), SUMS = ['money', 'best', 'work', 'bads', 'awfuls', 'cost', 'hits', 'sumQ', 'drops', 'graded', 'slips'];
export const isLong = (J) => !!J && (J.feet >= LONG.feet || J.tall > 8) && !J.spec?.temp && !J.old;
export const cures = (J) => isLong(J) && !J.spec.farm;

/** pals: what each friend did here so far (duo/game.js D.works). It goes in with his own: tomorrow the friend's page starts from nothing. */
/** w: the last day something was done here. cold: how many mornings it has stood there with nothing done the day before. */
export function packSite({ fence, build, yard, load = null, pals = [], was = null, day, lvl, offer, bid, dr, ruts = 0, poured = 0, walked = false }) {
  const b = {}; for (const k of SUMS) b[k] = num(build[k]); for (const pal of pals) { const x = pal.x || []; b.money += num(pal.d); b.best += num(pal.b); b.hits += num(pal.h); b.sumQ += num(pal.q); b.cost += num(x[0]); b.bads += num(x[1]); b.awfuls += num(x[2]); b.work += num(x[3]); b.drops += num(x[4]); }
  const spots = yard.lay.spots, piles = load ? load.kept() : null;      // what he had put down or carried stays in the yard, in the nearest box
  return { sg: 1, w: !was || num(build.progress) > was.p ? day : num(was.w, was.day), cold: num(was?.cold), day, lvl, offer, bid, dr: dr ? 1 : 0, p: num(build.progress), secs: Math.round(num(yard.clock)), f: fence.book.all().d || {}, used: spots.map((s) => ({ ...s.used })), have: piles || was?.have || spots.map((s) => ({ ...s.have })), did: load ? load.did : was?.did || [], b, ruts: Math.round(num(ruts)), poured, walked: walked ? 1 : 0 };
}
const put = (f, d, sync) => { sync.put({ d: JSON.parse(JSON.stringify(d)), all: 1 }); };
const cure = (f, r, day) => { if (r.day < day) for (const p of f.posts) if (p.state === 'set') p.cured = 1; };
export function openSite(r, { fence, build, yard, sync, day }) {
  put(fence, r.f, sync); cure(fence, r, day); for (const k of SUMS) build[k] = num(r.b?.[k]); yard.wind(num(r.secs));
  yard.lay.spots.forEach((s, i) => { for (const k in s.used) { s.used[k] = num(r.used?.[i]?.[k]); s.have[k] = num(r.have?.[i]?.[k]); } });
}
export function siteFence(S, lot, J, r, seed) { const f = makeFence({ points: J.points, ground: makeGround({ seed, along: J.points, trees: [], from: lot.from, kind: J.soil || 'easy', low: lowOf(S, J) }), inside: J.inside, gates: J.gates, closed: J.closed, pads: J.pads || [], spec: J.spec, house: J.house, gaps: J.gaps }); put(f, r.f, makeFenceSync(f, { boss: true })); return f; }
export const wallsOf = (f) => f.runs.filter((r) => !r.gate && !r.up && (isUp(r) || r.panel?.fin)).map((r) => { const s = f.sides[r.side], m = r.s0 + r.len / 2; return { x: s.ax + s.ux * m, z: s.az + s.uz * m, hx: r.len / 2, hz: 0.12, rot: -Math.atan2(s.uz, s.ux), top: (f.spec.height || 5) * (r.tiers || 1), tag: 'fence' }; });
export const tidySites = (v) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([at, r]) => /^[a-z]\d+$/.test(at) && r && typeof r === 'object' && r.f && typeof r.f === 'object').map(([at, r]) => [at, { ...r, day: num(r.day, 1), w: num(r.w, num(r.day, 1)), cold: num(r.cold), lvl: num(r.lvl), offer: num(r.offer), bid: ASK[r.bid] ? r.bid : 'fair', p: Math.min(1, Math.max(0, num(r.p))) }]));
/** How many days in a row nobody has been there, as it stands on that morning. */
export const idleOn = (r, day) => Math.max(0, day - 1 - r.w);
/** How long they still wait, on that morning. '' when he was there the day before. */
export const waitWords = (r, day) => { const n = idleOn(r, day), left = LONG.wait - n; return !n ? '' : `Nothing was done here for ${n === 1 ? 'a day' : `${n} days`}: ${left > 1 ? `they wait ${left} more days` : left === 1 ? 'today is the last day they wait' : 'they get somebody else'}`; };
/** For the board and the day sheet: how far it is. */
export const siteWords = (r, J, day) => { const n = `${Math.max(1, Math.round(r.p * 100))}% done`; return !cures(J) ? n : `${n}. ${r.day < day ? 'The concrete has cured' : 'The concrete cures overnight'}`; };

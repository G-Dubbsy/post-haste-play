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
import { usedUp, KINDS } from './spots.js';
import { oldOn, addScrap } from '../fence/old.js';

const num = (v, d = 0) => (Number.isFinite(v) ? v : d), SUMS = ['money', 'best', 'work', 'bads', 'awfuls', 'cost', 'hits', 'sumQ', 'drops', 'graded', 'slips'];
export const isLong = (J) => !!J && (J.feet >= LONG.feet || J.tall > 8) && !J.spec?.temp && !J.old;
export const cures = (J) => isLong(J) && !J.spec.farm;
/** Does this yard stay as it stands when everybody leaves? The long ones, and any that a crew of his began and he took over or called off (play/out.js). A friend's page has no co.sites of today, so it goes by co.today.offs. */
export const staysOpen = (co, at, J) => isLong(J) || !!co?.sites?.[at] || !!co?.today?.offs?.some((o) => o.at === at);

/** Tear-outs: the old fence as it stands (o) and what of it lies about (sc). What is on the trailer goes with it. */
const PIECE = ['id', 'k', 'side', 'x', 'z', 'h', 'len', 'r', 'br', 'ball', 'term', 'q'];
const oldRec = (old, d) => (old ? { o: d || {}, sc: old.scrap.filter((p) => p.st !== 'on').map((p) => Object.fromEntries(PIECE.filter((k) => p[k] !== undefined).map((k) => [k, typeof p[k] === 'number' ? Math.round(p[k] * 1000) / 1000 : p[k]]))) } : null);
function layOld(f, r) { if (!f.old || !r.o || typeof r.o !== 'object') return; put(f.old, r.o, makeFenceSync(f.old, { boss: true })); for (const p of Array.isArray(r.sc) ? r.sc : []) if (p && !f.old.scrap.some((q) => q.id === p.id)) addScrap(f.old, { ...p, st: 'lie', by: -1 }); }

/** The post in the pounder does not stay in it when the yard is left: it lies in the box nearest the next one to drive again, and is not counted as used any more. used, have: what the boxes have used and hold. */
function cupOut(f, spots, used, have) {
  const k = f.spec?.farm ? 'pipe' : 'posts', p = f.posts.find((q) => q.driven && q.state !== 'set') || f.posts[0], L = spots.map((s, i) => i).filter((i) => (used[i]?.[k] || 0) > 0).sort((a, b) => Math.hypot(spots[a].x - p.x, spots[a].z - p.z) - Math.hypot(spots[b].x - p.x, spots[b].z - p.z)); if (!L.length) return;
  used[L[0]][k]--; if (have) have[L[0]][k] = (have[L[0]][k] || 0) + 1;      // have null: it was put back there the last time this yard was kept
}
/** pals: what each friend did here so far (duo/game.js D.works). It goes in with his own: tomorrow the friend's page starts from nothing. */
/** ray: Inspector Ray did not pass it, and named so many things. */
/** up: everything is up and nobody has told the customer yet (play/handover.js): the fence stays as it is, and he tells them when he is back. */
/** w: the last day something was done here. cold: how many mornings it has stood there with nothing done the day before. */
export function packSite({ fence, build, yard, load = null, pals = [], was = null, day, lvl, offer, bid, dr, ruts = 0, poured = 0, walked = false }) {
  const b = {}; for (const k of SUMS) b[k] = num(build[k]); for (const pal of pals) { const x = pal.x || []; b.money += num(pal.d); b.best += num(pal.b); b.hits += num(pal.h); b.sumQ += num(pal.q); b.cost += num(x[0]); b.bads += num(x[1]); b.awfuls += num(x[2]); b.work += num(x[3]); b.drops += num(x[4]); }
  const F = fence.book.all().d || {}, cup = F.g?.n === 1; if (cup) F.g.n = 0;
  const spots = yard.lay.spots, piles = load ? load.kept() : null, used = spots.map((s) => ({ ...s.used })), live = !!piles || !was?.have, have = piles || (was?.have || spots.map((s) => s.have)).map((s) => ({ ...s })); if (cup && !load?.pound?.half) cupOut(fence, spots, used, live ? have : null);      // half: it stands part of the way in the ground already, so it is that post and not one more      // what he had put down or carried stays in the yard, in the nearest box
  return { sg: 1, w: !was || num(build.progress) > was.p ? day : num(was.w, was.day), cold: num(was?.cold), day, lvl, offer, bid, dr: dr ? 1 : 0, p: num(build.progress), secs: Math.round(num(yard.clock)), f: F, ...oldRec(fence.old, fence.old?.book?.all().d), used, have, did: load ? load.did : was?.did || [], b, ruts: Math.round(num(ruts)), poured, walked: walked ? 1 : 0, ...(yard.up ? { up: 1, ...(yard.ray?.st === 'fail' ? { ray: yard.ray.list().length } : null) } : null), ...(was?.men ? { men: was.men } : null) };
}
/** The record of a yard a crew built at without him, as they leave it. f: their fence, bare: the same one with nothing done. sum: what the grades came to so far. men: who stays there with him, when he joins them. Their whole load is there: what of it is in the fence already is worked out when somebody opens the yard (sent). */
export function crewSite({ fence, bare, p, secs, sum, day, lvl, offer, bid, ruts = 0, men = null, was = null }) {
  const b = {}; for (const k of SUMS) b[k] = num(sum[k]); return { sg: 1, sent: 1, w: day, cold: num(was?.cold), day, lvl: was?.lvl ?? lvl, offer: was?.offer || offer, bid, dr: 0, p, secs: Math.round(num(secs)), f: makeFenceSync(bare, { boss: true }).compare(makeFenceSync(fence, { boss: true }).tree()) || {}, ...oldRec(fence.old, fence.old && makeFenceSync(bare.old, { boss: true }).compare(makeFenceSync(fence.old, { boss: true }).tree())), b, ruts: Math.round(num(was?.ruts) + num(ruts)), poured: 0, walked: was?.walked || 0, ...(men ? { men } : null) };
}
/** Put the fence of a record on a bare one of the same Project: for a crew that goes back to it (play/outsim.js). */
export const layFence = (f, r) => { put(f, r.f, makeFenceSync(f, { boss: true })); layOld(f, r); };
const put = (f, d, sync) => { sync.put({ d: JSON.parse(JSON.stringify(d)), all: 1 }); };
const cure = (f, r, day) => { if (r.day < day) for (const p of f.posts) if (p.state === 'set') p.cured = 1; };
export function openSite(r, { fence, build, yard, sync, day }) {
  put(fence, r.f, sync); layOld(fence, r); cure(fence, r, day); for (const k of SUMS) build[k] = num(r.b?.[k]); yard.wind(num(r.secs));
  if (r.sent) { const U = usedUp(fence); for (const s of yard.lay.spots) for (const k of KINDS) { s.used[k] = Math.min(s.want[k], s.sides.reduce((a, i) => a + U[i][k], 0)); s.have[k] = s.want[k] - s.used[k]; } return; }
  const L = yard.lay.spots; L.forEach((s, i) => { for (const k in s.used) { s.used[k] = num(r.used?.[i]?.[k]); s.have[k] = num(r.have?.[i]?.[k]); } });
  if (r.f?.g?.n === 1) { if (fence.rig) fence.rig.n = 0; cupOut(fence, L, L.map((s) => s.used), L.map((s) => s.have)); }      // an older save with a post still in the pounder: back on the pile, once
}
export function siteFence(S, lot, J, r, seed) { const ground = makeGround({ seed, along: J.points, trees: [], from: lot.from, kind: J.soil || 'easy', low: lowOf(S, J) }), f = oldOn(makeFence({ points: J.points, ground, inside: J.inside, gates: J.gates, closed: J.closed, pads: J.pads || [], spec: J.spec, house: J.house, gaps: J.gaps }), J, { ground, inside: J.inside, seed }); layFence(f, r); return f; }
export const wallsOf = (f) => f.runs.filter((r) => !r.gate && !r.up && (isUp(r) || r.panel?.fin)).map((r) => { const s = f.sides[r.side], m = r.s0 + r.len / 2; return { x: s.ax + s.ux * m, z: s.az + s.uz * m, hx: r.len / 2, hz: 0.12, rot: -Math.atan2(s.uz, s.ux), top: (f.spec.height || 5) * (r.tiers || 1), tag: 'fence' }; });
export const tidySites = (v) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([at, r]) => /^[a-z]\d+$/.test(at) && r && typeof r === 'object' && r.f && typeof r.f === 'object').map(([at, r]) => [at, { ...r, day: num(r.day, 1), w: num(r.w, num(r.day, 1)), cold: num(r.cold), lvl: num(r.lvl), offer: num(r.offer), bid: ASK[r.bid] ? r.bid : 'fair', p: Math.min(1, Math.max(0, num(r.p))) }]));
/** How many days in a row nobody has been there, as it stands on that morning. */
export const idleOn = (r, day) => (r.up ? 0 : Math.max(0, day - 1 - r.w));      // everything is up: they have their fence, and wait to be told
/** How long they still wait, on that morning. '' when he was there the day before. */
export const waitWords = (r, day) => { const n = idleOn(r, day), left = LONG.wait - n; return !n ? '' : `Nothing was done here for ${n === 1 ? 'a day' : `${n} days`}: ${left > 1 ? `they wait ${left} more days` : left === 1 ? 'today is the last day they wait' : 'they get somebody else'}`; };
/** For the board and the day sheet: how far it is. */
export const siteWords = (r, J, day) => { if (r.up && r.ray > 0) return `All of it is up. Inspector Ray named ${r.ray === 1 ? '1 thing' : `${Math.round(r.ray)} things`} to put right. Do that, tell them you are done, and he looks at it again`; if (r.up) return 'All of it is up. Go and tell them you are done, and you get paid'; const n = `${Math.max(1, Math.round(r.p * 100))}% done`; return !cures(J) ? n : `${n}. ${r.day < day ? 'The concrete has cured' : 'The concrete cures overnight'}`; };

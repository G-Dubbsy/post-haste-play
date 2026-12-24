// play/rival.js: Career K5, the other fence company in town (its name and its numbers: play/prices.js RIVAL). No three.js, no page.
//
//   bidsOn(co, at)       do they bid on this call today? From the town, the day and the address, so a reload and the friend's page say the same.
//   wins(co, at, k)      he asks k ('low' | 'fair' | 'high') and they bid: do they get it?
//   overnight(co)        the end of the day: at most one of the calls they bid on and he never gave a price for goes to them
//   lotsOf(co)           [{ at, d, k, now }] every address they have in this part of town. now: their crew is there today. For whoever draws them.
//
// What they have is in the book: co.theirs[at] = { d: the day they got it, k: 'bid' they were cheaper | 'late' he never gave a price | 'left' he left it half done }, and co.done[at] = ''.
import { stream } from '../gen/rand.js';
import { RIVAL } from './prices.js';

const dice = (co, n, at) => stream(co.seed, `${n}/${co.day}/${at}`).next();
/** Not out at the farm, not on a call somebody sent to him, and not on one he has begun. */
export const bidsOn = (co, at) => co.day >= RIVAL.from && at[0] !== 'f' && !co.sent?.[at] && !co.sites?.[at] && dice(co, 'rival', at) < RIVAL.odds;
export const wins = (co, at, k) => bidsOn(co, at) && dice(co, 'rival price', at) < (RIVAL.wins[k] || 0);
export function take(co, at, k) { (co.theirs ||= {})[at] = { d: co.day, k }; co.done[at] = ''; }
export function overnight(co) { const at = (co.board || []).find((q) => co.done[q] === undefined && !co.bids?.[q] && bidsOn(co, q)); if (at && stream(co.seed, `rival night/${co.day}`).next() < RIVAL.night) { take(co, at, 'late'); return at; } return null; }
export const lotsOf = (co) => Object.entries(co.theirs || {}).map(([at, q]) => ({ at, d: q.d, k: q.k, now: co.day - q.d <= 1 }));

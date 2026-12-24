// play/stars.js: Career K3, customers: the 1 to 5 stars a finished Project leaves, and the book of them. No three.js, no page.
//
//   rate({ q, per, late, lawn, fines, left, alone }, weigh, more)   { stars, raw, why }      weigh, more: what this customer minds (play/moods.js)
//       q: how good the fence is, 0..1. per: the time it took against the Project's own (yard.clock / yard.par). late: finished after sundown
//       wait: how many mornings a Project of several days stood there with nothing done the day before. lawn: dollars of ruts. fines: dollars of things broken. left: how many things still lie in the yard
//   review(co, at, r, who)    it goes in the company's book, or takes the place of the one from the same yard (what he left there counts once he has gone)
//                             a line of the book: at, t: the address in words, s: stars, w: what they said, d: the day, m: the mood, x: has told the neighbours or not, y: has called back, p: who it was, when everybody knows them (play/castwords.js)
//   starsOf(co)               { n, avg }      starRow(s)   five stars, s of them gold, for a card
// It starts at 5 and every part takes its bit off. All guesses, to be played in.

import { FAME, RANKS } from './prices.js';

const { max, min, round } = Math, clamp = (v) => max(0, min(1, v)), num = (v, d = 0) => (Number.isFinite(v) ? v : d);
/** from: fine up to here. to: the most is taken off from here. most: how many stars that is. */
export const LOSE = { work: { from: 0.86, to: 0.5, most: 3.2 }, time: { from: 3, to: 7, most: 1.2 }, late: { most: 0.5 }, lawn: { from: 20, to: 250, most: 0.8 }, fines: { from: 10, to: 200, most: 0.8 }, left: { from: 0, to: 6, most: 1 }, alone: { most: 1 }, wait: { from: 0, to: 3, most: 1.2 }, price: { from: 0.95, to: 0.8 } };
/** What they say: when it was the worst of it, and when nothing much was wrong. */
const WHY = { work: 'Some of that fence is rough', time: 'It took a long time', late: 'You were here till after dark', lawn: 'Look at my lawn', fines: 'You broke a few things', left: 'You left your things in the yard', alone: 'Nobody had a minute for me', wait: 'It stood there half done for days', price: 'For that price I expected more' };
const GLAD = { 5: 'Could not be happier', 4: 'Good job, thank you', 3: 'It will do', 2: 'I expected better', 1: 'Never again' };

export function rate({ q = 0, per = 0, late = false, lawn = 0, fines = 0, left = 0, alone = false, wait = 0, price = 0 } = {}, weigh = {}, more = 0) {
  const part = (k, v) => LOSE[k].most * num(weigh[k], 1) * clamp((v - LOSE[k].from) / (LOSE[k].to - LOSE[k].from)), off = { work: part('work', q), time: part('time', per * num(weigh.pace, 1)), alone: alone ? LOSE.alone.most * num(weigh.alone, 0) : 0, late: late ? LOSE.late.most * num(weigh.time, 1) : 0, wait: part('wait', wait), lawn: part('lawn', lawn), fines: part('fines', fines), left: part('left', left), price: price < 0 ? -price * clamp((q - LOSE.price.from) / (LOSE.price.to - LOSE.price.from)) : 0 };
  const raw = 5 + more + max(0, price) - Object.values(off).reduce((a, v) => a + v, 0), stars = max(1, min(5, round(raw))), bad = Object.keys(off).filter((k) => off[k] >= 0.25).sort((a, b) => off[b] - off[a]);
  return { stars, raw, off, why: [GLAD[stars], ...(stars < 5 ? bad.slice(0, 2).map((k) => WHY[k]) : [])].join('. ') };
}

/** How many of them the company keeps word for word. The count and the sum are of all of them. */
export const KEEP = 24;
export const tidyStars = (v) => ({ n: max(0, num(v?.n) | 0), sum: max(0, num(v?.sum)), last: (Array.isArray(v?.last) ? v.last : []).filter((r) => r && typeof r.at === 'string' && r.s >= 1 && r.s <= 5).map((r) => ({ at: r.at, t: String(r.t || ''), s: round(r.s), w: String(r.w || ''), d: num(r.d), m: String(r.m || ''), x: r.x ? 1 : 0, y: r.y ? 1 : 0, ...(r.p ? { p: String(r.p) } : null) })).slice(-KEEP) });
/** key: the address and which part of town, so the same number on the next street is somebody else. */
export function review(co, at, r, who = at, mood = '', p = '') {
  const B = co.stars ||= tidyStars(), key = `${co.moves}/${at}`, was = B.last.find((q) => q.at === key), line = { at: key, t: who, s: r.stars, w: r.why, d: co.day, m: mood, x: 0, y: 0, ...(p ? { p } : null) };
  co.name = max(0, min(FAME.full, num(co.name) + FAME.points[r.stars - 1] - (was ? FAME.points[was.s - 1] : 0))); co.top = max(num(co.top), rankAt(co.name));
  if (was) { const d = r.stars - was.s; B.sum += d; Object.assign(was, line); return d; } B.n++; B.sum += r.stars; B.last.push(line); if (B.last.length > KEEP) B.last.shift(); return r.stars;
}
/** The level for this much of a name: 0 to 4. */
export const rankAt = (name) => RANKS.reduce((b, r, i) => (name >= r.at ? i : b), 0);
/** What the shop's cards say about it: the level, the name as a bar with the next level on it, and what they pay him. */
export function nameLine(co, share) {
  const lv = max(num(co.top), rankAt(num(co.name))), n = RANKS[lv + 1], pct = round(num(co.name)), tick = n ? `<i style="position:absolute;top:0;bottom:0;left:${n.at}%;width:3px;background:#23303a"></i>` : '';
  return `<div id="name" style="margin:10px 0"><b>${RANKS[lv].name}</b>. Your name in town: ${pct} of 100<span style="display:block;position:relative;height:12px;border-radius:6px;overflow:hidden;background:rgba(60,60,60,.18);margin:5px auto;max-width:420px"><i style="position:absolute;inset:0 auto 0 0;width:${pct}%;background:#f0a81c"></i>${tick}</span><small>${share < 1 ? `They pay you ${round(share * 100)}% of the going price. Stars bring it up.` : 'They pay you the going price.'}${n ? ` ${n.name} at ${n.at}: ${n.opens}.` : ''}</small></div>`;
}
export const reviewOf = (co, at) => co.stars?.last.find((q) => q.at === `${co.moves}/${at}`) || null;
export const starsOf = (co) => { const B = co.stars; return B?.n ? { n: B.n, avg: B.sum / B.n } : { n: 0, avg: 0 }; };
export const starRow = (s, size = 30) => `<span class="stars" role="img" aria-label="${s} of 5 stars" style="font-size:${size}px;line-height:1;letter-spacing:2px;color:#f0a81c">${'★'.repeat(s)}<span style="color:#d5ccb4">${'★'.repeat(5 - s)}</span></span>`;

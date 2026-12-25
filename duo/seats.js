// duo/seats.js: who did what in this yard, when friends come and go (duo/game.js, the host's page). No page, no three.js.
//   One yard, one sum: what somebody built here counts for the company also when he has left, and it stays under his own name.
//   A seat: { n, pal: { name, on }, me(), last, back, whose, had, link }. past: [{ n, name, last, back }], those who left and whose seat went to somebody else.
//
//   goes(S, o)                    he is gone. o: the last he said of himself
//   comes(S, seats, past, posts)  somebody is in this seat now. The same name gets his own work back, whichever seat he comes back to; somebody new starts from nothing.
//                                 posts: the fence's, each with who set it (a seat's number): they go along
//   works(seats, past)            what every friend did here so far, those who have left too
//   away(seats, past)             only those who are not here now, for the friends' pages: { 0: { d, b, h, q, x } }, or undefined
/** What somebody who left is called on his posts: no seat has these numbers. */
const GONE = 10;
const named = (S) => S.pal.name, hand = (posts, a, b) => { for (const p of posts || []) if (p.who === a) p.who = b; };
export function goes(S, o) { S.whose = named(S); if (o) S.last = o; }
export function comes(S, seats, past, posts, real = true) {
  const nm = named(S); if (S.back && S.whose !== nm) { const n = GONE + past.length; past.push({ n, name: S.whose, last: S.last, back: S.back }); hand(posts, S.n, n); S.back = S.last = null; S.had = false; }
  if (S.back || S.last || S.pal.on || !real) return S.back; const q = seats.find((o) => o !== S && !o.pal.on && !o.link?.open && o.back && o.whose === nm) || past.find((o) => o.back && o.name === nm); if (!q) return null;
  hand(posts, q.n, S.n); S.back = q.back; S.last = q.last; S.whose = nm; S.had = true; q.back = q.last = null; q.had = false; return S.back;
}
export const works = (seats, past = []) => [...seats.map((S) => S.me() || S.last), ...past.map((q) => q.last)].filter(Boolean);
export function away(seats, past = []) { const L = [...seats.filter((S) => !S.me()).map((S) => S.last), ...past.map((q) => q.last)].filter(Boolean); return L.length ? Object.fromEntries(L.map(({ d, b, h, q, x }, i) => [i, { d, b, h, q, x }])) : undefined; }
/** The friends on the finished card: everybody who was here for this Project, also when he has left. Not who has a seat but never came. two: with nobody at all the first seat is on it (Quick Build's card is for two). */
export function columns(seats, past = [], two = false) {
  const L = seats.filter((S) => S.had), none = two && !L.length && !past.some((q) => q.last), o0 = { d: 0, h: 0, q: 0, u: 0, v: 0 };
  return [...(none ? [seats[0]] : L).map((S) => ({ n: S.n, local: S.local, o: S.me() || S.last || o0, name: (!S.pal.on && S.last && S.whose) || S.up?.pal || 'Friend' })), ...past.filter((q) => q.last).map((q) => ({ n: q.n, local: '', o: q.last, name: q.name }))];
}
/** The day sheet's table: L gets one row for each name, however the seats changed since the last Project. two: everybody of the Project just finished, the host first. own: what each of them earned of it. */
export function tallyDay(L, two, own) {
  const used = new Set(); two.forEach((p, i) => { let q = i ? L.find((r, k) => k && !used.has(r) && r.name === p.name) : L[0]; if (!q) L.push(q = { name: '', n: 0, money: 0, posts: 0, holes: 0, downs: 0 }); used.add(q); q.name = p.name; q.n++; q.money = (q.money || 0) + own[i]; for (const k of ['tip', 'posts', 'holes', 'downs']) q[k] = (q[k] || 0) + Math.round(p[k] || 0); }); return L;
}

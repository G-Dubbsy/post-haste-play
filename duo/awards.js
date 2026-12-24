// duo/awards.js — the card at the end: two people, what each of them did, and one silly prize apiece.
import { costWords } from '../fence/grade.js';
const cash = (v) => `${Math.round(v) < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-CA')}`, lost = (p) => { const L = costWords(p.lost); return `<span${L.sum ? ' style="color:#d62f24"' : ''}>${L.money}${L.how ? `<br><small>${L.how}</small>` : ''}</span>`; }, clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, esc = (s) => String(s).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
// [name, why, how strongly it fits]. a: this player, b: the other one.
const PRIZES = [
  ['Menace to the neighbourhood', (a) => (a.knocks === 1 ? 'knocked somebody down' : `${a.knocks} people knocked down`), (a, b) => (a.knocks > b.knocks ? 2 + a.knocks * 0.5 : 0)],
  ['Best view of the sky', (a) => `flattened ${a.downs} times`, (a, b) => (a.downs > 1 && a.downs >= b.downs ? 2 + a.downs * 0.6 : 0)],
  ['Enemy of the gnomes', (a) => `${a.gnomes} gnomes down`, (a, b) => (a.gnomes > 1 && a.gnomes >= b.gnomes ? 2.2 + a.gnomes * 0.5 : 0)],
  ['Found every hole', (a) => (a.stuck === 1 ? 'dropped into a post hole' : `stuck in ${a.stuck} holes`), (a, b) => (a.stuck > 0 && a.stuck >= b.stuck ? 2.1 + a.stuck * 0.6 : 0)],
  ['Lifesaver', (a) => (a.rescues === 1 ? 'pulled a buddy out of a hole' : `${a.rescues} hole rescues`), (a, b) => (a.rescues > 0 && a.rescues >= b.rescues ? 2.0 + a.rescues * 0.5 : 0)],
  ['Concrete artist', (a) => (a.spills === 1 ? 'decorated the lawn in wet concrete' : `${a.spills} wheelbarrow spills`), (a, b) => (a.spills > 0 && a.spills >= b.spills ? 2.1 + a.spills * 0.5 : 0)],
  ['Out of step', (a) => (a.tips === 1 ? 'tipped a two-man carry' : `${a.tips} team carry tips`), (a, b) => (a.tips > 0 && a.tips >= b.tips ? 1.9 + a.tips * 0.5 : 0)],
  ['Critter wrangler', (a) => (a.troubles === 1 ? 'handled a yard trouble' : `handled ${a.troubles} yard troubles`), (a, b) => (a.troubles > 0 && a.troubles >= b.troubles ? 2.0 + a.troubles * 0.5 : 0)],
  ['Honked at', (a) => (a.gooseHits === 1 ? 'lost an argument with a Canada goose' : `chased by the goose ${a.gooseHits} times`), (a, b) => (a.gooseHits > 0 && a.gooseHits >= b.gooseHits ? 2.3 + a.gooseHits * 0.6 : 0)],
  ['Straight as a string line', (a) => `${Math.round(a.q * 100)}% quality`, (a, b) => (a.q > 0.9 && a.q >= b.q ? 2.4 : 0)],
  ['Close enough', (a) => `${Math.round(a.q * 100)}% quality`, (a, b) => (a.q < 0.8 && a.q < b.q ? 2.6 + (0.8 - a.q) * 5 : 0)],
  ['Post machine', (a) => `${a.posts} posts`, (a, b) => (a.posts > b.posts ? 1.8 + (a.posts - b.posts) * 0.12 : 0)],
  ['Strong back', () => 'lent a hand on the big pull', (a) => (a.pulls ? 1.7 : 0)],
  ['Mole of the month', (a) => `${a.holes} holes dug`, (a, b) => (a.holes > b.holes ? 1.5 + a.holes * 0.04 : 0)],
  ['Paid the most', (a) => cash(a.money), (a, b) => (a.money > b.money ? 1.2 : 0)], ['Site supervisor', () => 'watched very closely', () => 0.5], ['Never complained once', () => 'that anybody heard', () => 0.4],
];
/** One prize each, never the same one twice. */
export function awards(a, b) {
  const rank = (p, q) => PRIZES.map((z, i) => [z[2](p, q), i]).sort((x, y) => y[0] - x[0]), A = rank(a, b), B = rank(b, a); let i = A[0], j = B[0]; if (i[1] === j[1]) { if (i[0] - A[1][0] < j[0] - B[1][0]) i = A[1]; else j = B[1]; }
  return [[PRIZES[i[1]][0], PRIZES[i[1]][1](a)], [PRIZES[j[1]][0], PRIZES[j[1]][1](b)]];
}
/** R: { secs, q, feet, posts, two: [{ name, money, posts, q, knocks, downs, prize: [name, why] }, ...] } */
export function resultsCard(R, medal) {
  const [a, b] = R.two, row = (t, f) => `<tr><td>${t}</td><td>${f(a)}</td><td>${f(b)}</td></tr>`;
  return `<div class="sheet two"><div class="medal">${medal.icon}</div><h2>${medal.name}. Fence finished.</h2>${R.words ? `<p>${R.words[0].toUpperCase() + R.words.slice(1)}.</p>` : ''}<p>${clock(R.secs)} &nbsp; ${Math.round(R.q * 100)}% quality &nbsp; ${Math.round(R.feet)} ft, ${R.posts} posts</p><table><tr><th></th><th>${esc(a.name)}</th><th>${esc(b.name)}</th></tr>${R.pay ? `<tr><td>Earned</td><td>${cash(R.pay.shares[0])}</td><td>${cash(R.pay.shares[1])}</td></tr>` : row('Paid', (p) => cash(p.money))}${a.tip ? row('Of that, the tip', (p) => cash(p.tip)) : ''}${row('Bad work cost', lost)}${row('Posts set', (p) => p.posts)}${row('Quality', (p) => `${Math.round(p.q * 100)}%`)}${a.sorry || b.sorry ? row('Apologies', (p) => p.sorry || 0) : ''}${R.level ? row('Knocked down', (p) => p.knocks) + row('Got flattened', (p) => p.downs) : ''}</table>${R.pay ? `<table class="bill">${R.pay.rows}</table>` : ''}<div class="prizes">${R.two.map((p) => `<div><small>${esc(p.name)}</small><b>${p.prize[0]}</b><small>${p.prize[1]}</small></div>`).join('')}</div><div class="row"><button class="go">New neighbourhood</button><button class="stay">Walk around</button></div><p class="keys">Either of you can pick the next one. You both go.</p></div>`;
}

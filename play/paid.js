// play/paid.js: what a finished Project pays the company. No three.js, no page.
//
//   the price        agreed on the board (career.js pays). It is the income, and all of it always lands, whoever did the work
//   the work         graded as it is done (fence/grade.js). All GOOD is the price as agreed; bad work is held back from it, perfect work adds a little
//   the costs        the material here; rent, wages, the shop, the yard crew and the lawn go in the day's book by themselves (play/spend.js)
//   the tips         on top: the customer's, and small things on the way
//
//   billOf({ price, material, parts })   parts: one for each player, { money, work, best, fined, tip }
//       money: all he made and lost in the yard. work: what the grades came to. best: the same, all PERFECT. fined: fines. tip: his part of the customer's tip, in money already
import { GRADES, GOOD, PERFECT } from '../fence/grade.js';

/** How much of the price can be held back for bad work, and come on top for perfect work. */
export const HELD = 0.2, EXTRA = 0.2;
/** The material, as a part of the price, by kind of fence. Temp panels are rented and come back. */
export const MATERIAL = { chain: 0.42, barb: 0.44, panel: 0.48, wood: 0.46, temp: 0.2, farm: 0.42 };

const { max, min, round } = Math, num = (v) => (Number.isFinite(v) ? v : 0), sum = (L, f) => L.reduce((a, p) => a + num(f(p)), 0);
const agreed = GRADES[GOOD].pay / GRADES[PERFECT].pay;
export function billOf({ price = 0, material = 0, parts = [] }) {
  const work = round(max(-HELD * price, min(EXTRA * price, sum(parts, (p) => p.work - p.best * agreed)))), fines = round(sum(parts, (p) => p.fined)), tip = round(sum(parts, (p) => p.money - num(p.work) + num(p.fined)));
  return { price, work, material, fines, tip, total: price + work - material - fines + tip };
}
/** What each of them earned of it: the price by how much of the work was his, less his own fines, and his tips. The material is the company's. */
export function sharesOf(B, parts) { const all = sum(parts, (p) => p.best); return parts.map((p) => round((B.price + B.work) * (all ? num(p.best) / all : 1 / parts.length) - num(p.fined) + num(p.money) - num(p.work) + num(p.fined))); }
/** The lines for the finished card. how: '3 BAD, 1 REALLY BAD'. */
export function billRows(B, cash, how = '') {
  const tr = (t, m, s = '') => `<tr${s}><td>${t}</td><td>${cash(m)}</td></tr>`;
  return tr('The price', B.price) + (B.work > 0 ? tr('Extra for perfect work', B.work) : B.work < 0 ? tr(`Held back for bad work${how ? `<br><small>${how}</small>` : ''}`, B.work, ' style="color:#d62f24"') : '') + tr('Material', -B.material) + (B.fines ? tr('Fines and mishaps', -B.fines) : '') + (B.tip ? tr('Tips', B.tip) : '') + tr(`<b>${B.total < 0 ? 'It lost' : 'What is left'}</b>`, B.total);
}

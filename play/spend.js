// play/spend.js: Career K2, "spend it": what the company owns, buying and renting, and where the money went today. No three.js, no page.
// Every number is in play/prices.js. The page's side is play/shopcard.js and play/careerplay.js.
//
//   tidyOwn(c)              what a save says about it, put right: { own, use, spent } and today's { rented, crew, driven, lines }
//   buy(co, id)             true when there was the money for it and it wasn't his yet. A truck or trailer he buys is the one he takes
//   rent(co, id)            true when there was the money for today. short(co, price): what is missing, 0 when there is enough
//   pairOf(co, id, how)      an attachment and the machine it goes on: what of the two he hasn't got, and the sum      rentPair, buyPair: both at once
//   terms(id)               on payments: { down, day, days, all, more } in dollars, or null      lend(co, id)   true when he has it on payments now
//   loadOf(co, machine)     feet of fence the crew gets on for one trip      fill(total, feet, room, bulk)   which pieces that is
//   lines: every dollar in and out today, { k, t, m }: k is one of KINDS, t the words, m dollars (in +, out -). The day sheet adds them up
// The company never goes broke. Buying and renting stop at what is there; wages, the shop and a fine can put it under $0, and then he earns it back.
import { wages } from './hire.js';
import { TRUCKS, TRAILERS, RIGS, EXTRAS, COST, PERK, BULK, PAY, POUNDER_WAS } from './prices.js';

export const GOODS = [...TRUCKS, ...TRAILERS, ...RIGS, ...EXTRAS], START = ['old', 'small', 'auger'];
const BY = new Map(GOODS.map((g) => [g.id, g])), { max, min, round, floor } = Math, num = (v, d = 0) => (Number.isFinite(v) ? v : d);
export const goodOf = (id) => BY.get(id) || null;
const isTruck = (id) => TRUCKS.some((t) => t.id === id), isTrailer = (id) => TRAILERS.some((t) => t.id === id);

/** What a line can be: money in by Project (its price), then money out, then the tips on top. bought: what he chose to buy, apart from the day's costs. */
export const KINDS = { in: 'Projects', mat: 'Material', work: 'Bad work', rent: 'Rent', loan: 'Payments', wages: 'Wages', out: 'The crew on its own', shop: 'The shop', load: 'The yard crew', lawn: 'Lawn repair', fines: 'Fines and mishaps', tip: 'Tips', buy: 'Bought' };

/** The new parts of a company, and whatever a save has in them put right. A save from before there was anything to buy: the truck, the trailer and the auger he had. */
export function tidyOwn(c = {}) {
  const own = [...new Set([...START, ...(Array.isArray(c.own) ? c.own : [])])].filter((id) => BY.has(id)), pick = (id, list, d) => (own.includes(id) && list(id) ? id : d), u = c.use && typeof c.use === 'object' ? c.use : {}, s = c.spent && typeof c.spent === 'object' ? c.spent : {};
  return { own, loans: tidyLoans(c.loans, own), use: { truck: pick(u.truck, isTruck, 'old'), trailer: pick(u.trailer, isTrailer, 'small') }, spent: Object.fromEntries(Object.keys(KINDS).filter((k) => k !== 'in').map((k) => [k, max(0, round(num(s[k])))])) };
}
export const newDay = () => ({ rented: [], crew: 0, driven: false, lines: [] });
export function tidyDay(t = {}) { const D = newDay(); return { rented: Array.isArray(t.rented) ? [...new Set(t.rented)].filter((id) => BY.get(id)?.rent > 0) : D.rented, crew: min(9, max(0, num(t.crew) | 0)), driven: t.driven === true, lines: Array.isArray(t.lines) ? t.lines.filter((l) => l && KINDS[l.k] && Number.isFinite(l.m)).map((l) => ({ k: l.k, t: String(l.t || ''), m: round(l.m) })) : D.lines }; }

export const owns = (co, id) => co.own.includes(id);
/** His for today: his own, or rented this morning. */
export const has = (co, id) => owns(co, id) || co.today.rented.includes(id);
/** Not for sale to this company yet: what it takes, { own, built, has }, or null when he can buy it. */
export const locked = (co, id) => { const g = BY.get(id), l = g?.lock; return !l || owns(co, id) || owns(co, l.own) || (co.built || 0) >= l.built ? null : { ...l, has: co.built || 0 }; };
/** What an attachment goes on: one of these machines. The first is the one he is offered. [] : it is no attachment. */
export const bases = (id) => [BY.get(id)?.needs || []].flat();
/** The machine it goes on today: kind when he picked one, else one he has, else the first of them. '' : it is no attachment. */
export const baseOf = (co, id, kind = '', on = has) => { const L = bases(id); return L.includes(kind) ? kind : L.find((k) => on(co, k)) || L[0] || ''; };
/** Has he a machine for it today? */
export const based = (co, id, on = has) => bases(id).some((k) => on(co, k));
/** Of no use without a machine he hasn't got today (the auger for the skid steer): that one, or null. */
export const without = (co, id) => (!bases(id).length || owns(co, id) || based(co, id) ? null : BY.get(bases(id)[0]));
export const short = (co, price) => max(0, price - co.money);
/** Money in or out, in the book. */
export function book(co, k, t, m) { m = round(m); if (!m) return; const L = co.today.lines, was = k !== 'in' && k !== 'buy' && L.find((l) => l.k === k && l.t === t); if (was) was.m += m; else L.push({ k, t, m }); if (k !== 'in') co.spent[k] = max(0, (co.spent[k] || 0) - m); }
const pay = (co, k, t, m) => { co.money -= m; book(co, k, t, -m); };
/** Something that has to be paid, whether or not there is money for it. */
export const cost = pay;

export function buy(co, id) { const g = BY.get(id); if (!g || !(g.price > 0) || owns(co, id) || locked(co, id) || without(co, id) || short(co, g.price)) return false; pay(co, 'buy', g.name, g.price); co.own.push(id); if (isTruck(id)) co.use.truck = id; if (isTrailer(id)) co.use.trailer = id; return true; }
// ── On payments ── co.loans: [{ id, day: dollars on every day sheet, left: how many still to pay, miss: missed in a row }]. It is his from the first day on, and in co.own like everything else.
const tidyLoans = (L, own) => (Array.isArray(L) ? L : []).filter((l, i, a) => l && own.includes(l.id) && terms(l.id) && l.day > 0 && l.left >= 1 && a.findIndex((q) => q?.id === l.id) === i).map((l) => ({ id: l.id, day: round(l.day), left: floor(l.left), miss: min(PAY.miss - 1, max(0, num(l.miss) | 0)) }));
export function terms(id) {
  const g = BY.get(id); if (!g || !(g.price >= PAY.from) || EXTRAS.includes(g)) return null; const o = PAY.own[id] || {}, days = o.days ?? PAY.days, down = round(g.price * PAY.down / 50) * 50, day = Math.ceil((g.price * (1 + (o.more ?? PAY.more)) - down) / days / 5) * 5, all = down + day * days;
  return { down, day, days, all, more: all - g.price, say: o.say || '' };
}
export const loanOf = (co, id) => (co.loans || []).find((l) => l.id === id) || null;
/** As many things on payments as they let him have. */
export const maxed = (co) => (co.loans || []).length >= PAY.most;
export function lend(co, id) { const g = BY.get(id), T = terms(id); if (!T || owns(co, id) || locked(co, id) || without(co, id) || maxed(co) || short(co, T.down)) return false; pay(co, 'buy', `${g.name}, the first payment`, T.down); co.own.push(id); co.loans.push({ id, day: T.day, left: T.days, miss: 0 }); if (isTruck(id)) co.use.truck = id; if (isTrailer(id)) co.use.trailer = id; return true; }
/** What it takes to be rid of the rest today: without what they would still have earned on it. */
export const restOf = (co, id) => { const l = loanOf(co, id), T = terms(id); return l ? round(l.left * l.day * (BY.get(id).price - T.down) / (T.day * T.days) / 10) * 10 : 0; };
export function payOff(co, id) { const m = restOf(co, id); if (!m || short(co, m)) return false; pay(co, 'buy', `${BY.get(id).name}, the rest`, m); co.loans = co.loans.filter((l) => l.id !== id); return true; }
export const feeOf = (l) => max(PAY.feeMin, round(l.day * PAY.fee / 5) * 5);
/** What the payments come to today. */
export const payments = (co) => (co.loans || []).reduce((a, l) => a + l.day, 0);
/** The payments of a day, after the wages and the shop. Not enough money for one: a late fee, and it stays as long as it was. Too many missed in a row: it is gone, and what he paid with it. Gives back the names of what they took. */
function payLoans(co) {
  const took = []; for (const l of [...(co.loans || [])]) {
    const g = BY.get(l.id); if (co.money >= l.day) { pay(co, 'loan', `${g.name}, ${l.left === 1 ? 'the last payment' : 'a payment'}`, l.day); l.miss = 0; if (--l.left < 1) co.loans = co.loans.filter((q) => q !== l); continue; }
    pay(co, 'loan', `${g.name}, payment missed: late fee`, feeOf(l)); if (++l.miss < PAY.miss) continue;
    co.loans = co.loans.filter((q) => q !== l); co.own = co.own.filter((id) => id !== l.id); took.push(g.name); const best = (L) => L.filter((t) => owns(co, t.id)).sort((a, b) => b.load - a.load)[0].id; if (co.use.truck === l.id) co.use.truck = best(TRUCKS); if (co.use.trailer === l.id) co.use.trailer = best(TRAILERS);
  } return took;
}
export function rent(co, id) { const g = BY.get(id); if (!g || !(g.rent > 0) || has(co, id) || without(co, id) || short(co, g.rent)) return false; pay(co, 'rent', g.name, g.rent); co.today.rented.push(id); return true; }
// ── An attachment and its machine ── the post pounder goes on the mini excavator or the skid steer: one press takes both, and each stands on the bill on its own line
/** What of the two he hasn't got: the machine first. how: 'rent' for today, 'buy' for good. kind: the machine he picked for it, else one he has, else the mini excavator. { parts: [{ id, name, m }], sum }: nothing and 0 when he has both. */
export function pairOf(co, id, how = 'rent', kind = '') { const g = BY.get(id), parts = [BY.get(baseOf(co, id, kind, how === 'buy' ? owns : has)), g].filter((q) => q && !(how === 'buy' ? owns : has)(co, q.id)).map((q) => ({ id: q.id, name: q.name, m: how === 'buy' ? q.price : q.rent })); return { parts, sum: parts.reduce((a, q) => a + q.m, 0) }; }
/** In words: "mini excavator $340 + post pounder attachment $90 = $430". cash: dollars as the page writes them. */
export const pairWords = (P, cash) => P.parts.map((q) => `${q.name[0].toLowerCase()}${q.name.slice(1)} ${cash(q.m)}`).join(' + ') + (P.parts.length > 1 ? ` = ${cash(P.sum)}` : '');
const rentAll = (co, P) => { for (const q of P.parts) { pay(co, 'rent', q.name, q.m); co.today.rented.push(q.id); } return P.sum; };
/** Both for today, or neither. */
export function rentPair(co, id) { const P = pairOf(co, id); return P.sum > 0 && !short(co, P.sum) && rentAll(co, P) > 0; }
/** Both for good, or neither. */
export function buyPair(co, id) { const P = pairOf(co, id, 'buy'); return P.sum > 0 && !short(co, P.sum) && !P.parts.some((q) => locked(co, q.id)) && P.parts.every((q) => buy(co, q.id)); }
/** What a Project has to have there (the post pounder and the machine it goes on, kind): a day's rent for each of the two he hasn't got, whether or not there is money for it now. Gives back what it came to, 0 when he has both. */
export const dropOff = (co, id, kind = '') => rentAll(co, pairOf(co, id, 'rent', kind));
/** A save from before the post pounder was an attachment. Bought: he keeps it, and what it costs less now comes back to him, off what he has paid when it is on payments. His or rented today: a mini excavator is along for the rest of that day, for nothing. Changes own and today, gives back the dollars. */
export function wasMachine(own, today) {
  const his = own.own.includes('pounder'); if (!his && !today.rented.includes('pounder')) return 0; if (!own.own.includes('ex') && !today.rented.includes('ex')) today.rented.push('ex'); today.swap = 0; if (!his) return 0;
  const l = own.loans.find((q) => q.id === 'pounder'), T = terms('pounder'), back = max(0, l ? POUNDER_WAS.down - T.down + max(0, T.days - l.left) * (l.day - T.day) : POUNDER_WAS.price - BY.get('pounder').price); if (l) l.day = T.day;
  today.swap = back; if (back) { today.lines.push({ k: 'buy', t: 'Money back on the post pounder', m: back }); own.spent.buy = max(0, own.spent.buy - back); } return back;
}
/** What the first morning after that says to him. '' when there is nothing to say. */
export function swapWords(co, cash) {
  const T = co.today, x = BY.get('ex'); if (T.swap === undefined) return ''; const lent = !owns(co, 'ex') && T.rented.includes('ex') && !T.lines.some((l) => l.k === 'rent' && l.t === x.name);      // lent: nobody paid for it
  return `<b>The post pounder is an attachment now: it goes on a mini excavator or a skid steer.</b> ${T.swap ? `You keep yours, and ${cash(T.swap)} came back to you.` : 'You have yours today, as you paid for it.'}${lent ? ' Today a mini excavator comes with it for nothing.' : ''}${based(co, 'pounder', owns) ? '' : ` From tomorrow on it takes your own, or a rented one for ${cash(x.rent)} a day.`}`;
}
/** Which of his trucks or trailers he takes. */
export function useIt(co, id) { if (!owns(co, id) || (co.out || []).some((o) => o.truck === id)) return false; if (isTruck(id)) co.use.truck = id; else if (isTrailer(id)) co.use.trailer = id; else return false; return true; }
export const inUse = (co, id) => co.use.truck === id || co.use.trailer === id;

// ── The load ──
/** Feet of fence for one trip: the truck, and the trailer with or without a machine on it. */
export const loadOf = (co, machine = false, use = co.use) => BY.get(use.truck).load + BY.get(use.trailer)[machine ? 'both' : 'load'];
/** How many trips this many feet of fence take. */
export const tripsOf = (feet, load) => max(1, Math.ceil(feet / load - BULK.over));
/** How many loads a call takes: the first with a machine on the trailer or not, the rest without one. */
export const loadsFor = (co, J, digs) => { const b = bulkOf(J), one = loadOf(co, digs); return b <= one * (1 + BULK.over) ? 1 : 1 + tripsOf(b - one, loadOf(co, false)); };
export const bulkOf = (J) => (J.spec?.temp ? 0 : J.feet * (J.spec?.farm ? BULK.farm : 1));
const SHARE = { posts: 0.25, concrete: 0.3, gate: 0.03, pipe: 0.21, panel: 0.42, mesh: 0.21 }, ORDER = ['posts', 'concrete', 'gate', 'pipe', 'panel', 'mesh'];
/** What one piece of each kind takes, in feet of fence: together the whole Project's pieces take exactly its feet. */
export function weights(total, feet) { const k = ORDER.filter((q) => total[q] > 0), sum = k.reduce((a, q) => a + SHARE[q], 0); return Object.fromEntries(ORDER.map((q) => [q, k.includes(q) ? feet * SHARE[q] / sum / total[q] : 0])); }
/** What of these pieces goes on in the room there is, in the order the work wants them: posts first, mesh last. Always at least one piece. */
export function fill(want, room, w) { const out = {}; let left = room * (1 + BULK.over), any = false; for (const k of ORDER) { const n = want[k] || 0, fit = w[k] > 0 ? min(n, floor(left / w[k] + 1e-6)) : n; out[k] = fit; left -= fit * w[k]; any ||= fit > 0; } if (!any) { const k = ORDER.find((q) => want[q] > 0); if (k) out[k] = 1; } return out; }
/** How many more of a kind go on with this on it already. The first piece always does. */
export function fits(on, k, n, room, w) { const has = bulk(on, w), c = w[k] > 0 ? min(n, floor((room * (1 + BULK.over) - has) / w[k] + 1e-6)) : n; return max(c, has > 0 ? 0 : min(n, 1)); }
/** What of these goes on top of that, in the order the work wants them. */
export function topOff(on, want, room, w) { const n = { ...on }, out = {}; for (const k of ORDER) { out[k] = fits(n, k, want[k] || 0, room, w); n[k] = (n[k] || 0) + out[k]; } return out; }
/** What it all takes, in feet of fence. */
export const bulk = (n, w) => ORDER.reduce((a, k) => a + (n[k] || 0) * w[k], 0);

// ── The day's costs ── wages: play/hire.js
/** What today will still cost at the end of it: wages for whoever worked beside him, and the shop. */
export const due = (co) => ({ wages: wages(co).sum, shop: COST.shop, loans: payments(co) });
/** The end of the day: wages, the shop and the payments. Gives back what was taken back because the payments stopped. */
export function closeDay(co) { const d = due(co), W = wages(co), n = W.day; for (const m of W.men) pay(co, 'wages', `${m.name}, ${m.h ? `${m.h} ${m.h === 1 ? 'hour' : 'hours'}` : 'a day'}`, m.wage); if (n) pay(co, 'wages', `${n} ${n === 1 ? 'helper' : 'helpers'} for the day, $${COST.wage} each`, n * COST.wage); pay(co, 'shop', 'The shop, a day', d.shop); return payLoans(co); }
/** What fixing the lawn costs for this many feet of ruts. */
export const lawnBill = (feet) => min(COST.rutMost, round(max(0, feet) * COST.rut));
/** The lawn is put right after a Project. Gives back what it cost. */
export function payLawn(co, feet) { const m = lawnBill(feet); if (m) pay(co, 'lawn', 'Lawn repair', m); return m; }
/** How deep the wheels go, 1 = bare lawn (view/marks.js). */
export const rutsLeft = (co) => (owns(co, 'mats') ? PERK.ruts : 1);
/** What the fence work gets from the extras (fence/passes/ties.js, set.js). null: nothing. */
export const perkOf = (co) => ({ ties: owns(co, 'twister') ? PERK.ties : 1, pull: owns(co, 'laser') ? PERK.pull : 1 });
/** What today comes to, for the day sheet. lines by kind; left: what the day made, before anything he bought. */
export function sums(today) { const by = Object.fromEntries(Object.keys(KINDS).map((k) => [k, today.lines.filter((l) => l.k === k)])), t = (L) => L.reduce((a, l) => a + l.m, 0), out = Object.keys(KINDS).filter((k) => !['in', 'tip', 'buy'].includes(k)).reduce((a, k) => a + t(by[k]), 0); return { by, came: t(by.in), out, tips: t(by.tip), bought: t(by.buy), left: t(by.in) + out + t(by.tip) }; }
/** What he could buy tomorrow with this much, dearest first (no truck or trailer that carries less than one he has), and the next thing up that he can't yet. */
export function canAfford(co, tools = []) { const best = (L) => max(...L.filter((g) => owns(co, g.id)).map((g) => g.load)), worse = (g) => [TRUCKS, TRAILERS].some((L) => L.includes(g) && g.load < best(L)), all = [...GOODS.filter((g) => g.price > 0 && !owns(co, g.id) && !locked(co, g.id) && (!g.needs || based(co, g.id, owns)) && !worse(g)), ...tools].sort((a, b) => b.price - a.price); return { yes: all.filter((g) => g.price <= co.money), next: all.filter((g) => g.price > co.money).at(-1) || null }; }

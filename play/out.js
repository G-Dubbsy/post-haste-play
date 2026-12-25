// play/out.js: a crew of his own men on a call without him (Career): who is out, with which truck, and what still has to be put right. No three.js, no page.
//
//   co.out  = [{ at, men: [ids], truck, s, fix }]     out today. s: seconds since they left. fix: 1 when they only go back to put something right. One truck, one crew: as many as there are trucks and men for
//   co.back = [{ at, t, say, d }]                     something was wrong with what a crew built on day d. The day after they can go back, and the star comes back with them
//   tidyOut(v)  tidyBack(v)      what was saved, put right
//   menFree(co)  trucksFree(co, his)     who and what can still go. his: the truck he drives himself today
//   cantSend(co, his)            '' when a crew can go, or what it takes
//   sendOut(co, at, ids, his, fix)       off they go: gas for the truck, and their wages are due today. Gives back the line of co.out, or null
//   callOff(co, o, join)         they stop: called back, or he comes to help them there (join). Their men and the truck are free again. co.today.offs = [{ at, men, s, j, p: how far it was, in % }]
//   guess(J, men, trips)         about how many seconds it takes them, for the card
// What they build and how it ends: play/outsim.js. The page: play/outplay.js. The numbers: OUT in play/prices.js.
import { OUT, TRUCKS } from './prices.js';
import { cost, tripsOf, goodOf } from './spend.js';

const num = (v, d = 0) => (Number.isFinite(v) ? v : d), AT = /^[a-z]\d+$/, { max, round } = Math;
export const tidyOut = (v) => (Array.isArray(v) ? v : []).filter((o) => o && AT.test(o.at) && Array.isArray(o.men) && o.men.length).map((o) => ({ at: o.at, men: o.men.map(String), truck: String(o.truck || ''), s: max(0, num(o.s)), fix: o.fix ? 1 : 0, ...(o.r && typeof o.r === 'object' && o.r.f ? { r: o.r } : null) }));      // r: only over the link, the yard they went back to (co.sites)
export const tidyBack = (v) => (Array.isArray(v) ? v : []).filter((b) => b && AT.test(b.at)).map((b) => ({ at: b.at, t: String(b.t || ''), say: String(b.say || ''), d: num(b.d, 1) }));

export const outAt = (co, at) => (co.out || []).find((o) => o.at === at) || null;
export const isOut = (co, id) => (co.out || []).some((o) => o.men.includes(id));
export const menFree = (co) => (co.crew || []).filter((m) => !isOut(co, m.id));
export const trucksFree = (co, his = co.use.truck) => TRUCKS.filter((t) => t.id !== his && co.own.includes(t.id) && !(co.out || []).some((o) => o.truck === t.id)).sort((a, b) => b.load - a.load);
/** What they still have to go back for today. */
export const backs = (co) => (co.back || []).filter((b) => b.d === co.day - 1 && !outAt(co, b.at));
export function cantSend(co, his, fix = false) {
  const need = fix ? 1 : OUT.men; if ((co.crew || []).length < need) return `It takes ${need} hired men`; if (!TRUCKS.some((t) => t.id !== his && co.own.includes(t.id))) return 'It takes a second truck: they can\'t walk there';
  if (!trucksFree(co, his).length) return 'Every truck is out'; if (menFree(co).length < need) return 'Your men are out already'; return '';
}
export function sendOut(co, at, ids, his, fix = false) {
  if (cantSend(co, his, fix) || outAt(co, at) || (fix ? !backs(co).some((b) => b.at === at) : co.done[at] !== undefined)) return null; const men = menFree(co).filter((m) => ids.includes(m.id)); if (men.length < (fix ? 1 : OUT.men)) return null;
  const truck = trucksFree(co, his)[0], o = { at, men: men.map((m) => m.id), truck: truck.id, s: 0, fix: fix ? 1 : 0 }; if (co.use.truck === truck.id) co.use.truck = his;      // bought today: they have it, he drives on with the one he is in
  (co.out ||= []).push(o); co.today.outs = num(co.today.outs) + 1; cost(co, 'out', `Gas for the ${goodOf(truck.id).name.toLowerCase()}`, OUT.gas); return o;
}
/** The men are paid by the hour then, when nothing else is begun today (play/hire.js wages). With him there it is a day like any other. */
export function callOff(co, o, join = false) { co.out = co.out.filter((q) => q !== o); if (!join) co.today.outs = max(0, num(co.today.outs) - 1); const q = { at: o.at, men: [...o.men], s: o.s, j: join ? 1 : 0 }; (co.today.offs ||= []).push(q); return q; }
export const menOf = (co, o) => o.men.map((id) => co.crew.find((m) => m.id === id)).filter(Boolean);
/** "Clamps and Shim" */
export const namesOf = (L) => L.map((m) => m.name).join(', ').replace(/, ([^,]*)$/, ' and $1');
/** Their truck goes without a trailer: a big fence is more than one load. */
export const tripsFor = (o, J) => (J.spec?.temp ? 1 : tripsOf(J.feet, goodOf(o.truck)?.load || 100));
/** Seconds a foot for one middling man, by kind: dev/out-check.mjs. */
const FOOT = { chain: 6.4, wood: 8, temp: 3.4, tear: 3.2 };
export function guess(J, men, trips) { const v = men.reduce((a, m) => a + 0.72 + 0.5 * m.speed, 0) * (men.length > 2 ? 0.9 : 1); return round(OUT.start + (trips - 1) * OUT.trip + J.feet * (FOOT[J.spec?.temp ? 'temp' : J.spec?.wood || J.spec?.kind === 'wood' ? 'wood' : 'chain'] + (J.old ? FOOT.tear : 0)) / max(0.5, v)); }

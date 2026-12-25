// play/hire.js: the company's own men (Career). He hires them at the shop from a few candidates, and lets them go there. No three.js, no page.
//
//   co.crew = [{ id, name, speed, accuracy, care, wage }]      the company's list, in the order they were hired. speed, accuracy, care: 0 to 1. wage: dollars a day
//   This is the one shape everybody reads. What a hired man does in the yard is somebody else's part: it only ever reads this list.
//
//   seats(co)          how many men he may have at his level        candidates(co)   who stands at the shop these days: the same list for everybody
//   hire(co, id)       letGo(co, id)                                true when it happened
//   wages(co)          what the men who work beside him today cost: { men: [{ name, wage }], day: how many helpers for the day, sum }
//   words(m)           what he is like, in a few words              tidyCrew(v)      what was saved, put right
// The candidates come off the company's own dice: a new lot every few days, and all new ones when it moves to another part of town.
import { stream } from '../gen/rand.js';
import { RANKS, HIRE, COST, OUT } from './prices.js';

const { min, max, round, floor } = Math, part = (v) => (Number.isFinite(v) ? min(1, max(0, v)) : 0.5), r2 = (v) => round(v * 100) / 100;
/** Made up, all of them: what they are called on site. */
const NAMES = ['Clamps', 'Sprocket', 'Shim', 'Rivet', 'Gravel', 'Plumb', 'Thud', 'Buckle', 'Chisel', 'Pebble', 'Noodle', 'Ratchet', 'Mallet', 'Tacks', 'Gusset', 'Wobbles', 'Sawdust', 'Bolts', 'Pickles', 'Dowel', 'Crowbar', 'Grommet', 'Splinter', 'Crumbs', 'Toggle', 'Muffin', 'Trowel', 'Bramble'];

export const wageOf = (m, haggle = 0) => round((HIRE.base + HIRE.skill * (m.speed * 0.4 + m.accuracy * 0.35 + m.care * 0.25) + haggle) / 5) * 5;
export const tidyCrew = (v) => { const ids = new Set(); return (Array.isArray(v) ? v : []).filter((m) => m && typeof m === 'object' && typeof m.id === 'string' && !ids.has(m.id) && ids.add(m.id)).slice(0, RANKS.length).map((m) => { const q = { id: m.id, name: m.name === 'Biscuit' ? 'Crowbar' : String(m.name || 'Shim').slice(0, 24), speed: part(m.speed), accuracy: part(m.accuracy), care: part(m.care) }; return { ...q, wage: Number.isFinite(m.wage) && m.wage > 0 ? round(m.wage) : wageOf(q) }; }); };
/** At the first level he works alone, at each one after that there is room for one more. */
export const seats = (co) => RANKS[min(RANKS.length - 1, max(0, co.top | 0))].crew - 1;
export function candidates(co) {
  const lot = floor(((co.day || 1) - 1) / HIRE.days), key = `${co.moves || 0}.${lot}`, R = stream(co.seed, `hire/${key}`), his = new Map((co.crew || []).map((m) => [m.id, m.name])), names = R.shuffle([...NAMES]), roll = () => part(HIRE.mid + HIRE.up * min(RANKS.length - 1, co.lvl | 0) + (R.next() - 0.5) * HIRE.wide), out = [];
  for (let i = 0; i < HIRE.n; i++) { const id = `${key}.${i}`, m = { speed: r2(roll()), accuracy: r2(roll()), care: r2(roll()) }, wage = wageOf(m, (R.next() - 0.5) * 2 * HIRE.haggle), taken = [...his].some(([k, n]) => k !== id && n === names[i]); if (!his.has(id)) out.push({ id, name: taken ? `${names[i]} the Second` : names[i], ...m, wage }); }
  return out;
}
export function hire(co, id) { const m = candidates(co).find((q) => q.id === id); if (!m || co.crew.length >= seats(co)) return false; co.crew.push(m); return true; }
export function letGo(co, id) { if ((co.out || []).some((o) => o.men.includes(id))) return false; const i = co.crew.findIndex((m) => m.id === id); if (i < 0) return false; co.crew.splice(i, 1); return true; }
/** A day is paid once a Project is begun that day, or a crew is sent out (play/out.js): his own men by name, and the helpers for the day (co.today.crew) who carry for him. */
/** h: only so many hours, for one who was out on his own and called off, on a day when nothing else was begun. */
export function wages(co) { const day = co.today.crew, offs = Array.isArray(co.today.offs) ? co.today.offs : [], gone = (m) => offs.reduce((a, o) => a + (o.men?.includes(m.id) ? o.s : 0), 0), men = day > 0 || co.today.outs > 0 ? (co.crew || []).map((m) => ({ name: m.name, wage: m.wage })) : (co.crew || []).filter((m) => gone(m) > 0).map((m) => { const h = min(13, max(1, round(gone(m) / OUT.day * 26) / 2)); return { name: m.name, wage: round(m.wage * h / 13 / 5) * 5, h }; }); return { men, day, sum: men.reduce((a, m) => a + m.wage, 0) + day * COST.wage }; }
export const words = (m) => { const say = (v, a, b, c) => (v >= 0.7 ? a : v >= 0.4 ? b : c); return `${say(m.speed, 'Quick', 'Steady', 'Slow')}, ${say(m.accuracy, 'spot on', 'close enough', 'eyeballs it')}, ${say(m.care, 'tidy', 'mostly tidy', 'rough on things')}`; };

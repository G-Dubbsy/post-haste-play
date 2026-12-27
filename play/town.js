// play/town.js — V2 "Use the town": one street, several Projects. Which addresses want a fence, what each one wants,
// and the fences already built, which stay up.
//   offers(S, seed, done, memory)  -> [{ at, num, words, feet, seed }]   the addresses left
//   jobSeed(S, seed)               -> the number this address's Project, yard and visitors are rolled from
//   pack(fence) / unpack(text)     the finished fence as text and back
//   fenceUp(S, key, f)             its runs, the customer's shed and the neighbours' fences into the street, before anything reads them
//   showDone({ list, scene, gl, env, dress, cam })   draws them
import { siteOf, fits } from '../gen/street.js';
import { stream } from '../gen/rand.js';
import { sortSolids } from '../gen/solids.js';
import { pickProject, makeProject, dressProject } from '../gen/project.js';
import { agedBy } from '../fence/aged.js';
import { asPlanned } from '../gen/trueup.js';
import { standing } from './loosebox.js';

/** The street's first customer keeps the town's own number, so an old link still opens the same yard. */
export const jobSeed = (S, seed, lot = S.customer) => (lot === S.first ? seed : (seed * 31 + (S.sites.indexOf(lot) + 1) * 1000003) >>> 0);

/** The Project at this address, or null when nothing can be built there. The same on both computers when memory is null. */
export function projectAt(S, seed, lot = S.customer, want = {}, memory = null) {
  if (S.planned) return asPlanned(S, () => projectAt(S, seed, lot, want, memory));      // the street as it was worked out, not as it is drawn
  const T = lot === S.customer ? S : siteOf(S, lot), js = jobSeed(S, seed, lot);
  if (lot.place) { const J = makeProject(T, js, want); return J && memory?.length ? pickProject(T, js, want, memory) : J; }      // the park and the like: one line each (gen/places.js)
  if (lot.field) { const J = makeProject(T, js, want); return J && memory?.length ? pickProject(T, js, want, memory) : J; } if (want.kind === 'farm' || want.shape === 'farm') return null;      // the field takes farm fence and nothing else, nobody else takes farm fence
  if (lot.shop && (want.shape === 'temp' || (!want.shape && js % 6 === 3))) { const J = makeProject(T, js, { ...want, shape: 'temp' }); if (J.shape === 'temp') return J; if (want.shape) return null; }      // temp panels round the shop's own yard, now and then
  if (lot.shop || lot.works) { const ask = want.shape; if (ask && ask !== 'compound' && ask !== 'slidegate') return null;      // Quick Build: a swing gate or a slide gate, by the seed. Career says which (play/career.js callOf)
    const make = (shape) => { const J = makeProject(T, js, { ...(lot.works ? want : null), shape }); return J?.shape === shape && (!lot.works || J.spec.barb) ? J : null; }; return (ask || stream(js, 'slidegate').next() < 0.5 ? make(ask || 'slidegate') : null) || (ask === 'slidegate' ? null : make('compound')); }      // the yard out in the industrial blocks takes a storage yard with barbed wire and nothing else
  if (want.shape === 'compound' || want.shape === 'slidegate') return null;
  if (fits(T)) return pickProject(T, js, want, memory);
  if (want.shape && want.shape !== 'front') return null; const J = makeProject(T, js, { ...want, shape: 'front' }); return J.shape === 'front' ? J : null;
}
export function offers(S, seed, done = [], memory = null) {
  return S.sites.filter((l) => !done.includes(l.key)).map((l) => { const J = projectAt(S, seed, l, {}, memory); return J && { at: l.key, num: l.num, words: J.words, feet: J.feet }; }).filter(Boolean);
}

// phys: the stretch as the physics has it (play/main.js onWall). It points back at itself, so it can't be written down, and it is of no use later
const short = (k, v) => (typeof v === 'function' || k === 'sd' || k === 'phys' ? undefined : typeof v === 'number' ? (Number.isInteger(v) ? v : Math.round(v * 1000) / 1000) : v);
/** up: when it was finished: the day in Career, how many were built before it in Quick Build. */
export const pack = (f, J = null, up = 0) => JSON.stringify({ up, dress: J ? { things: J.things, fences: J.fences } : null, spec: f.spec, posts: f.posts, bays: f.bays, runs: f.runs, sides: f.sides, braces: f.braces, closed: f.closed, house: f.house, points: f.points, gapSegs: f.gapSegs, strays: f.strays, hard: f.hard, done: true }, short);
/** now: the same count today. The nights in between do to it what its grades deserve (fence/aged.js). Without it: as it was built. One from before that was kept: three nights. */
export function unpack(text, now = null) { try { const f = JSON.parse(text); f.under = () => f.posts[0].ground; if (!f.posts?.length) return null; const g = f.runs.find((r) => r.leaf?.slide), t = Math.max(1, ...f.runs.map((r) => r.tiers || 1)); if (g) f.slide = g.id; if (t > 1) f.tall = t;      // these two are not written down: how it has a slide gate, and how many heights
  return now === null ? f : agedBy(f, f.up === undefined ? 3 : now - f.up); } catch { return null; } }

export function fenceUp(S, key, f) {
  const lot = S.sites.find((l) => l.key === key), far = lot?.from?.[0]; let dx = far && Math.abs(f.points[0][0] - lot.u) > Math.abs(far) / 2 ? far : 0;      // saved before the farms moved out of town (gen/areas.js): the fence goes along
  if (lot?.works && lot.house) { const d = lot.u + Math.cos(lot.rot) * (lot.house.x1 + 0.45) - f.points[0][0]; if (Math.abs(d) > 1) dx = d; }      // and saved before some works lots got wider: there the building stands further over. A yard there starts and ends at its wall
  if (dx) { for (const p of f.posts) { p.x += dx; if (p.mx !== undefined) p.mx += dx; if (p.hole) p.hole.x += dx; } for (const h of f.strays || []) h.x += dx; for (const s of f.sides) { s.ax += dx; s.bx += dx; } for (const p of f.points) p[0] += dx; }
  if (lot && f.dress) dressProject(siteOf(S, lot), { things: f.dress.things || [], fences: f.dress.fences || [] });
  for (const r of f.runs) { if (r.gate || r.up) continue; const s = f.sides[r.side], k = r.s0 + r.len / 2; S.solids.push({ x: s.ax + s.ux * k, z: s.az + s.uz * k, hx: r.len / 2, hz: 0.2, rot: -Math.atan2(s.uz, s.ux), top: f.spec.height * (r.tiers || 1), tag: 'fence' }); }
  (S.later ||= []).push(...standing(f));      // its gates, once the town is worked out (gen/trueup.js)
  sortSolids(S);
}

/** What is saved about this town: { seed, done: { key: fence text }, money }. Two players: the shell remembers, for this game. One: the browser does. */
export function townBook(seed, shell = null) {
  const key = 'ph3d.town', blank = { seed, done: {}, money: 0 }, read = () => { if (shell) return shell.town; try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
  const was = read(), B = was?.seed === seed && was.done ? was : blank;
  B.save = (at, f, money, J = null) => { if (B.done[at] !== undefined) return; B.done[at] = pack(f, J, Object.keys(B.done).length); B.money += Math.round(money); if (shell) shell.town = B; else try { localStorage.setItem(key, JSON.stringify(B)); } catch { /* full or blocked: the fence is only gone next time */ } };
  return B;
}
/** The town he was last building in, if any of it is left. */
export const lastTown = () => { try { const t = JSON.parse(localStorage.getItem('ph3d.town') || 'null'); return t && Number.isInteger(t.seed) && !t.over ? t : null; } catch { return null; } };
export const closeTown = () => { try { const t = JSON.parse(localStorage.getItem('ph3d.town') || 'null'); if (t) localStorage.setItem('ph3d.town', JSON.stringify({ ...t, over: true })); } catch { /* nothing to close */ } };

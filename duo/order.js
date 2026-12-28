// duo/order.js — what has to come before what, in plain words, and how much of everything is left. No three.js.
//
// You build whichever part of the fence you like, in any order. Only the fence itself has rules, and only for the stretch they are about:
//   the old fence out of a side     before new work on that side. A hole only waits for what stands right where it goes (fence/old.js inWay), and its post goes in as soon as it is dug
//   a hole                          before its post
//   its end and corner posts set and every line post dug (or driven)     before its top rail   (a stretch runs from one end, corner or gate post to the next)
//   every post of a stretch set     before its mesh, stringers, panels, wire or gate: they are fastened to the posts
//   the rail                        before the mesh, the mesh before the ties, the ties before the hog rings, the rings before the barbed wire
//   the stringers of a bay          before its boards, every board on a side before its post tops
//   posts                           in any order, every kind, by anybody (his answer, 2026-12-23: let people make mistakes). Line posts driven before the ends stand have no string to go by: they wander more
//   the machine with the pounder    one player at a time (duo/drivework.js)
//   temp fence                      bases, then panels, then clamps and sandbags, then the gate
//   farm fence                      a brace once its two posts stand, the wire once every post of the stretch stands, then staples and clips, then the hot wire where the Project has one
//   the plug                        once some hot wire is up. While it is in, nobody works on the fence (digging and machines go on): unplug it first
// Going back: where the new fence shuts the machine out of holes that are left, one finished stretch may come down again (fence/passes/down.js). Its work is then simply open again, here and on the board.
// duo/work.js asks the fence whether a piece is ready (ready). This says why not (why), and counts (part, board).
import { cureWait } from '../fence/cure.js';
import { tallWait, BY_HAND, FROM_LIFT } from '../fence/tall.js';
import { isTall } from '../fence/model.js';
import { bayFull } from '../fence/passes/board.js';
import { rowsAt } from '../fence/wood.js';
import { bracesOf, openBrace, shocks } from '../fence/farm.js';
import { clampJoints, bagJoints } from '../fence/temp.js';
import { sideClear, inWay, IN_WAY_SAY } from '../fence/old.js';
import { tiesOn } from '../fence/passes/strip.js';
import { RING_GAP } from '../fence/passes/rings.js';
import { byMachine } from '../fence/driven.js';
import { beatOn } from '../fence/now/grammar.js'; import { vary } from '../play/groove.js';
import { KINDS as SLIDE_KIND, isSlide, slideWhy, slidePart } from '../fence/slide.js';

const { max, min } = Math, clamp = (v) => max(0, min(1, v || 0));
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], num = (n) => NUM[n] || String(n);
/** The short names over the columns of the what-is-left board (play/left.js). The scrap has a line of its own. */
export const COL = { down: 'Dig', snip: 'Old', roll: 'Old', unrail: 'Old', pull: 'Old', dig: 'Dig', set: 'Set', drive: 'Drive', drivem: 'Drive', plate: 'Bolt', rail: 'Rail', mesh: 'Mesh', ties: 'Ties', rings: 'Rings', barb: 'Barb', stringer: '2x4s', board: 'Boards', tops: 'Tops', panel: 'Panels', gate: 'Gate', sroll: 'Rollers', shang: 'Frame', scatch: 'Catches', smesh: 'Gate mesh', base: 'Bases', tpanel: 'Panels', clamp: 'Clamps', bag: 'Bags', tgate: 'Gate', fset: 'Set', fbrace: 'Brace', fwire: 'Wire', fclip: 'Clips', fhot: 'Hot', fplug: 'Plug', funplug: 'Plug' };

/** The one lock on the order (his answer, 2026-12-23): no top rail till the end and corner posts are set and every line post is dug, or driven. What is missing, in one line, or ''. */
export function railWait(f, r) {
  const a = r.posts.map((i) => f.posts[i]), ends = a.filter((p) => p.terminal && p.state !== 'set').length, line = a.filter((p) => !p.terminal), dig = line.filter((p) => !p.driven && !p.plate && p.state !== 'hole' && p.state !== 'post' && p.state !== 'set').length, drive = line.filter((p) => (p.driven || p.plate) && p.state !== 'set').length, L = [];
  if (ends) L.push(`set ${num(ends)} end or corner post${ends > 1 ? 's' : ''}`); if (dig) L.push(`dig ${num(dig)} line post hole${dig > 1 ? 's' : ''}`); if (drive) L.push(`drive ${num(drive)} line post${drive > 1 ? 's' : ''}`);
  return L.length ? `No top rail here yet: ${L.join(' and ')} first` : '';
}

const walked = (q) => beatOn && vary.on && !q.run?.up;      // the jobs he walks have new names (fence/vary.js NOW_NAMES), but not from the lift and not in the older games (?beat=0, ?vary=0)
/** What is missing before this piece may start: one plain sentence. '' when nothing is. at: where you stand, for what is only about the spot you are at. */
export function why(f, q, at = null) {
  const r = q.run, sd = q.side; if (f.live && shocks(q.kind)) return 'The hot wire is live. Unplug it first';
  if (q.tear) return q.kind === 'roll' ? 'Snip the old ties first' : q.kind === 'unrail' ? 'Roll up the old mesh first' : q.kind === 'pull' ? 'Take the old mesh and rail off this side first' : '';
  if (f.old && !sideClear(f.old, sd.i)) {
    const m = q.kind === 'dig' ? sd.posts.map((i) => f.posts[i]).filter((p) => p.state === 'mark').map((p) => ({ w: inWay(f.old, p.mx, p.mz), d: at ? Math.hypot(p.mx - at.x, p.mz - at.z) : 0 })).filter((o) => o.w).sort((a, b) => a.d - b.d)[0] : null;
    if (m) return IN_WAY_SAY[m.w]; if (q.kind !== 'set') return 'Take the old fence out of this side first';
  }
  if (r && isSlide(r)) return slideWhy(f, r, q.kind);
  { const c = r && cureWait(f, r, q.kind); if (c) return c; }      // a Project of several days
  if (r && f.tall) { const w = r.posts.every((i) => f.posts[i].state === 'set') && tallWait(f, r); if (w) return w; if (r.up && r.posts.every((i) => f.posts[i].state === 'set') && (q.kind === 'rail' ? true : q.kind === 'mesh' ? r.rail.fin : q.kind === 'ties' ? r.mesh.state === 'tight' : r.tied)) return FROM_LIFT; }      // a tall fence: fence/tall.js
  /** So many of these posts are not standing yet. */
  const stand = (ids) => {
    const a = ids.map((i) => f.posts[i]).filter((p) => p.state !== 'set'), n = a.length, gate = q.kind === 'gate' || q.kind === 'tgate', what = f.spec.temp ? 'base' : gate ? 'gate post' : a.every((p) => p.driven) ? (a.some((p) => p.terminal) ? 'post' : 'line post') : 'post'; if (!n) return '';
    const which = `${n === ids.length || gate ? '' : 'last '}${n > 1 || n < ids.length ? `${num(n)} ` : ''}${what}${n > 1 ? 's' : ''}`.replace('last one ', 'last '), dig = a.filter((p) => p.state === 'mark' && !p.driven).length;
    if (f.spec.temp) return `Put the ${which} down first`; if (a.every((p) => p.driven)) return `Drive the ${which} first`; return dig === n ? `Dig and set the ${which} first` : `Set the ${which} first`;
  };
  switch (q.kind) {
    case 'dig': return sd.posts.some((i) => isTall(f.posts[i]) && f.posts[i].state === 'mark') ? BY_HAND : 'Dig the holes here first'; case 'set': case 'fset': return 'Dig the holes here first';
    case 'plate': case 'base': return ''; case 'drive': case 'drivem': return ''; case 'rail': return railWait(f, r);
    case 'mesh': return stand(r.posts) || (walked(q) ? 'Put up the rail here first' : 'Hang the top rail here first'); case 'ties': return 'Roll out and pull the mesh here first'; case 'rings': return 'Tie the mesh here first'; case 'barb': return walked(q) ? 'Ring the bottom wire here first' : 'Hog ring the bottom wire here first';
    case 'board': return stand(r.posts) || 'Put the stringers up here first'; case 'tops': return 'Nail the boards on this side first';
    case 'clamp': case 'bag': return 'Stand the panels up here first'; case 'tgate': return stand(r.posts) || 'Stand the panels on both sides of the opening first';
    case 'fplug': return 'Run some hot wire first, then plug it in'; case 'fhot': return 'Staple and clip the wire here first'; case 'fclip': return 'Stretch the wire here first'; case 'fbrace': return 'Stand the end post and the one next to it first';
    default: return stand(r ? r.posts : sd.posts);
  }
}

/** How far along a piece is: 0 not begun, 1 finished. null: there is none of it on this side. */
export function part(f, q, done) {
  const r = q.run, sd = q.side, ps = [...new Set(sd.posts)].map((i) => f.posts[i]), of = (a, ok) => (a.length ? a.filter(ok).length / a.length : null), bays = r ? r.bays.slice(q.from ?? 0, q.to ?? r.bays.length).map((i) => (q.tear ? f.old : f).bays[i]) : [];
  if (q.tear) { if (done(q)) return 1; const O = f.old; switch (q.kind) { case 'snip': return clamp(1 - tiesOn(O, r).length / max(1, r.bays.length * 4)) * 0.9; case 'roll': return r.mesh.state === 'rolling' ? clamp(1 - r.mesh.rolled / r.len) : 0; case 'unrail': return of(r.rail.sticks, (s) => !s.home) ?? 0; case 'pull': return of(sd.posts.map((i) => O.posts[i]), (p) => p.state === 'out'); default: return of(O.scrap, (p) => p.st === 'on') ?? 0; } }
  if (SLIDE_KIND.has(q.kind)) return done(q) ? 1 : slidePart(f, r, q.kind) * 0.99;
  const dug = ps.filter((p) => !p.driven && !p.plate); let v = 0;
  switch (q.kind) {
    case 'fplug': v = f.live ? 1 : 0; break; case 'dig': v = of(dug, (p) => p.state !== 'mark'); break; case 'set': case 'fset': v = of(dug, (p) => p.state === 'set'); break;
    case 'drive': case 'drivem': v = of(ps.filter((p) => p.driven && byMachine(f, p) === (q.kind === 'drivem')), (p) => p.state === 'set'); break; case 'plate': v = of(ps.filter((p) => p.plate), (p) => p.state === 'set'); break; case 'base': v = of(ps, (p) => p.state === 'set'); break;
    case 'rail': v = r.rail.to / r.len; break; case 'mesh': case 'fwire': v = r.mesh.state === 'tight' ? 1 : r.mesh.state === 'none' ? 0 : 0.1 + 0.8 * clamp(r.mesh.rolled / r.len); break;
    case 'ties': v = clamp((r.tieQ?.length || 0) * 2 / r.len); break; case 'rings': v = clamp((r.ringQ?.length || 0) * RING_GAP / r.len); break; case 'barb': v = r.barb.q.length / (r.posts.length * 3); break;
    case 'stringer': { const n = rowsAt(f.spec).length; v = bays.reduce((a, b) => a + min(n, b.ws?.length || 0), 0) / (n * bays.length); break; } case 'board': v = bays.reduce((a, b) => a + (bayFull(b) ? 1 : clamp((b.wb || []).filter((x, i) => i % 3 === 0 && x !== 99).length / max(1, (b.wb || []).length / 3)) * 0.9), 0) / bays.length; break; case 'tops': v = of(ps, (p) => p.wcut); break;
    case 'panel': v = of(bays, (b) => b.pan === 3 && b.pbr === 4); break; case 'tpanel': v = of(bays, (b) => b.pan === 1); break; case 'clamp': { const a = clampJoints(f, sd), all = a.length ? a : clampJoints(f, sd, true); v = of(all, (p) => p.cl === 1); break; } case 'bag': v = of(bagJoints(f, sd), (p) => p.bag === 1 || p.br === 1); break;
    case 'fbrace': v = of(bracesOf(f, sd), (b) => !openBrace(b)); break; case 'fclip': v = of(r.posts.map((i) => f.posts[i]), (p) => p.fast >= 3); break; case 'fhot': v = of(r.posts.map((i) => f.posts[i]), (p) => p.ins) * 0.9 + (r.hot ? 0.05 : 0); break;
    default: v = r?.leaf ? (r.leaf.state === 'none' ? 0 : 0.5) : 0;
  }
  return v === null ? null : done(q) ? 1 : clamp(v) * 0.99;
}

/** Every side and every kind of work on it: { cols, rows: [{ i, cells: { Dig: { v, s } }, v }], scrap, v }. s: 'done' | 'now' (can be done) | 'his' (somebody else is at it) | 'wait'. at(q): the numbers of the other players at that piece, a list, however many of them there are; a cell keeps them in who. */
export function board(f, tasks, { done, ready, at }) {
  const cols = [], rows = f.sides.map((s) => ({ i: s.i, cells: {}, v: 0 })); let sum = 0, all = 0, scrap = null;
  for (const q of tasks) {
    const v = part(f, q, done); if (v === null) continue; if (q.kind === 'scrap') { scrap = f.old.scrap.filter((p) => p.st !== 'on').length; continue; }
    const c = COL[q.kind] || q.kind, C = rows[q.side.i].cells[c] ||= { v: 0, n: 0, s: '' }; if (!cols.includes(c)) cols.push(c); C.v += v; C.n++; sum += v; all++;
    if (v < 1) { const w = at(q), s = w.length ? 'his' : ready(q) ? 'now' : 'wait', k = ['', 'wait', 'now', 'his']; if (k.indexOf(s) > k.indexOf(C.s)) C.s = s; for (const i of w) (C.who ||= []).push(i); }
  }
  for (const R of rows) { const a = Object.values(R.cells); for (const C of a) { C.v = C.v / C.n; if (!C.s) C.s = 'done'; } R.v = a.length ? a.reduce((x, C) => x + C.v, 0) / a.length : 1; }
  const RANK = ['Old', 'Dig', 'Bases', 'Set', 'Drive', 'Bolt', 'Rail', 'Mesh', 'Ties', 'Rings', 'Barb', '2x4s', 'Boards', 'Tops', 'Panels', 'Clamps', 'Bags', 'Brace', 'Wire', 'Clips', 'Hot', 'Rollers', 'Frame', 'Catches', 'Gate mesh', 'Gate', 'Plug']; cols.sort((a, b) => RANK.indexOf(a) - RANK.indexOf(b)); return { cols, rows, scrap: scrap || 0, v: all ? sum / all : 0 };
}

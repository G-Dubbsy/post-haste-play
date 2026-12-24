// fence/temphands.js — temp fence: what is in your hands decides the job. No three.js.
//
// There is no "start the work" on temp fence. You take something off the truck (or out of the orange box, or off the grass) and
// walk to the fence with it: every spot that could take it is open to you, on any side, in any order. A spot is one base, one
// panel, one clamp, one bag, one brace, one end of the gate:
//   { key, id, kind, k, side, run?, post?, bay?, step?, mx, mz (the mark), x, z (where you stand), r (how near is there), say }
//   openFor(f, k)   the spots for a kind of material (play/spots.js KINDS: posts = bases, concrete = sandbags, pipe = braces, mesh = clamps)
//   openBare(f)     the spots for empty hands: a panel the wind blew over, a gate that hangs but isn't finished
//   nextKind(f, ok) what to fetch next: the first kind that has a spot open. ok(k, spots): is there any, and does anybody else have it
import { TEMP, panelsAt, bagJoints, braced } from './temp.js';

const { hypot } = Math;
/** In the order a crew does it. */
export const FIRST = ['posts', 'panel', 'mesh', 'concrete', 'pipe', 'gate'];
/** The words over the spot, and the line that says where it goes. */
export const PUT = { posts: ['Base here', 'to the paint'], panel: ['Panel here', 'to a pair of bases'], mesh: ['Clamp here', 'to a joint'], concrete: ['Bag here', 'to a base'], pipe: ['Brace here', 'to the corner'], gate: ['Gate here', 'to the opening'] };
/** What has to be up before there is anywhere to put it. */
export const WAITS = { panel: 'Two bases first, side by side', mesh: 'Two panels first, side by side', concrete: 'Stand a panel up first', pipe: 'Stand a panel at the corner first', gate: 'Stand the panels on both sides of the opening first' };

/** Pointing (?point=1): what Space does there, and with empty hands what goes there. */
export const DO = { base: 'Drop the base on the line', tpanel: 'Hold to stand the panel up here', fell: 'Hold to stand it up again', clamp: 'Clamp this joint', again: 'Tighten this loose clamp', bag: 'Hold to put a sandbag on', brace: 'Brace this corner', hang: 'Hang the gate here', hinge: 'Bolt the hinges', wheel: 'Hold to lift this end onto its wheel', chain: 'Chain it and lock it' };
export const NEEDS = { posts: 'A base goes here', panel: 'A panel goes here', mesh: 'A clamp goes here', concrete: 'A sandbag goes here', pipe: 'A brace goes here', gate: 'The gate goes here' };
/** Something in his arms, and this one takes both hands. */
export const BUSY = { tpanel: 'Put that down first, then stand this one up', tgate: 'Put that down first, then finish the gate' };

const inside = (sd, x, z, d) => [x + sd.nx * d, z + sd.nz * d];
/** Where you stand to work on a joint: a little inside the line. want(side): the side that still has this to do goes first (a corner is on two). */
const sideOf = (f, p, want) => { const a = f.sides.filter((s) => s.posts.includes(p.id)); return a.find(want) || a[0]; };
function joint(f, p, kind, k, d, r, want, more) { const side = sideOf(f, p, want), mx = p.state === 'set' ? p.x : p.mx, mz = p.state === 'set' ? p.z : p.mz, [x, z] = inside(side, mx, mz, d); return { key: `${kind}${k}${p.id}`, id: p.id, kind, k, side, post: p, mx, mz, x, z, r, say: PUT[k][0], ...more }; }
function bay(f, run, j, k, say) { const side = f.sides[run.side], b = f.bays[run.bays[j]], a = f.posts[run.posts[j]], c = f.posts[run.posts[j + 1]], mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2, [x, z] = inside(side, mx, mz, 2.2); return { key: `tpanel${b.i}`, id: 1000 + b.i, kind: 'tpanel', k, side, run, bay: { b, j }, mx, mz, x, z, r: 4.6, say }; }
function gateEnd(f, run, step, k, say) {
  const side = f.sides[run.side], hang = step === 'hang' || step === 'hinge', p = f.posts[hang ? run.posts[0] : run.posts.at(-1)], e = hang ? 1 : -1, [x, z] = inside(side, p.x + side.ux * e * 1.2, p.z + side.uz * e * 1.2, 1.8);
  return { key: `tgate${run.id}${step}`, id: 2000 + run.id, kind: 'tgate', k, side, run, step, mx: p.x + side.ux * e * 0.8, mz: p.z + side.uz * e * 0.8, x, z, r: 4.4, say };
}
const up = (f, p) => panelsAt(f, p), standing = (f, p) => up(f, p).some((b) => b.pan === 1), all = (f, p) => up(f, p).every((b) => b.pan === 1);
/** Bases are down at both ends of this bay. */
const based = (f, run, j) => f.posts[run.posts[j]].state === 'set' && f.posts[run.posts[j + 1]].state === 'set';
const owns = (f, p) => (s) => bagJoints(f, s).includes(p);

export function openFor(f, k) {
  const out = [];
  switch (k) {
    case 'posts': for (const p of f.posts) if (p.state === 'spot') out.push(joint(f, p, 'base', k, 1.8, 3.8, () => true)); break;
    case 'panel': for (const r of f.runs) if (!r.gate) r.bays.forEach((id, j) => { const b = f.bays[id]; if (b.pan !== 1 && !b.fell && based(f, r, j)) out.push(bay(f, r, j, k, PUT.panel[0])); }); break;
    case 'mesh': for (const p of f.posts) if (p.state === 'set' && p.cl !== 1 && up(f, p).length > 1 && all(f, p)) out.push(joint(f, p, 'clamp', k, 1.5, 3.8, () => true)); break;
    case 'concrete': case 'pipe': for (const p of f.posts) if (p.state === 'set' && p.bag !== 1 && p.br !== 1 && braced(p) === (k === 'pipe') && standing(f, p)) out.push(joint(f, p, 'bag', k, k === 'pipe' ? 2.6 : 1.6, k === 'pipe' ? 4.4 : 3.8, owns(f, p))); break;
    case 'gate': for (const r of f.runs) if (r.gate && r.leaf.state !== 'hung' && r.leaf.state !== 'shut' && based(f, r, 0) && all(f, f.posts[r.posts[0]]) && all(f, f.posts[r.posts.at(-1)])) out.push(gateEnd(f, r, 'hang', k, PUT.gate[0])); break;
    default:
  }
  return out;
}
export function openBare(f) {
  const out = []; for (const p of f.posts) if (p.cl === 1 && (p.clq ?? 1) < TEMP.LOOSE && p.state === 'set' && all(f, p)) out.push(joint(f, p, 'clamp', 'mesh', 1.5, 3.8, () => true, { say: 'Loose clamp', again: true }));      // a clamp that went on badly: tighten it again if you like
  for (const r of f.runs) {
    if (!r.gate) { r.bays.forEach((id, j) => { if (f.bays[id].fell && f.bays[id].pan !== 1 && based(f, r, j)) out.push(bay(f, r, j, null, 'Blown over')); }); continue; }
    const L = r.leaf; if (L.state !== 'hung') continue; const tg = L.tg || 0; out.push(tg < 1 ? gateEnd(f, r, 'hinge', null, 'Hinges') : tg < 2 ? gateEnd(f, r, 'wheel', null, 'Set the wheel') : gateEnd(f, r, 'chain', null, 'Chain and lock'));
  }
  return out;
}
/** One pair of hands doing it all in a fixed order (fence/build.js, for the checks): bases, panels and their clamps, bags and braces, the gate. mk(ctx, spot): the pass. */
export function tempOrder(f, sd, mk) {
  const at = (k, is) => (c) => { const S = (k ? openFor(f, k) : openBare(f)).find(is); return S ? mk(c, S) : { done: true }; }, ps = sd.posts.map((i) => f.posts[i]), rs = sd.runs.map((i) => f.runs[i]), clamps = () => ps.map((p) => at('mesh', (S) => S.post === p));
  return [...ps.map((p) => at('posts', (S) => S.post === p)), ...rs.filter((r) => !r.gate).flatMap((r) => [...r.bays.map((id) => at('panel', (S) => S.bay.b === f.bays[id])), ...clamps()]), ...ps.map((p) => at(braced(p) ? 'pipe' : 'concrete', (S) => S.post === p)),
    ...rs.filter((r) => r.gate).flatMap((r) => [at('gate', (S) => S.run === r), ...gateAgain(f, r, mk)])];
}
/** The gate that hangs: its free end. */
export const gateAgain = (f, r, mk) => [(c) => { const S = openBare(f).find((q) => q.run === r); return S ? mk(c, S) : { done: true }; }];
/** The panels of this run that the wind blew over, and what they were held with. */
export const fallen = (f, r, mk) => { const at = (k, is) => (c) => { const S = (k ? openFor(f, k) : openBare(f)).find(is); return S ? mk(c, S) : { done: true }; }, ps = r.posts.map((i) => f.posts[i]); return [...r.bays.map((id) => at(null, (q) => q.bay?.b === f.bays[id])), ...ps.map((p) => at('mesh', (q) => q.post === p)), ...ps.map((p) => at(braced(p) ? 'pipe' : 'concrete', (q) => q.post === p))]; };
/** Does the fence still want any of these, now or later. */
export function needed(f, k) {
  if (k === 'posts') return f.posts.some((p) => p.state === 'spot'); if (k === 'panel') return f.bays.some((b) => !b.gate && b.pan !== 1 && !b.fell); if (k === 'mesh') return f.posts.some((p) => panelsAt(f, p).length > 1 && p.cl !== 1);
  if (k === 'gate') return f.runs.some((r) => r.gate && r.leaf.state !== 'shut' && r.leaf.state !== 'hung'); return f.posts.some((p) => braced(p) === (k === 'pipe') && p.bag !== 1 && p.br !== 1);
}
export const far = (S, st) => hypot(S.mx - st.x, S.mz - st.z);
export const nearest = (list, st) => list.reduce((b, S) => (!b || far(S, st) < far(b, st) ? S : b), null);
export function nextKind(f, ok = () => true) { for (const k of FIRST) { const a = openFor(f, k); if (a.length && ok(k, a)) return k; } return null; }

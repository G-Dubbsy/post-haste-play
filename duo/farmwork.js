// duo/farmwork.js: farm fence for two people. The list of work for one side, when a piece is done or may start, where it starts, the pass for
// it, and the second pair of hands: stand with your friend while a post goes up, the wire is rolled out or stood up, or the come-along
// is on, and it goes quicker and easier. duo/work.js asks this file when the fence is farm fence. No three.js.
import { FARM_MAKERS as FM } from '../fence/passes/farm.js';
import { byMachine } from '../fence/driven.js';
import { FARM_KIND, FARM_WORDS, FARM_THE, FARM_DOING, farmDone, farmReady, dugOnes, bracesOf, openBrace, plugAt } from '../fence/farm.js';

const { hypot, min, max, round } = Math, HANDS = 5, CALL = 34;
export { FARM_KIND, FARM_WORDS, FARM_THE, FARM_DOING };

/** The farm work of one side, in the order a crew does it. */
export function farmTasks(f, sd, add) { const rs = sd.runs.map((i) => f.runs[i]); add('dig'); add('fset'); for (const k of ['drive', 'drivem']) if (sd.posts.some((i) => f.posts[i].driven && byMachine(f, f.posts[i]) === (k === 'drivem'))) add(k); add('fbrace'); for (const r of rs) if (!r.gate) add('fwire', r); for (const r of rs) if (!r.gate) add('fclip', r); if (f.spec.hot) for (const r of rs) if (!r.gate) add('fhot', r); for (const r of rs) if (r.gate) add('gate', r); }
/** The plug of the hot wire (fence/farm.js plugAt): the last piece on the list, and pulling it out again, which is only ever offered while it is in. */
export function plugTasks(f, n) { if (!f.spec.hot) return null; const mk = (kind) => ({ id: `${kind}0`, kind, run: null, n, get side() { return f.sides[plugAt(f)?.side ?? 0]; } }); return { plug: mk('fplug'), pull: mk('funplug') }; }
export const isPlug = (q) => q.kind === 'fplug' || q.kind === 'funplug';
/** Where a zap comes from for somebody at (x, z): the nearest bit of the fence line. */
export function lineAt(f, x, z) { let b = null; for (const r of f.runs) { const s = f.sides[r.side], k = max(r.s0, min(r.s0 + r.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)), px = s.ax + s.ux * k, pz = s.az + s.uz * k, d = hypot(x - px, z - pz); if (!b || d < b.d) b = { d, x: px, z: pz, nx: s.nx, nz: s.nz }; } return b; }
export const fDone = (f, q) => farmDone(f, q);
export const fReady = (f, q) => farmReady(f, q);
const nearest = (list, st, at) => { let b = null, bd = 1e9; for (const o of list) { const [x, z] = at(o), d = hypot(x - st.x, z - st.z); if (d < bd) { bd = d; b = o; } } return b; };
/** Where a piece of work starts for somebody standing at st. */
export function farmSpot(f, q, rev, st) {
  if (q.kind === 'fplug' || q.kind === 'funplug') { const p = plugAt(f); return [p.x + p.nx * 1.7, p.z + p.nz * 1.7]; } const sd = q.side, r = q.run, at = (s) => [sd.ax + sd.ux * s, sd.az + sd.uz * s];
  if (q.kind === 'fset') { const p = nearest(dugOnes(f, sd).filter((k) => k.state === 'hole' || k.state === 'post'), st, (k) => [k.x, k.z]); return p ? [p.x, p.z] : at(2); }
  if (q.kind === 'fbrace') { const mid = (b) => [(f.posts[b.a].x + f.posts[b.b].x) / 2, (f.posts[b.a].z + f.posts[b.b].z) / 2], b = nearest(bracesOf(f, sd).filter((k) => openBrace(k) && f.posts[k.a].state === 'set' && f.posts[k.b].state === 'set'), st, mid); return b ? mid(b) : at(4); }
  let d = 0; if (q.kind === 'fhot') { const ps = r.posts.map((i) => f.posts[i]); if (rev) ps.reverse(); const j = ps.findIndex((p) => !p.ins); d = j < 0 ? r.len : rev ? r.len - r.at[r.at.length - 1 - j] : r.at[j]; } else if (q.kind === 'fwire') { const M = r.mesh; d = M.state === 'none' ? 0 : M.state === 'rolling' ? min(r.len, (M.rolled || 0) + (M.off || 0)) : r.len; } else { const ps = r.posts.map((i) => f.posts[i]); if (rev) ps.reverse(); const j = ps.findIndex((p) => !(p.fast >= 3)); d = j < 0 ? 0 : rev ? r.len - r.at[r.at.length - 1 - j] : r.at[j]; }
  return at(r.s0 + (rev ? r.len - d : d));
}
/** Which end to start from, when that is already settled: the wire carries on from where it was tied. null: the nearer end. */
export const farmRev = (f, q) => (q.kind === 'fwire' ? (q.run.mesh.state === 'none' ? null : q.run.mesh.from === 1) : q.kind === 'fclip' || q.kind === 'fhot' ? null : false);
export const farmBegin = (ctx, q, rev) => (q.run ? FM[q.kind](ctx, q.run, rev) : FM[q.kind](ctx, q.side));
/** Has anything moved on this piece: so a friend who is busy at it keeps it. */
export function farmMoved(f, q, pal) {
  if (q.kind === 'fplug' || q.kind === 'funplug') return `${f.live || 0}`;
  if (q.kind === 'fset') return q.side.posts.map((i) => f.posts[i]).map((p) => `${p.state[0]}${round((p.fill || 0) * 20)}${p.lay || 0}${round((p.tip || 0) * 8)}`).join() + (pal.ph || '');
  if (q.kind === 'fbrace') return bracesOf(f, q.side).map((b) => `${b.state[0]}${round(b.lift * 8)}${b.sp}${round(b.tw * 12)}`).join();
  if (q.kind === 'fwire') { const M = q.run.mesh; return `${M.state}${round((M.rolled || 0) * 2)},${round((M.off || 0))},${round((M.up || 0) * 6)},${round((M.lift || 0) * 8)},${round((M.T || 0) * 12)}${pal.ph || ''}${(f.braces || []).map((b) => round(b.tw * 12)).join('')}`; }
  if (q.kind === 'fhot') return q.run.posts.map((i) => f.posts[i].ins || 0).join('') + (q.run.hot || 0) + (pal.ph || '');
  return q.run.posts.map((i) => round((f.posts[i].fast || 0) * 2)).join('');
}

// ── the second pair of hands ──
const HELP = { fset: /^(tip|fill|tamp)$/, fbrace: /^(lift|spike|wrap|twist)$/, fwire: /^(roll|fetch|up|rig|pull|mend)$/ };
/** Is what he is at something two do better? */
export const helps = (c, ph) => { const k = Object.keys(HELP).find((n) => (c || '').startsWith(n)); return !!k && HELP[k].test(ph || ''); };
/** For the one at work (P: your pass, L: everybody else): 1 while a friend stands at you with nothing of their own on, and two hands help this. */
export const farmHelp = (L, st, P) => (L.some((pal) => pal.on && !pal.w && P && HELP[P.kind] && HELP[P.kind].test(P.phase || '') && hypot(pal.x - st.x, pal.z - st.z) < (P.kind === 'fwire' ? HANDS + 2 : HANDS)) ? 1 : 0);
/** The line that says so. close: you are already at it, so it comes before a start prompt at your feet. */
export function farmTell(pal, st, N) {
  if (!pal.on || !pal.w || !helps(pal.c, pal.ph)) return null; const d = hypot(pal.x - st.x, pal.z - st.z); if (d > CALL) return null; const c = pal.c, at = [pal.x, 6.5, pal.z], wire = c.startsWith('fwire');
  const now = c.startsWith('fset') ? `You are holding the post plumb for ${N}. Stay close` : c.startsWith('fbrace') ? `You are holding the brace for ${N}. Stay close` : pal.ph === 'roll' ? `You are pushing the roll with ${N}. Keep up` : pal.ph === 'pull' || pal.ph === 'rig' ? `You are stretching the wire with ${N}. Stay close` : `You are helping ${N} with the wire. Stay close`;
  if (d < HANDS + (wire ? 1.5 : -0.5)) return { close: true, text: now };
  return { text: c.startsWith('fset') ? `Hold the post plumb for ${N}` : c.startsWith('fbrace') ? `Hold the brace for ${N}` : pal.ph === 'roll' ? `Push the roll with ${N}. Two can hold it back` : pal.ph === 'pull' || pal.ph === 'rig' ? `Help ${N} stretch the wire` : `Help ${N} with the wire`, mark: [...at, 'Help here'] };
}
void max;

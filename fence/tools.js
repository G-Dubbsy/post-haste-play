// fence/tools.js: which tool each piece of work takes. No three.js, so node checks can read it.
//
//   TASK[kind]           the tools of a pass by phase; '*' for the rest. The name is what goes in the hand (st.carry)
//   aimOf(fence, pass, player)   where the working end of that tool belongs: { x, y, z } or null. Also for the friend, whose pass is only
//                        { kind, run, side, phase, hand, post }
import { TEMP } from './temp.js';
import { lowOf, highOf } from './model.js';

export const TASK = {
  set: { plumb: 'level', mend: 'shovel' }, ties: { '*': 'twister' }, rings: { '*': 'hogrings' }, barb: { '*': 'pliers' },
  gate: { hinge: 'ratchet', level: 'ratchet' }, woodgate: { hinge: 'impact', level: 'impact' }, poolgate: { hinge: 'ratchet', level: 'ratchet', spring: 'ratchet' }, panel: { fasten: 'impact' },
  plate: { drill: 'drill', tight: 'impact', plumb: 'level' }, stringer: { nail: 'nailer', level: 'level', fix: 'nailer' }, board: { '*': 'nailer' }, tops: { cut: 'saw', cap: 'impact' },
  down: { roll: 'pliers', rail: 'hammer', bays: 'hammer' }, mesh: { rig: 'comealong', pull: 'comealong', snap: 'comealong' }, snip: { '*': 'pliers' }, unrail: { walk: 'hammer' }, rail: { cut: 'bandsaw' }, pull: { stub: 'shovel' }, clamp: { turn: 'ratchet' }, tgate: { hinge: 'ratchet' },
  fset: { fill: 'shovel', tamp: 'bar' }, fbrace: { spike: 'hammer', twist: 'twiststick' }, fwire: { tie0: 'hammer', tie1: 'hammer', rig: 'comealong', pull: 'comealong', mend: 'twiststick' }, fclip: { staple: 'hammer', clip: 'pliers' }, fhot: { nail: 'hammer', snapon: 'pliers', wind: 'pliers' },      // farm fence
};
export const toolFor = (kind, phase) => TASK[kind]?.[phase] ?? TASK[kind]?.['*'] ?? null;
const { min, max } = Math;
/** The end of a side's walk nearest the hand of whoever is on it. */
const along = (sd, s, y) => ({ x: sd.ax + sd.ux * s, y, z: sd.az + sd.uz * s });
export function aimOf(f, pass, st) {
  if (!pass || !st) return null; const H = pass.run ? highOf(f, pass.run) : f.spec.height, H0 = lowOf(f, pass.run), sd = pass.side, q = pass.guide?.(), k = pass.kind, ph = pass.phase;
  if (k === 'fbrace' || k === 'fwire' || k === 'fclip' || k === 'fhot') { if (!/^(spike|twist|tie0|tie1|mend|staple|clip|nail|snapon|wind)$/.test(ph || '')) return null; if (q?.ring && q.y != null && (q.x || q.z)) return { x: q.x, y: q.y, z: q.z }; const w = pass.look; return w ? { x: w.x, y: min(w.y ?? 2.4, 3.4), z: w.z } : sd ? along(sd, (st.x - sd.ax) * sd.ux + (st.z - sd.az) * sd.uz, 2.4) : null; }      // farm fence: the friend's pass has no look, so it is the line in front of him
  if (k === 'fset') { const w = pass.post != null && typeof pass.post === 'object' ? pass.post : null; return w && (ph === 'tip' || ph === 'tamp') ? { x: w.x, y: ph === 'tamp' ? 0.2 : 3, z: w.z } : null; }      // farm fence
  if (q?.ring && q.y != null && (q.x || q.z)) {
    if (k === 'ties' || k === 'snip') { const d = Math.hypot(q.x - st.x, q.z - st.z), down = pass.zip ? min(1, pass.zip.k) : 0; return d < 3.4 ? { x: q.x, y: max(H0 + 1, H - 0.05 - down * (H - H0 - 1)), z: q.z } : null; }
    if (k === 'board') return { x: q.x, y: min(H - 0.7, 4.6), z: q.z }; 
    return { x: q.x, y: q.y, z: q.z };
  }
  if (q || !sd) return null;                                                     // yours, and nothing to put the tool on
  const run = pass.run, p = pass.post != null && pass.post >= 0 ? f.posts[pass.post] : null, s = (st.x - sd.ax) * sd.ux + (st.z - sd.az) * sd.uz;
  if (k === 'ties' || k === 'barb' || k === 'snip') return along(sd, s, k === 'barb' ? H + 0.5 : H - 0.05);
  if (k === 'rings') return along(sd, s, H0 + 0.25); if (k === 'board') return along(sd, s, min(H - 0.7, 4.6)); if (k === 'rail' || k === 'unrail') return along(sd, s, H);
  if (k === 'clamp' && p) return { x: p.x, y: TEMP.clampY, z: p.z }; if (k === 'plate' && p) return { x: p.x, y: 0.2, z: p.z }; if (k === 'tops' && p) return { x: p.x, y: p.wsaw ?? H, z: p.z };
  if ((k === 'gate' || k === 'poolgate' || k === 'tgate') && run?.posts) { const h = f.posts[run.posts[0]]; return h ? { x: h.x, y: H * 0.7, z: h.z } : null; }
  return along(sd, s, H * 0.7);
}

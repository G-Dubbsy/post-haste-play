// play/onhand.js: you walk yourself (duo/points.js), so the material goes by the piece too, and the orange box is up to you.
//
//   const H = makeOnHand(fence)
//   H.one(task, at)      what one piece of it takes: { cp, n: { posts: 1, concrete: 1 } }. null: this work takes its material a stretch at a time
//   H.gap(task, at, x, z)    how far x, z is from the work, feet
// What counts, in this order: what is in your arms (it goes down on the grass beside you when you start), a pile within PILE ft, the orange box of
// that side however far it is, and the truck when it stands within BED ft. Nothing that is still far away on the truck. No three.js: dev/onhand-check.mjs runs it.
export const PILE = 40, BED = 15;
import { mixOf } from '../fence/model.js';
const { hypot, max, min } = Math, POSTY = new Set(['set', 'plate', 'drive', 'drivem', 'fset']), BAYS = new Set(['stringer', 'board', 'panel']);

export function makeOnHand(f) {
  const farm = !!f.spec.farm;
  /** One piece of this kind of work, wherever it is. */
  const unit = (kind, p = null) => (kind === 'set' ? { posts: 1, concrete: mixOf(p) } : kind === 'fset' || kind === 'plate' ? { posts: 1 } : kind === 'drive' || kind === 'drivem' ? { [farm ? 'pipe' : 'posts']: 1 } : kind === 'fbrace' ? { panel: 1 } : kind === 'stringer' ? { pipe: f.spec.rows } : BAYS.has(kind) ? { panel: 1 } : null);
  const bayAt = (r, x, z) => { const s = f.sides[r.side], m = (x - s.ax) * s.ux + (z - s.az) * s.uz - r.s0; let k = 0; r.bays.forEach((_, j) => { if (m >= r.at[j]) k = j; }); return r.bays[k]; };
  return {
    unit,
    one(P, at = null) {
      const n = unit(P.kind, at?.post); if (!n || (BAYS.has(P.kind) && (!P.run || P.run.gate))) return null; if (!at) return { cp: -1, n };
      if (POSTY.has(P.kind)) return at.post ? { cp: at.post.id, n } : { cp: -1, n: P.kind === 'drivem' ? {} : n };      // getting on the machine takes nothing: every post it drives does
      if (P.kind === 'fbrace') return { cp: at.brace ? 2000 + f.braces.indexOf(at.brace) : -1, n };
      return { cp: 1000 + (at.bay ? f.bays.indexOf(at.bay) : bayAt(P.run, at.x, at.z)), n };
    },
    gap(P, at, x, z) {
      if (at && (POSTY.has(P.kind) || P.kind === 'fbrace' || BAYS.has(P.kind))) return hypot(at.x - x, at.z - z);
      const s = f.sides[P.side.i], a = P.run ? P.run.s0 : 0, l = P.run ? P.run.len : s.len, m = max(a, min(a + l, (x - s.ax) * s.ux + (z - s.az) * s.uz)); return hypot(s.ax + s.ux * m - x, s.az + s.uz * m - z);
    },
  };
}

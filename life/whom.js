// life/whom.js: which of the players somebody on the street has to do with. Any number of players, no three.js.
//   whom(q, list)       { s, d }: the nearest one to q. He stays the one until another is clearly nearer, so nobody's head goes back and forth between two who stand side by side
//   q.did = { s, left } q saw s do something: for that many seconds it is s, as long as he is near. Whoever sets it counts it down (play/folks.js)
const { hypot } = Math;
/** near: this much of the way (and feet less than that) and the other one is clearly nearer. seen: feet. All guesses. */
export const WHOM = { near: 0.75, less: 3, seen: 60, secs: 4 };
/** The players of a list who are really there. */
export const here = (L) => L.filter((s) => s && s.x !== undefined && s.mode !== 'away');
const NOBODY = { x: 0, z: 0, mode: 'away' };

export function whom(q, list, o = WHOM) {
  let s = null, d = 1e9; for (const p of list) { const l = hypot(p.x - q.x, p.z - q.z); if (l < d) { s = p; d = l; } } if (!s) return { s: NOBODY, d };
  const w = q.did; if (w) { const l = hypot(w.s.x - q.x, w.s.z - q.z); if (w.left > 0 && l < WHOM.seen && list.includes(w.s)) { q.with = w.s; return { s: w.s, d: l }; } q.did = null; }
  const was = q.with; if (was && was !== s && list.includes(was)) { const l = hypot(was.x - q.x, was.z - q.z); if (d > l * o.near - o.less) return { s: was, d: l }; } q.with = s; return { s, d };
}

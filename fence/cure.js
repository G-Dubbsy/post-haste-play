// fence/cure.js: concrete that has to cure overnight. Only on a Project of several days (play/site.js sets fence.cure): the posts go in today, the
// rail, the mesh and the gate go on them tomorrow. A driven post or one on a base plate holds at once. post.cured: a night has gone over it. No three.js.
// The top rail goes as far as the concrete holds: a post that was set late keeps only the pipe on either side of it waiting. The mesh is pulled over the whole
// stretch at once, so it waits for all of it.
import { railAt } from './passes/rail.js';

/** The posts of this stretch that are not ready to hang anything on. */
export const uncured = (f, r) => (f.cure ? r.posts.map((i) => f.posts[i]).filter((p) => !p.driven && !p.plate && !p.cured) : []);
/** How many caps and joints of this rail can go on from that end (fence/passes/rail.js) before it comes to a post that is not ready. */
export function railStop(f, r, rev) {
  const wet = new Set(uncured(f, r).map((p) => p.id)); if (!wet.size) return Infinity; const no = (i) => wet.has(r.posts[i]);
  const k = railAt(f, r, rev).findIndex((d) => { const s = rev ? r.len - d : d, at = r.at.findIndex((v) => Math.abs(v - s) < 0.01); if (at >= 0) return no(at); let j = 0; while (j < r.bays.length - 1 && s > r.at[j + 1]) j++; return no(j) || no(j + 1); }); return k < 0 ? Infinity : k;
}
/** Can the rail go on from that end today? */
export function railGoes(f, r, rev) { const n = r.rail.done?.length || 0; return n ? !!r.rail.rev === !!rev && n < railStop(f, r, rev) : railStop(f, r, rev) >= 2; }
/** Why nothing of this kind goes on this stretch yet, in one line, or ''. */
export function cureWait(f, r, kind = '') {
  const a = uncured(f, r); if (!a.length || (kind === 'rail' && r.rail && (railGoes(f, r, false) || railGoes(f, r, true)))) return ''; if (kind === 'rail' && r.rail?.done?.length) return `${a.length > 1 ? 'The next posts here are' : 'The next post here is'} not cured yet. The rest of the rail goes on tomorrow`;
  return a.every((p) => p.state === 'set') ? 'The concrete here cures overnight. Rail and mesh go on tomorrow' : 'Set every post here first. Then the concrete cures overnight';
}

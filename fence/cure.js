// fence/cure.js: concrete that has to cure overnight. Only on a Project of several days (play/site.js sets fence.cure): the posts go in today, the
// rail, the mesh and the gate go on them tomorrow. A driven post or one on a base plate holds at once. post.cured: a night has gone over it. No three.js.

/** The posts of this stretch that are not ready to hang anything on. */
export const uncured = (f, r) => (f.cure ? r.posts.map((i) => f.posts[i]).filter((p) => !p.driven && !p.plate && !p.cured) : []);
/** Why nothing goes on this stretch yet, in one line, or ''. */
export function cureWait(f, r) {
  const a = uncured(f, r); if (!a.length) return ''; return a.every((p) => p.state === 'set') ? 'The concrete here cures overnight. Rail and mesh go on tomorrow' : 'Set every post here first. Then the concrete cures overnight';
}

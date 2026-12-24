// fence/tall.js: what is different about a tall fence (a ball diamond's backstop), apart from its sizes (TALL in fence/model.js). No three.js.
//   its holes     too big to dig by hand: the skid steer with its auger, or the mini excavator (fence/passes/dig.js)
//   its posts     too heavy for one: a machine stands near, or somebody else helps (lifter in duo/work.js, fence/passes/set.js)
//   its braces    held plumb by two braces till the concrete has set. Left without them it slowly leans
//   its mesh      from the bottom up: a height is rolled out, pulled and tied before the rail of the next one goes on
//   higher up     only from the lift (actors/lift.js), raised to that height
// post.brace: 1 the braces are on, 2 the concrete has set and they are off.
import { isTall } from './model.js';

/** Every number a guess, for him to check. secs: how long the braces stay on in Quick Build and on a Project of one day (on one of several days it is the night). near: feet from the hole to a machine that helps, man: to somebody who helps.
 *  hold: seconds of holding Space for both braces. lean: degrees a minute an unbraced one goes over, most: how far. reach: feet from the lift to the fence. */
export const BIG = { secs: 45, near: 17, man: 12, hold: 1.8, lean: 6, most: 7, reach: 9 };
export const BY_HAND = 'Too big to dig by hand. It takes the skid steer with its auger, or the mini excavator';
export const TOO_SMALL = 'This hole is too big for it. It takes the skid steer with its auger, or the mini excavator';
export const TOO_HEAVY = 'Too heavy for one. Bring the skid steer or the mini excavator up to the hole, or get somebody to help';
export const FROM_LIFT = 'This is done from the lift. Drive it up to the fence and raise it';
/** The machines big enough for these holes and posts. */
export const strong = (kind) => kind === 'loader' || kind === 'ex';

/** The height under this one: the same stretch, one down. */
export const below = (f, r) => (r.up ? f.runs.find((o) => !o.gate && o.side === r.side && o.s0 === r.s0 && (o.up || 0) === r.up - 1) || null : null);
/** Why nothing goes on this stretch of a tall fence yet, in one line, or ''. */
export function tallWait(f, r) {
  if (!(f.tall || f.slide !== undefined) || !r) return ''; const a = r.posts.map((i) => f.posts[i]).filter(isTall);
  if (a.length && a.every((p) => p.state === 'set') && a.some((p) => p.brace !== 2)) return 'The big posts are braced. Give the concrete a minute to set';
  const b = below(f, r); return b && !(b.mesh.state === 'tight' && b.tied) ? 'Finish the mesh below it first: rolled out, pulled and tied' : '';
}
/** One tick, on the host's page: braces come off when the concrete has set, and a post somebody left without them goes over bit by bit. held(p): is somebody at it? */
export function tallStep(f, dt, held = () => false) {
  if (!f.tall && f.slide === undefined) return; for (const p of f.posts) { if (!isTall(p)) continue;
    if (p.state === 'set' && p.brace !== 2) { if (f.cure ? p.cured : (p.brT = (p.brT || 0) + dt) > BIG.secs) p.brace = 2; }
    else if (p.state === 'post' && !p.drop && p.fill > 0.5 && p.lean < BIG.most && !held(p)) { if ((p.brT = (p.brT || 0) + dt) > 5) { p.brT = 0; p.lean = Math.min(BIG.most, (p.lean || 0) + BIG.lean / 12); } } }
}

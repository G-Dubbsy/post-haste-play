// duo/drivework.js: driven posts with more than one of you. One runs the pounder, another can keep the post plumb for him: hold Space near
// it. The same for a post in a hole while he stands it up, pours and plumbs it: worth a bit more for both (VARY.two in fence/vary.js). Two pieces of work: 'drive' by hand or with the gas pounder, 'drivem' with the machine that has the post pounder on it (there is one of it, so
// one player at a time). Also the drive step's share of the work list in duo/work.js: where it starts, from which end, whether it gets anywhere. No three.js.
import { undriven, rigName, mastTip } from '../fence/passes/drive.js';
import { byMachine, drivenNames } from '../fence/driven.js';
import { isTall } from '../fence/model.js';
import { vary } from '../play/groove.js';

/** A machine went from under somebody, or he comes back and it is gone: how that is said. */
export const crewTook = (name) => `The yard crew took the ${name}`;

const { hypot, atan2, min } = Math, REACH = 14, FAR = REACH, CLOSE = 6.5, STAND = 1.35, HOLD = new Set(['stand', 'climb', 'hold', 'pound', 'deep']), POUR = new Set(['drop', 'pour', 'plumb']);
const sets = (pal) => vary.on && /^set\d/.test(pal.c || '');
/** Is he at a post somebody can hold plumb for him? */
export const driveAsks = (pal) => (!!pal.c?.startsWith('drive') && HOLD.has(pal.ph)) || (sets(pal) && POUR.has(pal.ph));
export const DRIVE_THE = { drive: 'the driven posts', drivem: 'the driven posts' }, DRIVE_WORDS = { drive: 'Drive the posts', drivem: 'Drive the posts with the machine' }, DRIVE_DOING = { drive: 'driving posts', drivem: 'driving posts with the machine' };
export const DRIVE_KIND = new Set(['drive', 'drivem']);

export function makeDriveWork(fence) {
  const every = (sd) => sd.posts.map((i) => fence.posts[i]).filter((p) => p.driven), posts = (sd, k = 'drive') => every(sd).filter((p) => byMachine(fence, p) === (k === 'drivem')), at = (st, sd) => (st.x - sd.ax) * sd.ux + (st.z - sd.az) * sd.uz;
  /** The machines here that take the post pounder, by name. */ const carriers = () => (fence.rigs?.() || []).filter((m) => m.pounds !== undefined && m.obj?.visible && Math.abs(m.state.z) < 5000 && hypot(m.state.x - (fence.rig?.x || 0), m.state.z - (fence.rig?.z || 0)) < 300).map((m) => m.name).join(' or the ');
  const post = (pal) => (pal.cp >= 0 ? fence.posts[pal.cp] : null), small = (pal, p) => !sets(pal) || !isTall(p);
  return {
    any: (sd, k) => posts(sd, k).length > 0,
    done: (q) => !posts(q.side, q.kind).some(undriven),
    say: (k) => (k === 'drivem' ? `Drive the ${drivenNames(fence, (p) => byMachine(fence, p))} with the ${rigName(fence)}` : `Drive the ${drivenNames(fence, (p) => !byMachine(fence, p))}`),
    /** Somebody else has the machine. mates: everybody else on this Project. */
    taken: (q, mates) => (q.kind === 'drivem' ? mates.find((m) => m.w && m.c?.startsWith('drivem')) || null : null),
    /** Why it has to wait, when it is because of that. */
    wait(q, mates) { const m = this.taken(q, mates); return m ? `${m.name || 'Your friend'} is driving posts with the ${rigName(fence)}. There is only one post pounder` : ''; },
    /** Standing at the machine is as good as standing at the posts: the side it is nearest to. */
    atRig(q, st, open) { const R = fence.rig; if (q.kind !== 'drivem' || !R || hypot(R.x - st.x, R.z - st.z) > 8) return null; const far = (k) => min(...posts(k.side, 'drivem').filter(undriven).map((p) => hypot(p.x - R.x, p.z - R.z)), 1e9), a = open.filter((k) => k.kind === 'drivem').sort((x, y) => far(x) - far(y)); return a[0] === q ? [R.x, R.z, hypot(R.x - st.x, R.z - st.z)] : null; },
    /** The machine's posts are next and nobody drives any: where the post pounder is, and what to do about it. null: he is on it, or somebody is. */
    where(st, on, K) {
      const R = fence.rig; if (!R || on || R.on) return null; const N = rigName(fence), [x, z] = [R.x, R.z];
      if (R.m) return R.aboard ? { text: `The posts are next. The post pounder is on the ${N}: bring it into the yard`, mark: [x, 6, z, 'Post pounder'] } : st.near === R.m.kind ? { text: K('E', `get on the ${N} and drive the posts`), mark: [x, 6, z, 'Get on'] } : { text: `Next, if you like: drive the posts with the ${N}`, mark: [x, 6, z, 'Get on'] };
      return z < -9000 ? { text: 'The posts are next, and they take the post pounder. It is not here' } : { text: `The posts are next. Drive the ${carriers() || 'skid steer or the mini excavator'} up to the post pounder and hook it up`, mark: [x, 5, z, 'Post pounder'] };
    },
    /** Any post, any time, whatever else stands or not (his answer, 2026-12-23). */
    ready: () => true,
    moved: (q, pal) => posts(q.side, q.kind).map((p) => `${p.state}${Math.round(p.high || 0)}`).join() + (pal?.ph || ''),
    /** On from the end that is begun, else from the nearer one. */
    rev(q, st) { const a = posts(q.side, q.kind); if (!a.length) return false; const A = !undriven(a[0]), Z = !undriven(a.at(-1)); return A !== Z ? Z : at(st, q.side) > q.side.len / 2; },
    spot(q, rev) { const a = posts(q.side, q.kind); if (rev) a.reverse(); const p = a.find(undriven) || a[0]; return [p.x, p.z]; },
    /** He is driving one and you are free: hold Space near it, and you walk up to it and keep it plumb. null: he isn't driving. */
    hold(B, pal, st, out, hand, input, tidy, busy = false) {
      const S = sets(pal);      // setting: he goes along from one post to the next while he holds the key. busy: he points at work of his own, and Space is for that
      if (!pal.on || !(S || pal.c?.startsWith('drive'))) { if (B.brace) { B.brace = B.help = false; tidy(); } return null; }      // he is done, or gone: you are let go of too
      const p = post(pal), on = p && !out && pal.w && (S ? small(pal, p) && (POUR.has(pal.ph) ? B.brace || !busy : B.brace && pal.ph === 'walk') : HOLD.has(pal.ph)) && st.mode === 'walk' && !hand.full && !B.pass && input.act.down && hypot(p.x - st.x, p.z - st.z) < (S && B.brace ? REACH : B.foot || S ? CLOSE : REACH);
      if (!on) { if (B.help || B.brace) { B.help = B.brace = false; tidy(); } return false; }
      // on his own side of the line, square to the post, out of the way of the one with the pounder
      const sd = by(p), me = S ? pal : st, s = ((me.x - p.x) * sd.nx + (me.z - p.z) * sd.nz < 0 ? -1 : 1) * (S ? -1 : 1), x = p.x + sd.nx * s * STAND, z = p.z + sd.nz * s * STAND, d = hypot(x - st.x, z - st.z);
      B.brace = true; B.help = d < 1.1; if (B.help) B.heldAt = fence.t || 0;      // when he last had hold of one: its grade is his too, and it comes a moment later (duo/game.js)
      st.carry = null; st.pose = d < 1.6 ? 'set' : 'idle'; if (d < 0.35) { st.path = null; st.facing = 0; st.heading = atan2(-(p.x - st.x), -(p.z - st.z)); }
      else { const k = 1 / d, dx = (x - st.x) * k, dz = (z - st.z) * k; st.path = { ax: x - dx * 8, az: z - dz * 8, bx: x, bz: z, side: 0, max: Math.min(8, 1.5 + d * 3), auto: true }; st.facing = 1; } return true;
    },
    tell(pal, st, hand, out, K, n, foot = false, busy = false) {
      const S = sets(pal), REACH = foot || S ? CLOSE : FAR;
      if (!pal.on || out || !pal.w || (S ? !POUR.has(pal.ph) || busy : !HOLD.has(pal.ph) || !pal.c?.startsWith('drive')) || hand.full || st.mode !== 'walk') return null; const p = post(pal); if (!p) return null; const d = hypot(p.x - st.x, p.z - st.z); if (d > (S ? CLOSE : 40) || !small(pal, p)) return null;
      return { text: d < REACH ? K('Space', `hold to keep the post plumb for ${n}`) : `Help ${n} keep the post plumb`, mark: [p.x, 5, p.z, 'Hold it plumb'], take: d < REACH };      // take: Space does it right here, so it is said before "you need a tool"
    },
  };
  function by(p) { return fence.sides.find((s) => s.posts.includes(p.id)); }
}

// ── The post pounder holds one post (M4) ── fence.rig.n: 1 there is a post in it, 0 it is empty, and no number at all means loaded: the older games and the pages that play by themselves. Somebody puts
// every post in by hand (play/load.js, play/grabs.js), the helper brings one (play/bring.js) or a hired man keeps at it (play/gang.js). The post leaving it is fence/passes/drive.js.
/** Where a post goes into the machine: under the mast, on the ground. */
export function jawsAt(R) { const t = mastTip(R); return [t.x, t.z]; }
/** Which material the machine's posts are: on a farm the driven ones lie with the line posts. */
export const rigKind = (f) => (f.spec.farm ? 'pipe' : 'posts');
/** How many posts still have to go through it: not in the ground, and not standing there half driven either. */
export const rigLeft = (f) => f.posts.reduce((n, p) => n + (p.driven && p.state !== 'set' && p.state !== 'post' && byMachine(f, p) ? 1 : 0), 0);

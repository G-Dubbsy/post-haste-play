// duo/drivework.js: driven posts with more than one of you. One runs the pounder, another can keep the post plumb for him: hold Space near
// it. Two pieces of work: 'drive' by hand or with the gas pounder, 'drivem' with the machine that has the post pounder on it (there is one of it, so
// one player at a time). Also the drive step's share of the work list in duo/work.js: where it starts, from which end, whether it gets anywhere. No three.js.
import { undriven, rigName } from '../fence/passes/drive.js';
import { byMachine, drivenNames } from '../fence/driven.js';

const { hypot, atan2, min } = Math, REACH = 14, FAR = REACH, CLOSE = 6.5, STAND = 1.35, HOLD = new Set(['stand', 'climb', 'hold', 'pound', 'deep']);
export const DRIVE_THE = { drive: 'the driven posts', drivem: 'the driven posts' }, DRIVE_WORDS = { drive: 'Drive the posts', drivem: 'Drive the posts with the machine' }, DRIVE_DOING = { drive: 'driving posts', drivem: 'driving posts with the machine' };
export const DRIVE_KIND = new Set(['drive', 'drivem']);

export function makeDriveWork(fence) {
  const every = (sd) => sd.posts.map((i) => fence.posts[i]).filter((p) => p.driven), posts = (sd, k = 'drive') => every(sd).filter((p) => byMachine(fence, p) === (k === 'drivem')), at = (st, sd) => (st.x - sd.ax) * sd.ux + (st.z - sd.az) * sd.uz;
  const post = (pal) => (pal.cp >= 0 ? fence.posts[pal.cp] : null);
  return {
    any: (sd, k) => posts(sd, k).length > 0,
    done: (q) => !posts(q.side, q.kind).some(undriven),
    say: (k) => (k === 'drivem' ? `Drive the ${drivenNames(fence, (p) => byMachine(fence, p))} with the ${rigName(fence)}` : `Drive the ${drivenNames(fence, (p) => !byMachine(fence, p))}`),
    /** Somebody else has the machine. mates: everybody else on this Project. */
    taken: (q, mates) => (q.kind === 'drivem' ? mates.find((m) => m.w && m.c?.startsWith('drivem')) || null : null),
    /** Why it has to wait, when it is because of that. */
    wait(q, mates) { const m = this.taken(q, mates); return m ? `${m.name || 'Your friend'} is driving posts with the ${rigName(fence)}. There is only one` : ''; },
    /** Standing at the machine is as good as standing at the posts: the side it is nearest to. */
    atRig(q, st, open) { const R = fence.rig; if (q.kind !== 'drivem' || !R || hypot(R.x - st.x, R.z - st.z) > 8) return null; const far = (k) => min(...posts(k.side, 'drivem').filter(undriven).map((p) => hypot(p.x - R.x, p.z - R.z)), 1e9), a = open.filter((k) => k.kind === 'drivem').sort((x, y) => far(x) - far(y)); return a[0] === q ? [R.x, R.z, hypot(R.x - st.x, R.z - st.z)] : null; },
    /** The ends and corners stand first: they hold the string the line posts are driven to. Not on farm fence: all of its posts go in any order (his answer, 2026-12-22). */
    ready: (q) => !!fence.spec.farm || q.side.posts.every((i) => { const p = fence.posts[i]; return p.driven || p.plate || p.state === 'set'; }),
    moved: (q, pal) => posts(q.side, q.kind).map((p) => `${p.state}${Math.round(p.high || 0)}`).join() + (pal?.ph || ''),
    /** On from the end that is begun, else from the nearer one. */
    rev(q, st) { const a = posts(q.side, q.kind); if (!a.length) return false; const A = !undriven(a[0]), Z = !undriven(a.at(-1)); return A !== Z ? Z : at(st, q.side) > q.side.len / 2; },
    spot(q, rev) { const a = posts(q.side, q.kind); if (rev) a.reverse(); const p = a.find(undriven) || a[0]; return [p.x, p.z]; },
    /** He is driving one and you are free: hold Space near it, and you walk up to it and keep it plumb. null: he isn't driving. */
    hold(B, pal, st, out, hand, input, tidy) {
      if (!pal.on || !pal.c?.startsWith('drive')) { if (B.brace) { B.brace = B.help = false; tidy(); } return null; }      // he is done, or gone: you are let go of too
      const p = post(pal), on = p && !out && pal.w && HOLD.has(pal.ph) && st.mode === 'walk' && !hand.full && !B.pass && input.act.down && hypot(p.x - st.x, p.z - st.z) < (B.foot ? CLOSE : REACH);
      if (!on) { if (B.help || B.brace) { B.help = B.brace = false; tidy(); } return false; }
      // on his own side of the line, square to the post, out of the way of the one with the pounder
      const sd = by(p), s = (st.x - p.x) * sd.nx + (st.z - p.z) * sd.nz < 0 ? -1 : 1, x = p.x + sd.nx * s * STAND, z = p.z + sd.nz * s * STAND, d = hypot(x - st.x, z - st.z);
      B.brace = true; B.help = d < 1.1; st.carry = null; st.pose = d < 1.6 ? 'set' : 'idle'; if (d < 0.35) { st.path = null; st.facing = 0; st.heading = atan2(-(p.x - st.x), -(p.z - st.z)); }
      else { const k = 1 / d, dx = (x - st.x) * k, dz = (z - st.z) * k; st.path = { ax: x - dx * 8, az: z - dz * 8, bx: x, bz: z, side: 0, max: Math.min(8, 1.5 + d * 3), auto: true }; st.facing = 1; } return true;
    },
    tell(pal, st, hand, out, K, n, foot = false) {
      const REACH = foot ? CLOSE : FAR;
      if (!pal.on || out || !pal.w || !HOLD.has(pal.ph) || !pal.c?.startsWith('drive') || hand.full || st.mode !== 'walk') return null; const p = post(pal); if (!p) return null; const d = hypot(p.x - st.x, p.z - st.z); if (d > 40) return null;
      return { text: d < REACH ? K('Space', `hold to keep the post plumb for ${n}`) : `Help ${n} keep the post plumb`, mark: [p.x, 5, p.z, 'Hold it plumb'], take: d < REACH };      // take: Space does it right here, so it is said before "you need a tool"
    },
  };
  function by(p) { return fence.sides.find((s) => s.posts.includes(p.id)); }
}

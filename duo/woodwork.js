// duo/woodwork.js — the wood fence's share of duo/work.js: its steps in the work list, when each is done or ready, where it
// starts, and the second pair of hands on a stringer. duo/work.js calls in here only when the fence is wood. No three.js.
//
// A run's stringers are one step. Its boards are two (each half of the run), so both of you can board the same run at once,
// from the two ends. The post tops are one step per side, once that side is boarded.
import { makeStringer } from '../fence/passes/stringer.js';
import { makeBoard, bayFull } from '../fence/passes/board.js';
import { makeTops } from '../fence/passes/tops.js';
import { rowsAt } from '../fence/wood.js';

const { hypot } = Math, HOLD = 14;
export const WOOD_THE = { stringer: 'the stringers', board: 'the boards', tops: 'the post tops' };
export const WOOD_WORDS = { stringer: 'Put the stringers up', board: 'Nail the boards on', tops: 'Cut the post tops' };
export const WOOD_DOING = { stringer: 'on the stringers', board: 'nailing boards', tops: 'cutting post tops' };

export function makeWoodWork(fence) {
  const R = rowsAt(fence.spec).length, bays = (q) => q.run.bays.slice(q.from ?? 0, q.to ?? q.run.bays.length).map((i) => fence.bays[i]), posts = (sd) => sd.posts.map((i) => fence.posts[i]);
  const strung = (b) => (b.ws?.length || 0) >= R, at = (sd, s) => [sd.ax + sd.ux * s, sd.az + sd.uz * s], mid = (q, k) => { const r = q.run; return at(q.side, r.s0 + (r.at[k] + r.at[k + 1]) / 2); };
  const W = {
    /** This side's wood steps, after its digging and posts. */
    add(sd, tasks) {
      const push = (kind, run, id, more = {}) => tasks.push({ id, kind, side: sd, run, n: tasks.length, ...more }), rs = sd.runs.map((i) => fence.runs[i]), work = rs.filter((r) => !r.gate);
      for (const r of work) push('stringer', r, `stringer${r.id}`);
      for (const r of work) { const n = r.bays.length, h = Math.ceil(n / 2); if (n > 1) { push('board', r, `board${r.id}a`, { from: 0, to: h }); push('board', r, `board${r.id}b`, { from: h, to: n }); } else push('board', r, `board${r.id}a`, { from: 0, to: n }); }
      for (const r of rs) if (r.gate) push('gate', r, `gate${r.id}`); push('tops', null, `tops${sd.i}`);
    },
    done(q) { return q.kind === 'stringer' ? !!q.run.wood.st : q.kind === 'board' ? bays(q).every(bayFull) : posts(q.side).every((p) => p.wcut); },
    ready(q) {
      if (q.kind === 'stringer') return posts({ posts: q.run.posts }).every((p) => p.state === 'set'); if (q.kind === 'board') return bays(q).every(strung);
      return posts(q.side).every((p) => p.state === 'set') && q.side.runs.every((i) => fence.runs[i].gate || fence.runs[i].wood.bd);      // tops: once the side is boarded
    },
    /** Only what a person does: the held stringer drifts and the saw slides by themselves, and that is not getting anywhere. */
    moved(q) { return q.kind === 'tops' ? posts(q.side).map((p) => p.wcut || 0).join('') : bays(q).map((b) => `${b.ws?.length || 0}.${(b.wb || []).filter((v, i) => i % 3 === 0 && v !== 99).length}`).join(); },
    /** The board halves start from their own outside end, so the two of you meet in the middle. */
    rev(q) { return q.kind === 'board' && q.from > 0 ? true : q.kind === 'board' && q.to < q.run.bays.length ? false : null; },
    spot(q, rev) {
      if (q.kind === 'tops') { const p = posts(q.side).find((o) => !o.wcut); return p ? [p.x, p.z] : at(q.side, 2); }
      const r = q.run, a = q.from ?? 0, e = q.to ?? r.bays.length, ks = []; for (let k = a; k < e; k++) ks.push(k); if (rev) ks.reverse(); const k = ks.find((j) => (q.kind === 'stringer' ? !strung(fence.bays[r.bays[j]]) : !bayFull(fence.bays[r.bays[j]]))) ?? ks[0]; return mid(q, k);
    },
    begin(ctx, q, rev) { return q.kind === 'stringer' ? makeStringer(ctx, q.run, rev) : q.kind === 'board' ? makeBoard(ctx, q.run, rev, { from: q.from, to: q.to }) : makeTops(ctx, q.side, false); },
    /** He is levelling a stringer and you are free: hold Space near him and you hold the far end. null: nothing to do with wood. */
    hold(B, pal, st, out, hand, input, tidy) {
      if (!pal.on || !pal.c?.startsWith('stringer')) return null; const d = hypot(pal.x - st.x, pal.z - st.z), on = !out && pal.w && pal.ph === 'level' && st.mode === 'walk' && !hand.full && !B.pass && input.act.down && d < HOLD;
      if (!on) { if (B.help) { B.help = false; tidy(); } return false; }
      B.help = true; st.path = null; st.facing = 0; st.pose = 'tie'; st.carry = 'twoby'; st.heading = Math.atan2(-(pal.x - st.x), -(pal.z - st.z)); return true;
    },
    /** The line that asks for the second pair of hands. */
    tell(pal, st, hand, out, K, n) {
      if (!pal.on || out || !pal.w || pal.ph !== 'level' || !pal.c?.startsWith('stringer') || hand.full || st.mode !== 'walk') return null; const d = hypot(pal.x - st.x, pal.z - st.z); if (d > 40) return null;
      return { text: d < HOLD ? K('Space', `hold to hold the far end for ${n}`) : `Help ${n} hold the stringer level`, mark: [pal.x, 5, pal.z, 'Hold this end'], take: d < HOLD };
    },
  };
  return W;
}

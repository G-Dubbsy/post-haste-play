// duo/tearwork.js — TEAR OUT AND REPLACE for two players: the tear-out steps as tasks in duo/work.js. No three.js.
// Each task carries its own answers (q.tear): done, ready, spot, moved, make. One snips while the other rolls up behind;
// one rocks or chains the posts while the other takes the rails down on the next side; both load the scrap, and a post
// with its concrete goes at a walk when the friend is on the other end (within reach of you).
//   tearTasks(fence, tasks, { pal, others, st })   adds them, before the new fence's own
import { tiesOn, makeSnip, makeRoll, makeUnrail } from '../fence/passes/strip.js';
import { makePull } from '../fence/passes/pull.js';
import { makeScrap } from '../fence/passes/scrap.js';
import { sideClear } from '../fence/old.js';

const { hypot } = Math;

export function tearTasks(fence, tasks, { pal, others = () => [], st }) {
  const O = fence.old; if (!O) return;
  const work = (q) => [pal, ...others()].some((m) => m.on && m.c === q && !!m.w), posts = (sd) => sd.posts.map((i) => O.posts[i]), mid = (sd, r) => { const s = r.s0 + r.len / 2; return [sd.ax + sd.ux * s, sd.az + sd.uz * s]; };
  const lying = () => O.scrap.filter((p) => p.st === 'lie' || p.st === 'fall');
  const add = (kind, sd, run, tear) => tasks.push({ id: `${kind}${run ? run.id : sd.i}`, kind, side: sd, run, n: tasks.length, tear });
  for (const sd of O.sides) {
    const rs = sd.runs.map((i) => O.runs[i]).filter((r) => !r.gate);
    for (const r of rs) {
      const snipId = `snip${r.id}`, rolled = () => r.mesh.state === 'none', /* a tie you missed is no reason to do the run again: the roll catches on it, and you cut it there */ down = () => !r.rail.sticks.some((s) => s.home);
      add('snip', sd, r, { done: () => !!r.snipped || !tiesOn(O, r).length || rolled(), ready: () => true, spot: () => mid(sd, r), moved: () => tiesOn(O, r).length, make: (ctx) => makeSnip(ctx, O, r, {}) });
      add('roll', sd, r, { done: rolled, ready: () => !!r.snipped || !tiesOn(O, r).length || work(snipId) || r.mesh.state === 'rolling', spot: () => mid(sd, r), moved: () => `${r.mesh.state}${Math.round((r.mesh.rolled || 0) * 2)}`, make: (ctx) => makeRoll(ctx, O, r, { snipping: () => work(snipId) }) });
      add('unrail', sd, r, { done: down, ready: rolled, spot: () => mid(sd, r), moved: () => r.rail.sticks.filter((s) => s.home).length, make: (ctx) => makeUnrail(ctx, O, r, {}) });
    }
    const bare = () => rs.every((r) => r.mesh.state === 'none' && !r.rail.sticks.some((s) => s.home));
    add('pull', sd, null, { done: () => sideClear(O, sd.i), ready: bare, spot: () => { const p = posts(sd).find((q) => q.state !== 'out'); return p ? [p.x, p.z] : [sd.ax, sd.az]; }, moved: () => posts(sd).map((p) => `${p.state[0]}${Math.round((p.drop || 0) * 10)}`).join(''), make: (ctx) => makePull(ctx, O, sd, { taken: () => false }) });
  }
  // the scrap: two tasks, so both can load at once. Done when every post is out and nothing lies in the yard.
  const sd0 = O.sides[0], all = () => O.posts.every((p) => p.state === 'out') && !lying().length && !O.scrap.some((p) => p.st === 'held');
  for (const k of ['a', 'b']) tasks.push({ id: `scrap${k}`, kind: 'scrap', side: sd0, run: null, n: tasks.length, tear: {
    done: all, ready: () => lying().length > 0,
    spot: () => { let b = null, bd = 1e9; for (const p of lying()) { const d = hypot(p.x - st.x, p.z - st.z); if (d < bd) { bd = d; b = p; } } return b ? [b.x, b.z] : [sd0.ax, sd0.az]; },
    moved: () => O.scrap.filter((p) => p.st === 'on' || p.st === 'held').length,
    // carrying a post with its concrete: the friend near you, not busy on something else, has the other end
    make: (ctx) => makeScrap(Object.assign(Object.create(ctx), { help: () => [pal, ...others()].some((m) => m.on && (!m.w || m.c?.startsWith('scrap')) && hypot(m.x - st.x, m.z - st.z) < 5.5) }), O, -1),
  } });
}

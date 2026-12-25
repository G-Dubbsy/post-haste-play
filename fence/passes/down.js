// fence/passes/down.js — taking one finished stretch of the new fence back down, so a machine that got fenced out can come through. No three.js.
//
// Only what hangs on the posts comes off: the posts, the braces and the gates stay. Walk along it and tap at each ring: a bay comes off at a time.
//   chain link   the mesh rolls up on the way out, the rail comes off on the way back
//   panels       a panel a bay          wood   the boards and stringers a bay          farm   the wire rolls up (staples, clips and hot wire with it)
// It pays nothing and costs nothing. What was paid once is not paid again when it goes back up: run.again { kind: how much of it was
// already done, 2 = all of it }, read by makeCtx in fence/build.js. bay.kept is how good the bay was, so doing it over never makes the fence worse.
// run.dn 1: coming down, 2: down. It only means something while the stretch is not up.
// duo/work.js offers it, and only where the machine is shut out of holes that are left (play/yard.js works out which stretches help).
import { clamp, lane, brake, stride, tapped, nextTo } from './common.js'; import { standOn } from '../route.js';
import { beatQ, firstQ, beatBands } from '../grade.js';

const LANE = 2, HAND = 0.7;
/** Is this stretch up: something a machine can't go through. */
export const isUp = (r) => !r.gate && !r.temp && (r.mesh?.state === 'tight' || !!r.panel?.fin);
/** Which finished stretches keep the machine from holes that are left. here(x, z): it can drive there. beyond(x, z): from there it can get to one of those holes. clear(x, z, run): room for it on the line itself, once that stretch is down. */
export function between(f, { here, beyond, clear }) {
  const out = new Set(); for (const r of f.runs) {
    if (!isUp(r) || r.tiers > 1) continue; const s = f.sides[r.side], at = (k, d) => [s.ax + s.ux * k + s.nx * d, s.az + s.uz * k + s.nz * d];
    for (let k = r.s0 + 3; k < r.s0 + r.len - 2.9 && !out.has(r.id); k += 1.5) { if (!clear(...at(k, 0), r)) continue; for (const d of [1, -1]) if ([3, 4.5, 6].some((v) => here(...at(k, v * d))) && [3, 4.5, 6].some((v) => beyond(...at(k, -v * d)))) out.add(r.id); }
  } return out;
}
/** Begun coming down, and not all of it off yet: anybody can carry on with it. */
export const halfDown = (r) => r.dn === 1 && !isUp(r);
/** One stretch at a time: is this one down, or on its way, and not back up. */
export const isDown = (r) => !!r.dn && !isUp(r);

const gone = (o, ks) => { for (const k of ks) o[k] = undefined; };
/** had: { kind: 0..2 } how much of each kind of work on it was done before it came down. */
export function makeDown(ctx, run, had = {}) {
  const f = ctx.fence, foot = !!ctx.foot?.(), side = f.sides[run.side], H = f.spec.height, M = run.mesh, R = run.rail, posts = run.posts.map((i) => f.posts[i]), bays = run.bays.map((i) => f.bays[i]);
  const P = { kind: 'down', run, side, progress: 0, done: false, phase: M ? 'roll' : 'bays', beats: [], i: 0, beat: null, hand: -2, t: 0 };
  const LEAD = M && f.spec.farm ? 2.35 : 0;      // page wire goes on a thick roll on the grass: that lies ahead of him, clear of his legs
  let L = null, rev = false, m = 0, slow = 0, from = 0, n0 = 1, first = true;
  const lay = (s) => (rev ? run.len - s : s), mid = (j) => (run.at[j] + run.at[j + 1]) / 2, near = (st) => (st.x - side.ax) * side.ux + (st.z - side.az) * side.uz - run.s0 > run.len / 2;
  const set = (v) => { rev = v; L = P.lane = lane(f, side, rev, run.s0, run.s0 + run.len); }, use = (a) => { P.beats = a.map((o) => ({ w: 0.9, q: -1, ...o })).sort((p, q) => p.s - q.s); P.i = 0; P.beat = P.beats[0] || null; from = P.beat?.s ?? 0; first = true; n0 = P.beats.length; };
  const rails = () => { P.phase = 'rail'; use(R.sticks.filter((s) => s.home).map((s) => ({ stick: s, s: !!R.rev !== rev ? run.len - (s.s0 + s.s1) / 2 : (s.s0 + s.s1) / 2 }))); if (!P.beat) end(); };
  function setup(st) {
    if (M && M.state !== 'none') { set(M.state === 'rolling' ? M.from === 0 : near(st)); m = M.state === 'rolling' ? Math.max(0, run.len - M.rolled - LEAD) : 0; use(bays.map((b, j) => ({ j, bay: b, s: lay(mid(j)) })).filter((b) => (LEAD ? b.bay.mesh > 0 : b.s > m - 0.2))); if (!P.beat) rolled(); }
    else if (R) { set(near(st)); rails(); } else { set(near(st)); use(bays.map((b, j) => ({ j, bay: b, s: lay(mid(j)) })).filter((b) => b.bay.pan > 0 || b.bay.ws?.length || b.bay.wb?.length)); if (!P.beat) end(); }
  }
  P.enter = (st) => { if (!L) setup(st); standOn(f, L, st, LANE); return L.at(clamp(from - HAND - 0.8, 0.8, L.len - 0.6), L.st * LANE); };
  /** The first tap: from here on it is not finished work any more. */
  function begin() {
    if (run.dn === 1 && !isUp(run)) return; run.dn = 1; run.again ||= {}; for (const k in had) run.again[k] = Math.max(run.again[k] || 0, had[k]);
    for (const b of bays) { b.kept = Math.max(b.kept || 0, b.q || 0); b.q = 0; } gone(run, ['tied', 'tieRev', 'ringed', 'ringRev', 'hot', 'hotT', 'hotq', 'hotQs']); run.tieQ = []; run.ringQ = []; if (run.barb) Object.assign(run.barb, { q: [], rev: false, fin: false }); if (run.panel) run.panel.fin = false; if (run.wood) run.wood.st = run.wood.bd = false;
    for (const p of posts) if (!p.terminal) { if (p.ties) p.ties = 0; gone(p, ['tied', 'fast', 'fq', 'ins', 'fl', 'iq']); }
    if (M) Object.assign(M, { state: 'rolling', from: rev ? 0 : 1, rolled: run.len - (LEAD ? Math.min(run.len, m + LEAD) : 0), slack: 0, T: 0, tremble: 0, front: 0, up: M.up === undefined ? undefined : 0, off: M.off === undefined ? undefined : 0, over: M.over === undefined ? undefined : 0 });
  }
  function strip(b) {                                             // what hangs in this bay is off
    if (b.stick) { if (R.fin) Object.assign(R, { fin: false, done: [], wire: 0 }); b.stick.home = false; return; } const y = b.bay; y.ties = []; gone(y, ['railQ', 'meshQ', 'tieQ', 'wt', 'wf', 'wsq', 'bn', 'pn', 'wn']); y.mesh = 0; y.tension = 0; if (y.ws) { y.ws = []; y.wb = []; } if (y.pan !== undefined) y.pan = 0; for (const k of ['ptilt', 'pbr', 'pq', 'lift']) if (y[k] !== undefined) y[k] = 0;
    if (R) y.railQ = y.railHits?.length ? y.railHits.reduce((a, c) => a + c, 0) / y.railHits.length : undefined;
  }
  function rolled() { Object.assign(M, { state: 'none', rolled: 0, slack: 1.5, drift: [], T: 0, front: 0, rollD: 0 }); const [x, z] = L.at(L.len); ctx.emit('unroll', { x, y: 1, z, q: 0.6 }); if (R) { const st = L.st; set(!rev); L.st = -st; rails(); } else end(); }      // back along the same side of the posts
  function end() {
    if (R) { Object.assign(R, { to: 0, sticks: [], wire: 0, held: -1, fin: false, done: [] }); for (const b of bays) { b.rail = 0; b.sag = 0; b.railHits = []; gone(b, ['railQ']); } }
    run.dn = 2; P.beat = null; P.done = true; P.progress = 1; const [x, z] = L.at(L.len / 2); ctx.emit('runDown', { run: run.id, x, y: 2, z }); ctx.emit('digNote', { text: 'That stretch is down. Drive the machine through, then put it back up', who: ctx.who ? 'pal' : 'you' });
  }
  P.update = (dt, { input, player }) => {
    if (!L) setup(player); if (P.done) return; P.t += dt; slow = Math.max(0, slow - dt); if (!foot) P.hand = L.along(player) + HAND; else if (P.phase !== 'roll') P.beat = nextTo(P.beats, P.hand > -2 && !P.lead ? P.hand : L.along(player), P.beat); const b = P.beat, v = 4.6 + 2.6 * ctx.flow(); if (!b) return;
    player.mode = 'walk'; player.pose = P.phase === 'roll' ? 'pull' : 'tie'; player.carry = P.phase === 'rail' ? 'hammer' : P.phase === 'roll' ? 'pliers' : 'hammer';
    if (foot) P.hand = stride(P, L, player, v, HAND, b.s, P.phase === 'roll' ? P.beats[P.i - 1]?.s : undefined); else
    if (first && P.hand > from + 1.2) { player.path = { ...L.path(L.len + 2, 0.6, -L.st * LANE, 9), auto: true }; return; }      // past the first one: back to it
    if (!foot) player.path = L.path(0.6, L.len - 0.6, L.st * LANE, first ? brake(from + 0.05 - P.hand, 8) : slow > 0 ? v * 0.5 : v);
    if (P.phase === 'roll' && !first) { m = Math.max(m, clamp(P.hand - 0.4, 0, Math.min(run.len, b.s))); M.rolled = Math.max(0, run.len - m - LEAD); }
    const err = P.hand - b.s, [x, z] = L.at(b.s); P.err = err; let q = null;
    if (foot) { if (tapped(ctx, P, input, err, b.w)) q = beatQ(err, b.w); } else if (input.act?.pressed) { if (err > -b.w * 1.3) q = first ? firstQ(err, b.w) : beatQ(err, b.w); else { slow = 0.2; ctx.miss(0.7, null); } } else if (!first && (err > b.w || (L.along(player) > L.len - 0.9 && (P.stuck = (P.stuck || 0) + dt) > 1.1))) q = 0;
    if (q === null) return; begin(); first = false; P.stuck = 0; b.q = q; strip(b); ctx.grade(q, { x, y: H + 0.8, z }); ctx.kick(0.12);
    ctx.emit(P.phase === 'rail' ? 'railJoin' : P.phase === 'roll' ? 'meshStep' : 'knockNail', { x, y: P.phase === 'roll' ? 1 : H, z, q: 0.6 }); P.i++; P.beat = foot && P.phase !== 'roll' ? nextTo(P.beats, b.s) : P.beats[P.i] || null; const k = P.i / Math.max(1, n0); P.progress = R ? (P.phase === 'roll' ? k * 0.5 : 0.5 + k * 0.5) : k;
    if (!P.beat) { if (P.phase === 'roll') rolled(); else end(); }
  };
  P.pause = () => true;
  P.guide = () => { const b = P.beat; if (!b || !L) return { x: 0, z: 0, label: '' }; const [x, z] = L.at(b.s); return { x, z, y: P.phase === 'roll' ? H * 0.7 : H, label: P.phase === 'roll' ? 'Cut it loose and roll it up' : P.phase === 'rail' ? 'Knock the rail loose' : 'Take it off', err: P.err, bands: beatBands(b.w), ring: true, on: true }; };
  P.cam = () => { if (!L) return null; const [x, z] = L.at(P.hand + 1.6); return { dist: 11, height: H + 2, yaw: -0.56 * L.st, look: { x, y: H - 1.2, z }, k: 3 }; };
  Object.defineProperty(P, 'waits', { get: () => first });
  return P;
}

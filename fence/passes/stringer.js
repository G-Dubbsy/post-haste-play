// fence/passes/stringer.js — wood fence: the 2x4 stringers between the posts, two or three in every bay. No three.js.
//
// Carry a 2x4 to its bay (that part walks by itself), then for each stringer, bottom to top:
//   1 Nail    the nailer comes onto the near end on the post. Tap ACT on the ring.
//   2 Level   the 4 ft level lies on it and the far end floats up and down. W / S bring it level, ACT nails it when the ring lights up.
// A friend holding the far end (two players: stand at it and hold ACT) keeps it still and brings it level by itself.
// A stringer nailed out of level stays crooked in the finished fence (fence/woodview.js draws it from b.ws).
// On the bay: ws = [tilt in degrees of each stringer nailed, bottom up], wt = the one in your hands (null: none), wf = which post
// is the near end (1: the run's far post of the bay), wq = the bay's stringer quality. On the run: wood.st once all are up,
// wood.at = the bay being worked (for the friend who holds it).
import { clamp, lane, brake, wob, mine, handOn, shaky } from './common.js';
import { beatQ, fallQ, beatBands, fallBands, row, tighten } from '../grade.js';
import { standOn } from '../route.js';
import { rowsAt } from '../wood.js';

const LANE = 2.2, PAY = [3, 6], GUN = 0.65;

export function makeStringer(ctx, run, rev = false) {
  const f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), rows = rowsAt(f.spec), R = rows.length;
  const bays = run.bays.map((id, j) => ({ b: f.bays[id], j })); if (rev) bays.reverse();
  const todo = bays.filter((o) => (o.b.ws?.length || 0) < R && mine(ctx, o.b)), total = bays.length * R;
  const P = { kind: 'stringer', wood: true, run, side, progress: 0, done: !todo.length, phase: 'walk', bay: todo[0] || null, t: 0, err: null, tilt: 0, help: 0, row: 0 };
  let spot = 1, n = 0, wait = 0, travel = 0, tries = 0, vel = 0, seed = run.id * 31 + 7, nq = 0;
  const gun = () => (ctx.has?.('nailer') === false ? 'hammer' : 'nailer');
  const knock = () => (gun() === 'hammer' ? 'knockNail' : 'nail');
  const count = () => bays.reduce((a, o) => a + (o.b.ws?.length || 0), 0);
  const mid = (o) => { const m = (run.at[o.j] + run.at[o.j + 1]) / 2; return rev ? run.len - m : m; };
  /** [near post, far post] as you walk this way. */
  const ends = (o) => { const a = f.posts[run.posts[o.j]], c = f.posts[run.posts[o.j + 1]]; return rev ? [c, a] : [a, c]; };
  P.enter = (st) => { standOn(f, L, st, LANE); return L.at(clamp(P.bay ? mid(P.bay) : L.along(st), 0.8, L.len - 0.8), L.st * LANE); };
  P.progress = count() / total;
  const next = () => { n++; P.bay = todo[n] || null; P.phase = 'walk'; run.wood.at = -1; if (!P.bay) { if (bays.every((o) => (o.b.ws?.length || 0) >= R)) run.wood.st = true; P.done = true; P.progress = 1; } };
  const start = (o) => { const b = o.b; b.ws ||= []; P.row = b.ws.length; b.wf = rev ? 1 : 0; P.phase = 'nail'; travel = 0; tries = 0; nq = 0; run.wood.at = b.i; };
  const near = (o, up) => { const [a] = ends(o), sg = 1; return { x: a.x + L.ux * sg * 0.2, z: a.z + L.uz * sg * 0.2, y: rows[P.row] ?? up }; };
  const far = (o) => { const [, c] = ends(o); return { x: c.x - L.ux * 0.2, z: c.z - L.uz * 0.2, y: rows[P.row] }; };

  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; const o = P.bay, b = o.b, act = input.act || {}; P.err = null; player.mode = 'walk';
    if (P.phase === 'walk') {
      if ((b.ws?.length || 0) >= R) return next(); const d = mid(o) - L.along(player); player.pose = 'carry'; player.carry = 'twoby';
      player.path = d >= 0 ? { ...L.path(-4, L.len + 4, L.st * LANE, brake(d + 0.05, 8)), auto: true } : { ...L.path(L.len + 4, -4, -L.st * LANE, brake(0.05 - d, 8)), auto: true };
      if (Math.abs(d) < 0.4) { start(o); wait = 0.2; } return;
    }
    const [a, c] = ends(o); player.path = { ax: player.x, az: player.z, bx: (a.x + c.x) / 2, bz: (a.z + c.z) / 2, side: 0, max: 0 };
    if (P.phase === 'fix') { player.pose = 'tie'; player.carry = gun(); if ((wait -= dt) <= 0) drive(o); return; }
    if (wait > 0) { wait -= dt; player.pose = 'idle'; return; }
    P.help = ctx.help?.() || 0;
    if (P.phase === 'nail') {                                    // 1: the near end onto the post
      player.pose = 'tie'; player.carry = gun(); b.wt = 0; travel += dt * (1.25 + 0.5 * ctx.flow()) * (ctx.pace?.('stringer') ?? 1); const HD = handOn(ctx, 'stringer'); spot = HD.spot; P.err = travel - GUN + shaky(HD, seed + b.i * 3 + P.row, P.t, 0.3);
      if (act.pressed && P.err > -0.5) {
        const tap = beatQ(P.err, 0.3, spot), less = 1 - 0.15 * Math.min(2, tries), w = near(o); nq = tap * less; ctx.hit(tap, PAY[0], { x: w.x, y: w.y + 1, z: w.z }, false, less); ctx.emit(knock(), { ...w, q: nq }); ctx.kick(0.08);
        const s = wob(seed + P.row * 13 + b.i * 7, P.t) > 0 ? 1 : -1; P.tilt = b.wt = s * (2.2 + 3.5 * (1 - nq) + 1.5 * f.hard); vel = 0; P.phase = 'level'; wait = 0.12;
      } else if (act.pressed || P.err > 0.55) { tries++; travel = 0; ctx.miss(0.7); wait = 0.15; }
      return;
    }
    // 2: the far end floats; hold it level and nail it
    const my = input.my || 0, drift = (0.6 + 1.4 * f.hard) * (1 - 0.8 * P.help); player.pose = (rows[P.row] ?? 2) < 2 ? 'stoop' : 'set'; player.carry = null;      // both hands on the level (play/toolview.js)
    vel += (-my * 7 - vel) * Math.min(1, dt * 7); P.tilt = clamp(P.tilt + vel * dt + wob(seed + P.row * 5 + b.i, P.t * 0.8) * drift * dt * 3 - P.tilt * P.help * dt * 2.2, -9, 9); b.wt = P.tilt; P.err = -Math.abs(P.tilt) * 0.15;
    if (act.pressed) { P.phase = 'fix'; wait = 0.16; fixed = P.tilt; }
  };
  let fixed = 0; const drive = (o) => {                          // the level comes off and the nailer goes on
    const b = o.b, [a, c] = ends(o); P.tilt = fixed;
    const q = fallQ(P.tilt, 0.35, 3.2), w = far(o), all = 0.35 * nq + 0.65 * q; b.ws.push(Math.round(P.tilt * 100) / 100); b.wsq = ((b.wsq || 0) * (b.ws.length - 1) + all) / b.ws.length; b.wt = null;
    ctx.hit(q, PAY[1], { x: w.x, y: w.y + 1, z: w.z }); ctx.emit(knock(), { ...w, q }); ctx.kick(0.12); P.progress = count() / total;
    if (b.ws.length >= R) { ctx.emit('railJoin', { x: (a.x + c.x) / 2, y: rows[R - 1], z: (a.z + c.z) / 2, q: b.wsq, wood: true }); next(); } else { P.row = b.ws.length; P.phase = 'nail'; travel = 0; tries = 0; wait = 0.25; }
  };
  const step = (k, t) => `${t} (step ${k} of 2)`;
  P.guide = () => {
    const o = P.bay; if (!o) return { x: 0, z: 0, label: '' }; const [a, c] = ends(o), m = { x: (a.x + c.x) / 2, z: (a.z + c.z) / 2, y: rows[P.row] ?? 2 };
    if (P.phase === 'walk') return { ...m, label: 'Carry the 2x4 to its bay' }; if (P.err == null) return { ...m, label: '' };
    const which = R === 3 ? ['bottom', 'middle', 'top'][P.row] : ['bottom', 'top'][P.row];
    if (P.phase === 'nail') return { ...near(o), ring: true, err: P.err, bands: tighten(beatBands(0.3), spot), key: ['Space', step(1, `tap as the nailer comes onto the ${which} stringer`)] };
    return { ...far(o), ring: true, err: P.err, bull: P.tilt * 0.15, bands: fallBands(0.35, 3.2, 0.15), live: [row('Level', P.tilt, fallBands(0.35, 3.2))], hold: Math.abs(P.tilt) < 0.6, key: ['W S', P.help ? 'your friend is holding it. Nudge it level' : 'hold the far end level'], or: ['Space', step(2, 'nail it when the ring lights up')] };
  };
  P.cam = () => { const o = P.bay; if (!o || P.phase === 'walk') return { dist: 12, height: f.spec.height + 3, yaw: -0.4 * L.st, look: null, k: 2.4 }; const [a, c] = ends(o); return { dist: 11, height: f.spec.height + 2.2, yaw: -0.55 * L.st, look: { x: (a.x + c.x) / 2, y: f.spec.height * 0.5, z: (a.z + c.z) / 2 }, k: 3 }; };
  P.pause = () => { if (P.bay) P.bay.b.wt = null; run.wood.at = -1; return true; };
  P.lane = L;
  return P;
}

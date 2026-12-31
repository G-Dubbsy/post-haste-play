// fence/passes/mesh.js — walk the roll out, then the one big pull. No three.js.
//
// The tension bar and bands are already on at the post you start from. Walk the roll down the OUTSIDE of
// the posts. Keep it straight and it runs away nicely; let it wander and it drags and leaves slack.
// At the other end the come-along goes on. Tap ACT: every tap takes some slack out, between taps it runs back a bit, the bar
// climbs to the bands, the end post starts to give. Stop tapping right there and the whole side snaps tight.
// Tap on too long and you drag the post over, for good.
// A player on his own feet has the version of plans/NEXT-fun.md 3.5 (N below, handy() in fence/now/grammar.js): tap it up and stop. A moment after his last tap an arc shows on the handle and fills, and when it is
// full it locks. Any tap clears it. No walk key locks or drops anything, and nobody walks him. Everybody else has what follows.
// Since 2026-12-26 (fence/vary.js) it does not lock by itself: tap it up, then press and hold to keep the tension till it locks. In the groove one long press does all of it: it pulls while he holds, and locks where he lets go.
import { clamp, lerp, near, ramp, wob, lane, pullTo, AWAY, handOn, stretch, pullJump, STRETCH, TAP, makeCrank, tapPace } from './common.js';
import { leanRight, faceOf, lowOf, highOf } from '../model.js';
import { note, row, tighten, inBands, zone, stepOf, GRADES, PERFECT } from '../grade.js'; import { greenEnds } from '../aged.js';
import { makeFling, flingOf } from './fling.js'; import { VARY, how, count } from '../vary.js';
import { handy, inGroove, quickOf } from '../now/grammar.js'; import { toolOf, widen } from '../now/tool.js'; import { PULL as DIAL, GRAB } from '../now/dials.js';

const SLIPS = [0.32, 0.6], LANE = 2.3, PUSH = 2.2, SNAP_S = 0.8, OFF = 2.8, D2R = Math.PI / 180, BREAK = 1.24;
/** Past this the come-along lets go with a bang and throws whoever is on it back down the run. */
export const MESH_BREAK = BREAK;
/** How far off 1 each step of a pull ends: [too loose, too tight]. */
export const PULL = [[0.05, 0.115, 0.205, 0.295], [0.044, 0.08, 0.13, 0.18]], pullWord = (T, bands = PULL) => (zone(T - 1, bands) === PERFECT ? '' : T < 1 ? 'too loose' : 'too tight');
const ROLL = 0.2, rolled = [0.41, 0.62, 0.92, 1.21];      // how much of the pay is for rolling it straight, and how far off line each step of that ends
/** How good a pull is: 1 = the bar is right at the bands. */
export const pullQ = (T, bands = PULL) => inBands(T <= 1 ? clamp(1 - (0.975 - T) / 0.36) : clamp(1 - (T - 1.03) / 0.2), T - 1, bands);
/** The scale of a pull this long, with that come-along: { S how fast it comes up, bands, edge past which the post goes over }. */
export const pullScale = (len, H, even) => { const S = stretch(len, even), bands = tighten(PULL, Math.max(STRETCH.least, S.room * H.spot)); return { S, bands, edge: 1 + Math.max(0.045, bands[1][0]) }; };

/** What it says while he pulls by hand, for mesh and farm wire. how: fence/vary.js. In the zone it says to hold, and the dial fills while he does. */
export const words = (P, best, edge, first, last) => {
  const T = P.T, over = T > edge; if (P.how === 'full') return { label: over ? last : P.lock > 0 ? 'Hold it...' : best ? 'Now hold Space!' : T < 0.05 ? first : 'Keep tapping', vary: P.phase === 'pull' && (best || P.lock > 0) ? { k: 'lock', v: P.lock, best } : null };
  if (P.how === 'short') return T < 0.05 ? { label: '', key: ['Space', 'hold to pull, let go in the bright part'] } : { label: over ? 'Let go! Too tight!' : best ? 'Let go!' : 'Keep holding' }; return { label: T < 0.05 ? first : over ? last : best ? 'Stop there!' : 'Keep tapping' };
};

// ── the pull as a player does it, for mesh and farm wire ──
/** The same for a player on his feet (fence/now/tool.js): PERFECT and GOOD are open as long as his come-along's level says, however slow it pulls. */
export const pullScaleOf = (len, tool, even) => { if (tool.through === 1) return pullScale(len, { spot: 1 }, even); const S = stretch(len, even), bands = widen(PULL, S.room * tool.through); return { S, bands, edge: 1 + Math.max(0.045, bands[1][0]) }; };
/** The sides that threw him once (their run.mesh): the next go starts at DIAL.back and is OKAY at the most. Only this page knows it, it is not saved and not sent. A side begun from nothing is clean again, and hired men have none of it. */
export const flung = new WeakSet();
/** What a pull is worth: OKAY at the most after it let go. */
export const capped = (M, q) => (flung.has(M) ? Math.min(q, GRADES[2].q) : q);
/** His come-along in the groove (play/groove.js): the scale is what it always is, and every tap pulls so much further. tool: { pace, wide, shake, tap }. rate: how fast it comes up near the top, a second. bands: the scale. */
export const inTune = (ctx, job, tool, rate, bands) => { const tap = tool.tap ?? TAP.most, quick = quickOf(ctx, job, Math.min(tap, rate / (TAP.pace - TAP.lose) / (bands[0][0] + bands[1][0]))); return { quick, pace: tool.pace * quick, tap: tap * quick }; };
/** Where he is slid to when the work takes hold of him: s, r along and off the lane, but never more than GRAB.slide along it. */
export const beside = (L, player, s, r) => { const a = L.along(player); return L.at(a + clamp(s - a, -GRAB.slide, GRAB.slide), r); };
/**
 * The scale on the name plate: a row of twelve dots that fills as it gets tighter, all of them in the colour of the grade it has just now. The first four are the slack, then one for each step up to PERFECT, and four for too tight.
 */
export function scale(T, bands, out = []) {
  const [lo, hi] = bands, from = 1 - lo[3], n = T < from ? Math.min(4, Math.floor(Math.max(0, T) / from * 4)) : 4 + (T <= 1 + hi[0] ? 1 + (T >= 1 - lo[2]) + (T >= 1 - lo[1]) + (T >= 1 - lo[0]) : 5 + (T > 1 + hi[1]) + (T > 1 + hi[2]) + (T > 1 + hi[3])), k = zone(T - 1, bands);
  out.length = 12; for (let i = 0; i < 12; i++) out[i] = i < n ? k : -1; return out;
}
/**
 * The arc on the handle, and the lock. now: NEXT-fun.md 4.3. step() every step of the pull: true the moment it locks. since: seconds since his last tap (makeCrank). gauge: a wish for play/hud.js, to show the bar with the scale beside it; the dots on the plate say the same (scale).
 */
export function makeLock(job, tool) {
  const LOCK = DIAL.show + (DIAL.lock - DIAL.show) / tool.pace;      // a worn one takes longer to bite
  const M = { to: LOCK, lead: LOCK - DIAL.show, x: 0, y: 0, z: 0, big: 1 }, last = { step: 0, side: 0, age: 9, to: 0, miss: false, n: 0, x: 0, y: 0, z: 0, big: 1, lead: LOCK - DIAL.show, hold: 1 };
  const now = { job, name: '', how: 'press', state: 'start', i: 0, marks: [], bands: [[0, 0, 0, 0], [0, 0, 0, 0]], hold: null, lit: 0, last: null, run: 0, hot: false, dots: [], sum: null, shot: null, left: '', say: '', gauge: true, tool: tool.title }; let tapped = false;
  return {
    now, /** What it runs back in the time it takes to bite: a worn one takes longer over it, but slips no further. */ slip: (d) => (d < 0 && now.hold !== null ? d * Math.min(1, tool.pace) : d), get full() { return now.hold || 0; }, get shows() { return now.state === 'go' || (now.state === 'done' && last.age < 0.5); },
    step(tap, since, T, G, at) {
      now.state = 'go'; if (tap) tapped = true; const on = tapped && T >= DIAL.least && since >= DIAL.show - 1e-9, k = zone(T - 1, G.bands);
      now.hold = on ? clamp((since - DIAL.show) / (LOCK - DIAL.show)) : null; now.how = on ? 'hold' : 'press'; now.lit = k === PERFECT ? 2 : k === PERFECT - 1 ? 1 : 0; now.marks.length = 0; if (on) { Object.assign(M, at); M.to = Math.max(0, LOCK - since); now.marks.push(M); } scale(T, G.bands, now.dots);
      now.say = T > G.edge ? (on ? 'It locks too tight' : 'Stop! It is going to give!') : !on ? (k === PERFECT ? 'Stop there!' : '') : k === PERFECT ? 'Leave it now, it locks' : T < 1 ? 'It locks loose. Tap for tighter' : 'It locks a bit tight';
      return on && since >= LOCK - 1e-9;
    },
    /** It is locked and worth q. */
    lock(q, at) { Object.assign(last, at, { step: stepOf(q), side: 0, age: 0, to: 0, hold: 1 }); last.n++; now.last = last; now.hold = null; now.marks.length = 0; now.lit = 0; now.say = ''; now.state = 'done'; },
    age(dt) { last.age += dt; }, clear() { tapped = false; now.hold = null; now.how = 'press'; now.marks.length = 0; now.lit = 0; now.say = ''; },
    left() { this.clear(); now.left = 'Left off here'; },
  };
}

export function makeMesh(ctx, run, rev = true) {
  const N = handy(ctx, run), foot = !!ctx.foot?.(), f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), M = run.mesh, inR = -L.inR * faceOf(f), out = -inR, Y0 = lowOf(f, run);      // inR: the side of the posts the mesh is not on
  const posts = run.posts.map((i) => f.posts[i]), bays = run.bays.map((i) => f.bays[i]);
  if (rev) { posts.reverse(); bays.reverse(); }
  const at = rev ? run.at.map((s) => run.len - s).reverse() : [...run.at], end = posts[posts.length - 1];
  const P = { kind: 'mesh', run, side, progress: 0, done: false, phase: 'roll', m: 0, d: 0, dv: 0, v: 0, T: 0, gap: 0, t: 0, flex: 0, over: 0 };
  const left = M.state !== 'none' && M.state !== 'tight'; if (!left) Object.assign(M, { state: 'rolling', from: rev ? 1 : 0, rolled: 0, slack: 1.1 + run.len * 0.012, drift: [0], T: 0, front: 0, snapT: 0, tremble: 0 });
  // The roll gets knocked at every post, and worse where the post was set badly.
  const bumps = posts.slice(1, -1).map((p, i) => ({ s: at[i + 1], k: (wob(p.id + 3, 4.4) > 0 ? 1 : -1) * (1.7 + 3.4 * (1 - (p.setQ ?? 1))) }));
  let G = pullScale(run.len, handOn(ctx, 'mesh')), pull = 0, bi = 0, click = 0, snapAt = 0, passed = 0, over0 = 0, sumD = 0, rustle = 0, rigT = 0, creak = 0, fl = null; const C = makeCrank(), HD = VARY.mesh; P.lock = 0; const tool = toolOf(ctx, 'mesh'), K = N ? makeLock('mesh', tool) : null; if (N) { P.now = { ...K.now, state: 'done', marks: [], dots: [] };      /* nothing to show while he rolls it out (that has its own bar and words, as before): the name plate comes up the moment the pull starts */ } if (!left) flung.delete(M);
  if (left) {                                                                   // somebody started this one
    P.m = M.rolled; P.d = (M.rollD || 0) * inR; P.T = pull = M.T; while (bi < bumps.length && P.m > bumps[bi].s) bi++; sumD = M.drift.reduce((a, d) => a + Math.abs(d), 0);
    if (M.state !== 'rolling') { P.rollQ = clamp(1.28 - sumD / M.drift.length * 0.85); P.phase = M.state === 'snap' ? 'snap' : 'rig'; if (P.phase === 'snap') { P.pullQ = pullQ(P.T, G.bands); M.snapT = f.t; } }
  }
  // The old rusty come-along: it squeals, and twice on the way up the pawl lets go of a tooth. The first levels after it only squeak (shared/skins.js: rough)
  let teeth = 0, squeal = 0; const rust = (e) => { const r = ctx.rough?.('mesh') || 0; if (!r) return; if (pull < 0.1) teeth = 0; if (P.t > squeal) { squeal = P.t + 0.5 / r; ctx.emit('squeak', { x: e.x, y: Y0 + 2.5, z: e.z, q: 0.6, low: 1, gain: r }); } if (r >= 1 && pull > SLIPS[teeth]) { teeth++; pull -= 0.08; ctx.emit('ratchet', { x: e.x, y: Y0 + 2.5, z: e.z, q: 0.8 }); ctx.kick(0.3); } };
  const base = leanRight(end, L.ux, L.uz), q0 = end.q ?? 1, drag = () => P.over * 34 * (1.5 - 0.5 * q0);

  // where he stands to pull: past the end post, or just short of it when a wall or the neighbour's fence is right there
  const far = (!f.freeAt || f.freeAt(...L.at(L.len + 3.3, out * 1.4))) && !f.wallTo?.(...L.at(L.len - 1.2, out * 1.4), ...L.at(L.len + 3.3, out * 1.4)) ? 1.3 : -1.2;
  P.enter = () => (P.phase === 'roll' ? L.at(Math.max(-1.2, P.m - PUSH), out * LANE) : L.at(L.len + far - 0.2, out * 1.4));

  /** The handle of the come-along. */
  const grip = () => ({ x: end.x, y: Y0 + 3.4, z: end.z });
  let stood = null, face = 1;      // N: where he stands to pull
  P.update = (dt, { input, player }) => {
    if (P.done) return;
    P.t += dt; K?.age(dt);
    const s = L.along(player), mx = input.mx || 0;
    player.mode = 'walk'; player.carry = null;
    if (P.phase === 'roll' && foot) {                                             // he pushes it, and where he walks is where it goes: every post knocks it, and him, sideways
      if (!P.on) { player.pose = 'pull'; P.onIt = true; if (N && !P.from) P.from = beside(L, player, clamp(P.m - PUSH, -1.2, L.len), out * LANE); if (!pullTo(P, player, ...(P.from || L.at(clamp(P.m - PUSH, -1.2, L.len), out * LANE)), dt)) return; P.on = true; P.onIt = false; }
      const r = (player.x - L.ox) * L.rx + (player.z - L.oz) * L.rz - out * LANE, off = N && (Math.abs(r) > OFF || s > P.m + 0.6); P.off1 = off; if (!off) P.d = clamp(r, -1.9, 1.9); const straight = 1 - clamp(Math.abs(P.d) / 1.5), go = clamp((player.speed || 0) / 5), want = 3.1 + 4.2 * straight + 1.8 * ctx.flow();
      P.v = near(P.v, want, dt * (want > P.v ? 5 : 9)); player.pose = 'pull'; player.path = null; player.facing = 0; player.top = P.v; P.walks = true; P.want = () => { const [x, z] = L.at(L.len, out * LANE); return { x, z, h: Math.atan2(-L.ux, -L.uz) }; };
      if (N) { if (off) { player.pose = null; player.top = 12; return; } }      // it stays where he left it: only E is stopping
      else if (Math.abs(r) > AWAY - 1 || s < P.m - PUSH - AWAY) { P.quit = true; return; }
      if (s + PUSH > P.m) P.m = clamp(s + PUSH, 0, run.len); while (bi < bumps.length && P.m > bumps[bi].s) { P.dv += bumps[bi].k * 0.8; const [x, z] = L.at(P.m); ctx.emit('meshStep', { x, y: 0.3, z, q: straight, bump: true }); ctx.kick(0.12); bi++; }
      P.dv -= P.dv * 2.4 * dt; const push = (P.dv + wob(run.id + 31, P.m * 0.16) * 1.1 * go) * dt; player.x += L.rx * push; player.z += L.rz * push;
    } else if (P.phase === 'roll') {
      const straight = 1 - clamp(Math.abs(P.d) / 1.5), go = clamp((player.speed || 0) / 5);
      const want = 3.1 + 4.2 * straight + 1.8 * ctx.flow(); P.v = near(P.v, want, dt * (want > P.v ? 2.6 : 9));
      player.pose = 'pull'; player.path = L.path(-4, L.len + 4, out * LANE, P.v);
      P.m = Math.max(P.m, clamp(s + PUSH, 0, run.len));
      while (bi < bumps.length && P.m > bumps[bi].s) { P.dv += bumps[bi].k; const [x, z] = L.at(P.m); ctx.emit('meshStep', { x, y: 0.3, z, q: straight, bump: true }); ctx.kick(0.12); bi++; }
      P.dv += (mx * 12 + wob(run.id + 31, P.m * 0.16) * 5.5 * go) * dt; P.dv -= P.dv * 2.4 * dt; P.d = clamp(P.d + P.dv * dt, -1.9, 1.9);
      if (Math.abs(P.d) >= 1.9) P.dv *= -0.2;
    }
    if (P.phase === 'roll') {
      const straight = 1 - clamp(Math.abs(P.d) / 1.5), go = clamp((player.speed || 0) / 5);
      while (M.drift.length <= P.m) { M.drift.push(P.d * inR); sumD += Math.abs(P.d); M.slack = Math.min(4.6, M.slack + Math.max(0, Math.abs(P.d) - 0.3) * 0.07); }
      M.rolled = P.m; M.rollD = P.d * inR;
      rustle -= go * dt; if (rustle <= 0 && go > 0.2) { rustle = 0.3; const [x, z] = L.at(P.m); ctx.emit('meshStep', { x, y: 0.5, z, q: straight }); }
      for (let i = 0; i < bays.length; i++) bays[i].mesh = clamp((P.m - at[i]) / (at[i + 1] - at[i]));
      P.progress = 0.6 * P.m / run.len;
      if (P.m >= run.len - 0.02) { P.phase = 'rig'; P.walks = N ? false : P.walks; M.state = 'limp'; P.rollQ = clamp(1.28 - sumD / M.drift.length * 0.85); ctx.hit(P.rollQ, run.len * 3.1 * ROLL, { x: end.x, y: 5, z: end.z }); ctx.emit('railStep', { x: end.x, y: Y0 + 2.5, z: end.z, q: 0.6, rig: true }); }
      return;
    }
    if (P.phase === 'fling') { if (fl.step(dt)) return; fl = null; P.phase = 'back'; if (foot) { P.quit = true; return; } }          // up again: walk back to the end post and pull again
    if (P.phase === 'back') { player.pose = 'walk'; player.path = { ...L.path(-4, L.len + far, out * 1.4, 9), auto: true }; if (s >= L.len + far - 0.5) P.phase = 'pull'; return; }
    if (P.phase === 'rig' && N) {                                                // he stays where he is, a step to it at the most, and the come-along goes on
      const sp = L.along(player); if (!stood) { stood = beside(L, player, clamp(sp, L.len - 1.9, L.len + far), out * 1.6); face = L.along({ x: stood[0], z: stood[1] }) < L.len - 0.5 ? 1 : -1; } P.gap = M.gap = M.slack; player.pose = 'walk'; P.onIt = true;
      if (!P.there) { if (!pullTo(P, player, ...stood, dt)) return; P.there = true; } P.onIt = false; hold(player); player.pose = 'tie'; rigT += dt; if (rigT > 0.45) { P.phase = 'pull'; P.now = K.now; K.now.state = 'go'; scale(P.T, G.bands, K.now.dots); ctx.emit('jobOpen', grip()); if (M.T > 0 && M.state === 'limp') M.state = 'pull'; }
      return;
    }
    if (P.phase === 'rig') {                                                     // past the post, and the come-along goes on
      rigT += dt; player.pose = 'walk'; player.path = { ...L.path(-4, L.len + far, out * 1.4, 7.5), auto: true }; P.gap = M.gap = M.slack;
      if (s >= run.len + far - 0.5 || rigT > 1.4) P.phase = 'pull';
      return;
    }
    if (!N) { player.path = L.path(L.len + far - 0.2, L.len + far, out * 1.4, 0); player.facing = -1; } else if (P.phase === 'pull') hold(player);
    if (P.phase === 'pull') {
      const tap = !!input.act?.pressed;
      const gust = wob(run.id + 77, P.t * 1.1) * 0.03 * clamp(P.T * 2);           // the wind leans on it while you pull
      if (N) tool.spent(); G = N ? pullScaleOf(run.len, tool) : G; const Q = N ? inTune(ctx, 'mesh', tool, 0.15 * G.S.rate * tool.pace, G.bands) : null, H = N ? { spot: tool.wide, jump: tool.shake, tap: Q.tap } : handOn(ctx, 'mesh'); G = N ? G : pullScale(run.len, H);                     // a short one comes up fast, a long one takes its time and forgives more
      const two = ctx.help?.() || 0; P.two = two;                                  // a second pair of hands: twice as quick, and half as careful
      if (pull <= 0 && !input.act?.down) P.how = how(ctx, 'mesh'); P.how ||= how(ctx, 'mesh'); if (N) P.how = 'old'; const way = P.how; P.dn = input.act?.down ? (P.dn || 0) + dt : 0; let locked = false;
      const rate = () => (pull < 0.45 ? 0.4 : lerp(0.4, 0.15, ramp(pull, 0.45, 0.95))) * G.S.rate * (1 + 0.9 * two) * (N ? Q.pace : tapPace(ctx.pace?.('mesh') ?? 1));
      const keep = way === 'full' && P.dn > HD.hold && pull > 0.1, one = way === 'short';
      if (keep || one) {                                                           // he holds it: nothing runs back, a rusty one gives a little
        if (tap && one) M.state = 'pull'; if (one ? P.dn > 0 : true) { C.since = 0; C.t += dt * (one ? 1 : H.jump); if (one) { pull = clamp(pull + rate() * dt, 0, BREAK); if ((click -= dt) <= 0) { click = 0.24; ctx.emit('pull', { x: end.x, y: Y0 + 2.5, z: end.z, q: clamp(P.T), over: P.T > 1.05 }); ctx.kick(0.06 + 0.16 * clamp(P.T)); } } else pull -= HD.slip * H.jump * dt; rust(end); }
        else { C.since += dt; if (P.T >= HD.from) locked = true; else if (pull > 0) pull = Math.max(0, pull - rate() * 0.5 * dt); }
        P.T = clamp(pull + pullJump(H, run.id + 13, C.t, pull) * (1 - clamp(P.lock)), 0, BREAK); player.pose = C.on && pull > 0 ? 'pull' : 'idle'; if (pull <= 0) M.state = 'limp';
        if (keep) { P.lock = P.T >= HD.from ? P.lock + dt / HD.lock : 0; locked = P.lock >= 1; }
      } else {
        P.lock = 0;
        const r = rate(), move = C.step(dt, tap, r, H, G.bands, pull); pull = clamp(pull + (N ? K.slip(move) : move), 0, BREAK); if (tap) M.state = 'pull'; else if (pull <= 0) M.state = 'limp';
        player.pose = C.on && pull > 0 ? 'pull' : 'idle'; if (C.on) rust(end); P.T = clamp(pull + pullJump(H, run.id + 13, C.t, pull) * (N ? 1 - K.full : 1), 0, BREAK); if (tap && N) ctx.emit('pawl', { ...grip(), q: clamp(P.T) }); if (tap) { ctx.emit('pull', { x: end.x, y: Y0 + 2.5, z: end.z, q: clamp(P.T), over: P.T > 1.05 }); ctx.kick(0.06 + 0.16 * clamp(P.T)); }
      }
      if (pull > G.edge && (creak -= dt) <= 0) { creak = lerp(0.55, 0.22, ramp(P.T, 1.045, BREAK)); ctx.emit('creak', { x: end.x, y: Y0 + 2.5, z: end.z, q: 0.5 + ramp(P.T, 1.045, BREAK) * 0.5 }); ctx.kick(0.1 + 0.25 * ramp(P.T, 1.045, BREAK)); }
      if (pull >= BREAK) { flingNow(player); return; }
      P.flex = ramp(P.T, 0.82, 1.0) * 1.1;                                        // the post gives a little before it goes
      P.over = Math.max(0, P.T - G.edge);
      M.T = P.T + gust; M.tremble = C.on ? clamp(P.T) ** 2 + 2.5 * ramp(P.T, 1.045, BREAK) : near(M.tremble, 0, dt * 3); P.gap = M.gap = M.slack * (1 - M.T);
      end.pull = { deg: P.flex + drag(), ux: -L.ux, uz: -L.uz };
      if (pull > G.edge && !over0) { over0 = 1; ctx.emit('bite', { x: end.x, y: 0, z: end.z, q: 0, post: true }); }
      P.progress = 0.6 + 0.3 * clamp(P.T);
      const leave = !N && Math.abs(input.my || 0) > 0.4 && C.since > 0.6 && P.T > 0.2; // good enough for you? walk away from it
      if (N) { locked = K.step(tap, C.since, P.T, G, grip()); K.now.hot = inGroove(ctx, 'mesh'); P.lock = K.full; }
      if (locked || (!N && way === 'old' && C.still && P.T >= 0.8) || leave) {
        const got = N ? capped(M, pullQ(P.T, G.bands)) : pullQ(P.T, G.bands); P.lock = 0; count(ctx, 'mesh', got); if (N) { K.lock(got, grip()); ctx.emit('jobDone', grip()); }
        P.phase = 'snap'; M.state = 'snap'; M.snapT = f.t; snapAt = P.t; P.pullQ = got; M.T = P.T; M.tremble = 0; if (greenEnds(f, run).length) ctx.emit('digNote', { text: 'The concrete at the end is still dark and wet. That post will lean by tomorrow', who: 'you' });
        if (P.over > 0) {                                                         // what you dragged over stays over
          const deg = drag(), k = Math.sin(base * D2R), x = -L.ux * Math.sin(deg * D2R) + L.rx * k, z = -L.uz * Math.sin(deg * D2R) + L.rz * k;
          end.lean = Math.asin(Math.min(0.5, Math.hypot(x, z))) / D2R; end.leanDir = Math.atan2(-x, -z); end.q *= 0.75;
        }
        end.pull = null;
        ctx.emit('meshSnap', { x: end.x, y: Y0 + 2.5, z: end.z, q: P.pullQ, len: run.len, T: P.T, two: P.two ? 1 : 0 }); ctx.kick(0.6 + 0.9 * P.pullQ);
      }
      return;
    }
    // ── the snap runs down the line ──
    const age = P.t - snapAt; M.front = clamp(age / SNAP_S) * run.len; if (!N) player.pose = age < 0.5 ? 'pull' : 'idle'; else if (age < 0.35) { hold(player); player.pose = 'pull'; } else if (!P.free1) { P.free1 = true; player.path = null; player.pose = 'idle'; player.facing = 0; player.top = 14; P.walks = true; P.want = null; }      // his feet are his own again while it runs down the line
    while (passed < bays.length && M.front >= run.len - at[bays.length - 1 - passed] - 0.01) {
      const i = bays.length - 1 - passed, b = bays[i]; passed++;
      b.tension = clamp(M.T, 0, 1.2); b.mesh = 1; b.meshQ = clamp(0.8 * P.pullQ + 0.2 * P.rollQ);
      const [x, z] = L.at((at[i] + at[i + 1]) / 2);
      posts[i].jolt = posts[i + 1].jolt = f.t;
      note(N && flung.has(M) ? 'it let go once' : pullWord(P.T, G.bands)); ctx.hit(P.pullQ, b.len * 3.1 * (1 - ROLL), { x, y: highOf(f, run) + 1, z }, passed > 1);
      ctx.emit('dirt', { x, y: 0.1, z, q: 0.8 * P.pullQ, soil: 'dust', color: '#b9a888' });
    }
    P.progress = 0.9 + 0.1 * clamp(age);
    if (age > SNAP_S + (N ? 0.3 : 1.5)) { M.state = 'tight'; M.front = run.len; player.facing = 0; P.done = true; P.progress = 1; }
  };
  /** It lets go with a bang. The post stays where you dragged it, the mesh goes slack, and you go down the run. */
  function flingNow(player) {
    if (N) { flung.add(M); K.clear(); }
    const deg = drag(), k = Math.sin(base * D2R), x = -L.ux * Math.sin(deg * D2R) + L.rx * k, z = -L.uz * Math.sin(deg * D2R) + L.rz * k;
    end.lean = Math.asin(Math.min(0.5, Math.hypot(x, z))) / D2R; end.leanDir = Math.atan2(-x, -z); end.q *= 0.75; end.pull = null; end.jolt = f.t;
    ctx.emit('meshSnap', { x: end.x, y: Y0 + 2.5, z: end.z, q: 1, len: run.len, T: P.T, two: 0, broke: 1 }); ctx.emit('bite', { x: end.x, y: 0, z: end.z, q: 0, post: true }); ctx.kick(1.4); ctx.miss(0.2, 'too tight, it let go');
    const d = Math.min(flingOf(f.hard, run.len), N ? Math.max(2, L.along(player) + 4) : L.len + 5.2), was = pull; P.T = pull = N ? DIAL.back : 0; M.T = P.T; M.state = N ? 'pull' : 'limp'; M.tremble = 0; P.flex = 0; P.over = 0; over0 = 0; C.reset(); P.flung = (P.flung || 0) + 1; P.broke = was;
    fl = makeFling(player, { ux: -L.ux, uz: -L.uz, d }); P.phase = 'fling'; ctx.emit('fling', { x: player.x, y: 3, z: player.z, d, who: 'you' });
  }
  P.pause = () => P.phase === 'roll' || P.phase === 'pull' || P.phase === 'back' || (N && P.phase === 'rig');
  /** He stands still, whatever he presses. */
  function hold(player) { player.path = { ax: player.x, az: player.z, bx: player.x + L.ux, bz: player.z + L.uz, side: 0, max: 0 }; player.facing = face; }
  if (N) P.leave = () => { if (P.done || P.phase === 'back' || P.phase === 'fling') return; K.left(); M.tremble = 0; const [x, z] = L.at(P.m); ctx.emit('jobLater', { ...(P.phase === 'roll' ? { x, y: 3, z } : grip()), text: K.now.left }); };
  P.guide = () => {
    if (P.phase === 'roll') { const [x, z] = L.at(P.m, 0); return { x, z, label: P.off1 ? 'Back to the roll' : Math.abs(P.d) > 0.7 ? (P.d > 0 ? 'Steer left' : 'Steer right') : 'Walk the roll', err: P.d, live: [row('Straight', P.d, rolled)] }; }
    if (P.phase === 'fling') return { x: end.x, z: end.z, label: fl && fl.d > 5 ? 'Whoa!' : 'Too far!' };
    if (P.phase === 'back') return { x: end.x, z: end.z, y: Y0 + 2.5, label: 'Back to the end post. Pull it again' };
    if (P.phase === 'pull' || P.phase === 'rig') return { x: end.x, z: end.z, y: Y0 + 2.5, ...words(P, zone(P.T - 1, G.bands) === PERFECT, G.edge, 'Tap Space to pull', 'Stop! It is going to give!'), T: P.T, gap: P.gap, on: P.phase === 'pull', live: P.phase === 'pull' && P.T > 0.05 ? [row('Pull', P.T - 1, G.bands, { fill: true })] : null, ...(N && K.shows ? { y: Y0 + 3.4, now: K.now } : null) };
    return { x: end.x, z: end.z, label: '', ...(N && K.shows ? { y: Y0 + 3.4, now: K.now } : null) };
  };
  // Rolling: off to the side, so you see it pour out behind. Pulling: low at the end post, looking back down the whole side.
  P.cam = () => {
    if (P.phase === 'roll') { const [x, z] = L.at(P.m - 5); return { dist: 14, height: 5.6, yaw: -0.62 * out, look: { x, y: 2.2, z }, k: 2.4 }; }
    const [x, z] = L.at(run.len - 7.5, 0), [px, pz] = L.at(run.len + 5.2 - 0.5 * clamp(P.T), out * 7.6);
    return { pos: { x: px, y: 4.5, z: pz }, look: { x, y: 2.7, z }, k: P.phase === 'rig' ? 2.6 : 3.4 };
  };
  P.lane = L; P.row = out * LANE;
  return P;
}

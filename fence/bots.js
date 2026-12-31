// fence/bots.js — three pretend players, for the check and for letting the page play itself. No three.js.
// They go by what a person can see, a fifth of a second late, with shaky hands.
import { makeRng } from '../shared/rng.js';
import { clamp } from './passes/common.js'; import { VARY } from './vary.js';
import { woodBot } from './woodbots.js';
import { makeTearBot } from './tearbot.js';
import { makeTempBot, TEMP_PASS } from './tempbots.js';
import { makeFarmBot, FARM_PASS } from './farmbots.js'; import { makeHands, SPREAD } from './now/hands.js'; import { mastTo } from './passes/drive.js';

export const SKILL = {
  good: { lag: 0.17, hand: 0.035, steer: 1.0, dead: 0.5, shy: 0.74, late: 0.0, pour: 0.02 },
  sloppy: { lag: 0.30, hand: 0.09, steer: 0.75, dead: 1.9, shy: 1.2, late: 0.04, pour: 0.12 },
  bad: { lag: 0.42, hand: 0.18, steer: 0.4, dead: 4.0, shy: 9, late: 0.1, pour: 0.3 },
};
/** own: hands of his own, for a hired man (fence/hired.js). */
export function makeBot(level = 'good', seed = 7, own = null) {
  const K = own || SKILL[level], R = makeRng(seed), seen = [];
  const temp = makeTempBot(level, K, R);      // temp fence panels: fence/tempbots.js
  const farm = makeFarmBot(level, K, R);      // farm fence: fence/farmbots.js
  const hands = makeHands({ ...SPREAD[level], seed: seed + 101 });      // the new passes (P.now): fence/now/hands.js
  const tear = makeTearBot(K, R, level); let wm = null, t = 0, ease = 0, goal = null, lineT = 0, aim = null, target = null, hit = false, tap = 0, was = null, stood = null, cutTo = null;
  /** Drive to a mark like a person: swing round in front of it, face it, creep up, and call it close enough. */
  function lineUp(P, st, out, dt) {
    out.my = 0; const p = P.post; if (!p || P.check || P.phase !== 'drive') return; const f = P.fence, sd = f.sides.find((s) => s.posts.includes(p.id)), i = sd.posts.indexOf(p.id), e = i === 0 ? 1 : i === sd.posts.length - 1 ? -1 : 0, l = Math.hypot(1, e), wx = (sd.nx + sd.ux * e) / l, wz = (sd.nz + sd.uz * e) / l;
    if (!goal || goal.p !== p || P.lined !== goal.n) { goal = { p, n: P.lined, go: true }; lineT = 0; } lineT += dt; const turn = (x, z) => { const d = Math.atan2(-(x - st.x), -(z - st.z)) - st.heading; return Math.atan2(Math.sin(d), Math.cos(d)); }, dx = st.x - p.mx, dz = st.z - p.mz, D = Math.hypot(dx, dz);
    if (goal.go && (dx * wx + dz * wz) / D > 0.82 && D > 5.2 && D < 14) goal.go = false;
    if (goal.go) { const x = p.mx + wx * 9.5, z = p.mz + wz * 9.5, h = turn(x, z); out.mx = Math.abs(h) > 0.08 ? -Math.sign(h) : 0; out.my = Math.abs(h) < 0.5 ? 1 : 0; if (Math.hypot(x - st.x, z - st.z) < 1.8 || lineT > 14) { goal.go = false; lineT = 0; } return; }
    const h = turn(p.mx, p.mz), off = D - 5.5, close = 0.22 + K.hand * 3; out.mx = Math.abs(h) > 0.035 ? -Math.sign(h) * Math.max(0.4, Math.min(1, Math.abs(h) * 4)) : 0; out.my = Math.abs(h) < 0.2 && Math.abs(off) > 0.1 ? Math.sign(off) * Math.max(0.4, Math.min(1, Math.abs(off) * 0.4)) : 0;
    out.act = P.near < close || (lineT > 9 && P.near < 1.4); if (out.act) out.mx = out.my = 0; else if (lineT > 12) { goal.go = true; lineT = 0; }
  }
  /** The other hands (fence/vary.js). Ties: left and right, a little quicker or slower every time. Rings: hold, and let go about when it is shut. */
  const V = { b: null, from: 0, skip: false, gap: 0, to: 1, n: -1 };
  function varied(P, out, player) {
    const b = P.beat, v = Math.max(1, player.speed || 0); if (b !== V.b) { V.b = b; V.n = -1; V.from = (P.walks ? 0.75 : -1) + R.bell() * K.hand * 2; V.skip = level === 'bad' && !P.waits && R.chance(0.16); V.to = Math.max(0.45, 1 + (R.bell() * K.hand * 1.6 + K.late * R.next()) / VARY.ring.time); }
    if (!b || (V.skip && !P.walks)) return; const at = P.walks ? Math.abs(P.hand - b.s) < V.from + 0.4 : P.hand - b.s >= (P.waits ? -0.2 : V.from); void v;
    if (P.kind === 'rings') { if (P.sq) out.act = P.sq.k < V.to; else out.act = at && (tap = -tap) > 0; if (!P.sq && !tap) tap = 1; return; }
    const T = P.tw; if ((T ? T.n : 0) !== V.n) { V.n = T ? T.n : 0; V.gap = Math.max(0.09, 0.1 + K.lag * 0.32 + R.bell() * K.hand * 1.3); } out.mx = !T ? (at && Math.floor(t * 12) % 2 === 0 ? -1 : 0) : T.t >= V.gap ? -T.side : 0;
  }
  /** Driven posts: fence/passes/drive.js. The ladder where it takes one, up, down to the ring, plumb on the way, and pushed back in a rock. */
  function driveBot(P, S, out, steer, st = null) {
    out.my = 0; out.alt = false; if (P.phase === 'climb') { out.my = 1; out.mx = steer(S.lean, 0.9); return; }
    if (P.phase === 'lset') { if (P.post !== stood) { stood = P.post; hit = false; aim = R.bell() * K.hand * 1.4 + K.late; } if (!hit && P.err !== null && P.err >= aim && P.err < 0.4) { hit = true; tap = 0.06; } tap -= 1 / 60; out.act = tap > 0; if (hit && tap < -0.8) hit = false; return; }
    if (P.phase === 'ride') { const p = P.post, f = P.rig?.(); if (!p || !f || !st) return; const o = p.state === 'post' ? mastTo(f, st, p.x, p.z) : mastTo(f, st, p.mx, p.mz); out.mx = o.mx; out.my = o.my; out.act = o.act && !!P.can && Math.floor(t * 5) % 2 === 0; return; }
    if (P.phase === 'walk' || P.phase === 'stand' || P.phase === 'mount') { out.act = P.near < 0.3 && Math.floor(t * 6) % 2 === 0; if (P.post !== target) { target = P.post; aim = R.bell() * K.hand * 0.3; hit = false; if (level === 'bad') aim = R.range(-0.32, 0.14); } return; }
    if (P.frame && level !== 'bad' && P.deep > P.target + (P.phase === 'deep' ? 0.02 : 0.12)) { out.alt = true; return; }      // too low: back up to the mark, and off
    if (P.phase === 'deep') { out.alt = !P.frame && level !== 'bad'; out.act = !out.alt && Math.floor(t * 6) % 2 === 0; return; }
    if (!(Math.abs(aim) < 0.4)) aim = R.bell() * K.hand * 0.3; const v = P.rock ? 0.05 : 0.2; out.act = P.deep < P.target + (aim || 0) - v * K.lag * 0.7; out.mx = steer(S.lean, 0.9);
    if (out.act && P.be !== null && P.be !== undefined) { if (P.be < beatWas) beatAim = level === 'bad' && R.next() < 0.5 ? 9 : R.bell() * K.hand * 1.2 + K.late * 0.7; beatWas = P.be; if (P.be > beatAim - 0.1 && P.be < beatAim) out.act = false; }      // on the beat: he lifts his finger and presses as the ring closes
    if (!out.act && (P.frame || P.deep < P.target - 0.1)) out.my = 1;      // P.frame: a player's hands, it is finished when he walks on
  }
  let beatAim = 0, beatWas = 9, grabbed = null, soft = null, stop = 0, tapN = 0;
  /** Down the string: one press, a look, and the next. */
  const nudge = (v, dt) => { tapN -= dt; if (tapN > 0.13 + K.lag * 0.5) return -Math.sign(v); if (tapN > 0 || Math.abs(v) < 0.5 + K.dead * 0.4) return 0; tapN = 0.17 + K.lag; return -Math.sign(v); };
  return (dt, B, player) => {
    t += dt; const P = B.pass, out = { mx: 0, my: 1, act: false };
    if (!P) return { ...out, my: 0 }; if (P.now) return hands(dt, P, player, out);
    if (tear.has(P.kind)) return tear.step(dt, P, player, out);      // tear out and replace: fence/tearbot.js
    if (was !== P) { was = P; aim = null; target = null; seen.length = 0; ease = tap = 0; }
    if (TEMP_PASS.has(P.kind)) return temp(dt, P, out);
    if (FARM_PASS.has(P.kind)) return farm(dt, P, out);
    seen.push({ t, lean: P.lean, load: P.load, side: P.sight ? (P.post?.off || 0) * (P.lane?.inR || 1) : 0, deep: P.depth, d: P.d, phase: P.phase, post: P.post });
    while (seen.length > 1 && seen[1].t <= t - K.lag) seen.shift();
    const S = seen[0].phase === P.phase && seen[0].post === P.post ? seen[0] : {};
    const steer = (v, dead) => (Math.abs(v || 0) > K.dead * dead ? -Math.sign(v) * K.steer : 0);
    if (P.wood) { const o = woodBot(P, K, R, (wm ||= { tap: 0 }), dt, player, level); if (was !== wm.of) { wm.of = was; wm.aim = wm.target = null; wm.lv = 0; } return o; }      // wood: fence/woodbots.js
    if (P.kind === 'handdig') { out.act = true; return out; }      // hold to dig: nothing else to it
    if (P.kind === 'dig') {
      if (P.phase === 'drill' && B.fence?.snag) { out.act = Math.floor(t * 9) % 2 === 0; return out; }
      if (P.phase === 'drill') { if ((S.load || 0) > K.shy && ease <= 0) ease = 0.2 + R.range(0, 0.06); ease -= dt; out.act = ease <= 0; out.mx = steer(S.lean, 1); if (P.short) out.mx = 0;
        // a root has the bit: he lets go as the ring closes. Ground that does not stop by itself: he lets go at the depth. How near, that is his hands
        if (P.grab !== null) { if (grabbed !== P) { grabbed = P; aim = R.bell() * K.hand * 1.6 + K.late; } out.act = !((P.err ?? -9) >= aim); if (!out.act) ease = 0.12; } else { if (grabbed) grabbed = null; if (P.lets) { if (soft !== P.post) { soft = P.post; stop = R.bell() * K.hand * 1.5 + K.late * 1.6; } if (P.depth >= P.target + stop) out.act = false; } }
      } else lineUp(P, player, out, dt);
    } else if (P.kind === 'set' && P.phase === 'brace') { out.my = 0; out.act = true;      // a big post: hold it till the braces are nailed
    } else if (P.kind === 'set') {
      if (P.phase === 'walk') { out.act = P.near < 0.5 + K.hand * 3 && P.near > -2; aim = null; } else { aim ??= 1.02 + R.bell() * K.pour * 1.6; out.act = P.phase !== 'plumb' && P.fill < aim; if (P.phase === 'plumb') out.my = 0, out.mx = P.sight ? nudge(S.side || 0, dt) : steer(S.lean, 0.8); }
    } else if (P.kind === 'drive' || P.kind === 'drivem') { driveBot(P, S, out, steer, player);
    } else if (P.kind === 'rail' || P.kind === 'ties' || P.kind === 'rings' || P.kind === 'barb' || P.kind === 'down' || P.kind === 'smesh') {
      const b = P.beat, v = Math.max(1, player.speed); if (P.how === 'full' && (P.kind === 'ties' || P.kind === 'rings')) { varied(P, out, player); return out; }
      if (P.phase === 'cut') { const c = P.cutting; if (c?.how === 'full') out.mx = Math.abs(c.x) > 0.1 + K.dead * 0.13 ? -Math.sign(c.x) * K.steer : 0; cutTo ??= 1.02 + R.bell() * K.pour * 1.6; out.act = (P.saw || 0) < cutTo; return out; } cutTo = null;
      if (P.zip) { out.act = level === 'good' || P.zip.k < (level === 'bad' ? 0.45 : 0.85); return out; }
      if (b !== target) { target = b; aim = R.bell() * K.hand * 1.6 + K.late * R.next(); hit = false; if (level === 'bad' && R.chance(0.16)) aim = 9; }
      tap -= dt;
      if (P.walks) { if (hit && tap < -0.45) { hit = false; tap = -0.01; } if (b && !hit && tap <= -0.03 && Math.abs(P.hand - (b.s1 ?? b.s)) < 0.06 + Math.abs(aim > 3 ? 0.3 : aim) * 2) { tap = 0.06; hit = true; } }      // he walks it himself: nothing is missed, he has another go
      else if (b && !hit && tap <= -0.03 && P.hand - (b.s1 ?? b.s) >= (P.waits ? -0.3 : aim * v - 0.03)) { tap = 0.06; hit = !P.waits; }
      out.act = tap > 0 || (hit && b === target && b?.kind === 'post');
    } else if (P.kind === 'mesh') {
      if (P.phase === 'roll') out.mx = steer(S.d, 0.22);
      else if (P.phase === 'pull') { aim ??= level === 'bad' ? (R.chance(0.6) ? 1.2 : 0.83) : 0.995 + R.bell() * K.hand * 0.6 + K.late * 1.2; out.act = P.how === 'short' ? P.T < aim : P.how === 'full' && (P.T >= aim - 0.008 || P.lock > 0) ? true : P.T < aim - (P.how === 'full' ? 0.008 : 0.02) && Math.floor(t * 8) % 2 === 0; out.my = 0; }
    } else if (P.kind === 'plate' || P.kind === 'panel' || (P.kind === 'gate' && (P.phase === 'spring' || P.phase === 'test' || P.phase === 'shut'))) {      // V5: fence/passes/plate.js, panel.js, poolgate.js
      out.my = 0; tap -= dt; aim ??= R.bell() * K.hand * 1.6 + K.late; const ring = (w) => { if (P.err != null && P.err >= aim * w - 0.05 && tap < -0.25) { tap = 0.06; aim = R.bell() * K.hand * 1.6 + K.late; } return tap > 0; };
      if (P.phase === 'mark') out.act = P.err != null && Math.abs(P.err - aim) < 0.06 + K.hand && tap < -0.25 ? ((tap = 0.06), true) : tap > 0;
      else if (P.phase === 'drill') { target ??= 1 + R.bell() * K.hand * 1.5; out.act = P.depth < target && P.depth < 1.55; if (!out.act) target = null; }
      else if (P.phase === 'stand') { out.act = tap < -0.3; if (out.act) tap = 0.06; }
      else if (P.phase === 'tight' || P.phase === 'fasten') out.act = ring(1);
      else if (P.phase === 'plumb') { out.mx = Math.abs(P.lean) > 0.3 + K.hand * 8 ? -Math.sign(P.lean) : 0; if (!out.mx && tap < -0.2) tap = 0.06; out.act = tap > 0; }
      else if (P.phase === 'lift') { target ??= 1 + R.bell() * K.hand; out.act = P.lift < target; }
      else if (P.phase === 'level') { out.my = Math.abs(P.tilt) > 0.5 + K.hand * 8 ? Math.sign(P.tilt) : 0; if (!out.my && tap < -0.2) tap = 0.06; out.act = tap > 0; }
      else if (P.phase === 'spring') { const e = P.err ?? 0, slack = (level === 'bad' ? 0.6 : level === 'sloppy' ? 0.25 : 0.08) / (1 + 2 * (P.tries || 0)); out.my = Math.abs(e) > slack ? -Math.sign(e) : 0; if (!out.my && tap < -0.4) tap = 0.06; out.act = tap > 0; }
    } else if (P.kind === 'sroll' || P.kind === 'scatch' || P.kind === 'shang' || P.slide) {      // a slide gate: fence/passes/slide.js
      out.my = 0; tap -= dt; aim ??= R.bell() * K.hand * 1.4 + K.late;
      if (P.phase === 'level') { out.my = Math.abs(P.tilt) > 0.5 + K.hand * 8 ? Math.sign(P.tilt) : 0; if (!out.my && tap < -0.2) tap = 0.06; out.act = tap > 0; }
      else if (P.phase === 'open' || P.phase === 'back') out.act = P.err != null && P.err < -0.35 + aim * 4;
      else if (P.err != null) { if (Math.abs(P.err - aim) < 0.05 + K.hand * 0.5 && tap < -0.25) { tap = 0.06; aim = R.bell() * K.hand * 1.4 + K.late; } out.act = tap > 0; }
    } else if (P.kind === 'gate') {                            // four steps: fence/passes/gate.js
      out.my = 0; tap -= dt; aim ??= R.bell() * K.hand * 1.6 + K.late;
      if (P.phase === 'lift') { target ??= 1 + R.bell() * K.hand; out.act = P.lift < target; }
      else if (P.phase === 'level') { out.my = Math.abs(P.tilt) > 0.5 + K.hand * 8 ? Math.sign(P.tilt) : 0; if (!out.my && tap < -0.2) { tap = 0.06; } out.act = tap > 0; }
      else if ((P.phase === 'hinge' || P.phase === 'latch') && P.err != null) { if (P.err >= aim * (P.phase === 'latch' ? 3.2 : 1.5) - 0.05 && tap < -0.25) { tap = 0.06; aim = R.bell() * K.hand * 1.6 + K.late; } out.act = tap > 0; }
    }
    out.mx = clamp(out.mx, -1, 1);
    return out;
  };
}

// fence/tearbot.js — the pretend players for tearing out (fence/passes/strip.js, pull.js, scrap.js). No three.js.
// K: the skill from fence/bots.js SKILL. Same idea: a little late, shaky hands, the bad one now and then does the wrong thing.
import { TEAR_KINDS } from './old.js';

export function makeTearBot(K, R, level) {
  let was = null, target = null, aim = 0, hit = false, tap = 0, flip = 0, held = 0, early = 0, lastPost = null, lift = 0;
  const steer = (v, dead) => (Math.abs(v || 0) > K.dead * dead ? -Math.sign(v) * K.steer : 0);
  function beats(P, player, out) {                    // walk and tap on each ring, like the ties
    const b = P.beat, v = Math.max(1, player.speed || 4);
    if (b !== target) { target = b; aim = R.bell() * K.hand * 1.6 + K.late * R.next(); hit = false; if (level === 'bad' && R.chance(0.16)) aim = 9; }
    if (P.walks) { if (hit && tap < -0.45) hit = false; if (b && !hit && tap <= -0.03 && Math.abs(P.hand - b.s) < 0.06 + Math.abs(aim > 3 ? 0.3 : aim) * 2) { tap = 0.06; hit = true; } }
    else if (b && !hit && tap <= -0.03 && P.hand - b.s >= (P.waits ? -0.3 : aim * v - 0.03)) { tap = 0.06; hit = !P.waits; }
    return tap > 0 || (!!b && hit && b === target && b.kind === 'post');
  }
  return {
    has: (k) => TEAR_KINDS.has(k),
    step(dt, P, player, out) {
      if (was !== P) { was = P; target = null; tap = 0; held = 0; aim = 0; early = 0; lastPost = null; }
      tap -= dt; flip++;
      if (P.kind === 'snip') { if (P.zip) { out.act = level === 'good' || P.zip.k < (level === 'bad' ? 0.45 : 0.85); return out; } out.act = beats(P, player, out); return out; }
      if (P.kind === 'roll') { out.act = P.hung ? flip % 2 === 0 : true; out.mx = steer(P.d, 0.22); return out; }
      if (P.kind === 'unrail') {
        if (P.phase === 'lower') { out.my = 0; if (!held) held = 1 + R.bell() * K.hand * 2.5 - (level === 'bad' && R.chance(0.3) ? 0.5 : 0); out.act = P.low < held; if (!out.act) held = 0; return out; }
        out.act = beats(P, player, out); return out;
      }
      if (P.kind === 'pull') {
        out.my = 0;
        if (P.phase === 'walk') { out.my = 1; out.act = P.near < 0.5 + K.hand * 3 && P.near > -2; return out; }
        if (P.phase === 'rock') {
          if (P.post !== lastPost) { lastPost = P.post; early = level !== 'good' && R.chance(level === 'bad' ? 0.3 : 0.08) ? 0.3 + R.next() * 0.38 : 0; lift = 0; }      // lift too soon now and then: it snaps
          if (early && P.loose >= early) { out.act = ++lift > 2; return out; }
          if (tap <= -0.05 && P.t >= P.tb + Math.min(0.3, aim)) { tap = 0.05; out.mx = (P.key === 'A') === !(level === 'bad' && R.chance(0.12)) ? -1 : 1; aim = Math.min(0.3, R.bell() * K.hand * 2.2 + K.late * R.next()); }
          return out;
        }
        if (P.phase === 'lift') { out.act = true; return out; }
        if (P.phase === 'chain') { out.act = P.strain < 0.75; return out; }
        if (P.phase === 'stub') { out.act = flip % 3 === 0; return out; }
        return out;
      }
      if (P.kind === 'scrap') { out.my = 0; out.mx = 0; out.act = !!P.ready && flip % 2 === 0; return out; }
      return out;
    },
  };
}

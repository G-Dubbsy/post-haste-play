// fence/farmbots.js: the pretend players on farm fence (fence/passes/farm.js). No three.js. fence/bots.js hands them the pass.
// P.mode says what it wants: walk (W), hold (Space, let go at 1), beat (tap as it comes round to 0), fill (hold Space), pick (A D, then Space), tap, twist and pull
// (hold Space, let go at 1), roll (push, not too fast, and steer), none (nothing).
import { FARM_KIND } from './farm.js'; import { VARY } from './vary.js';

export const FARM_PASS = FARM_KIND, isFarm = (P) => FARM_KIND.has(P.kind);
const PUSH = { good: 6.2, sloppy: 7.8, bad: 9.6 }, SKIP = { good: 0, sloppy: 0, bad: 0.35 };

export function makeFarmBot(level, K, R) {
  let tap = 0, aim = null, target = null, was = null, wait = 0, last = -9, skip = null;
  const lean = (v, dead) => (Math.abs(v || 0) > dead ? -Math.sign(v) * K.steer : 0);
  return (dt, P, out) => {
    tap -= dt; wait -= dt; out.mx = 0; out.my = 0; out.act = false; out.alt = false; const key = P.mode + P.phase;
    if (was !== key) { was = key; aim = null; target = null; last = -9; wait = K.lag + R.range(0, 0.15); }
    if (P.kind === 'fset' && (P.phase === 'fill' || P.phase === 'tamp')) out.mx = lean(P.lean, K.dead * 0.6);
    if (P.mode === 'walk') { out.my = 1; if (P.kind === 'fbrace' && P.brace) { if (skip?.b !== P.brace) skip = { b: P.brace, go: R.chance(SKIP[level]) }; if (skip.go && P.near < 8) out.alt = true; } return out; }
    if (P.mode === 'roll') { out.my = P.v < PUSH[level] ? 1 : P.v > PUSH[level] + 1 ? -1 : 0; out.mx = lean(P.d, K.dead * 0.25); return out; }
    if (wait > 0 || P.mode === 'none') return out;
    if (P.mode === 'pick') { target ??= Math.floor(R.range(0, 2.999)); out.mx = P.way !== target && Math.floor(last = (last < 0 ? 0 : last) + dt * 6) % 2 === 0 ? 1 : 0; out.act = P.way === target && !out.mx; return out; }      // whatever stretches it, they have a go with all of them
    if (P.mode === 'tap') { out.act = Math.floor(P.t * 5) % 2 === 0; return out; }
    if (P.mode === 'fill') { out.act = true; return out; }
    if (P.mode === 'hold' && P.how === 'full' && (P.kind === 'fclip' ? P.phase === 'staple' : /^tie/.test(P.phase))) { target ??= 1 + (R.bell() * K.hand * 1.6 + K.late * R.next()) / VARY.staple.time; if (P.sw) { out.act = P.lift < target; if (!out.act) target = null; } else out.act = Math.floor(P.t * 10) % 2 === 0; return out; }      // a staple (fence/vary.js)
    if (P.mode === 'hold') { target ??= 1 + R.bell() * K.hand * 1.4 + (level === 'bad' && R.chance(0.3) ? 0.25 : 0); out.act = P.lift < target; if (!out.act) target = null; return out; }
    if (P.mode === 'twist' || P.mode === 'pull' || P.mode === 'crank') { target ??= Math.max(0.8, 0.985 + R.bell() * K.hand * 1.6 - K.lag * 0.04 + (level === 'bad' && R.chance(0.25) ? 0.4 : 0)); out.act = P.mode === 'crank' && P.how !== 'short' ? (P.how === 'full' && (P.T >= Math.max(VARY.mesh.from + 0.01, target - 0.02) || P.lock > 0)) || (P.T < Math.max(P.how === 'full' ? VARY.mesh.from + 0.01 : 0, target - 0.02) && Math.floor(P.t * 8) % 2 === 0) : P.T < target; return out; }
    if (P.mode === 'beat') { if ((P.err ?? 0) < last - 0.3) aim = null; last = P.err ?? 0; aim ??= R.bell() * K.hand * 1.6 + K.late; if (P.err != null && P.err >= aim - 0.03 && tap < -0.12) { tap = 0.05; aim = null; } out.act = tap > 0; return out; }
    return out;
  };
}

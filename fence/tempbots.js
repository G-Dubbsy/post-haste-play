// fence/tempbots.js — the pretend players on temp fence (fence/passes/temp.js). No three.js. fence/bots.js hands them the pass.
// Every temp pass says what it wants in P.mode: pick (tap), slide (tap on 0), hold (hold Space, let go at 1), beat (tap as it
// comes round to 0). Walking there and carrying is not in here: dev/temp-check.mjs has its own feet.
export const TEMP_PASS = new Set(['base', 'tpanel', 'clamp', 'bag', 'tgate']);
const W = { good: 0.06, sloppy: 0.34, bad: 0.6 };

export function makeTempBot(level, K, R) {
  let tap = 0, aim = null, target = null, was = null, wait = 0, last = 0;
  return (dt, P, out) => {
    tap -= dt; wait -= dt; out.mx = 0; out.my = 0; out.act = false;
    const now = P.mode === 'hold' ? P.kind + P.spot?.key + P.mode : P.spot?.key + P.mode + P.phase; if (was !== now) { was = now; aim = null; target = null; wait = K.lag + R.range(0, 0.2); }
    if (wait > 0) return out;
    if (P.mode === 'pick') { if (tap < -0.3) tap = 0.06; out.act = tap > 0; return out; }
    if (P.mode === 'hold') { if (P.phase === 'at') { if (tap < -0.3) tap = 0.06; out.act = tap > 0; if (!out.act) return out; } target ??= 1 + R.bell() * K.hand * 1.4 + (level === 'bad' && R.chance(0.3) ? 0.25 : 0); out.act = P.lift < target; if (!out.act) target = null; return out; }
    if (P.mode === 'crank') { target ??= 1 + R.bell() * K.hand * 1.4 + (level === 'bad' && R.chance(0.3) ? 0.2 : 0); out.act = P.T < target - 0.02 && Math.floor(P.t * 8) % 2 === 0; return out; }
    if (P.mode === 'slide') { aim ??= W[level] * (0.3 + R.next()); if (P.err != null && Math.abs(P.err) < aim && tap < -0.3) { tap = 0.06; aim = null; } out.act = tap > 0; return out; }
    if (P.mode === 'beat') { if ((P.err ?? 0) < last - 0.3) aim = null; last = P.err ?? 0; aim ??= R.bell() * K.hand * 1.6 + K.late + (level === 'bad' && R.chance(0.2) ? 0.35 : 0); if (P.err != null && P.err >= aim - 0.03 && tap < -0.25) { tap = 0.06; aim = null; } out.act = tap > 0; return out; }
    return out;
  };
}

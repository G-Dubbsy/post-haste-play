// fence/woodbots.js — how the pretend players (fence/bots.js) work a wood fence: stringers, boards, post tops. No three.js.
// Same rules as the rest: they go by what a person can see, a little late, with shaky hands.
import { clamp } from './passes/common.js';

/** One step of the bot on a wood pass. m: the bot's own memory ({ aim, tap, target, hit }). */
export function woodBot(P, K, R, m, dt, player, level) {
  const out = { mx: 0, my: 0, act: false }; m.tap -= dt; m.aim ??= R.bell() * K.hand * 1.6 + K.late;
  const ring = (w) => { if (P.err != null && P.err >= m.aim * w - 0.05 && m.tap < -0.25) { m.tap = 0.06; m.aim = R.bell() * K.hand * 1.6 + K.late; } return m.tap > 0; };
  if (P.kind === 'stringer') {
    if (P.phase === 'nail') out.act = ring(1);
    else if (P.phase === 'level') { m.lv ??= 0; m.lv += dt; out.my = Math.abs(P.tilt) > 0.25 + K.hand * 8 ? Math.sign(P.tilt) * clamp(Math.abs(P.tilt) / 2, 0.35, 1) : 0; if (!out.my && m.lv > K.lag * 2 && m.tap < -0.2) { m.tap = 0.06; m.lv = 0; } out.act = m.tap > 0; }
  } else if (P.kind === 'board') {
    const G = P.gun; if (G && P.how && P.how !== 'old') {      // held down, and let go when the gun has crept (fence/vary.js)
      if (P.beat !== m.target) { m.target = P.beat; m.miss = !P.waits && level === 'bad' && R.chance(0.14) ? 0.6 : 0; } m.miss -= dt; m.top1 ??= 0.27 + R.bell() * K.hand * 1.2 + K.hand * 1.4 + K.late;
      if (m.off) { if (G.d < 0.03 + K.hand * 0.4) { m.off = false; m.top1 = null; } } else if (G.d > m.top1) m.off = true; out.act = !m.off && !(m.miss > 0); m.seen = (m.seen ?? P.top) + (P.top - (m.seen ?? P.top)) * Math.min(1, dt / Math.max(0.05, K.lag)); out.my = Math.abs(m.seen) > 0.25 + K.hand * 5 ? -Math.sign(m.seen) * clamp(Math.abs(m.seen) / 1.5, 0.3, 1) : 0; if (out.act && m.first !== P) { m.first = P; out.act = false; } return out;
    }
    const b = P.beat, v = Math.max(0.5, player.speed);
    if (b !== m.target) { m.target = b; m.aim = R.bell() * K.hand * 0.9 + K.late * R.next() * 0.6; m.hit = false; if (level === 'bad' && R.chance(0.14)) m.aim = 9; }
    if (b && (P.waits || P.walks) && m.hit && m.tap < -0.5) m.hit = false;      // the first one is still waiting: that tap did not count
    if (b && !m.hit && m.tap <= -0.03 && (P.walks ? Math.abs(P.hand - b.s) < 0.05 + Math.abs(m.aim > 3 ? 0.2 : m.aim) : P.hand - b.s >= (P.waits ? -0.05 : m.aim * v * 0.5 - 0.02))) { m.tap = 0.05; m.hit = true; }
    out.act = m.tap > 0; m.seen = (m.seen ?? P.top) + (P.top - (m.seen ?? P.top)) * Math.min(1, dt / Math.max(0.05, K.lag));      // what he sees of the tops, a little late
    out.my = Math.abs(m.seen) > 0.25 + K.hand * 5 ? -Math.sign(m.seen) * clamp(Math.abs(m.seen) / 1.5, 0.3, 1) : 0;
  } else if (P.kind === 'tops') { if (P.phase === 'cut') out.act = ring(1.2); }
  return out;
}

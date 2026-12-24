// fence/passes/fix.js: one bad tie, ring, clip, nail or screw, done again (fence/bad.js says which). His own choice: he points at it and presses Space. One tap in time with the ring, and it
// is over. Better than it was: the new one stays, and it pays 40% of its price (ctx.mend). No better: the old one stays, and it costs nothing but the time. No three.js.
import { beatQ, beatBands } from '../grade.js';

const COME = 0.75, W = 0.3;
export function makeFix(ctx, side, o) {
  const P = { kind: 'fix', side, item: o, progress: 0, done: !o, phase: 'again', t: 0, err: null }; let travel = 0, wait = 0.15; const at = { x: o?.x, y: o?.y, z: o?.z };
  P.enter = (st) => [st.x, st.z];
  P.update = (dt, { input, player: st }) => {
    if (P.done) return; P.t += dt; P.err = null; st.mode = 'walk'; st.pose = o.pose; st.carry = o.carry === 'nailer' && ctx.has?.('nailer') === false ? 'hammer' : o.carry; st.path = { ax: st.x, az: st.z, bx: o.x, bz: o.z, side: 0, max: 0 }; st.facing = 0;
    if (wait > 0) { wait -= dt; return; } travel += dt * 1.15; P.err = travel - COME; if (!input.act?.pressed) { if (P.err > 0.55) travel = 0; return; }      // let go by, it comes round again
    const q = beatQ(P.err, W), good = ctx.mend(o.q, q, o.base, { ...at, y: Math.max(1.6, o.y + 0.8) }); if (good) o.redo(q); else ctx.emit('digNote', { text: 'No better than it was', who: 'you' });
    ctx.emit(o.kind === 'panel' || o.kind === 'plate' ? 'screw' : o.kind === 'rail' ? 'railJoin' : o.kind === 'board' || o.kind === 'stringer' ? (st.carry === 'hammer' ? 'knockNail' : 'nail') : 'tie', { ...at, q, ring: o.kind === 'rings' }); ctx.kick(0.07); P.done = true; P.progress = 1;
  };
  P.pause = () => true;
  P.guide = () => (P.err == null ? { ...at, label: '' } : { ...at, ring: true, on: true, err: P.err, bands: beatBands(W), key: ['Space', 'tap as the ring closes'] });
  P.cam = () => ({ dist: 9, height: 6, yaw: -0.5, look: at, k: 2.4 });
  return P;
}

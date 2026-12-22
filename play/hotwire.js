// play/hotwire.js: what a live hot wire does to whoever walks into it. A snap, he jumps back with his arms in the air and drops what he was
// holding. That is all: nobody is hurt, he is back on his feet in half a second, and the animals are never touched by it. No three.js.
// The wire itself is a piece of work like any other: makeFHot in fence/passes/farm.js. It is live when it is up (run.hot 2) and somebody has plugged it in (f.live: makePlug, same file).
// Plugged in while you are at work on the fence: duo/work.js lets go of the work and says so in build.zapped, and the same jump happens here.
//
//   const W = makeHotWire({ me, emit, free, drop });      free(): is he on his own two feet with nothing going on. drop(): the tool in his hands
//   W.step(dt, input, fence, build)      every step, for the player on this computer. Everybody runs his own, however many there are
const { hypot, max, min, sin, PI } = Math;
/** near: so close to the wire counts as touching it. back: how far he jumps, feet. air: for how long. rest: how long before it can bite again. hear: how far off it ticks. */
export const ZAP = { near: 1.35, back: 5, air: 0.5, high: 1.1, rest: 1.6, hear: 22, tick: 1.35 };

export function makeHotWire({ me, emit, free = () => true, drop = null }) {
  let hop = null, rest = 0, tick = 0, n = 0;
  const near = (f, x, z) => { let best = null; if (!f.live) return null; for (const r of f.runs) { if (r.hot !== 2) continue; const s = f.sides[r.side], ex = x - s.ax, ez = z - s.az, k = max(r.s0, min(r.s0 + r.len, ex * s.ux + ez * s.uz)), px = s.ax + s.ux * k, pz = s.az + s.uz * k, d = hypot(x - px, z - pz); if (!best || d < best.d) best = { d, px, pz, s }; } return best; };
  return {
    get on() { return !!hop; }, get count() { return n; },
    step(dt, input, f, build = null) {
      const st = me.state; rest = max(0, rest - dt); const z0 = build?.zapped; if (z0) build.zapped = null;
      if (z0 && !hop && st.mode === 'walk' && !me.on) {          // at work on it when it went live
        let x = st.x - z0.x, z = st.z - z0.z, d = hypot(x, z); if (d < 0.3) { x = z0.nx; z = z0.nz; d = 1; } hop = { t: 0, x: x / d, z: z / d }; st.heading = Math.atan2(-x, -z); rest = ZAP.rest; n++; if (st.tool) drop?.(); st.carry = null;
      }
      if (hop) {                                                 // in the air: nothing he presses counts
        hop.t += dt; const k = min(1, hop.t / ZAP.air), v = 2 * (1 - k) * ZAP.back / ZAP.air; if (st.mode !== 'walk' || me.on) { st.fly = 0; st.tip = 0; hop = null; return; }
        st.vx = st.vz = 0; st.speed = 0; const x = st.x + hop.x * v * dt, z = st.z + hop.z * v * dt; if (!f?.freeAt || f.freeAt(x, z)) { st.x = x; st.z = z; } st.fly = ZAP.high * sin(PI * k); st.tip = 0.2 * sin(PI * k); st.pose = 'windmill'; if (k >= 1) { hop = null; st.fly = 0; st.tip = 0; st.pose = 'idle'; } return;
      }
      if (!f?.spec?.farm) return; const w = near(f, st.x, st.z); if (!w) return;
      if (w.d < ZAP.hear && (tick -= dt) <= 0) { tick = ZAP.tick; emit('hotTick', { x: w.px, y: 4.3, z: w.pz }); }
      if (rest > 0 || w.d > ZAP.near || st.mode !== 'walk' || me.on || st.path || !free() || hypot(input.mx || 0, input.my || 0) < 0.3) return;
      const d = w.d || 1, x = (st.x - w.px) / d, z = (st.z - w.pz) / d; if (sin(st.heading) * x + Math.cos(st.heading) * z < 0.2) return;      // only when he walks at it: along it, or away from it, is fine
      hop = { t: 0, x, z }; rest = ZAP.rest; n++; const held = !!(st.carry || st.tool); if (st.tool) drop?.(); st.carry = null; emit('zap', { x: w.px, y: 4.3, z: w.pz, q: 1 }); emit('digNote', { text: held ? 'The hot wire is live! You dropped what you had' : 'The hot wire is live!', who: 'you' });
    },
  };
}

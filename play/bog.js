// play/bog.js: soft ground under wheels and tracks. What he drives sinks in slowly while it is on it, goes slower the deeper it is, and a heavy one can bog down.
// He rocks it out: forward, back, forward, back. Nobody is hurt and nothing breaks. No three.js.
//
//   const B = makeBog({ on, soil, surface, wet, calm, say, towing })
//   on() the machine he is on, or null       soil(x, z) the ground there (fence/ground.js)       surface(x, z) grass, dirt, road ... (play/place.js)
//   wet() how rained on it is, 0 to 1: without weather 0       calm() true: it only goes slower       towing() a trailer behind the truck
//   B.step(dt, input) before the machines move: it sets m.mire on the one he drives, 1 = goes as always       B.stuck       B.sink 0 to 1
import { emit } from '../shared/bus.js';

const { min, max, abs, sign } = Math;
/** THE DIALS. weight: how fast it sinks. most: how deep it can get, 1 = bogged down. */
export const BOG = {
  kinds: { truck: { weight: 1, most: 1 }, loader: { weight: 0.9, most: 1 }, ex: { weight: 0.5, most: 0.6 }, auger: { weight: 0.25, most: 0.3 }, lift: { weight: 0.5, most: 0.5 } },
  rate: 0.25, turn: 0.14, dig: 0.07, tow: 1.25,      // sinking a second: driving, more of it while turning, less while it stands and bores
  dry: 0.45,                                        // how fast it comes up again on firm ground
  slow: 0.6,                                        // how much slower it goes at its deepest
  rocks: 5, quick: 0.16, late: 1.8, help: 30,       // so many times the other way, no quicker and no slower than this (seconds). After help seconds it lets go anyway
  low: 0.55,                                        // feet it sits lower at its deepest
  free: 5,                                          // seconds to drive clear once it is out
};
/** How soft the ground is: 0 firm, 1 soft, more when it rains. Rain gets into clay too, and at last into the rest. */
export const softOf = (soil, wet = 0) => (soil === 'wet' ? 1 + 0.8 * wet : soil === 'clay' ? 0.6 * max(0, wet - 0.2) : soil === 'rock' || soil === 'sand' ? 0 : 0.4 * max(0, wet - 0.5));

export function makeBog({ on, soil, surface, wet = () => 0, calm = () => false, say = () => {}, towing = () => false }) {
  let M = null, sink = 0, stuck = false, rocks = 0, dir = 0, since = 0, t = 0, free = 0, told = false, kick = 0; const left = new Map();      // left: how he left each machine, so it is still stuck when he gets back on
  const softAt = (x, z) => (/^(grass|dirt)$/.test(surface(x, z)) ? softOf(soil(x, z), min(1, max(0, +wet() || 0))) : 0);
  const B = {
    get stuck() { return stuck; }, get sink() { return sink; }, softAt,
    step(dt, input) {
      const m = on(); if (m !== M) { if (M) { M.mire = 1; left.set(M, { sink, stuck, x: M.state.x, z: M.state.z }); } M = m; sink = rocks = free = 0; t = since = dir = 0; stuck = false; const was = M && left.get(M); if (was && Math.hypot(was.x - M.state.x, was.z - M.state.z) < 2) ({ sink, stuck } = was); } if (!M) return;
      const K = BOG.kinds[M.kind]; if (!K) return; const st = M.state; st.low = (st.low || 0) + (sink * BOG.low - (st.low || 0)) * min(1, dt * 5); const my = input?.my || 0, soft = softAt(st.x, st.z), boring = (M.bit?.depth || 0) > 0.05; free = max(0, free - dt); kick = max(0, kick - dt);
      if (stuck) {
        t += dt; since += dt; const d = abs(my) > 0.35 ? sign(my) : 0;
        if (d && d !== dir) { if (dir && since > BOG.quick) { rocks = since > BOG.late ? max(1, rocks) : rocks + 1; kick = 0.3; M.jolt?.(0.12 * d); emit('splash', { x: st.x, y: 0.4, z: st.z, q: 0.5 }); } dir = d; since = 0; }
        if (rocks >= BOG.rocks || t > BOG.help) { stuck = false; sink = 0.4; free = BOG.free; say('Out it comes. Keep going', 2.5); }
        M.mire = stuck ? (kick > 0 ? 0.35 : 0.04) : 1; return;
      }
      if (soft > 0 && !free) {
        const top = calm() ? min(0.8, K.most) : K.most, still = abs(st.speed || 0) < 0.4 && !my, v = boring || still ? BOG.dig : BOG.rate + BOG.turn * min(1.5, abs(st.turn ?? st.yawRate ?? 0)); if (sink < top && !(still && !boring && sink > 0.5)) sink = min(top, sink + v * K.weight * soft * (M.kind === 'truck' && towing() ? BOG.tow : 1) * dt);
        if (!told && sink > 0.45) { told = true; say('Soft ground. It sinks in: keep moving, or go round', 3.5); }
        if (sink >= 1) { stuck = true; rocks = t = since = 0; dir = 0; M.jolt?.(0.3); emit('splash', { x: st.x, y: 0.5, z: st.z, q: 1 }); say('Bogged down! Rock it out: forward, back, forward, back', 6); }
      } else if (!(soft > 0)) sink = max(0, sink - BOG.dry * dt);
      M.mire = free ? 1 : 1 - BOG.slow * sink;
    },
    /** For the line at the bottom while it is stuck: how far along he is. */
    hint: (K) => (stuck ? `Bogged down. ${K('W S', `by turns to rock it out, ${rocks} of ${BOG.rocks}`)}` : ''),
  };
  return B;
}

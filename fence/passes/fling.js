// fence/passes/fling.js — pull the mesh too far and the come-along lets go: whoever is on it goes flying down the run.
// Scripted, not physics, so it is the same on every level and on both screens (Calm has no physics loaded at all).
// st gets fly (feet up), tip (pitch) and gas (how far through getting up); player.js and duo/puppet.js draw them.
const { min, max, sin, PI } = Math;

/** How far it throws you: Calm a stumble, Some a good way, Full most of the run. hard is fence.hard. */
export const flingOf = (hard, len) => (hard <= 0 ? 3 : hard < 0.9 ? 12 : max(14, len * 0.8));

/** Off you go from where you stand, along (ux, uz), d feet. step(dt) moves you and says false once you are back up. */
export function makeFling(st, { ux, uz, d }) {
  const x0 = st.x, z0 = st.z, small = d < 5, air = small ? 0.5 : 0.3 + d / 70, up = small ? 0 : 1 + d * 0.1, rise = small ? 0 : 1.5;
  let t = 0;
  const F = {
    d, get t() { return t; }, get flying() { return t < air; },
    step(dt) {
      t += dt; const k = min(1, t / air), e = small ? 1 - (1 - k) ** 2 : k;      // a stumble slows down, a throw goes all the way
      st.x = x0 + ux * d * e; st.z = z0 + uz * d * e; st.vx = st.vz = 0; st.speed = 0; st.carry = null; st.facing = 0;
      st.path = { ax: st.x, az: st.z, bx: st.x + ux, bz: st.z + uz, side: 0, max: 0 };            // pinned: nothing else walks him while he flies
      if (t < air) { st.pose = 'windmill'; st.fly = up * sin(PI * k); st.tip = small ? 0.25 * sin(PI * k) : -0.9 * sin(PI * k * 0.5) * (1 - k * 0.6); st.gas = 0; return true; }
      st.fly = 0; st.tip = 0; if (t < air + rise) { st.pose = 'riseFront'; st.gas = min(1, (t - air) / rise); return true; }
      st.pose = 'idle'; st.gas = 0; st.path = null; return false;
    },
    /** Put him down where he is, now. */
    stop() { st.fly = 0; st.tip = 0; st.gas = 0; if (st.pose === 'windmill' || st.pose === 'riseFront') st.pose = 'idle'; },
  };
  return F;
}

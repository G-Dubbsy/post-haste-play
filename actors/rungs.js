// actors/rungs.js: the step ladder and a body on it. He is always on the outside of it: feet on the steps while he works up there, and down the steps when he is done,
// never through it. You (actors/player.js), the crew men (actors/crew.js) and the work itself (fence/passes/drive.js) use the same measures; a friend's page is told where he is.
//   st.up, st.back   feet over the grass, and feet behind the place he works from (he is drawn there).   st.steps   how tall the ladder is that he is on
const { sin, cos, max, min } = Math, near = (v, to, s) => (v < to ? min(to, v + s) : max(to, v - s));
/** on: how far in front of the place he works from the middle of the ladder is. work, climb: how far his middle is out from the step he stands on. down: feet a second on the way down. */
export const RUNGS = { foot: 0.8, top: 0.16, on: 0.6, work: 0.25, climb: 0.8, down: 6.5, over: 8, wide: 0.86 };
/** How far out from the middle of the ladder its steps are, y feet up. */
export const stepOut = (y, high) => RUNGS.foot - (RUNGS.foot - RUNGS.top) * max(0, min(1, y / high));
/** How far behind his place he stands with his feet y up. k: 0 working, 1 climbing. */
export const backAt = (y, high, k = 1) => max(0, stepOut(y, high) - RUNGS.on + RUNGS.work + (RUNGS.climb - RUNGS.work) * k);
/** Nobody works up there any more: out onto the steps, down them, and he is where he stepped off, outside the ladder. prev: where he was, for the picture. True while he is on his way. */
export function comeDown(st, prev, dt) {
  const high = st.steps || 0; if (st.up > 0 && high) {
    const to = backAt(st.up, high); st.vx = st.vz = st.speed = 0; st.pose = 'climb'; st.back = near(st.back, to, RUNGS.over * dt);
    if (st.back >= to - 0.12) { st.up = max(0, st.up - RUNGS.down * dt); st.back = max(st.back, backAt(st.up, high) - 0.12); } st.gas = st.up; if (st.up > 0) return true; st.pose = 'idle'; st.gas = 0;
  }
  const b = st.back, a = prev.back || 0; if (b || a) { st.x += sin(st.heading) * b; st.z += cos(st.heading) * b; prev.x += sin(prev.heading) * a; prev.z += cos(prev.heading) * a; } st.up = st.back = prev.back = 0; st.steps = 0; return false;
}

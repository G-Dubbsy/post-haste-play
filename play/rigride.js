// play/rigride.js: on and off the machine with the post pounder, any time. It is one machine for the whole yard (fence.rig) and it is not one of the
// player's own (actors/loader.js): driving posts with it is a piece of work (fence/passes/drive.js). This is the rest of it: nobody on it, then anybody
// gets on, posts left or not. With posts left the work takes over once he sits (duo/work.js takeRig). With none he just drives it about, and E gets off.
// play/mastrig.js draws whoever has the pose 'ride' on it, the friends' screens too. No three.js.
//
//   const R = makeRigRide({ fence, me, build, duo });
//   R.machine(obj)      for play/grabs.js: the machine as something to climb on, or null (none here, somebody on it)
//   R.step(dt, input, down)   once a step, after the work.    R.on   he drives it with no work on it (build.riding says the same)
import { mine as myE, E as EP } from '../shared/press.js';
import { emit } from '../shared/bus.js';
import { rollRig, rigStep, parkRig, easeRig, rigName } from '../fence/passes/drive.js';

const { sin, cos, hypot } = Math, CLIMB = 1.1, LOST = 4, STALE = 1, NONE = [];

export function makeRigRide({ fence, me, build, duo = null }) {
  const st = me.state; let on = false, climb = 0, h = 0, stale = 0;
  /** Everybody else who sits on it. */
  const seated = () => (duo?.mates || NONE).filter((m) => m.state?.pose === 'ride' && m.state.mode === 'walk'), working = () => build.pass?.kind === 'drivem' && !!build.pass.on;
  const at = (lx, lz) => { const R = fence.rig, c = cos(R.h), s = sin(R.h); return { side: Math.sign(lx) || 1, x: R.x + lx * c + lz * s, z: R.z - lx * s + lz * c }; };
  const M = { kind: 'loader', solid: { hx: 3.1, hz: 4 }, state: { x: 0, z: 0, heading: 0 }, doorsAt: () => [at(-4.5, -1.2), at(4.5, -1.2), at(0, 6.4)] };
  function getOn() {
    if (!fence.rig || on || working() || fence.rig.on || seated().length || me.on || me.hopping || st.busy || st.path || build.pass) return false;
    build.kit?.begin?.('drivem'); easeRig(fence); const R = fence.rig; on = build.riding = R.on = true; climb = CLIMB; h = R.h; sit(); emit('step', { surface: 'concrete', x: R.x, y: 1, z: R.z, q: 0.7 }); return true;
  }
  /** In the seat where the machine stands. */
  function sit() { const R = fence.rig; st.x = R.x; st.z = R.z; st.heading = h; st.vx = st.vz = st.speed = st.gas = 0; put(); }
  const put = () => { const R = fence.rig; R.v = hypot(st.x - R.x, st.z - R.z); R.x = st.x; R.z = st.z; R.h = h; st.heading = h; st.pose = 'ride'; st.carry = null; };
  /** Off it. thrown: he is somewhere else already. handed: somebody else keeps it, so it stays theirs. */
  function off(thrown = false, handed = false) {
    on = build.riding = false; st.top = 0; st.gas = 0; if (st.pose === 'ride') st.pose = 'idle'; if (!handed) { fence.rig.on = false; parkRig(fence); } if (thrown) return; const [x, z] = rigStep(fence); st.x = x; st.z = z; st.vx = st.vz = st.speed = 0; st.path = null;
  }
  return {
    get on() { return on; }, getOn, name: () => rigName(fence),
    /** Free: nobody sits on it, whatever work is done or not. */
    get free() { return !!fence.rig && build.foot && !on && !working() && !fence.rig.on && !seated().length; },
    machine(obj = null) { if (!this.free) return null; const R = fence.rig; M.kind = R.kind === 'ex' ? 'ex' : 'loader'; Object.assign(M.state, { x: R.x, z: R.z, heading: R.h }); return Object.assign(M, { obj, name: rigName(fence) }); },
    /** For play/pick.js, where nothing is pointed at. */
    choice(obj = null) { const m = this.machine(obj); return m && hypot(m.state.x - st.x, m.state.z - st.z) < 7 ? [{ key: 'in:rig', x: m.state.x, z: m.state.z, y: 5, r: 4, w: 1, say: `Get on the ${m.name}`, obj, soft: true }] : NONE; },
    step(dt, input, down = false) {
      const R = fence.rig; if (!R) return;
      // marked as ridden with nobody on it (the work was taken off him, a friend left): it is free again
      if (R.on && !on && !working() && !seated().length) { if ((stale += dt) > STALE) { stale = 0; R.on = false; parkRig(fence); } } else stale = 0;
      if (!on) { if (EP.on && !EP.point && input.use.pressed && myE('in:rig') && !st.carry && getOn()) input.use.pressed = false; return; }
      if (down || me.on || st.mode !== 'walk' || hypot(st.x - R.x, st.z - R.z) > LOST) return off(true);
      const who = seated().find((m) => m.n < (duo?.no ?? 0) || (m.pal?.w && m.pal.c?.startsWith('drivem'))); if (who) return off(false, true);      // two got on at once: the lower number keeps it, and who works with it before anybody
      if (climb > 0) { climb -= dt; sit(); input.use.pressed = false; return; }
      if (build.takeRig?.()) { on = build.riding = false; return; }
      if (input.use.pressed) { input.use.pressed = false; return off(); }
      h = rollRig(fence, st, h, dt); put();
    },
    /** This yard is put away. */
    clear() { if (on) off(true); },
  };
}

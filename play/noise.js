// play/noise.js: sounds that keep on as long as something does: the concrete down the chute, the bit of a machine in the ground. And the ramps, when they land.
// It looks at what is there, not at who did it, so every screen in the yard hears the same. The one-off sounds: play/crew.js wireNoise.
//
//   const N = makeNoise({ sound, ready, machines, trailer })      ready: play/ready.js, or null. machines: those with a bit have .bit
//   N.step(dt)       N.stop()      quiet, at once
const { min } = Math;
/** The walk-behind auger has its bit in its own engine sound. */
const OWN = 'auger', EVERY = 0.05;

export function makeNoise({ sound, ready = null, machines = [], trailer = null }) {
  const beds = new Map(); let due = 0, down = null;
  function bed(key, name, on, o) { const l = beds.get(key); if (on) { if (l) l.set(o); else beds.set(key, sound.loop(name, o)); } else if (l) { l.stop(0.35); beds.delete(key); } }
  return {
    get on() { return [...beds.keys()]; },
    step(dt) {
      if ((due -= dt) > 0) return; due = EVERY;
      const S = ready?.state, pours = !!S && S.mode === 'wait' && S.pour > 0 && !!S.aim; bed('chute', 'chute', pours, pours ? { x: S.aim[0], z: S.aim[1], load: 1, rate: 0.5 } : null);
      machines.forEach((m, i) => { const b = m.bit; if (!b || m.kind === OWN) return; const on = b.depth > 0.05 && b.spin > 0.05; bed(`bit${i}`, 'bit', on, on ? { x: b.x, z: b.z, load: min(1, b.load), rate: min(1, b.spin) } : null); });
      const t = trailer?.state, was = down; if (t) { down = trailer.rampsDown ? 1 : trailer.rampsUp ? 0 : down; if (was !== null && down !== was) { const at = { x: t.x + Math.sin(t.heading) * 12, z: t.z + Math.cos(t.heading) * 12 }; sound.play('ramp', { ...at, q: 0.8, gain: down ? 1 : 0.6, rate: down ? 1 : 1.15 }); } }
    },
    stop() { for (const l of beds.values()) l.stop(0.1); beds.clear(); },
  };
}

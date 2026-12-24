// actors/slope.js: what a hill does to the truck, and how the machines sit on one. Plain maths. On level ground nothing here does anything.
//
// world.grade(x, z, heading): feet up for each foot along, going that way. world.hill(x, z): how high the hill is there, without curbs. Both from play/place.js; 0 in town.
const { abs, min, max, atan2, sin, cos } = Math, near = (v, to, by) => (v < to ? min(to, v + by) : max(to, v - by));

/** THE DIALS. */
export const SLOPE = {
  flat: 0.004,            // less than this is level
  slow: 1.5, loaded: 3,   // how much of its top speed a truck loses going up, for the slope, and more of it for what it pulls
  fast: 0.5,              // how much faster it may go down
  pull: 0.45,             // how much of its own weight the engine feels going up
  roll: 0.8, rub: 1, air: 0.1,      // out of gear with somebody in it: how hard the hill pulls, what slows it, and more of that with speed
  loose: 0.05, wait: 2, amble: 15,  // left without the hand brake on more than this: it goes after so many seconds, never faster than this (he can run 16.5)
  soft: 0.2, slide: 0.35, side: 0.1 // grass: too steep to climb from here on, and how it slides down sideways, from how steep
};
/** On foot: how much slower going up, for the slope. A wheelbarrow [empty, full of wet concrete]: the same, and how hard the hill pulls it, ft/s faster every second for the slope. */
export const FOOT_HILL = 0.9, BARROW_HILL = { slow: [1.2, 3.2], pull: [9, 24] };
/** Top speed and pull going up or down g, with load behind it (0 none, 1 a lot). */
export const climb = (g, load, soft) => { const k = g > 0 ? max(0.35, 1 - g * (SLOPE.slow + SLOPE.loaded * load)) : 1 - g * SLOPE.fast; return soft && g > SLOPE.soft ? k * max(0, 1 - (g - SLOPE.soft) * 9) : k; };
/** The speed after dt with no foot on anything. */
export const coast = (v, g, dt, loose = false) => { v = near(v - 32.2 * g * SLOPE.roll * dt * (loose ? 0.75 : 1), 0, (SLOPE.rub * (loose ? 0.6 : 1) + abs(v) * SLOPE.air) * dt); return loose ? max(-SLOPE.amble, min(SLOPE.amble, v)) : v; };

/** How a machine leans on the hill: sets the front up and the side over. half, wide: feet from its middle to where it touches. */
export function sitOn(obj, world, x, z, h, half = 3, wide = 2.5) {
  const f = world?.hill; if (!f) return; const s = sin(h), c = cos(h), up = f(x - s * half, z - c * half) - f(x + s * half, z + c * half), over = f(x + c * wide, z - s * wide) - f(x - c * wide, z + s * wide);
  if (up || over) { obj.rotation.x += atan2(up, 2 * half); obj.rotation.z += atan2(over, 2 * wide); }
}

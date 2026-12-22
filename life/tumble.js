// life/tumble.js: a neighbour off his feet. Up, over, down, a moment on the grass, up again, and a fist after you. Plain data.
// life/view/fall.js draws it. Nobody is hurt: it always ends with him standing, and a kid never gets one (mayhem/street.js).
//   p.fall = tumble({ v: [x, y, z], tier, tall, from: [x, z] })    he faces what hit him and goes over backwards
//   step(p, dt, { open, ground, emit })                             true when he's back on his feet
const { sin, cos, abs, min, max, hypot, atan2, sqrt, PI, floor, exp } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => atan2(sin(a), cos(a)), soft = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const HIP = 3.1, SEAT = 0.62, G = 32.2;
/** hy: hips above the ground. th: how far over (PI / 2 is flat on his back). sit: legs out in front. arm: the fist. loose: arms and legs flying. */
export function tumble({ v, tier = 'bump', from = null, turns = null }) {
  const low = tier === 'launch' ? 0.5 : SEAT, T = (v[1] + sqrt(v[1] * v[1] + 2 * G * (HIP - low))) / G, n = turns ?? (tier === 'launch' ? clamp(floor(hypot(...v) / 21), 0, 2) : 0);
  return { phase: 'fly', t: 0, tier, vx: v[0], vy: v[1], vz: v[2], T, low, hy: HIP, th: 0, end: tier === 'launch' ? PI / 2 + n * 2 * PI : 0.3, sit: 0, arm: 0, loose: 0, from, wait: tier === 'launch' ? 1 : 0.55, shake: tier === 'launch' ? 2 : 1.1, x0: null, z0: null, far: 0 };
}
export function step(p, dt, { open = () => true, ground = () => 0, emit = () => {} } = {}) {
  const f = p.fall; f.t += dt; p.v = 0; p.pose = 'idle'; if (f.x0 === null) { f.x0 = p.x; f.z0 = p.z; }
  const face = (k) => { const a = f.phase === 'fist' && f.from ? atan2(-(f.from[0] - p.x), -(f.from[1] - p.z)) : f.back; if (a !== undefined) p.h = wrap(p.h + clamp(wrap(a - p.h), -k * dt, k * dt)); };
  const slide = (k) => { const nx = p.x + f.vx * dt, nz = p.z + f.vz * dt; if (open(nx, nz) || !open(p.x, p.z)) { p.x = nx; p.z = nz; } else { f.vx *= -0.25; f.vz *= -0.25; } f.vx *= k; f.vz *= k; };
  f.back ??= atan2(f.vx, f.vz);                                               // his back to where he's going
  if (f.phase === 'fly') {
    slide(1); face(16); f.vy -= G * dt; f.hy = max(f.low, f.hy + f.vy * dt); const u = clamp(f.t / f.T, 0, 1); f.th = f.end * (f.tier === 'launch' ? u : soft(u)); f.sit = f.tier === 'launch' ? 0.35 * sin(u * PI) : soft(u * 1.3); f.loose = f.tier === 'launch' ? min(1, u * 5) : 0.4;
    if (u >= 1) { f.phase = 'down'; f.t = 0; f.th = f.tier === 'launch' ? PI / 2 : f.end; f.hy = f.low; f.far = hypot(p.x - f.x0, p.z - f.z0); emit('thud', { what: 'body', x: p.x, y: 1, z: p.z, q: f.tier === 'launch' ? 0.65 : 0.4 }); }
  } else if (f.phase === 'down') {
    slide(exp(-dt * 5)); f.loose *= exp(-dt * 6); f.hy = f.low + abs(sin(f.t * 11)) * 0.28 * exp(-f.t * 7); if (f.t > f.wait && hypot(f.vx, f.vz) < 1.5) { f.phase = 'rise'; f.t = 0; f.up = f.tier === 'launch' ? 1.25 : 0.75; f.th0 = f.th; f.sit0 = f.sit; }
  } else if (f.phase === 'rise') {
    const u = f.t / f.up, a = f.tier === 'launch' ? soft(u / 0.5) : 1, b = f.tier === 'launch' ? soft((u - 0.45) / 0.55) : soft(u); f.loose = 0; f.th = f.th0 * (1 - a) + 0.3 * a * (1 - b); f.sit = (f.sit0 + (1 - f.sit0) * a) * (1 - b); f.hy = f.low + (SEAT - f.low) * a + (HIP - SEAT) * b; if (u >= 1) { f.phase = 'fist'; f.t = 0; f.hy = HIP; f.th = f.sit = 0; }
  } else { face(6); f.arm = min(1, f.t * 5) * min(1, max(0, (f.shake - f.t) * 5)); if (f.t > f.shake) { p.fall = null; p.y = ground(p.x, p.z); return true; } }
  p.y = ground(p.x, p.z); return false;
}
export const lying = (p) => !!p.fall && p.fall.phase !== 'fly' && p.fall.phase !== 'fist';

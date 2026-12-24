// actors/machineview.js: where the camera wants to be while you are on a machine. The same rules for every machine. No three.js, so
// dev/camera-check.mjs can try it without a browser. actors/camera.js flies there, and keeps out of walls and the ground.
//
//   const mv = makeMachineView();
//   const s = mv.update(dt, { kind, x, z, face, v, tip, work, busy }, look, yaw, room)
//     kind   auger, ex, loader or mast (VIEW below)        x, z, face   the machine and which way its working end points
//     v      feet a second                                 tip          { x, y, z } the working end
//     work   0..1 how close the work is, or null: then it goes by how fast he drives       busy   the tool is in the ground, or on a post
//     look   { x, y } what the player turned the camera by, this frame      yaw   where the camera is now
//     room(yaw, pitch, dist, fx, fy, fz) -> 0..1   how much of the way out is open
//   s = { yaw, pitch, dist, x, y, z, low }   what it looks at, from which way, how far off. yaw and pitch as in actors/camera.js
//   mv.enter()   next time is a new machine.     mv.held   the player has put the camera somewhere
const { sin, cos, min, max, hypot, exp } = Math, clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(sin(a), cos(a)), ease = (dt, k) => 1 - exp(-dt * k);

// work: at the paint, the pallet or the post. go: driving there. dist: feet from what it looks at. yaw: how far round to the right of straight
// behind. pitch: how much it looks down. at: how far from the machine toward the working end it looks (go: feet ahead of the machine). y: how high it looks. low: feet the picture is
// tipped down after that, so the working end sits above the bars at the bottom of the screen
export const VIEW = {
  auger:  { work: { dist: 12, yaw: 0.8, pitch: -0.42, at: 0.85, y: 1.7, low: 1.3 }, go: { dist: 15.5, yaw: 0.28, pitch: -0.38, at: 6, y: 3 } },
  ex:     { work: { dist: 14.5, yaw: 0.75, pitch: -0.42, at: 0.8, y: 2.2, low: 1.3 }, go: { dist: 18, yaw: 0.3, pitch: -0.42, at: 7, y: 3.5 } },
  loader: { work: { dist: 15.5, yaw: 0.92, pitch: -0.57, at: 0.8, y: 2, low: 1 }, go: { dist: 18, yaw: 0.3, pitch: -0.42, at: 8, y: 3.5 } },
  drill:  { work: { dist: 15.5, yaw: 1.08, pitch: -0.52, at: 0.9, y: 2, low: 1 }, go: { dist: 18, yaw: 0.34, pitch: -0.42, at: 8, y: 3.5 } },      // the skid steer with its auger on: from further round, past the end of its arm
  mast:   { work: { dist: 17.5, yaw: 0.95, pitch: -0.62, at: 0.9, y: 4.4, low: 2.8 }, go: { dist: 19, yaw: 0.35, pitch: -0.4, at: 7, y: 4 } },
};
// what you turned stays until you are DRIVEN feet from where you turned it and WAIT seconds have gone by. SLOW, FAST: feet a second, working and travelling
export const HOLD = { driven: 20, wait: 1.5 }, PACE = { slow: 3, fast: 6 }, TILT = [-1.2, 0.15];
// the ways it can stand when a wall is where it wants to be: [how much of the turn to the side, how much steeper, how much worse than the first]
const WAYS = [[1, 0, 0], [-1, 0, 0.12], [1, -0.5, 0.14], [-1, -0.5, 0.2], [0.72, -0.75, 0.3], [-0.72, -0.75, 0.34]];

export function makeMachineView() {
  let fresh = true, turn = 0, tilt = 0, w = 1, pace = 0, way = WAYS[0], wayT = 0, held = false, idle = 0, hx = 0, hz = 0; const s = { yaw: 0, pitch: 0, dist: 14, x: 0, y: 3, z: 0, low: 0 };
  /** The look for this much of work (1) and travel (0). */
  function shot(m, k, out = {}) {
    const V = VIEW[m.kind] || VIEW.loader, A = V.go, B = V.work, fx = -sin(m.face), fz = -cos(m.face);
    for (const q of ['dist', 'yaw', 'pitch', 'y']) out[q] = lerp(A[q], B[q], k);
    out.low = (B.low || 0) * k; out.y += max(0, m.tip.y - 1) * 0.55 * k; out.dist += max(0, m.tip.y - 1) * 0.5 * k;      // forks up: look up with them, from a little further
    out.x = lerp(m.x + fx * A.at, lerp(m.x, m.tip.x, B.at), k); out.z = lerp(m.z + fz * A.at, lerp(m.z, m.tip.z, B.at), k); return out;
  }
  const o = {};
  function update(dt, m, look, yaw, room = null) {
    const hand = !!(look.x || look.y); pace += (Math.abs(m.v) - pace) * ease(dt, 1.4); const want = m.busy ? 1 : m.work ?? 1 - clamp((pace - PACE.slow) / (PACE.fast - PACE.slow), 0, 1);
    if (fresh) { pace = Math.abs(m.v); w = want; } else w += (want - w) * ease(dt, 1.8); shot(m, w * w * (3 - 2 * w), o);
    if (fresh) { turn = wrap(yaw - m.face); tilt = o.pitch; held = false; idle = 9; way = WAYS[0]; wayT = 0; }
    // you turn it: it stays there, measured from the way the machine points, until you have driven off
    if (hand) { held = true; idle = 0; hx = m.x; hz = m.z; turn = wrap(turn - look.x); tilt = clamp(tilt + look.y, ...TILT); } else idle += dt;
    if (held && !m.busy && idle > HOLD.wait && hypot(m.x - hx, m.z - hz) > HOLD.driven) held = false;
    if (!held) {
      wayT -= dt; if (room && wayT <= 0) { wayT = 0.4; const sc = (q) => min(1, room(m.face + o.yaw * q[0], o.pitch + q[1], o.dist, o.x, o.y, o.z)) - q[2]; let bs = sc(way) + (fresh ? 0 : 0.15); for (const q of WAYS) { const v = sc(q); if (v > bs) { bs = v; way = q; } } }
      const k = ease(dt, 2.2); turn = wrap(turn + wrap(o.yaw * way[0] - turn) * k); tilt += (clamp(o.pitch + way[1], ...TILT) - tilt) * k;
    }
    s.yaw = wrap(m.face + turn); s.pitch = tilt; const k = fresh ? 1 : ease(dt, 3.5); s.dist += (o.dist - s.dist) * k;
    // what it looks at eases from travel to work; the machine's own driving goes straight through, so nothing lags behind
    s.x = o.x; s.z = o.z; s.y += (o.y - s.y) * k; s.low += (o.low - s.low) * k; fresh = false; return s;
  }
  return { update, shot, enter() { fresh = true; }, get held() { return held; }, get working() { return w; } };
}

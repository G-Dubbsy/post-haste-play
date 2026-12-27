// actors/aboard.js: getting on and off things. A foot up, the body after it, the other foot, a hand on the machine; then he turns and sits. Off it the same
// way back. Everybody is drawn with it: you (actors/player.js), the friend (duo/puppet.js), whoever gets on the post pounder's machine (play/mastrig.js), the
// passenger (play/haul.js), a man climbing out of a hole (mayhem/view.js), and the step box. It only looks: where he stands is the game's own business.
//
//   person.going = boarding(m, { x, y, z, h }, 1 | -1, ground, o)   on (from where he stands) or off (to where he will stand). o.seat: another seat, [x, y, z] on the machine
//   person.going = outOf({ x, y, z, h }, ground)                    from a hole to where he will stand
//   person.going = stepOn({ x, z, h }, 1 | -1, () => [x, y, z], ground)   the forks of the skid steer
//   person.going = boxUp({ x, y, z, h }, up, ground)                one step back, and up on a box
//   go(person, dt, { x, z, h, act })    once a drawn frame, while person.going: puts him there. act: what to do with his body at the end. False: that was the last of it
const { sin, cos, abs, min, max, hypot, atan2, sign } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => atan2(sin(a), cos(a)), smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
/** How long: feet a second over the ground, seconds for a step up, seconds to turn and sit, seconds up out of a hole. */
export const PACE = { ground: 10, step: 0.3, tall: 0.07, sit: 0.4, hole: 0.65 };
export const PASSENGER = [1.5, 2.45, -0.85], /** place: 1 beside the driver, 2 and up in the back of the cab. */ passengerOf = (m, place = 1) => { const P = m?.spec ? [-m.spec.seat[0], m.spec.seat[1], m.spec.seat[2]] : PASSENGER; return place > 1 ? [place === 2 ? -P[0] : place === 3 ? P[0] : 0, P[1], P[2] + 2.4] : P; };

/** Where the feet go, on the machine's own measures: [x, y, z, how low he ducks]. y null: on the ground. The last place, the seat, is not in it. */
const WAY = {
  truck: (x, z, m) => { const s = x < 0 ? -1 : 1, P = m.spec; return P ? [[s * (P.door[0] - 0.3), null, P.door[1] + 0.05, 0], ...P.step.map(([a, y, b, low]) => [s * a, y, b, low])] : [[s * 4.4, null, -1.15, 0], [s * 3.45, 1.3, -1.05, 0.25]]; },      // a tall truck: up on its step, a hand on the wheel, and in
  auger: (x, z) => (abs(x) < 1.6 && z > 3.2 ? [[clamp(x, -0.5, 0.5), null, 4.05, 0]] : [[(sign(x) || 1) * 2.3, null, 3.6, 0], [0, null, 4.05, 0]]),
  loader(x, z, m) {                                                          // over a front corner, past the arm, into the open front of the cab
    const s = sign(x) || -1, y0 = (m.forks?.y ?? 0.3) + 1.1, arm = 5.9 - (5.9 - y0) * 7.05 / Math.sqrt(max(20, 76.6 - (5.9 - y0) ** 2)) + 0.3, L = z > 3.5 ? [[s * 4.4, null, 4.7, 0]] : [];
    return [...L, [s * 4, null, -4.2, 0], arm < 2.4 ? [s * 2.9, arm, -4.35, 0] : [s * 2.5, 1.55, -3.1, 0.3], [s * 0.7, 2.95, -2.5, 0.9]];
  },
  lift: (x, z) => [...(z > 4.3 ? [] : [[(sign(x) || 1) * 3.4, null, 4.9, 0]]), [clamp(x, -0.5, 0.5), null, 4.9, 0], [0, 0.6, 4.55, 0], [0, 1.14, 4.4, 0]],      // round to the back, up its two steps, and in through the opening there
  ex(x, z) {                                                                 // up on the left track, or over the blade, and in under the canopy
    const IN = [-1.35, 2.55, -1.35, 0.7]; if (z < -3.6 && x < 2.8) return [[clamp(x, -2.3, -1.6), null, -5.5, 0], [-1.95, 1.42, -4.5, 0], [-1.95, 1.45, -3, 0.3], IN];
    if (x > 0) return [...(z > 3.5 ? [[4.1, null, 4.4, 0]] : []), [3.8, null, -2.7, 0], [2.3, 1.45, -2.8, 0.5], [0.3, 1.5, -3, 1], IN]; return [...(z > 3.5 ? [[-4.1, null, 4.4, 0]] : []), [-3.8, null, -2.4, 0], [-2.45, 1.45, -2.3, 0.2], IN];
  },
};
const out3 = (e, p) => [e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]];
const none = () => 0;

/** P(): the places in the world, first to last, each [x, y, z, low, on the ground?]. `to` stands in for the first. */
function plan(o) {
  const L = o.at(o.spot); let T = 0, flat = 0; o.dur = []; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], d = hypot(b[0] - a[0], b[2] - a[2]), even = a[4] && b[4], s = even ? max(0.03, d / PACE.ground) : i === L.length - 1 && o.sits ? PACE.sit : (o.hole ? PACE.hole : PACE.step) + PACE.tall * max(0, abs(b[1] - a[1]) - 1); o.dur.push(s); T += s; if (even) flat += s; }
  return Object.assign(o, { T, flat, t: 0 });
}
export function boarding(m, spot, dir, ground = null, { seat = null, pose = m.pose } = {}) {
  m.obj.updateMatrixWorld(true); const e = m.obj.matrixWorld.elements, gy = ground || none, dx = spot.x - e[12], dz = spot.z - e[14], lx = dx * e[0] + dz * e[2], lz = dx * e[8] + dz * e[10], W = (WAY[m.kind] || WAY.auger)(lx, lz, m);
  const level = (x, z) => max(gy(x, z), m.lift?.(x, z) ?? -99);
  return plan({ m, dir, spot, seat, pose, gy, sits: pose !== 'operate', keep: m.kind === 'auger', side: lx < 0 ? -1 : 1,
    at(to) { const e = m.obj.matrixWorld.elements, L = [[to.x, to.y ?? level(to.x, to.z), to.z, 0, true]]; for (const p of W) { const q = out3(e, [p[0], p[1] ?? 0, p[2]]); if (p[1] === null) q[1] = level(q[0], q[2]); L.push([...q, p[3], p[1] === null]); } const s = seat ? out3(e, seat) : m.seat.matrixWorld.elements.slice(12, 15); L.push([s[0], s[1], s[2], 0.2, false]); return L; } });
}
export const outOf = (from, ground = null, spot = from) => { const gy = ground || none; return plan({ dir: -1, spot, gy, hole: true, at(to) { const dx = to.x - from.x, dz = to.z - from.z, l = hypot(dx, dz) || 1, k = min(1, 1.15 / l), x = from.x + dx * k, z = from.z + dz * k; return [[to.x, gy(to.x, to.z), to.z, 0, true], [x, gy(x, z), z, 0.35, true], [from.x, from.y, from.z, 1, false]]; } }); };
/** One step up onto something low, or down off it. on(): where he stands on it, [x, y, z]. */
export const stepOn = (spot, dir, on, ground = null) => { const gy = ground || none, f = { ...spot }; return plan({ dir, spot, gy, at(to) { const q = on(), p = dir > 0 ? f : to, dx = p.x - q[0], dz = p.z - q[2], l = hypot(dx, dz) || 1, k = min(1, 1.5 / l), x = q[0] + dx * k, z = q[2] + dz * k; return [[p.x, gy(p.x, p.z), p.z, 0, true], [x, gy(x, z), z, 0, true], [...q, 0, false]]; } }); };
export const boxUp = (from, up, ground = null) => { const gy = ground || none, f = { ...from }; return plan({ dir: 1, spot: from, gy, box: up, still: true, at(to) { const h = to.h, x = to.x + sin(h) * 0.95, z = to.z + cos(h) * 0.95; return [[f.x, gy(f.x, f.z), f.z, 0, true], [x, gy(x, z), z, 0, true], [to.x, gy(to.x, to.z) + up, to.z, 0, false]]; } }); };

const yawOf = (e) => atan2(e[8], e[10]);
const N = { f: 0, r: 0, d: 0, k: 1, low: 0, box: null };
export function go(person, dt, to = null) {
  const B = person.going; if (!B) return false; B.t += dt; if (B.t >= B.T) { person.going = null; if (B.m?.door) B.m.door(B.side, false); return false; }
  const O = person.obj, here = to || B.spot, s = B.dir > 0 ? B.t : B.T - B.t, n = B.dur.length; if (B.m) { B.m.obj.updateMatrixWorld(true); if (B.m.door) B.m.door(B.side, s > B.flat - 0.15 && s < B.T - 0.1); }
  const L = B.at(B.m && B.dir > 0 ? B.spot : B.dir > 0 ? to || B.spot : here); let i = 0, q = s; while (i < n - 1 && q > B.dur[i]) { q -= B.dur[i]; i++; }
  const f = clamp(q / B.dur[i]), a = L[i], b = L[i + 1], even = a[4] && b[4], d = hypot(b[0] - a[0], b[2] - a[2]), last = i === n - 1, X = even ? f : lerp(f, smooth(f), 0.6), Y = even ? f : smooth((f - 0.2) / 0.7);
  // which way he faces: where he is going, and at the end the way the seat does
  const sit = B.m ? (B.seat ? yawOf(B.m.obj.matrixWorld.elements) : yawOf(B.m.seat.matrixWorld.elements)) : here.h, way = (j) => { if (B.still) return here.h; if (j < 0) return B.dir > 0 ? B.spot.h : here.h; if (j >= n) return sit; const u = L[j], v = L[j + 1], flat = u[4] && v[4]; if ((j === n - 1 && B.dir > 0) || (B.keep && !flat)) return B.hole ? atan2(-(u[0] - v[0]), -(u[2] - v[2])) : sit; const x = (v[0] - u[0]) * B.dir, z = (v[2] - u[2]) * B.dir; return hypot(x, z) < 0.15 ? way(j - B.dir) : j === 0 && B.dir < 0 ? here.h : atan2(-x, -z); };
  const h0 = B.hole && i === n - 1 ? way(i) : way(i - B.dir), h1 = way(i), g = B.dir > 0 ? f : 1 - f, h = h0 + wrap(h1 - h0) * smooth(g / (last && B.dir > 0 ? 0.85 : 0.6)), x = lerp(a[0], b[0], X), y = lerp(a[1], b[1], Y), z = lerp(a[2], b[2], X);
  O.position.set(x, y, z); O.rotation.set(0, h, 0); person.over = y - B.gy(x, z);
  if (last && B.m && !B.seat) { const w = smooth((f - 0.6) / 0.4); if (w > 0) { const Q = (B.q ||= O.quaternion.clone()); B.m.seat.getWorldQuaternion(Q); O.quaternion.slerp(Q, w); } }
  const act = to?.act || null; if (even) { person.update(dt, { pose: 'idle', carry: B.m ? 'none' : act?.carry || 'none', speed: d / B.dur[i] }); return true; }
  if (last && B.m && f > (B.sits ? 0.35 : 0.8)) { person.update(dt, { ...(act || {}), pose: B.pose, carry: 'none' }); return true; }
  const face = d > 0.1 ? cos(h - atan2(-(b[0] - a[0]), -(b[2] - a[2]))) : 1; Object.assign(N, { f, r: b[1] - a[1], d: d * face, k: i % 2 ? 1 : -1, low: lerp(a[3], b[3], X), box: B.box ? [B.box, B.box / 2 - person.over, -0.2 - hypot(b[0] - x, b[2] - z)] : null });
  person.update(dt, { pose: 'mount', carry: B.box ? act?.carry || 'none' : 'none', mount: N }); return true;
}

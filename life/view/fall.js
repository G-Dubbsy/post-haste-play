// life/view/fall.js: lays a tumbling neighbour (life/tumble.js) over the body life/view/person.js drew. Call after person.update().
const { sin, cos } = Math, HIP = 3.1;
export function drawFall(k, p, clock) {
  const f = p.fall, B = k.B, o = k.obj, H = HIP * (k.height || 1), hy = f.hy * (k.height || 1), s = f.sit, L = f.loose, w = clock * 13 + p.id * 2; o.rotation.order = 'YXZ'; o.rotation.set(f.th, p.h, 0);
  o.position.set(p.x - sin(p.h) * H * sin(f.th), p.y + hy - H * cos(f.th), p.z - cos(p.h) * H * sin(f.th));      // he turns about his hips
  const flat = f.phase === 'down' || f.phase === 'rise' ? 1 : 0, lie = flat * Math.min(1, f.th / 1.2), leg = (q, sd) => { const a = s * 1.42 + L * (0.5 + sin(w + sd) * 0.8); B[`th${q}`].rotation.set(a, 0, sd * (0.12 + lie * 0.16 + L * 0.3), 'ZXY'); B[`sh${q}`].rotation.x = -s * 0.15 - L * (0.7 + cos(w * 1.1 + sd) * 0.5) - lie * 0.12 * (sd > 0 ? 3 : 1); B[`ft${q}`].rotation.x = -0.2 * s; };
  if (s > 0.01 || L > 0.01 || lie > 0.01) { leg('L', -1); leg('R', 1); B.root.rotation.set(0, 0, 0); B.spine.rotation.set(-s * 0.12, 0, 0); B.chest.rotation.set(-s * 0.1, 0, 0); }
  const arm = (q, sd, x, z, el) => { B[`ua${q}`].rotation.set(x, 0, z * sd, 'ZXY'); B[`fa${q}`].rotation.set(el, 0, 0); };
  if (s > 0.02 || L > 0.02 || lie > 0.02) for (const [q, sd] of [['L', -1], ['R', 1]]) arm(q, sd, -0.75 * s * (1 - L) + L * (1.6 + sin(w * 1.2 + sd * 2)) * 0.9 + lie * 0.25, 0.3 * s + L * 1.3 + lie * 1.15, 0.15 + L * 0.5);
  if (f.arm > 0.02) arm('R', 1, 0.3 + 2.1 * f.arm, 0.15, 0.6 + (0.75 + sin(clock * 24) * 0.45) * f.arm);
}
